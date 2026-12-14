"use client";
// Central data hook. Loads the active period, ensures the current week
// exists, runs the lazy weekly close + recurring expenses, and exposes
// typed CRUD helpers. Pages consume this instead of talking to Supabase.

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { iso, mondayOf, periodEndDate, spentInWeek } from "@/lib/budget";
import type {
  Category, Goal, GoalContribution, PendingQuickAdd, RecurringExpense,
  Period, PeriodType, Transaction, Week,
} from "@/lib/types";

// What the most recently ended period came to — shown on the "start a new
// period" screen so ending one doesn't drop you onto a blank form.
export interface PeriodSummary {
  period: Period;
  spent: number;
  savedToGoals: number;
}

export interface WalletState {
  loading: boolean;
  period: Period | null;
  week: Week | null;
  weeks: Week[];
  transactions: Transaction[];
  goals: Goal[];
  contributions: GoalContribution[];
  recurring: RecurringExpense[];
  lastPeriod: PeriodSummary | null;   // only loaded when no period is active
}

export function useWallet() {
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<WalletState>({
    loading: true, period: null, week: null, weeks: [],
    transactions: [], goals: [], contributions: [], recurring: [],
    lastPeriod: null,
  });

  const loadLastPeriodSummary = useCallback(async (): Promise<PeriodSummary | null> => {
    const { data: ended } = await supabase
      .from("periods").select("*")
      .eq("is_active", false).order("created_at", { ascending: false }).limit(1);
    const period = (ended?.[0] as Period) ?? null;
    if (!period) return null;

    const [txRes, wkRes] = await Promise.all([
      supabase.from("transactions").select("amount").eq("period_id", period.id),
      supabase.from("weeks").select("id").eq("period_id", period.id),
    ]);
    const weekIds = (wkRes.data ?? []).map((w) => w.id as string);
    const { data: contribs } = weekIds.length
      ? await supabase.from("goal_contributions").select("amount").in("week_id", weekIds)
      : { data: [] };

    const sum = (rows: { amount: number }[] | null) =>
      (rows ?? []).reduce((s, r) => s + Number(r.amount), 0);
    return { period, spent: sum(txRes.data), savedToGoals: sum(contribs) };
  }, [supabase]);

  const refresh = useCallback(async () => {
    const { data: periods } = await supabase
      .from("periods").select("*")
      .eq("is_active", true).order("created_at", { ascending: false }).limit(1);
    const period = (periods?.[0] as Period) ?? null;

    if (!period) {
      const lastPeriod = await loadLastPeriodSummary();
      setState((s) => ({ ...s, loading: false, period: null, lastPeriod }));
      return;
    }

    // Lazy jobs: apply recurring charges, close any weeks whose Sunday passed
    // (moves leftovers into the default goal), then make sure this week exists.
    await supabase.rpc("apply_recurring");
    await supabase.rpc("close_due_weeks");
    const { data: week } = await supabase.rpc("ensure_current_week", {
      p_period: period.id, p_date: iso(new Date()),
    });

    const [txRes, wkRes, goalRes, contribRes, recRes] = await Promise.all([
      supabase.from("transactions").select("*")
        .eq("period_id", period.id).order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("weeks").select("*")
        .eq("period_id", period.id).order("week_index"),
      supabase.from("goals").select("*").order("created_at"),
      supabase.from("goal_contributions").select("*").order("created_at"),
      supabase.from("recurring_expenses").select("*").eq("period_id", period.id),
    ]);

    setState({
      loading: false,
      period,
      week: (week as Week) ?? null,
      weeks: (wkRes.data as Week[]) ?? [],
      transactions: (txRes.data as Transaction[]) ?? [],
      goals: (goalRes.data as Goal[]) ?? [],
      contributions: (contribRes.data as GoalContribution[]) ?? [],
      recurring: (recRes.data as RecurringExpense[]) ?? [],
      lastPeriod: null,
    });
  }, [supabase, loadLastPeriodSummary]);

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
    // Full refresh too: a resumed PWA can be days stale, and logging into a
    // period another device has since ended would file purchases wrongly.
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refresh();
        checkPendingQuickAdd();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [checkPendingQuickAdd, refresh]);

  // ---------- derived ----------
  const derived = useMemo(() => {
    const { period, week, weeks, transactions, contributions } = state;
    if (!period) return null;
    const spentThisWeek = week ? spentInWeek(transactions, week) : 0;
    const weekBudget = week?.budget ?? period.total_budget / period.length_weeks;
    const totalSpent = transactions.reduce((s, t) => s + Number(t.amount), 0);
    const today = iso(new Date());
    const endDate = periodEndDate(period);
    const weekIds = new Set(weeks.map((w) => w.id));
    return {
      weekBudget,
      spentThisWeek,
      remainingThisWeek: weekBudget - spentThisWeek,
      periodRemaining: period.total_budget - totalSpent,
      weekStart: week ? week.start_date : iso(mondayOf(new Date())),
      // ensure_current_week() returns nothing when today is outside the
      // period, so `week` alone can't tell "ended" from "not started".
      status: (today < period.start_date ? "upcoming" : today > endDate ? "ended" : "active") as
        "upcoming" | "active" | "ended",
      endDate,
      summary: {
        period,
        spent: totalSpent,
        savedToGoals: contributions
          .filter((c) => c.week_id && weekIds.has(c.week_id))
          .reduce((s, c) => s + Number(c.amount), 0),
      } satisfies PeriodSummary,
    };
  }, [state]);

  // Reconciles a closed week if the given date falls inside one — safe no-op
  // otherwise. Called after any transaction change so goal balances stay
  // accurate even for backdated purchases.
  const reconcileIfClosed = useCallback(async (occurredOn: string) => {
    if (!state.period) return;
    await supabase.rpc("reconcile_week_for_date", {
      p_period: state.period.id,
      p_date: occurredOn,
    });
  }, [state.period, supabase]);

  // ---------- mutations ----------
  const addTransaction = useCallback(async (t: {
    amount: number; category: Category; merchant: string;
    notes: string; occurred_on: string;
  }) => {
    const { period } = state;
    if (!period) return;
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("transactions").insert({
      ...t, user_id: user!.id, period_id: period.id,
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
    if (!state.period) return;
    await supabase.from("periods")
      .update({ default_goal_id: goalId }).eq("id", state.period.id);
    await refresh();
  }, [state.period, supabase, refresh]);

  const updateGoal = useCallback(async (id: string, patch: {
    name?: string; emoji?: string; target_amount?: number; current_amount?: number;
  }) => {
    await supabase.from("goals").update(patch).eq("id", id);
    await refresh();
  }, [supabase, refresh]);

  const deleteGoal = useCallback(async (id: string) => {
    // If this goal was the period's default, clear it first
    if (state.period?.default_goal_id === id) {
      await supabase.from("periods")
        .update({ default_goal_id: null }).eq("id", state.period.id);
    }
    await supabase.from("goals").delete().eq("id", id);
    await refresh();
  }, [state.period, supabase, refresh]);

  // Ends whatever period is active and starts this one in a single database
  // transaction (create_period in period-transition-fix.sql), so there's never
  // a moment with zero or two active periods. Active recurring expenses move
  // to the new period. Throws so the form can show the failure.
  const createPeriod = useCallback(async (s: {
    name: string; period_type: PeriodType; total_budget: number;
    start_date: string; length_weeks: number;
  }) => {
    const { error } = await supabase.rpc("create_period", {
      p_name: s.name,
      p_period_type: s.period_type,
      p_total_budget: s.total_budget,
      p_start_date: s.start_date,
      p_length_weeks: s.length_weeks,
    });
    if (error) throw error;
    await refresh();
  }, [supabase, refresh]);

  const updatePeriod = useCallback(async (patch: Partial<Period>) => {
    if (!state.period) return;
    await supabase.from("periods").update(patch).eq("id", state.period.id);
    await refresh();
  }, [state.period, supabase, refresh]);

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
    if (!state.period) return;
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("recurring_expenses").insert({
      ...r, user_id: user!.id, period_id: state.period.id,
    });
    await refresh();
  }, [state.period, supabase, refresh]);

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

  // Nuclear option: deletes the period and every row that cascades from it
  // (weeks, transactions, contributions, recurring). Ending a period happens
  // through createPeriod; this is only reachable from Settings → Danger zone.
  const deletePeriod = useCallback(async () => {
    if (!state.period) return;
    await supabase.from("periods").delete().eq("id", state.period.id);
    await refresh();
  }, [state.period, supabase, refresh]);

  return {
    ...state, derived, refresh,
    addTransaction, deleteTransaction, updateTransaction,
    addGoal, updateGoal, deleteGoal, setDefaultGoal,
    createPeriod, updatePeriod, updateWeekBudget,
    deletePeriod,
    addRecurring, toggleRecurring, deleteRecurring,
    pendingQuickAdd: pendingQuickAdd?.id === dismissedQuickAddId ? null : pendingQuickAdd,
    savePendingQuickAdd, dismissPendingQuickAdd,
    getQuickAddToken, rotateQuickAddToken, revokeQuickAddToken,
  };
}

export type Wallet = ReturnType<typeof useWallet>;
