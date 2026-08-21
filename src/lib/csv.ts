import type { Transaction } from "./types";

export function transactionsToCsv(txs: Transaction[]): string {
  const header = ["Date", "Merchant", "Category", "Amount", "Notes"];
  const rows = txs.map((t) => [
    t.occurred_on,
    t.merchant,
    t.category,
    Number(t.amount).toFixed(2),
    t.notes,
  ]);
  return [header, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
