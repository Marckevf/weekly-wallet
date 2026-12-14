"use client";
// Shown when no period is active — first launch, or right after ending one.
// Preset cards pre-fill the form; every field stays editable. After ending a
// period, a summary of it sits above the presets.

import { useState } from "react";
import { parseISO } from "date-fns";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { iso } from "@/lib/budget";
import { PERIOD_PRESETS, type PeriodPreset } from "@/lib/periods";
import { PERIOD_TYPE_LABELS } from "@/lib/types";
import { cn, usd } from "@/lib/utils";
import type { Wallet } from "@/hooks/useWallet";

export function Onboarding({ wallet }: { wallet: Wallet }) {
  const last = wallet.lastPeriod;
  const [preset, setPreset] = useState<PeriodPreset>(PERIOD_PRESETS[0]);
  const [start, setStart] = useState(iso(new Date()));
  const [name, setName] = useState(PERIOD_PRESETS[0].defaultName(new Date()));
  const [nameEdited, setNameEdited] = useState(false);
  const [budget, setBudget] = useState("");
  const [weeks, setWeeks] = useState(String(PERIOD_PRESETS[0].weeks));
  const [busy, setBusy] = useState(false);

  const budgetNum = parseFloat(budget);
  const weeksNum = parseInt(weeks);
  const valid = name.trim() !== "" && budgetNum > 0 && weeksNum >= 1 && weeksNum <= 52;
  const perWeek = valid ? budgetNum / weeksNum : 0;

  // Presets and the start date only rewrite the name until the user types one.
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
    if (!valid) return;
    setBusy(true);
    await wallet.createPeriod({
      name: name.trim(),
      period_type: preset.type,
      total_budget: budgetNum,
      start_date: start,
      length_weeks: weeksNum,
    });
    setBusy(false);
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="w-full max-w-md space-y-4">
        {last && (
          <Card className="animate-rise">
            <p className="text-xs text-ink-dim">
              {PERIOD_TYPE_LABELS[last.period.period_type]} wrapped up
            </p>
            <h2 className="text-lg font-bold tracking-tight">{last.period.name}</h2>
            <div className="tnum mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-xs text-ink-dim">Total spent</p>
                <p className="text-lg font-semibold">{usd(last.spent)}</p>
                <p className="text-xs text-ink-dim">of {usd(Number(last.period.total_budget))}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-xs text-ink-dim">Saved to goals</p>
                <p className="text-lg font-semibold text-accent">{usd(last.savedToGoals)}</p>
                <p className="text-xs text-ink-dim">from under-budget weeks</p>
              </div>
            </div>
          </Card>
        )}

        <Card className="animate-rise">
          <h1 className="text-xl font-bold tracking-tight">
            {last ? "Start your next period" : "Set up your budget"}
          </h1>
          <p className="mt-1 text-sm text-ink-dim">
            One number in, one number out: your weekly budget.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Period type">
            {PERIOD_PRESETS.map((p) => (
              <button
                key={p.type}
                role="radio"
                aria-checked={preset.type === p.type}
                onClick={() => choose(p)}
                className={cn(
                  "rounded-xl p-3 text-left transition-colors",
                  preset.type === p.type
                    ? "bg-accent/15 ring-1 ring-accent"
                    : "bg-surface-2 hover:bg-line"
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
                value={budget} autoFocus onChange={(e) => setBudget(e.target.value)}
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
            <Button className="w-full" onClick={create} disabled={busy || !valid}>
              {busy ? "Creating…" : "Start tracking"}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
