"use client";
// Central data hook. Loads the active semester, ensures the current week
// exists, runs the lazy weekly close + recurring expenses, and exposes
// typed CRUD helpers. Pages consume this instead of talking to Supabase.

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { iso, mondayOf, spentInWeek } from "@/lib/budget";
import type {
  Category, Goal, GoalContribution, PendingQuickAdd, RecurringExpense,
  Semester, Transaction, Week,
} from "@/lib/types";

export interface WalletState {
  loading: boolean;
  semester: Semester | null;
  week: Week | null;
  weeks: Week[];
  transactions: Transaction[];
  goals: Goal[];
  contributions: GoalContribution[];
  recurring: RecurringExpense[];
}

export function useWallet() {
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<WalletState>({
    loading: true, semester: null, week: null, weeks: [],
    transactions: [], goals: [], contributions: [], recurring: [],
  });

  const refresh = useCallback(async () => {
    const { data: semesters } = await supabase
      .from("semesters").select("*")
      .eq("is_active", true).order("created_at", { ascending: false }).limit(1);
    const semester = (semesters?.[0] as Semester) ?? null;

    if (!semester) {
      setState((s) => ({ ...s, loading: false, semester: null }));
      return;
    }

    // Lazy jobs: apply recurring charges, close any weeks whose Sunday passed
    // (moves leftovers into the default goal), then make sure this week exists.
    await supabase.rpc("apply_recurring");
    await supabase.rpc("close_due_weeks");
    const { data: week } = await supabase.rpc("ensure_current_week", {
      p_semester: semester.id, p_date: iso(new Date()),
    });

    const [txRes, wkRes, goalRes, contribRes, recRes] = await Promise.all([
      supabase.from("transactions").select("*")
        .eq("semester_id", semester.id).order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("weeks").select("*")
        .eq("semester_id", semester.id).order("week_index"),
      supabase.from("goals").select("*").order("created_at"),
      supabase.from("goal_contributions").select("*").order("created_at"),
      supabase.from("recurring_expenses").select("*").eq("semester_id", semester.id),
    ]);

    setState({
      loading: false,
      semester,
      week: (week as Week) ?? null,
      weeks: (wkRes.data as Week[]) ?? [],
      transactions: (txRes.data as Transaction[]) ?? [],
      goals: (goalRes.data as Goal[]) ?? [],
      contributions: (contribRes.data as GoalContribution[]) ?? [],
      recurring: (recRes.data as RecurringExpense[]) ?? [],
    });
  }, [supabase]);

  useEffect(() => { refresh(); }, [refresh]);

  // Purchases queued by the iOS Shortcut. Kept outside `state` so refresh()
  // doesn't clobber it. Re-checked when the app returns to the foreground,
  // since iOS usually resumes a suspended PWA instead of reloading it.
  const [pendingQuickAdd, setPendingQuickAdd] = useState<PendingQuickAdd | null>(null);

  const checkPendingQuickAdd = useCallback(async () => {
    const { data } = await supabase
      .from("pending_quick_adds").select("*")
      .order("created_at", { ascending: false }).limit(1);
    setPendingQuickAdd((data?.[0] as PendingQuickAdd) ?? null);
  }, [supabase]);

  useEffect(() => {
    checkPendingQuickAdd();
    const onVisible = () => {
      if (document.visibilityState === "visible") checkPendingQuickAdd();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [checkPendingQuickAdd]);

  // ---------- derived ----------
  const derived = useMemo(() => {
    const { semester, week, transactions } = state;
    if (!semester) return null;
    const spentThisWeek = week ? spentInWeek(transactions, week) : 0;
    const weekBudget = week?.budget ?? semester.total_budget / semester.length_weeks;
    const totalSpent = transactions.reduce((s, t) => s + Number(t.amount), 0);
    return {
      weekBudget,
      spentThisWeek,
      remainingThisWeek: weekBudget - spentThisWeek,
      semesterRemaining: semester.total_budget - totalSpent,
      weekStart: week ? week.start_date : iso(mondayOf(new Date())),
    };
  }, [state]);

  // Reconciles a closed week if the given date falls inside one — safe no-op
  // otherwise. Called after any transaction change so goal balances stay
  // accurate even for backdated purchases.
  const reconcileIfClosed = useCallback(async (occurredOn: string) => {
    if (!state.semester) return;
    await supabase.rpc("reconcile_week_for_date", {
      p_semester: state.semester.id,
      p_date: occurredOn,
    });
  }, [state.semester, supabase]);

  // ---------- mutations ----------
  const addTransaction = useCallback(async (t: {
    amount: number; category: Category; merchant: string;
    notes: string; occurred_on: string;
  }) => {
    const { semester } = state;
    if (!semester) return;
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("transactions").insert({
      ...t, user_id: user!.id, semester_id: semester.id,
    });
    await reconcileIfClosed(t.occurred_on);
    await refresh();
  }, [state, supabase, refresh, reconcileIfClosed]);

  const deleteTransaction = useCallback(async (id: string) => {
    const tx = state.transactions.find((t) => t.id === id);
    await supabase.from("transactions").delete().eq("id", id);
    if (tx) await reconcileIfClosed(tx.occurred_on);
    await refresh();
  }, [state.transactions, supabase, refresh, reconcileIfClosed]);

  const updateTransaction = useCallback(async (id: string, patch: {
    amount?: number; category?: Category; merchant?: string;
    notes?: string; occurred_on?: string;
  }) => {
    const before = state.transactions.find((t) => t.id === id);
    await supabase.from("transactions").update(patch).eq("id", id);
    // Reconcile both the old week and the new week (in case date changed).
    if (before) await reconcileIfClosed(before.occurred_on);
    if (patch.occurred_on) await reconcileIfClosed(patch.occurred_on);
    await refresh();
  }, [state.transactions, supabase, refresh, reconcileIfClosed]);

  const addGoal = useCallback(async (g: { name: string; emoji: string; target_amount: number }) => {
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("goals").insert({ ...g, user_id: user!.id });
    await refresh();
  }, [supabase, refresh]);

  const setDefaultGoal = useCallback(async (goalId: string) => {
    if (!state.semester) return;
    await supabase.from("semesters")
      .update({ default_goal_id: goalId }).eq("id", state.semester.id);
    await refresh();
  }, [state.semester, supabase, refresh]);

  const updateGoal = useCallback(async (id: string, patch: {
    name?: string; emoji?: string; target_amount?: number; current_amount?: number;
  }) => {
    await supabase.from("goals").update(patch).eq("id", id);
    await refresh();
  }, [supabase, refresh]);

  const deleteGoal = useCallback(async (id: string) => {
    // If this goal was the semester's default, clear it first
    if (state.semester?.default_goal_id === id) {
      await supabase.from("semesters")
        .update({ default_goal_id: null }).eq("id", state.semester.id);
    }
    await supabase.from("goals").delete().eq("id", id);
    await refresh();
  }, [state.semester, supabase, refresh]);

  const createSemester = useCallback(async (s: {
    name: string; total_budget: number; start_date: string; length_weeks: number;
  }) => {
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("semesters").update({ is_active: false }).eq("is_active", true);
    await supabase.from("semesters").insert({ ...s, user_id: user!.id, is_active: true });
    await refresh();
  }, [supabase, refresh]);

  const updateSemester = useCallback(async (patch: Partial<Semester>) => {
    if (!state.semester) return;
    await supabase.from("semesters").update(patch).eq("id", state.semester.id);
    await refresh();
  }, [state.semester, supabase, refresh]);

  const updateWeekBudget = useCallback(async (weekId: string, budget: number) => {
    await supabase.from("weeks").update({ budget }).eq("id", weekId);
    const wk = state.weeks.find((w) => w.id === weekId);
    if (wk && wk.status === "closed") {
      await supabase.rpc("reconcile_closed_week", { p_week: weekId });
    }
    await refresh();
  }, [state.weeks, supabase, refresh]);

  const addRecurring = useCallback(async (r: {
    name: string; amount: number; category: Category; day_of_week: number;
  }) => {
    if (!state.semester) return;
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("recurring_expenses").insert({
      ...r, user_id: user!.id, semester_id: state.semester.id,
    });
    await refresh();
  }, [state.semester, supabase, refresh]);

  const toggleRecurring = useCallback(async (id: string, active: boolean) => {
    await supabase.from("recurring_expenses").update({ active }).eq("id", id);
    await refresh();
  }, [supabase, refresh]);

  const deleteRecurring = useCallback(async (id: string) => {
    await supabase.from("recurring_expenses").delete().eq("id", id);
    await refresh();
  }, [supabase, refresh]);

  // ---------- quick add (iOS Shortcut) ----------
  // Logs the confirmed purchase, then drops the pending row it came from and
  // surfaces the next one, if the Shortcut queued several.
  const savePendingQuickAdd = useCallback(async (id: string, t: {
    amount: number; category: Category; merchant: string;
    notes: string; occurred_on: string;
  }) => {
    await addTransaction(t);
    await supabase.from("pending_quick_adds").delete().eq("id", id);
    await checkPendingQuickAdd();
  }, [addTransaction, supabase, checkPendingQuickAdd]);

  // Hides that row's form for now; it stays queued and comes back on the
  // next full launch. Keyed by id because the form calls onClose right after
  // a save, by which point pendingQuickAdd may already be the next row.
  const [dismissedQuickAddId, setDismissedQuickAddId] = useState<string | null>(null);
  const dismissPendingQuickAdd = useCallback((id: string) => setDismissedQuickAddId(id), []);

  const getQuickAddToken = useCallback(async () => {
    const { data } = await supabase.from("quick_add_tokens").select("created_at").maybeSingle();
    return (data as { created_at: string } | null) ?? null;
  }, [supabase]);

  // Returns the new token in plain text — the only time it's ever visible.
  const rotateQuickAddToken = useCallback(async () => {
    const { data, error } = await supabase.rpc("rotate_quick_add_token");
    if (error) throw error;
    return data as string;
  }, [supabase]);

  const revokeQuickAddToken = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("quick_add_tokens").delete().eq("user_id", user!.id);
  }, [supabase]);

  // Ends the current semester (keeps history) so a new one can start.
  const endSemester = useCallback(async () => {
    if (!state.semester) return;
    await supabase.from("semesters").update({ is_active: false }).eq("id", state.semester.id);
    await refresh();
  }, [state.semester, supabase, refresh]);

  // Nuclear option: deletes the semester and every row that cascades from it
  // (weeks, transactions, contributions, recurring). Kept separate from endSemester
  // so it can never happen by accident.
  const deleteSemester = useCallback(async () => {
    if (!state.semester) return;
    await supabase.from("semesters").delete().eq("id", state.semester.id);
    await refresh();
  }, [state.semester, supabase, refresh]);

  return {
    ...state, derived, refresh,
    addTransaction, deleteTransaction, updateTransaction,
    addGoal, updateGoal, deleteGoal, setDefaultGoal,
    createSemester, updateSemester, updateWeekBudget,
    endSemester, deleteSemester,
    addRecurring, toggleRecurring, deleteRecurring,
    pendingQuickAdd: pendingQuickAdd?.id === dismissedQuickAddId ? null : pendingQuickAdd,
    savePendingQuickAdd, dismissPendingQuickAdd,
    getQuickAddToken, rotateQuickAddToken, revokeQuickAddToken,
  };
}

export type Wallet = ReturnType<typeof useWallet>;
