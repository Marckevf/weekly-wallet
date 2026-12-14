"use client";
// Shown when no period is active: first launch, or after deleting the active
// one. If an earlier period exists, its summary sits above the presets.
// Moving from one period to the next normally happens through the
// dashboard's "Start new period" dialog instead.

import { Card } from "@/components/ui/card";
import { NewPeriodForm, PeriodSummaryCard, wrappedUpHeading } from "@/components/NewPeriod";
import type { Wallet } from "@/hooks/useWallet";

export function Onboarding({ wallet }: { wallet: Wallet }) {
  const last = wallet.lastPeriod;

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="w-full max-w-md space-y-4">
        {last && (
          <Card className="animate-rise">
            <PeriodSummaryCard summary={last} heading={wrappedUpHeading(last)} />
          </Card>
        )}
        <Card className="animate-rise">
          <h1 className="text-xl font-bold tracking-tight">
            {last ? "Start your next period" : "Set up your budget"}
          </h1>
          <p className="mb-5 mt-1 text-sm text-ink-dim">
            One number in, one number out: your weekly budget.
          </p>
          <NewPeriodForm onCreate={wallet.createPeriod} />
        </Card>
      </div>
    </div>
  );
}
