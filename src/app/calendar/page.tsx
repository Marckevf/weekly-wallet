"use client";
// Month grid; each day shows its total, tap a day to see its purchases.

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format,
  isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek,
} from "date-fns";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { TransactionList } from "@/components/TransactionList";
import { TransactionForm } from "@/components/TransactionForm";
import { Card, CardLabel } from "@/components/ui/card";
import { useWallet } from "@/hooks/useWallet";
import { cn, usdShort } from "@/lib/utils";
import { iso } from "@/lib/budget";
import type { Transaction } from "@/lib/types";

export default function CalendarPage() {
  const wallet = useWallet();
  const [month, setMonth] = useState(new Date());
  const [selected, setSelected] = useState<Date>(new Date());
  const [editing, setEditing] = useState<Transaction | null>(null);

  const totalsByDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of wallet.transactions)
      m.set(t.occurred_on, (m.get(t.occurred_on) ?? 0) + Number(t.amount));
    return m;
  }, [wallet.transactions]);

  const days = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
        end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
      }),
    [month]
  );

  const selectedTxs = wallet.transactions.filter((t) =>
    isSameDay(parseISO(t.occurred_on), selected)
  );

  if (wallet.loading) return <AppShell><Loading /></AppShell>;

  return (
    <AppShell>
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
        <div className="flex items-center gap-1">
          <button aria-label="Previous month" className="rounded-full p-2 hover:bg-surface-2" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft size={18} />
          </button>
          <span className="w-36 text-center text-sm font-semibold">{format(month, "MMMM yyyy")}</span>
          <button aria-label="Next month" className="rounded-full p-2 hover:bg-surface-2" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight size={18} />
          </button>
        </div>
      </header>

      <Card className="animate-rise">
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-ink-dim">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-1">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => {
            const total = totalsByDay.get(iso(day)) ?? 0;
            const inMonth = isSameMonth(day, month);
            const isSel = isSameDay(day, selected);
            return (
              <button
                key={day.toISOString()}
                onClick={() => setSelected(day)}
                className={cn(
                  "flex aspect-square flex-col items-center justify-center rounded-xl text-sm transition-colors",
                  !inMonth && "opacity-30",
                  isSel ? "bg-accent text-black font-semibold" : "hover:bg-surface-2",
                  isSameDay(day, new Date()) && !isSel && "ring-1 ring-accent"
                )}
              >
                <span>{format(day, "d")}</span>
                {total > 0 && (
                  <span className={cn("tnum text-[10px]", isSel ? "text-black/70" : "text-ink-dim")}>
                    {usdShort(total)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="mt-4 animate-rise">
        <CardLabel>{format(selected, "EEEE, MMMM d")}</CardLabel>
        <TransactionList
          transactions={selectedTxs}
          onDelete={wallet.deleteTransaction}
          onEdit={(t) => setEditing(t)}
        />
      </Card>

      <TransactionForm
        open={editing !== null}
        onClose={() => setEditing(null)}
        initial={editing}
        onSubmit={async (patch) => { if (editing) await wallet.updateTransaction(editing.id, patch); }}
      />
    </AppShell>
  );
}
