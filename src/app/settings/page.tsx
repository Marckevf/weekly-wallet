"use client";
// Semester settings (budget, length), custom weekly budgets, recurring expenses.

import { useState } from "react";
import { Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { Button } from "@/components/ui/button";
import { Card, CardLabel } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useWallet } from "@/hooks/useWallet";
import { usd } from "@/lib/utils";
import { CATEGORIES, type Category } from "@/lib/types";

const DOW = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function SettingsPage() {
  const wallet = useWallet();
  const { semester } = wallet;

  const [budget, setBudget] = useState<string | null>(null);
  const [weeks, setWeeks] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [recName, setRecName] = useState("");
  const [recAmount, setRecAmount] = useState("");
  const [recCat, setRecCat] = useState<Category>("Subscriptions");
  const [recDay, setRecDay] = useState("1");

  if (wallet.loading) return <AppShell><Loading /></AppShell>;
  if (!semester) return <AppShell><p className="text-sm text-ink-dim">Set up a semester on the dashboard first.</p></AppShell>;

  const saveSemester = async () => {
    await wallet.updateSemester({
      total_budget: budget !== null ? parseFloat(budget) : semester.total_budget,
      length_weeks: weeks !== null ? parseInt(weeks) : semester.length_weeks,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const addRec = async () => {
    const amt = parseFloat(recAmount);
    if (!recName || !amt || amt <= 0) return;
    await wallet.addRecurring({
      name: recName, amount: amt, category: recCat, day_of_week: parseInt(recDay),
    });
    setRecName(""); setRecAmount("");
  };

  return (
    <AppShell>
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Settings</h1>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="animate-rise">
          <CardLabel>Semester</CardLabel>
          <div className="mt-3 space-y-3">
            <label className="block text-xs text-ink-dim">
              Total budget
              <Input
                className="mt-1" type="number" min="1" step="0.01"
                value={budget ?? String(semester.total_budget)}
                onChange={(e) => setBudget(e.target.value)}
              />
            </label>
            <label className="block text-xs text-ink-dim">
              Length in weeks
              <Input
                className="mt-1" type="number" min="1" max="52"
                value={weeks ?? String(semester.length_weeks)}
                onChange={(e) => setWeeks(e.target.value)}
              />
            </label>
            <p className="text-xs text-ink-dim">
              New weekly budget:{" "}
              <span className="tnum font-semibold text-ink">
                {usd(
                  (budget !== null ? parseFloat(budget) || 0 : semester.total_budget) /
                  (weeks !== null ? parseInt(weeks) || 1 : semester.length_weeks)
                )}
              </span>{" "}
              — applies to weeks that haven't started yet.
            </p>
            <Button onClick={saveSemester}>{saved ? "Saved" : "Save changes"}</Button>
          </div>
        </Card>

        <Card className="animate-rise">
          <CardLabel>Discipline mode</CardLabel>
          <p className="mt-1 text-xs text-ink-dim">
            When on, any week you overspend shrinks next week's budget by the same
            amount. Underspending still goes to your goal.
          </p>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-surface-2 p-3">
            <div>
              <p className="text-sm font-medium">Roll overspend forward</p>
              <p className="text-xs text-ink-dim">
                {semester.rollover_overspend
                  ? "On — a $30 overspend means next week starts at $70."
                  : "Off — every week starts at the full weekly budget."}
              </p>
            </div>
            <button
              role="switch"
              aria-checked={semester.rollover_overspend}
              onClick={() => wallet.updateSemester({ rollover_overspend: !semester.rollover_overspend })}
              className={`relative h-7 w-12 rounded-full transition-colors ${
                semester.rollover_overspend ? "bg-accent" : "bg-line"
              }`}
            >
              <span
                className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-transform ${
                  semester.rollover_overspend ? "translate-x-5" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>
        </Card>

        <Card className="animate-rise">
          <CardLabel>Custom weekly budgets</CardLabel>
          <p className="mt-1 text-xs text-ink-dim">
            Override any open week — spring break, finals, whatever the week calls for.
          </p>
          <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {wallet.weeks.filter((w) => w.status === "open").map((w) => (
              <li key={w.id} className="flex items-center gap-3 text-sm">
                <span className="w-16 shrink-0 text-ink-dim">Week {w.week_index + 1}</span>
                <Input
                  type="number" min="0" step="0.01" defaultValue={String(w.budget)}
                  onBlur={(e) => {
                    const v = parseFloat(e.target.value);
                    if (v >= 0 && v !== Number(w.budget)) wallet.updateWeekBudget(w.id, v);
                  }}
                />
              </li>
            ))}
            {wallet.weeks.filter((w) => w.status === "open").length === 0 && (
              <p className="py-4 text-center text-xs text-ink-dim">No open weeks yet.</p>
            )}
          </ul>
        </Card>

        <Card className="animate-rise lg:col-span-2">
          <CardLabel>Recurring expenses</CardLabel>
          <p className="mt-1 text-xs text-ink-dim">
            Added automatically on their day each week — subscriptions, weekly gas fill-ups.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_120px_150px_150px_auto]">
            <Input placeholder="Name (e.g. Spotify)" value={recName} onChange={(e) => setRecName(e.target.value)} />
            <Input type="number" min="0.01" step="0.01" placeholder="Amount" value={recAmount} onChange={(e) => setRecAmount(e.target.value)} />
            <Select value={recCat} onChange={(e) => setRecCat(e.target.value as Category)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
            <Select value={recDay} onChange={(e) => setRecDay(e.target.value)}>
              {DOW.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
            </Select>
            <Button onClick={addRec} disabled={!recName || !recAmount}><Plus size={16} /></Button>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {wallet.recurring.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className={r.active ? "" : "text-ink-dim line-through"}>
                  {r.name} · {usd(Number(r.amount))} · {DOW[r.day_of_week - 1]}s
                </span>
                <div className="flex gap-1">
                  <Button variant="ghost" className="px-3 py-1 text-xs" onClick={() => wallet.toggleRecurring(r.id, !r.active)}>
                    {r.active ? "Pause" : "Resume"}
                  </Button>
                  <Button variant="danger" className="px-3 py-1 text-xs" onClick={() => wallet.deleteRecurring(r.id)}>
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="animate-rise lg:col-span-2">
          <CardLabel>Danger zone</CardLabel>
          <p className="mt-1 text-xs text-ink-dim">
            End the semester to keep everything as history and start a new one from the dashboard.
            Delete wipes this semester and every transaction, week, and recurring expense inside it.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="ghost"
              onClick={async () => {
                if (confirm("End this semester? You can start a new one from the dashboard.")) {
                  await wallet.endSemester();
                }
              }}
            >
              End semester
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (confirm("Permanently delete this semester and all its data? This cannot be undone.")) {
                  await wallet.deleteSemester();
                }
              }}
            >
              Delete semester
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
