"use client";
// Goal cards with progress and ETA; edit, delete, and choose where weekly
// leftovers go. Deleting a goal that was the default clears the default too.

import { useMemo, useState } from "react";
import { CheckCircle2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useWallet } from "@/hooks/useWallet";
import { estimateCompletion } from "@/lib/budget";
import { usd } from "@/lib/utils";
import type { Goal } from "@/lib/types";

const EMOJI = ["✈️", "📈", "🛟", "💻", "🚗", "🎯", "🏠", "🎓"];

interface GoalFormState {
  id?: string;
  name: string;
  emoji: string;
  target_amount: string;
  current_amount: string;
}

const emptyForm = (): GoalFormState => ({
  name: "", emoji: "✈️", target_amount: "", current_amount: "0",
});

export default function GoalsPage() {
  const wallet = useWallet();
  const [form, setForm] = useState<GoalFormState | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Goal | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const contribsByGoal = useMemo(() => {
    const m = new Map<string, { amount: number; created_at: string }[]>();
    for (const c of wallet.contributions) {
      const list = m.get(c.goal_id) ?? [];
      list.push({ amount: Number(c.amount), created_at: c.created_at });
      m.set(c.goal_id, list);
    }
    return m;
  }, [wallet.contributions]);

  const save = async () => {
    if (!form) return;
    const target = parseFloat(form.target_amount);
    const current = parseFloat(form.current_amount) || 0;
    if (!form.name || !target || target <= 0) return;
    setBusy(true);
    if (form.id) {
      await wallet.updateGoal(form.id, {
        name: form.name, emoji: form.emoji,
        target_amount: target, current_amount: current,
      });
    } else {
      await wallet.addGoal({ name: form.name, emoji: form.emoji, target_amount: target });
    }
    setBusy(false);
    setForm(null);
  };

  const openEdit = (g: Goal) => {
    setOpenMenu(null);
    setForm({
      id: g.id, name: g.name, emoji: g.emoji,
      target_amount: String(g.target_amount),
      current_amount: String(g.current_amount),
    });
  };

  const doDelete = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    await wallet.deleteGoal(confirmDelete.id);
    setBusy(false);
    setConfirmDelete(null);
  };

  if (wallet.loading) return <AppShell><Loading /></AppShell>;

  const defaultId = wallet.semester?.default_goal_id;

  return (
    <AppShell>
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Goals</h1>
          <p className="text-sm text-ink-dim">Weekly leftovers land in the goal you mark as default.</p>
        </div>
        <Button onClick={() => setForm(emptyForm())}><Plus size={16} /> New goal</Button>
      </header>

      {wallet.goals.length === 0 ? (
        <Card className="animate-rise py-14 text-center">
          <p className="text-sm text-ink-dim">
            No goals yet. Create one — a Europe trip, investing, an emergency fund —
            and every under-budget week feeds it automatically.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {wallet.goals.map((g) => {
            const current = Number(g.current_amount);
            const targetAmt = Number(g.target_amount);
            const eta = estimateCompletion(current, targetAmt, contribsByGoal.get(g.id) ?? []);
            const isDefault = g.id === defaultId;
            const menuOpen = openMenu === g.id;
            return (
              <Card key={g.id} className="animate-rise">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold">{g.emoji} {g.name}</p>
                    <p className="tnum mt-0.5 text-sm text-ink-dim">
                      {usd(current)} of {usd(targetAmt)}
                    </p>
                  </div>
                  <div className="relative">
                    <button
                      onClick={() => setOpenMenu(menuOpen ? null : g.id)}
                      aria-label="Goal options"
                      className="rounded-full p-1.5 text-ink-dim hover:bg-surface-2"
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    {menuOpen && (
                      <>
                        <div className="fixed inset-0 z-10" onClick={() => setOpenMenu(null)} />
                        <div className="absolute right-0 top-9 z-20 w-44 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
                          <button
                            onClick={() => openEdit(g)}
                            className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm hover:bg-surface-2"
                          >
                            <Pencil size={14} /> Edit
                          </button>
                          <button
                            onClick={() => { setOpenMenu(null); setConfirmDelete(g); }}
                            className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm text-danger hover:bg-danger/10"
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div className="mt-3">
                  {isDefault ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent">
                      <CheckCircle2 size={13} /> Leftovers go here
                    </span>
                  ) : (
                    <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => wallet.setDefaultGoal(g.id)}>
                      Send leftovers here
                    </Button>
                  )}
                </div>
                <div className="mt-4">
                  <Progress value={current} max={targetAmt} />
                </div>
                <div className="mt-2 flex justify-between text-xs text-ink-dim">
                  <span>{Math.min(Math.round((current / targetAmt) * 100), 100)}%</span>
                  <span>{eta ? (eta === "Reached" ? "Reached 🎉" : `Est. ${eta}`) : "Needs one saved week to estimate"}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={form !== null} onClose={() => setForm(null)} title={form?.id ? "Edit goal" : "New goal"}>
        {form && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {EMOJI.map((e) => (
                <button
                  key={e}
                  onClick={() => setForm({ ...form, emoji: e })}
                  className={`rounded-xl p-2 text-xl ${form.emoji === e ? "bg-accent/20 ring-1 ring-accent" : "bg-surface-2"}`}
                  aria-label={`Choose ${e}`}
                >
                  {e}
                </button>
              ))}
            </div>
            <Input
              placeholder="Goal name (e.g. Europe Trip)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              type="number" min="1" step="0.01" placeholder="Target amount"
              value={form.target_amount}
              onChange={(e) => setForm({ ...form, target_amount: e.target.value })}
            />
            {form.id && (
              <label className="block text-xs text-ink-dim">
                Current saved amount
                <Input
                  className="mt-1"
                  type="number" min="0" step="0.01"
                  value={form.current_amount}
                  onChange={(e) => setForm({ ...form, current_amount: e.target.value })}
                />
              </label>
            )}
            <Button className="w-full" onClick={save} disabled={busy || !form.name || !form.target_amount}>
              {busy ? "Saving…" : form.id ? "Save changes" : "Create goal"}
            </Button>
          </div>
        )}
      </Dialog>

      <Dialog open={confirmDelete !== null} onClose={() => setConfirmDelete(null)} title="Delete goal?">
        {confirmDelete && (
          <div className="space-y-4">
            <p className="text-sm text-ink-dim">
              This removes <span className="font-semibold text-ink">{confirmDelete.emoji} {confirmDelete.name}</span> and
              its saved history. Weekly leftovers already added to it stay counted in your semester stats.
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setConfirmDelete(null)}>Cancel</Button>
              <Button variant="danger" className="flex-1" onClick={doDelete} disabled={busy}>
                {busy ? "Deleting…" : "Delete goal"}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AppShell>
  );
}
