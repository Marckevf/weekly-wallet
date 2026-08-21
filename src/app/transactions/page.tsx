"use client";
// Full history with search, category filter, and CSV export.

import { useMemo, useState } from "react";
import { Download, Plus, Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { TransactionForm } from "@/components/TransactionForm";
import { TransactionList } from "@/components/TransactionList";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useWallet } from "@/hooks/useWallet";
import { downloadCsv, transactionsToCsv } from "@/lib/csv";
import { CATEGORIES, type Transaction } from "@/lib/types";
import { usd } from "@/lib/utils";

export default function TransactionsPage() {
  const wallet = useWallet();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return wallet.transactions.filter((t) => {
      if (category !== "All" && t.category !== category) return false;
      if (!q) return true;
      return (
        t.merchant.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [wallet.transactions, query, category]);

  const total = filtered.reduce((s, t) => s + Number(t.amount), 0);

  if (wallet.loading) return <AppShell><Loading /></AppShell>;

  return (
    <AppShell>
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Transactions</h1>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            onClick={() => downloadCsv("weekly-wallet.csv", transactionsToCsv(filtered))}
            disabled={filtered.length === 0}
          >
            <Download size={16} /> CSV
          </Button>
          <Button onClick={() => setFormOpen(true)}><Plus size={16} /> Add</Button>
        </div>
      </header>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-dim" />
          <Input
            className="pl-9"
            placeholder="Search merchant, notes, category"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select
          className="sm:w-44"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option>All</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
      </div>

      <Card className="animate-rise">
        <div className="mb-1 flex items-center justify-between text-xs text-ink-dim">
          <span>{filtered.length} purchase{filtered.length === 1 ? "" : "s"}</span>
          <span className="tnum">Total {usd(total)}</span>
        </div>
        <TransactionList
          transactions={filtered}
          onDelete={wallet.deleteTransaction}
          onEdit={(t) => setEditing(t)}
        />
      </Card>

      <TransactionForm open={formOpen} onClose={() => setFormOpen(false)} onSubmit={wallet.addTransaction} />
      <TransactionForm
        open={editing !== null}
        onClose={() => setEditing(null)}
        initial={editing}
        onSubmit={async (patch) => { if (editing) await wallet.updateTransaction(editing.id, patch); }}
      />
    </AppShell>
  );
}
