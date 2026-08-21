"use client";
import { Pencil, Trash2 } from "lucide-react";
import { CategoryBadge } from "@/components/CategoryBadge";
import { usd } from "@/lib/utils";
import type { Transaction } from "@/lib/types";
import { format, parseISO } from "date-fns";

export function TransactionList({
  transactions, onDelete, onEdit,
}: {
  transactions: Transaction[];
  onDelete?: (id: string) => void;
  onEdit?: (t: Transaction) => void;
}) {
  if (transactions.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-ink-dim">
        No purchases yet. Add one to start tracking this week.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line">
      {transactions.map((t) => (
        <li key={t.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {t.merchant || t.category}
            </p>
            <p className="mt-0.5 text-xs text-ink-dim">
              {format(parseISO(t.occurred_on), "EEE, MMM d")}
              {t.notes ? ` · ${t.notes}` : ""}
            </p>
          </div>
          <CategoryBadge category={t.category} />
          <span className="tnum w-20 text-right text-sm font-semibold">
            {usd(Number(t.amount))}
          </span>
          {onEdit && (
            <button
              onClick={() => onEdit(t)}
              aria-label={`Edit ${t.merchant || t.category}`}
              className="rounded-full p-1.5 text-ink-dim hover:bg-surface-2 hover:text-ink"
            >
              <Pencil size={15} />
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => onDelete(t.id)}
              aria-label={`Delete ${t.merchant || t.category}`}
              className="rounded-full p-1.5 text-ink-dim hover:bg-surface-2 hover:text-danger"
            >
              <Trash2 size={15} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
