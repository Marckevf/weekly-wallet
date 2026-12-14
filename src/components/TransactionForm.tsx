"use client";
// Handles both creating a new purchase and editing an existing one.
// When `initial` is supplied, the dialog title and submit label switch.

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { iso } from "@/lib/budget";
import { CATEGORIES, type Category, type Transaction } from "@/lib/types";

export interface TransactionFormValues {
  amount: number;
  category: Category;
  merchant: string;
  notes: string;
  occurred_on: string;
}

export function TransactionForm({
  open, onClose, onSubmit, initial, title, submitLabel,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (t: TransactionFormValues) => Promise<void>;
  initial?: Transaction | null;
  // Override the edit-mode wording when `initial` is a prefill, not an edit.
  title?: string;
  submitLabel?: string;
}) {
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<Category>("Food");
  const [merchant, setMerchant] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(iso(new Date()));
  const [saving, setSaving] = useState(false);

  // Sync form state to the transaction being edited whenever the dialog opens.
  useEffect(() => {
    if (!open) return;
    if (initial) {
      setAmount(String(initial.amount));
      setCategory(initial.category);
      setMerchant(initial.merchant);
      setNotes(initial.notes);
      setDate(initial.occurred_on);
    } else {
      setAmount(""); setCategory("Food"); setMerchant(""); setNotes("");
      setDate(iso(new Date()));
    }
  }, [open, initial]);

  const submit = async () => {
    const value = parseFloat(amount);
    if (!value || value <= 0) return;
    setSaving(true);
    await onSubmit({ amount: value, category, merchant, notes, occurred_on: date });
    setSaving(false);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} title={title ?? (initial ? "Edit purchase" : "Add purchase")}>
      <div className="space-y-3">
        <Input
          type="number" inputMode="decimal" min="0" step="0.01"
          placeholder="Amount" value={amount} autoFocus
          onChange={(e) => setAmount(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <Select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <Input placeholder="Merchant" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
        <Input placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button className="w-full" onClick={submit} disabled={saving || !amount}>
          {saving ? "Saving…" : submitLabel ?? (initial ? "Save changes" : "Add purchase")}
        </Button>
      </div>
    </Dialog>
  );
}
