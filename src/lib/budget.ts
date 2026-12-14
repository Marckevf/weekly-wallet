import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from "date-fns";
import type { Period, PeriodType, Transaction, Week } from "./types";

/** Monday of the week containing d. */
export const mondayOf = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });

export const weeklyBudget = (s: Period) =>
  Math.round((s.total_budget / s.length_weeks) * 100) / 100;

export const iso = (d: Date) => format(d, "yyyy-MM-dd");

/** Sum of transactions whose occurred_on falls inside the week row. */
export function spentInWeek(txs: Transaction[], week: Week): number {
  return txs
    .filter((t) => t.occurred_on >= week.start_date && t.occurred_on <= week.end_date)
    .reduce((sum, t) => sum + Number(t.amount), 0);
}

/**
 * Last day (a Sunday) of a period, matching how ensure_current_week() lays
 * weeks out: week 0 starts on the Monday of the start date's week.
 */
export const periodEndDate = (p: Period) =>
  iso(addDays(mondayOf(parseISO(p.start_date)), p.length_weeks * 7 - 1));

/** Period budget minus everything spent so far. */
export function periodRemaining(s: Period, txs: Transaction[]): number {
  const spent = txs.reduce((sum, t) => sum + Number(t.amount), 0);
  return s.total_budget - spent;
}

/** Straight-line pace: what remaining *should* be on each day if spend were even. */
export function burnRateSeries(s: Period, txs: Transaction[]) {
  const start = mondayOf(new Date(s.start_date));
  const totalDays = s.length_weeks * 7;
  const today = new Date();
  const daysElapsed = Math.min(
    Math.max(differenceInCalendarDays(today, start) + 1, 1),
    totalDays
  );
  const perDayIdeal = s.total_budget / totalDays;

  const byDay = new Map<string, number>();
  for (const t of txs) byDay.set(t.occurred_on, (byDay.get(t.occurred_on) ?? 0) + Number(t.amount));

  let actual = s.total_budget;
  const series: { day: string; actual: number | null; ideal: number }[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = addDays(start, i);
    const key = iso(d);
    const ideal = Math.max(s.total_budget - perDayIdeal * (i + 1), 0);
    if (i < daysElapsed) {
      actual -= byDay.get(key) ?? 0;
      series.push({ day: format(d, "MMM d"), actual: Math.round(actual * 100) / 100, ideal });
    } else {
      series.push({ day: format(d, "MMM d"), actual: null, ideal });
    }
  }
  return series;
}

/** Estimated completion date given average weekly contribution pace. */
export function estimateCompletion(
  current: number,
  target: number,
  contributions: { amount: number; created_at: string }[]
): string | null {
  if (current >= target) return "Reached";
  if (contributions.length === 0) return null;
  const first = new Date(contributions[0].created_at).getTime();
  const weeksSpan = Math.max((Date.now() - first) / (7 * 864e5), 1);
  const total = contributions.reduce((s, c) => s + Number(c.amount), 0);
  const perWeek = total / weeksSpan;
  if (perWeek <= 0) return null;
  const weeksLeft = (target - current) / perWeek;
  return format(addDays(new Date(), Math.ceil(weeksLeft * 7)), "MMM d, yyyy");
}

/**
 * The word for a period in user-facing copy. Semesters keep "semester" since
 * that's what the user picked; every other type reads cleaner as "period".
 */
export const periodNoun = (type: PeriodType | undefined) =>
  type === "semester" ? "semester" : "period";

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
