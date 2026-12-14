"use client";
// Building blocks for starting a period, shared by the first-run screen
// (Onboarding) and the dashboard's "Start new period" dialog.

import { useState } from "react";
import { parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { iso } from "@/lib/budget";
import { PERIOD_PRESETS, type PeriodPreset } from "@/lib/periods";
import { PERIOD_TYPE_LABELS, type PeriodType } from "@/lib/types";
import { cn, usd } from "@/lib/utils";
import type { PeriodSummary } from "@/hooks/useWallet";

/** Spent / saved-to-goals for a period that's ending or just ended. */
export function PeriodSummaryCard({
  summary, heading,
}: {
  summary: PeriodSummary;
  heading: string;   // e.g. "Semester wrapped up" or "Wrapping up"
}) {
  return (
    <div>
      <p className="text-xs text-ink-dim">{heading}</p>
      <h2 className="text-lg font-bold tracking-tight">{summary.period.name}</h2>
      <div className="tnum mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="text-xs text-ink-dim">Total spent</p>
          <p className="text-lg font-semibold">{usd(summary.spent)}</p>
          <p className="text-xs text-ink-dim">of {usd(Number(summary.period.total_budget))}</p>
        </div>
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="text-xs text-ink-dim">Saved to goals</p>
          <p className="text-lg font-semibold text-accent">{usd(summary.savedToGoals)}</p>
          <p className="text-xs text-ink-dim">from under-budget weeks</p>
        </div>
      </div>
    </div>
  );
}

export const wrappedUpHeading = (s: PeriodSummary) =>
  `${PERIOD_TYPE_LABELS[s.period.period_type]} wrapped up`;

export interface NewPeriodValues {
  name: string;
  period_type: PeriodType;
  total_budget: number;
  start_date: string;
  length_weeks: number;
}

/**
 * Preset cards + an editable form. Presets and the start date only rewrite
 * the name until the user types their own.
 */
export function NewPeriodForm({
  onCreate, submitLabel = "Start tracking",
}: {
  onCreate: (v: NewPeriodValues) => Promise<void>;
  submitLabel?: string;
}) {
  const [preset, setPreset] = useState<PeriodPreset>(PERIOD_PRESETS[0]);
  const [start, setStart] = useState(iso(new Date()));
  const [name, setName] = useState(PERIOD_PRESETS[0].defaultName(new Date()));
  const [nameEdited, setNameEdited] = useState(false);
  const [budget, setBudget] = useState("");
  const [weeks, setWeeks] = useState(String(PERIOD_PRESETS[0].weeks));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const budgetNum = parseFloat(budget);
  const weeksNum = parseInt(weeks);
  const valid = name.trim() !== "" && budgetNum > 0 && weeksNum >= 1 && weeksNum <= 52 && start !== "";
  const perWeek = valid ? budgetNum / weeksNum : 0;

  const choose = (p: PeriodPreset) => {
    setPreset(p);
    if (p.weeks) setWeeks(String(p.weeks));
    if (!nameEdited) setName(p.defaultName(parseISO(start)));
  };

  const changeStart = (value: string) => {
    setStart(value);
    if (!nameEdited && value) setName(preset.defaultName(parseISO(value)));
  };

  const create = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onCreate({
        name: name.trim(),
        period_type: preset.type,
        total_budget: budgetNum,
        start_date: start,
        length_weeks: weeksNum,
      });
    } catch {
      setError("Couldn't start the period. Has period-transition-fix.sql been run in Supabase?");
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Period type">
        {PERIOD_PRESETS.map((p) => (
          <button
            key={p.type}
            role="radio"
            aria-checked={preset.type === p.type}
            onClick={() => choose(p)}
            className={cn(
              "rounded-xl p-3 text-left transition-colors",
              preset.type === p.type ? "bg-accent/15 ring-1 ring-accent" : "bg-surface-2 hover:bg-line"
            )}
          >
            <p className="text-sm font-semibold">{p.title}</p>
            <p className="mt-0.5 text-xs text-ink-dim">{p.blurb}</p>
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        <Input
          placeholder="Name"
          value={name}
          onChange={(e) => { setName(e.target.value); setNameEdited(true); }}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="number" min="1" step="0.01" inputMode="decimal" placeholder="Total budget"
            value={budget} onChange={(e) => setBudget(e.target.value)}
          />
          <Input
            type="number" min="1" max="52" placeholder="Weeks"
            value={weeks} onChange={(e) => setWeeks(e.target.value)}
          />
        </div>
        <label className="block text-xs text-ink-dim">
          Starts
          <Input className="mt-1" type="date" value={start} onChange={(e) => changeStart(e.target.value)} />
        </label>
        <div className="rounded-xl bg-surface-2 p-4 text-center">
          <p className="text-xs text-ink-dim">Weekly budget</p>
          <p className="tnum text-3xl font-bold text-accent">{usd(perWeek)}</p>
        </div>
        {error && <p className="text-xs text-danger">{error}</p>}
        <Button className="w-full" onClick={create} disabled={busy || !valid}>
          {busy ? "Starting…" : submitLabel}
        </Button>
      </div>
    </div>
  );
}
