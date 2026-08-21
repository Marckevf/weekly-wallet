"use client";
// Pure derivations for the Statistics page — no fetching, just math.

import { useMemo } from "react";
import type { Wallet } from "./useWallet";
import type { Category } from "@/lib/types";

export function useStats(wallet: Wallet) {
  return useMemo(() => {
    const { weeks, transactions, contributions, goals } = wallet;
    const closed = weeks.filter((w) => w.status === "closed");

    const avgWeeklySpend = closed.length
      ? closed.reduce((s, w) => s + Number(w.spent), 0) / closed.length
      : 0;

    const byCategory = new Map<Category, number>();
    for (const t of transactions) {
      byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + Number(t.amount));
    }
    const biggestCategory = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;

    // Longest run of consecutive closed weeks at or under budget.
    let streak = 0, best = 0;
    for (const w of closed) {
      if (Number(w.spent) <= Number(w.budget)) { streak += 1; best = Math.max(best, streak); }
      else streak = 0;
    }
    const currentStreak = streak;

    const savedByUnderBudget = closed.reduce(
      (s, w) => s + Math.max(Number(w.budget) - Number(w.spent), 0), 0
    );

    const contribByGoal = new Map<string, number>();
    for (const c of contributions) {
      contribByGoal.set(c.goal_id, (contribByGoal.get(c.goal_id) ?? 0) + Number(c.amount));
    }
    const totalFor = (match: (name: string) => boolean) =>
      goals.filter((g) => match(g.name.toLowerCase()))
        .reduce((s, g) => s + (contribByGoal.get(g.id) ?? 0), 0);

    return {
      avgWeeklySpend,
      biggestCategory,
      longestStreak: best,
      currentStreak,
      savedByUnderBudget,
      totalInvested: totalFor((n) => n.includes("invest")),
      totalTrips: totalFor((n) => n.includes("trip") || n.includes("travel") || n.includes("europe")),
      byCategory,
      closedWeeks: closed,
    };
  }, [wallet]);
}
