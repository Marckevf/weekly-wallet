"use client";
// Statistics: averages, streaks, savings — plus monthly & per-period report cards.

import { useMemo } from "react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { StatCard } from "@/components/StatCard";
import { Card, CardLabel } from "@/components/ui/card";
import { CategoryBadge } from "@/components/CategoryBadge";
import { useWallet } from "@/hooks/useWallet";
import { useStats } from "@/hooks/useStats";
import { usd } from "@/lib/utils";
import { capitalize, periodNoun } from "@/lib/budget";
import { format, parseISO } from "date-fns";
import type { Category } from "@/lib/types";

export default function StatsPage() {
  const wallet = useWallet();
  const stats = useStats(wallet);

  const monthlyReport = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of wallet.transactions) {
      const key = format(parseISO(t.occurred_on), "MMMM yyyy");
      m.set(key, (m.get(key) ?? 0) + Number(t.amount));
    }
    return [...m.entries()];
  }, [wallet.transactions]);

  if (wallet.loading) return <AppShell><Loading /></AppShell>;

  const totalSpent = wallet.transactions.reduce((s, t) => s + Number(t.amount), 0);

  return (
    <AppShell>
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Statistics</h1>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Average weekly spending" value={usd(stats.avgWeeklySpend)} sub="Across closed weeks" />
        <StatCard
          label="Biggest category"
          value={stats.biggestCategory ? stats.biggestCategory[0] : "—"}
          sub={stats.biggestCategory ? usd(stats.biggestCategory[1]) : "No purchases yet"}
        />
        <StatCard
          label="Longest under-budget streak"
          value={`${stats.longestStreak} wk${stats.longestStreak === 1 ? "" : "s"}`}
          sub={`Current streak: ${stats.currentStreak}`}
          tone="good"
        />
        <StatCard label="Saved by staying under" value={usd(stats.savedByUnderBudget)} tone="good" />
        <StatCard label="Total invested" value={usd(stats.totalInvested)} sub="Goals named 'invest…'" />
        <StatCard label="Saved for trips" value={usd(stats.totalTrips)} sub="Trip & travel goals" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="animate-rise">
          <CardLabel>Spending by category</CardLabel>
          <ul className="mt-3 space-y-2.5">
            {[...stats.byCategory.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([cat, total]) => (
                <li key={cat} className="flex items-center justify-between">
                  <CategoryBadge category={cat as Category} />
                  <span className="tnum text-sm font-medium">{usd(total)}</span>
                </li>
              ))}
            {stats.byCategory.size === 0 && (
              <p className="py-6 text-center text-sm text-ink-dim">Nothing to show yet.</p>
            )}
          </ul>
        </Card>

        <Card className="animate-rise">
          <CardLabel>Monthly report</CardLabel>
          <ul className="mt-3 divide-y divide-line">
            {monthlyReport.map(([month, total]) => (
              <li key={month} className="flex items-center justify-between py-2.5 text-sm">
                <span>{month}</span>
                <span className="tnum font-medium">{usd(total)}</span>
              </li>
            ))}
            {monthlyReport.length === 0 && (
              <p className="py-6 text-center text-sm text-ink-dim">Nothing to show yet.</p>
            )}
          </ul>
          {wallet.period && (
            <div className="mt-4 rounded-xl bg-surface-2 p-4 text-sm">
              <p className="font-semibold">{capitalize(periodNoun(wallet.period.period_type))} report</p>
              <div className="tnum mt-2 grid grid-cols-2 gap-y-1 text-ink-dim">
                <span>Spent</span><span className="text-right text-ink">{usd(totalSpent)}</span>
                <span>Remaining</span><span className="text-right text-ink">{usd(wallet.period.total_budget - totalSpent)}</span>
                <span>Saved to goals</span><span className="text-right text-accent">{usd(stats.savedByUnderBudget)}</span>
              </div>
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
