"use client";
// Quick-add landing page. Opens the transaction form immediately with
// values pre-filled from URL params. Meant to be linked from an iOS Shortcut
// that fires after Apple Pay — pass the amount, tap category, done.
//
// URL params (all optional):
//   ?amount=6.50
//   &category=Coffee   (must match one of the CATEGORIES enum values)
//   &merchant=Starbucks
//   &notes=morning
//   &date=2026-09-18   (defaults to today)
//
// The same params are also read from the hash (#amount=6.50&...), which
// override the query string — iOS drops the query on the webapp:// scheme.

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { TransactionForm } from "@/components/TransactionForm";
import { useWallet } from "@/hooks/useWallet";
import { iso } from "@/lib/budget";
import { CATEGORIES, type Category, type Transaction } from "@/lib/types";

// useSearchParams() needs a Suspense boundary or `next build` fails prerendering.
export default function QuickAddPage() {
  return (
    <Suspense fallback={<AppShell><Loading /></AppShell>}>
      <QuickAddInner />
    </Suspense>
  );
}

function QuickAddInner() {
  const router = useRouter();
  const params = useSearchParams();
  const wallet = useWallet();
  const [open, setOpen] = useState(true);
  const [prefill, setPrefill] = useState<Transaction | null>(null);

  useEffect(() => {
    if (!wallet.semester) return;
    const amount = parseFloat(params.get("amount") ?? "");
    const categoryRaw = params.get("category") ?? "";
    const category: Category = (CATEGORIES as readonly string[]).includes(categoryRaw)
      ? (categoryRaw as Category)
      : "Miscellaneous";
    setPrefill({
      id: "",
      semester_id: wallet.semester.id,
      amount: isNaN(amount) ? 0 : amount,
      category,
      merchant: params.get("merchant") ?? "",
      notes: params.get("notes") ?? "",
      occurred_on: params.get("date") ?? iso(new Date()),
      created_at: "",
    });
  }, [wallet.semester, params]);

  // iOS strips query params from the webapp:// scheme but keeps the hash, so
  // the Shortcut sends #amount=6.50 instead. Hash values override the query.
  useEffect(() => {
    if (!wallet.semester) return;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    setPrefill((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      const amount = parseFloat(hash.get("amount") ?? "");
      if (!isNaN(amount)) next.amount = amount;
      const categoryRaw = hash.get("category");
      if (categoryRaw && (CATEGORIES as readonly string[]).includes(categoryRaw)) {
        next.category = categoryRaw as Category;
      }
      const merchant = hash.get("merchant");
      if (merchant) next.merchant = merchant;
      const notes = hash.get("notes");
      if (notes) next.notes = notes;
      const date = hash.get("date");
      if (date) next.occurred_on = date;
      return next;
    });
  }, [wallet.semester, params]);

  if (wallet.loading) return <AppShell><Loading /></AppShell>;
  if (!wallet.semester) {
    return (
      <AppShell>
        <p className="text-sm text-ink-dim">Set up a semester on the dashboard first.</p>
      </AppShell>
    );
  }

  const done = () => {
    setOpen(false);
    // Bounce back to the dashboard so the user sees the updated week total.
    router.replace("/");
  };

  return (
    <AppShell>
      <div className="py-16 text-center text-sm text-ink-dim">
        Logging your purchase…
      </div>
      <TransactionForm
        open={open}
        onClose={done}
        initial={prefill}
        onSubmit={async (v) => { await wallet.addTransaction(v); }}
      />
    </AppShell>
  );
}
