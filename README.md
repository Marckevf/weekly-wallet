# Weekly Wallet

A weekly discretionary budget tracker for semesters. Set a semester budget,
spend against an automatic weekly slice, and every Sunday night whatever's
left rolls into a savings goal — a Europe trip, investing, an emergency fund.

## Stack

Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS ·
shadcn-style components · Supabase (Postgres + Auth + RLS) · Recharts

## Setup

1. **Create a Supabase project** at supabase.com, then open the SQL editor
   and run `supabase/schema.sql` in full. It creates the tables, row-level
   security policies, and the three server-side functions the app calls:
   - `close_due_weeks()` — closes finished weeks and moves leftovers into
     the default goal
   - `ensure_current_week()` — lazily creates the week row for today
   - `apply_recurring()` — posts due recurring expenses

2. **Configure env vars**

   ```bash
   cp .env.example .env.local
   ```

   Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   from Project Settings → API.

3. **Install and run**

   ```bash
   npm install
   npm run dev
   ```

   Open http://localhost:3000, create an account, and the onboarding card
   walks you through setting up your first semester ($1,500 / 16 weeks →
   $93.75 a week).

## How the weekly reset works

Weeks run Monday → Sunday. The app calls `close_due_weeks()` on every load,
so the first visit after a Sunday closes the finished week: it snapshots the
spend, computes `leftover = max(budget − spent, 0)`, writes a
`goal_contributions` row, and bumps the goal's balance — all inside one
Postgres function so it can't half-apply. If you want it to happen at
midnight regardless of visits, enable the `pg_cron` extension and run the
schedule snippet at the bottom of `schema.sql`.

## Architecture

```
src/
  app/            one folder per route; pages are thin — layout + composition
  hooks/
    useWallet.ts  the single data hook: loads state, runs lazy jobs, exposes
                  typed mutations (pages never import supabase directly)
    useStats.ts   pure derivations for the Statistics page
  lib/
    budget.ts     all budget math (weekly slices, burn rate, goal ETAs)
    csv.ts        CSV export
    types.ts      shared types + category palette
    supabase/     browser + server clients (@supabase/ssr)
  components/
    ui/           small shadcn-style primitives (Card, Button, Dialog…)
    charts/       Recharts wrappers that accept derived data only
  middleware.ts   session refresh + auth redirect
supabase/
  schema.sql      tables, RLS, and the rollover/recurring functions
```

Design tokens live as CSS variables in `globals.css` (graphite dark by
default, light mode via the sidebar toggle), so the whole palette is
swappable in one place. Money is always set in tabular numerals.

## Notes

- The "notifications" feature is an in-app banner at 80% of the weekly
  budget and when over. Push notifications would need a service worker +
  Supabase Edge Function; the schema already has everything they'd read.
- Deleting a transaction from a *closed* week doesn't retroactively change
  that week's archived leftover — by design, the archive is a snapshot.
