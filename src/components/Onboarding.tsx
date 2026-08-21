"use client";
// Shown when no active semester exists: set budget, length, first goal.

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { iso } from "@/lib/budget";
import { usd } from "@/lib/utils";
import type { Wallet } from "@/hooks/useWallet";

export function Onboarding({ wallet }: { wallet: Wallet }) {
  const [name, setName] = useState("Fall 2026");
  const [budget, setBudget] = useState("1500");
  const [weeks, setWeeks] = useState("16");
  const [start, setStart] = useState(iso(new Date()));
  const [busy, setBusy] = useState(false);

  const perWeek = (parseFloat(budget) || 0) / (parseInt(weeks) || 1);

  const create = async () => {
    setBusy(true);
    await wallet.createSemester({
      name,
      total_budget: parseFloat(budget),
      start_date: start,
      length_weeks: parseInt(weeks),
    });
    setBusy(false);
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <Card className="w-full max-w-md animate-rise">
        <h1 className="text-xl font-bold tracking-tight">Set up your semester</h1>
        <p className="mt-1 text-sm text-ink-dim">
          One number in, one number out: your weekly budget.
        </p>
        <div className="mt-5 space-y-3">
          <Input placeholder="Semester name" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number" min="1" step="0.01" placeholder="Total budget"
              value={budget} onChange={(e) => setBudget(e.target.value)}
            />
            <Input
              type="number" min="1" max="52" placeholder="Weeks"
              value={weeks} onChange={(e) => setWeeks(e.target.value)}
            />
          </div>
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          <div className="rounded-xl bg-surface-2 p-4 text-center">
            <p className="text-xs text-ink-dim">Weekly budget</p>
            <p className="tnum text-3xl font-bold text-accent">{usd(perWeek)}</p>
          </div>
          <Button className="w-full" onClick={create} disabled={busy}>
            {busy ? "Creating…" : "Start tracking"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
