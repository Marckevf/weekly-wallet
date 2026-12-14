# Weekly Wallet

**Live:** https://weekly-wallet-ecru.vercel.app

Weekly Wallet is a discretionary budget tracker built around budget periods: a school semester, a short winter or spring break, a summer, or any custom length. You set a budget for the period, it carves out an automatic weekly allowance, and every Sunday night whatever you didn't spend rolls into a savings goal such as a trip, investing, or an emergency fund. It's a full-stack Next.js app backed by Supabase, with per-user data protected by row-level security.

## Screenshots

All screenshots use mock data.

![Dashboard: weekly budget dial, spend, savings and recent transactions](docs/dashboard.svg)

![Goals: savings goals funded by weekly leftovers](docs/goals.svg)

![Statistics: weekly spend against budget, plus category breakdown](docs/stats.svg)

## Stack

- Next.js 14 (App Router), React 18, TypeScript
- Tailwind CSS with shadcn-style components, Recharts
- Supabase: Postgres, Auth, row-level security, SQL functions
- Deployed on Vercel

## How it works

The period's budget is split evenly across its weeks (for example $1,500 over 16 weeks is $93.75 a week). Weeks run Monday to Sunday.

**Periods.** Starting a period offers presets (Semester 16 weeks, Short break 4 weeks, Summer 12 weeks, or Custom) that pre-fill the form; every field stays editable. Ending one shows what it came to (total spent, total saved to goals) and goes straight to picking the next.

**Weekly rollover.** On every load the app calls the Postgres function `close_due_weeks()`. The first visit after a Sunday closes the finished week. It snapshots the spend, computes `leftover = max(budget - spent, 0)`, records a goal contribution and bumps the goal balance. This all happens inside one database function, so it can't half-apply. For a rollover at midnight regardless of visits, enable `pg_cron` and use the schedule snippet at the bottom of `supabase/schema.sql`.

**Discipline mode (optional).** When on, overspending a week shrinks the next week's budget by the same amount, down to a floor of $0. It does nothing in the last week of a period, and underspending still goes to your goal. It needs `supabase/rollover-patch.sql`.

**Editing the past.** Changing or deleting a transaction in a closed week reconciles that week's leftover and the goal balance.

Other lazy server-side jobs: `ensure_current_week()` creates the current week's row, and `apply_recurring()` posts due recurring expenses.

## Local setup

1. Create a project at [supabase.com](https://supabase.com), then run the files listed under step 3 of [Deploy your own](#deploy-your-own) in the SQL editor, in order.
2. Copy the env template and fill in your project's URL and anon key (Project Settings, API):

   ```bash
   cp .env.example .env.local
   ```

3. Install and run:

   ```bash
   npm install
   npm run dev
   ```

   Open http://localhost:3000, create an account, and the onboarding walks you through your first budget period.

## Deploy your own

You can run your own copy entirely on free tiers.

1. **Fork** this repo.
2. **Create a free Supabase project** at [supabase.com](https://supabase.com).
3. In the Supabase SQL editor, run these files from `supabase/` in order:
   1. `schema.sql`
   2. `history-patch.sql`
   3. `rollover-patch.sql`
   4. `quick-add-patch.sql`
   5. `period-patch.sql` (always last: it renames `semesters` to `periods`)
4. **Create a free Vercel project** at [vercel.com](https://vercel.com) and import your fork.
5. In the Vercel project settings, add these environment variables (values are under Supabase, Project Settings, API):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. Deploy. In Supabase, under Authentication, URL Configuration, set the site URL to your Vercel domain.

Supabase and Vercel both have free tiers that cover a personal app like this, so hosting costs nothing.

## Project layout

```
src/app/          routes (thin pages: layout + composition)
src/hooks/        useWallet (data + mutations), useStats (derivations)
src/lib/          budget math, CSV export, types, Supabase clients
src/components/   UI primitives, charts, shared components
supabase/         schema.sql: tables, RLS, rollover and recurring functions
```

## License

[MIT](LICENSE)
