"use client";
// The signature element: a large ring showing this week's remaining budget.
// Green while on pace, amber past 80%, red when over.

import { usd } from "@/lib/utils";

export function WeeklyDial({
  budget, spent, size = 220,
}: { budget: number; spent: number; size?: number }) {
  const ratio = budget > 0 ? Math.min(spent / budget, 1) : 0;
  const remaining = budget - spent;
  const over = remaining < 0;
  const nearLimit = !over && ratio >= 0.8;

  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = over
    ? "rgb(var(--danger))"
    : nearLimit
      ? "rgb(var(--warn))"
      : "rgb(var(--accent))";

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="rgb(var(--surface-2))" strokeWidth={stroke}
        />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - ratio)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[13px] font-medium text-ink-dim">
          {over ? "Over by" : "Left this week"}
        </span>
        <span className="tnum text-4xl font-bold tracking-tight" style={{ color }}>
          {usd(Math.abs(remaining))}
        </span>
        <span className="tnum mt-1 text-xs text-ink-dim">
          {usd(spent)} of {usd(budget)}
        </span>
      </div>
    </div>
  );
}
