"use client";
// History — every week of the period as a card. Closed weeks show what
// happened; open weeks (past + current) let you drill in. Any edit made
// from here calls reconcile so the goal balance stays honest.

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Pencil, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { Card, CardLabel } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { TransactionList } from "@/components/TransactionList";
import { TransactionForm } from "@/components/TransactionForm";
import { useWallet } from "@/hooks/useWallet";
import { cn, usd } from "@/lib/utils";
import { periodNoun } from "@/lib/budget";
import { format, parseISO } from "date-fns";
import type { Transaction, Week } from "@/lib/types";

export default function HistoryPage() {
  const wallet = useWallet();
  const [openWeek, setOpenWeek] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<Week | null>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [editingBudget, setEditingBudget] = useState<string | null>(null);
  const [budgetValue, setBudgetValue] = useState<string>("");

  const weeksDesc = useMemo(
    () => [...wallet.weeks].sort((a, b) => b.week_index - a.week_index),
    [wallet.weeks]
  );

  const txsByWeek = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const w of wallet.weeks) {
      m.set(
        w.id,
        wallet.transactions.filter(
          (t) => t.occurred_on >= w.start_date && t.occurred_on <= w.end_date
        )
      );
    }
    return m;
  }, [wallet.weeks, wallet.transactions]);

  if (wallet.loading) return <AppShell><Loading /></AppShell>;
  if (!wallet.period) {
    return (
      <AppShell>
        <p className="text-sm text-ink-dim">Set up a budget period on the dashboard first.</p>
      </AppShell>
    );
  }

  const saveBudget = async (w: Week) => {
    const v = parseFloat(budgetValue);
    if (!isNaN(v) && v >= 0 && v !== Number(w.budget)) {
      await wallet.updateWeekBudget(w.id, v);
    }
    setEditingBudget(null);
  };

  return (
    <AppShell>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">History</h1>
        <p className="text-sm text-ink-dim">
          Every week of this {periodNoun(wallet.period.period_type)}. Edit anything — closed weeks auto-reconcile with your goal.
        </p>
      </header>

      <div className="space-y-3">
        {weeksDesc.map((w) => {
          const txs = txsByWeek.get(w.id) ?? [];
          const liveSpent = txs.reduce((s, t) => s + Number(t.amount), 0);
          const spent = w.status === "closed" ? Number(w.spent) : liveSpent;
          const budget = Number(w.budget);
          const leftover = w.status === "closed" ? Number(w.leftover ?? 0) : Math.max(budget - spent, 0);
          const over = spent > budget;
          const isOpen = openWeek === w.id;
          const isCurrent = w.id === wallet.week?.id;

          return (
            <Card key={w.id} className="animate-rise !p-0 overflow-hidden">
              <button
                onClick={() => setOpenWeek(isOpen ? null : w.id)}
                className="flex w-full items-center gap-3 p-5 text-left hover:bg-surface-2"
              >
                {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">Week {w.week_index + 1}</p>
                    {isCurrent && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">Current</span>}
                    {w.status === "closed" && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] text-ink-dim">Closed</span>}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-dim">
                    {format(parseISO(w.start_date), "MMM d")} – {format(parseISO(w.end_date), "MMM d")}
                  </p>
                </div>
                <div className="text-right">
                  <p className={cn("tnum text-sm font-semibold", over && "text-danger")}>
                    {usd(spent)} <span className="text-ink-dim">/ {usd(budget)}</span>
                  </p>
                  {w.status === "closed" && (
                    <p className="tnum mt-0.5 text-xs text-accent">
                      +{usd(leftover)} saved
                    </p>
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-line px-5 pb-5 pt-4">
                  <div className="mb-3">
                    <Progress value={spent} max={budget} barClassName={over ? "bg-danger" : undefined} />
                  </div>

                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    {editingBudget === w.id ? (
                      <>
                        <Input
                          type="number" min="0" step="0.01" autoFocus
                          className="w-32"
                          value={budgetValue}
                          onChange={(e) => setBudgetValue(e.target.value)}
                          onBlur={() => saveBudget(w)}
                          onKeyDown={(e) => { if (e.key === "Enter") saveBudget(w); if (e.key === "Escape") setEditingBudget(null); }}
                        />
                        <span className="text-xs text-ink-dim">Enter to save</span>
                      </>
                    ) : (
                      <Button
                        variant="ghost" className="px-3 py-1.5 text-xs"
                        onClick={() => { setEditingBudget(w.id); setBudgetValue(String(w.budget)); }}
                      >
                        <Pencil size={12} /> Edit budget
                      </Button>
                    )}
                    <Button
                      variant="ghost" className="px-3 py-1.5 text-xs"
                      onClick={() => setAddingTo(w)}
                    >
                      <Plus size={12} /> Add purchase to this week
                    </Button>
                  </div>

                  <CardLabel>{txs.length} purchase{txs.length === 1 ? "" : "s"}</CardLabel>
                  <TransactionList
                    transactions={txs}
                    onDelete={wallet.deleteTransaction}
                    onEdit={(t) => setEditing(t)}
                  />
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Add purchase into a specific week — default date is that week's Monday */}
      <TransactionForm
        open={addingTo !== null}
        onClose={() => setAddingTo(null)}
        initial={
          addingTo
            ? ({
                id: "",
                period_id: addingTo.period_id,
                amount: 0,
                category: "Miscellaneous",
                merchant: "",
                notes: "",
                occurred_on: addingTo.start_date,
                created_at: "",
              } as Transaction)
            : null
        }
        onSubmit={async (v) => {
          if (!addingTo) return;
          // Clamp date to the week's range so users can't accidentally save it outside.
          const date = v.occurred_on < addingTo.start_date
            ? addingTo.start_date
            : v.occurred_on > addingTo.end_date
              ? addingTo.end_date
              : v.occurred_on;
          await wallet.addTransaction({ ...v, occurred_on: date });
        }}
      />

      <TransactionForm
        open={editing !== null}
        onClose={() => setEditing(null)}
        initial={editing}
        onSubmit={async (patch) => { if (editing) await wallet.updateTransaction(editing.id, patch); }}
      />
    </AppShell>
  );
}
