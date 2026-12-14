"use client";
// Dashboard: the four top cards, the weekly dial, this week's purchases,
// and the four charts. Warns inline when spend passes 80% of the week.

import { useMemo, useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { Onboarding } from "@/components/Onboarding";
import { NewPeriodForm, PeriodSummaryCard } from "@/components/NewPeriod";
import { StatCard } from "@/components/StatCard";
import { WeeklyDial } from "@/components/WeeklyDial";
import { TransactionForm } from "@/components/TransactionForm";
import { TransactionList } from "@/components/TransactionList";
import { Card, CardLabel } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  BurnRateChart, CategoryPieChart, GoalGrowthChart, WeeklySpendChart,
} from "@/components/charts";
import { useWallet } from "@/hooks/useWallet";
import { burnRateSeries, capitalize, periodNoun } from "@/lib/budget";
import { usd } from "@/lib/utils";
import { CATEGORIES, PERIOD_TYPE_LABELS, type Category, type Transaction } from "@/lib/types";
import { format, parseISO } from "date-fns";

export default function DashboardPage() {
  const wallet = useWallet();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [startingNew, setStartingNew] = useState(false);

  const { period, week, transactions, goals, contributions, derived, loading } = wallet;

  const weekTxs = useMemo(() => {
    if (!week) return [];
    return transactions.filter(
      (t) => t.occurred_on >= week.start_date && t.occurred_on <= week.end_date
    );
  }, [transactions, week]);

  const weeklyChart = useMemo(
    () =>
      wallet.weeks.map((w) => ({
        label: `W${w.week_index + 1}`,
        spent:
          w.status === "closed"
            ? Number(w.spent)
            : transactions
                .filter((t) => t.occurred_on >= w.start_date && t.occurred_on <= w.end_date)
                .reduce((s, t) => s + Number(t.amount), 0),
        budget: Number(w.budget),
      })),
    [wallet.weeks, transactions]
  );

  const categoryChart = useMemo(() => {
    const totals = new Map<Category, number>();
    for (const t of transactions)
      totals.set(t.category, (totals.get(t.category) ?? 0) + Number(t.amount));
    return CATEGORIES.filter((c) => totals.has(c)).map((c) => ({
      category: c, total: totals.get(c)!,
    }));
  }, [transactions]);

  const goalChart = useMemo(() => {
    let running = 0;
    return contributions.map((c) => {
      running += Number(c.amount);
      return { label: format(parseISO(c.created_at), "MMM d"), total: running };
    });
  }, [contributions]);

  const burnChart = useMemo(
    () => (period ? burnRateSeries(period, transactions) : []),
    [period, transactions]
  );

  const defaultGoal = goals.find((g) => g.id === period?.default_goal_id) ?? null;

  // A purchase the iOS Shortcut queued via /api/quick-add, shaped for the form.
  const pending = wallet.pendingQuickAdd;
  const pendingPrefill = useMemo<Transaction | null>(
    () =>
      pending && period
        ? {
            id: "",
            period_id: period.id,
            amount: Number(pending.amount),
            category: pending.category ?? "Miscellaneous",
            merchant: pending.merchant,
            notes: pending.notes,
            occurred_on: pending.occurred_on,
            created_at: "",
          }
        : null,
    [pending, period]
  );

  if (loading) return <AppShell><Loading /></AppShell>;
  if (!period) return <AppShell><Onboarding wallet={wallet} /></AppShell>;

  const d = derived!;
  const noun = periodNoun(period.period_type);
  const nearLimit = d.weekBudget > 0 && d.spentThisWeek / d.weekBudget >= 0.8 && d.remainingThisWeek >= 0;
  const overBudget = d.remainingThisWeek < 0;
  // The shrink only lands if a later week exists to absorb it — on the final
  // week the overspend just goes unabsorbed, so don't promise otherwise.
  const fmtDay = (day: string) => format(parseISO(day), "MMM d");
  const shrinksNextWeek =
    period.rollover_overspend && (week?.week_index ?? 0) + 1 < period.length_weeks;

  return (
    <AppShell>
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {period.name}
            <span className="ml-2 align-middle text-base font-medium text-ink-dim">
              · {PERIOD_TYPE_LABELS[period.period_type]}
            </span>
          </h1>
          <p className="text-sm text-ink-dim">
            {d.status === "ended"
              ? `Ended ${fmtDay(d.endDate)}`
              : d.status === "upcoming"
                ? `Starts ${fmtDay(period.start_date)}`
                : `Week ${(week?.week_index ?? 0) + 1} of ${period.length_weeks}`}
          </p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus size={16} /> Add purchase
        </Button>
      </header>

      {d.status === "ended" && (
        <div
          role="status"
          className="mb-4 flex animate-rise flex-wrap items-center justify-between gap-3 rounded-xl bg-accent/10 px-4 py-3 text-sm"
        >
          <span>{period.name} ended on {fmtDay(d.endDate)}. Start your next period to keep tracking.</span>
          <Button className="px-3 py-1.5 text-xs" onClick={() => setStartingNew(true)}>Start new period</Button>
        </div>
      )}

      {(nearLimit || overBudget) && (
        <div
          role="status"
          className={`mb-4 animate-rise rounded-xl px-4 py-3 text-sm font-medium ${
            overBudget ? "bg-danger/15 text-danger" : "bg-warn/15 text-warn"
          }`}
        >
          {overBudget
            ? shrinksNextWeek
              ? `You're ${usd(-d.remainingThisWeek)} over this week. Next week's budget will shrink by the same amount when this week closes.`
              : `You're ${usd(-d.remainingThisWeek)} over this week. Overspend comes out of the ${noun} total.`
            : `Heads up — you've used ${Math.round((d.spentThisWeek / d.weekBudget) * 100)}% of this week's budget.`}
        </div>
      )}

      {/* Top cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Weekly budget" value={usd(d.weekBudget)} sub={`${usd(period.total_budget)} ÷ ${period.length_weeks} weeks`} />
        <StatCard
          label="Remaining this week"
          value={usd(d.remainingThisWeek)}
          tone={overBudget ? "bad" : nearLimit ? "warn" : "good"}
          sub={`${usd(d.spentThisWeek)} spent`}
        />
        <StatCard label={`${capitalize(noun)} remaining`} value={usd(d.periodRemaining)} sub={`of ${usd(period.total_budget)}`} />
        <StatCard
          label={defaultGoal ? `${defaultGoal.emoji} ${defaultGoal.name}` : "Goal progress"}
          value={defaultGoal ? usd(Number(defaultGoal.current_amount)) : "—"}
          sub={defaultGoal ? `of ${usd(Number(defaultGoal.target_amount))}` : "Pick a goal in Goals"}
          tone="good"
        />
      </div>

      {/* Dial + this week */}
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="flex animate-rise flex-col items-center justify-center py-8 lg:col-span-2">
          <WeeklyDial budget={d.weekBudget} spent={d.spentThisWeek} />
          {defaultGoal && (
            <p className="mt-4 text-center text-xs text-ink-dim">
              Sunday night, what's left rolls into {defaultGoal.emoji} {defaultGoal.name}
            </p>
          )}
        </Card>
        <Card className="animate-rise lg:col-span-3">
          <CardLabel>This week's purchases</CardLabel>
          <TransactionList
            transactions={weekTxs}
            onDelete={wallet.deleteTransaction}
            onEdit={(t) => setEditing(t)}
          />
        </Card>
      </div>

      {/* Charts */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="animate-rise">
          <CardLabel>Weekly spending</CardLabel>
          <div className="mt-3"><WeeklySpendChart data={weeklyChart} /></div>
        </Card>
        <Card className="animate-rise">
          <CardLabel>Spending by category</CardLabel>
          <div className="mt-3"><CategoryPieChart data={categoryChart} /></div>
        </Card>
        <Card className="animate-rise">
          <CardLabel>Goal growth</CardLabel>
          <div className="mt-3">
            {goalChart.length > 0
              ? <GoalGrowthChart data={goalChart} />
              : <p className="py-16 text-center text-sm text-ink-dim">Grows every Sunday you finish under budget.</p>}
          </div>
        </Card>
        <Card className="animate-rise">
          <CardLabel>{capitalize(noun)} burn rate</CardLabel>
          <div className="mt-3"><BurnRateChart data={burnChart} /></div>
        </Card>
      </div>

      {defaultGoal && (
        <Card className="mt-4 animate-rise">
          <div className="flex items-center justify-between">
            <CardLabel>{defaultGoal.emoji} {defaultGoal.name}</CardLabel>
            <span className="tnum text-xs text-ink-dim">
              {usd(Number(defaultGoal.current_amount))} / {usd(Number(defaultGoal.target_amount))}
            </span>
          </div>
          <div className="mt-3">
            <Progress value={Number(defaultGoal.current_amount)} max={Number(defaultGoal.target_amount)} />
          </div>
        </Card>
      )}

      {/* Deliberately last and low-key: ending a period is rare, so it
          shouldn't sit next to "Add purchase" where it's easy to mis-tap. */}
      <Button
        variant="ghost"
        className="mt-8 w-full border border-line bg-transparent py-3 text-ink-dim hover:bg-surface-2 hover:text-ink"
        onClick={() => setStartingNew(true)}
      >
        <RotateCcw size={16} /> Start new period
      </Button>

      <TransactionForm
        open={pendingPrefill !== null && !formOpen && editing === null && !startingNew}
        onClose={() => { if (pending) wallet.dismissPendingQuickAdd(pending.id); }}
        initial={pendingPrefill}
        title="Log purchase from Shortcut"
        submitLabel="Add purchase"
        onSubmit={async (v) => { if (pending) await wallet.savePendingQuickAdd(pending.id, v); }}
      />
      {/* Nothing changes until the form is submitted — closing keeps this period running. */}
      <Dialog
        open={startingNew}
        onClose={() => setStartingNew(false)}
        title="Start a new period"
        className="max-h-[90vh] overflow-y-auto"
      >
        <PeriodSummaryCard summary={d.summary} heading="Wrapping up" />
        <p className="mb-5 mt-3 text-xs text-ink-dim">
          Starting the next period ends {period.name}. Its purchases and weeks stay in your
          history, and active recurring expenses carry over.
        </p>
        <NewPeriodForm
          submitLabel={`End ${period.name} & start`}
          onCreate={async (v) => {
            await wallet.createPeriod(v);
            setStartingNew(false);
          }}
        />
      </Dialog>

      <TransactionForm open={formOpen} onClose={() => setFormOpen(false)} onSubmit={wallet.addTransaction} />
      <TransactionForm
        open={editing !== null}
        onClose={() => setEditing(null)}
        initial={editing}
        onSubmit={async (patch) => { if (editing) await wallet.updateTransaction(editing.id, patch); }}
      />
    </AppShell>
  );
}
