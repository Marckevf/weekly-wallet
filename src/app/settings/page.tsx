"use client";
// Period settings (name, type, budget, length), custom weekly budgets, recurring expenses,
// and the quick-add token for the iOS Shortcut.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/Loading";
import { Button } from "@/components/ui/button";
import { Card, CardLabel } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useWallet } from "@/hooks/useWallet";
import { usd } from "@/lib/utils";
import { capitalize, iso, periodEndDate, periodNoun } from "@/lib/budget";
import {
  CATEGORIES, PERIOD_TYPES, PERIOD_TYPE_LABELS, type Category, type PeriodType,
} from "@/lib/types";

const DOW = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function SettingsPage() {
  const wallet = useWallet();
  const router = useRouter();
  const { period } = wallet;

  const [periodName, setPeriodName] = useState<string | null>(null);
  const [periodType, setPeriodType] = useState<PeriodType | null>(null);
  const [budget, setBudget] = useState<string | null>(null);
  const [weeks, setWeeks] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [recName, setRecName] = useState("");
  const [recAmount, setRecAmount] = useState("");
  const [recCat, setRecCat] = useState<Category>("Subscriptions");
  const [recDay, setRecDay] = useState("1");

  // Quick-add token. `tokenCreated` is undefined while loading, null when none.
  // `newToken` holds a freshly generated token — shown once, never refetched.
  const [tokenCreated, setTokenCreated] = useState<string | null | undefined>(undefined);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState<"token" | "url" | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const { getQuickAddToken } = wallet;

  useEffect(() => {
    setOrigin(window.location.origin);
    getQuickAddToken().then((t) => setTokenCreated(t?.created_at ?? null));
  }, [getQuickAddToken]);

  if (wallet.loading) return <AppShell><Loading /></AppShell>;
  if (!period) return <AppShell><p className="text-sm text-ink-dim">Set up a budget period on the dashboard first.</p></AppShell>;

  const noun = periodNoun(period.period_type);

  const savePeriod = async () => {
    const newWeeks = weeks !== null ? parseInt(weeks) : period.length_weeks;
    // Shortening a period so today falls past its end effectively ends it.
    if (
      newWeeks < period.length_weeks &&
      periodEndDate({ ...period, length_weeks: newWeeks }) < iso(new Date()) &&
      !confirm(
        `${newWeeks} week${newWeeks === 1 ? "" : "s"} would end ${period.name} before today. ` +
        `To start a break or a new term, use Start new period on the dashboard instead. Save anyway?`
      )
    ) return;
    await wallet.updatePeriod({
      name: periodName?.trim() || period.name,
      period_type: periodType ?? period.period_type,
      total_budget: budget !== null ? parseFloat(budget) : period.total_budget,
      length_weeks: weeks !== null ? parseInt(weeks) : period.length_weeks,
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

  const generateToken = async () => {
    if (tokenCreated && !confirm("Generate a new token? Your Shortcut will stop working until you paste the new one in.")) return;
    setTokenError(null);
    try {
      const token = await wallet.rotateQuickAddToken();
      setNewToken(token);
      setTokenCreated(new Date().toISOString());
    } catch {
      setTokenError("Couldn't generate a token. Has quick-add-patch.sql been run in Supabase?");
    }
  };

  const revokeToken = async () => {
    if (!confirm("Revoke this token? Your Shortcut will stop working.")) return;
    await wallet.revokeQuickAddToken();
    setNewToken(null);
    setTokenCreated(null);
  };

  const copy = async (text: string, which: "token" | "url") => {
    await navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <AppShell>
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Settings</h1>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="animate-rise">
          <CardLabel>{capitalize(noun)}</CardLabel>
          <p className="mt-1 text-xs text-ink-dim">
            Edits change this {noun}, purchases and all. Starting a break or a new term?
            Use <span className="font-medium text-ink">Start new period</span> on the dashboard.
          </p>
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-[1fr_130px] gap-3">
              <label className="block text-xs text-ink-dim">
                Name
                <Input
                  className="mt-1"
                  value={periodName ?? period.name}
                  onChange={(e) => setPeriodName(e.target.value)}
                />
              </label>
              <label className="block text-xs text-ink-dim">
                Type
                <Select
                  className="mt-1"
                  value={periodType ?? period.period_type}
                  onChange={(e) => setPeriodType(e.target.value as PeriodType)}
                >
                  {PERIOD_TYPES.map((t) => <option key={t} value={t}>{PERIOD_TYPE_LABELS[t]}</option>)}
                </Select>
              </label>
            </div>
            <label className="block text-xs text-ink-dim">
              Total budget
              <Input
                className="mt-1" type="number" min="1" step="0.01"
                value={budget ?? String(period.total_budget)}
                onChange={(e) => setBudget(e.target.value)}
              />
            </label>
            <label className="block text-xs text-ink-dim">
              Length in weeks
              <Input
                className="mt-1" type="number" min="1" max="52"
                value={weeks ?? String(period.length_weeks)}
                onChange={(e) => setWeeks(e.target.value)}
              />
            </label>
            <p className="text-xs text-ink-dim">
              New weekly budget:{" "}
              <span className="tnum font-semibold text-ink">
                {usd(
                  (budget !== null ? parseFloat(budget) || 0 : period.total_budget) /
                  (weeks !== null ? parseInt(weeks) || 1 : period.length_weeks)
                )}
              </span>{" "}
              — applies to weeks that haven't started yet.
            </p>
            <Button onClick={savePeriod}>{saved ? "Saved" : "Save changes"}</Button>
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
                {period.rollover_overspend
                  ? "On — a $30 overspend means next week starts at $70."
                  : "Off — every week starts at the full weekly budget."}
              </p>
            </div>
            <button
              role="switch"
              aria-checked={period.rollover_overspend}
              onClick={() => wallet.updatePeriod({ rollover_overspend: !period.rollover_overspend })}
              className={`relative h-7 w-12 rounded-full transition-colors ${
                period.rollover_overspend ? "bg-accent" : "bg-line"
              }`}
            >
              <span
                className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-transform ${
                  period.rollover_overspend ? "translate-x-5" : "translate-x-0.5"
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
          <CardLabel>iOS Shortcut quick add</CardLabel>
          <p className="mt-1 text-xs text-ink-dim">
            Your Shortcut sends a purchase to this URL with your token, then opens the app —
            the form pops up pre-filled. POST <span className="font-mono">user_token</span>,{" "}
            <span className="font-mono">amount</span>, and optionally{" "}
            <span className="font-mono">category</span>, <span className="font-mono">merchant</span>,{" "}
            <span className="font-mono">notes</span>, <span className="font-mono">date</span>.
          </p>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-surface-2 p-3">
            <code className="min-w-0 flex-1 truncate text-xs">{origin}/api/quick-add</code>
            <Button variant="ghost" className="px-3 py-1 text-xs" onClick={() => copy(`${origin}/api/quick-add`, "url")}>
              {copied === "url" ? <Check size={14} /> : <Copy size={14} />}
            </Button>
          </div>
          {newToken && (
            <div className="mt-3 rounded-xl bg-accent/10 p-3">
              <p className="text-xs text-ink-dim">
                Copy this into your Shortcut now — it won&apos;t be shown again.
              </p>
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all text-xs">{newToken}</code>
                <Button variant="ghost" className="px-3 py-1 text-xs" onClick={() => copy(newToken, "token")}>
                  {copied === "token" ? <Check size={14} /> : <Copy size={14} />}
                </Button>
              </div>
            </div>
          )}
          <p className="mt-3 text-xs text-ink-dim">
            {tokenCreated === undefined
              ? "Checking for a token…"
              : tokenCreated
                ? `Token active since ${new Date(tokenCreated).toLocaleDateString()}.`
                : "No token yet."}
          </p>
          {tokenError && <p className="mt-2 text-xs text-danger">{tokenError}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={generateToken} disabled={tokenCreated === undefined}>
              {tokenCreated ? "Regenerate token" : "Generate token"}
            </Button>
            {tokenCreated && (
              <Button variant="danger" onClick={revokeToken}>Revoke</Button>
            )}
          </div>
        </Card>

        <Card className="animate-rise lg:col-span-2">
          <CardLabel>Danger zone</CardLabel>
          <p className="mt-1 text-xs text-ink-dim">
            Delete wipes this {noun} and every transaction, week, and recurring expense inside it.
            To finish it and keep the history, use Start new period on the dashboard.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="danger"
              onClick={async () => {
                if (confirm(`Permanently delete ${period.name} and all its data? This cannot be undone.`)) {
                  await wallet.deletePeriod();
                  router.push("/");
                }
              }}
            >
              Delete {noun}
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
