-- ============================================================
-- Weekly Wallet — Supabase schema
-- Run this in the Supabase SQL editor on a fresh project.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- enums ----------
create type category as enum (
  'Food','Coffee','Entertainment','Shopping','Gas','Subscriptions','Travel','Miscellaneous'
);

-- ---------- profiles ----------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

-- Auto-create a profile row on signup
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)));
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users for each row execute function handle_new_user();

-- ---------- semesters ----------
create table semesters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null default 'Semester',
  total_budget numeric(10,2) not null check (total_budget > 0),
  start_date date not null,
  length_weeks int not null check (length_weeks between 1 and 52),
  default_goal_id uuid,            -- where weekly leftovers go
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- goals ----------
create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  emoji text not null default '🎯',
  target_amount numeric(10,2) not null check (target_amount > 0),
  current_amount numeric(10,2) not null default 0,
  created_at timestamptz not null default now()
);

alter table semesters
  add constraint semesters_default_goal_fk
  foreign key (default_goal_id) references goals(id) on delete set null;

-- ---------- weeks ----------
-- One row per budget week. Created lazily; closed by close_due_weeks().
create table weeks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  semester_id uuid not null references semesters(id) on delete cascade,
  week_index int not null,                     -- 0-based position in semester
  start_date date not null,                    -- Monday
  end_date date not null,                      -- Sunday
  budget numeric(10,2) not null,               -- allows custom weekly budgets
  spent numeric(10,2) not null default 0,      -- snapshot at close
  leftover numeric(10,2),                      -- set at close
  status text not null default 'open' check (status in ('open','closed')),
  closed_at timestamptz,
  unique (semester_id, week_index)
);

-- ---------- transactions ----------
create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  semester_id uuid not null references semesters(id) on delete cascade,
  week_id uuid references weeks(id) on delete set null,
  amount numeric(10,2) not null check (amount > 0),
  category category not null default 'Miscellaneous',
  merchant text not null default '',
  notes text not null default '',
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index transactions_user_date_idx on transactions (user_id, occurred_on desc);

-- ---------- goal contributions (goal growth over time) ----------
create table goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  goal_id uuid not null references goals(id) on delete cascade,
  week_id uuid references weeks(id) on delete set null,
  amount numeric(10,2) not null,
  source text not null default 'weekly_leftover',  -- or 'manual'
  created_at timestamptz not null default now()
);

-- ---------- recurring expenses ----------
create table recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  semester_id uuid not null references semesters(id) on delete cascade,
  name text not null,
  amount numeric(10,2) not null check (amount > 0),
  category category not null default 'Subscriptions',
  day_of_week int not null default 1 check (day_of_week between 1 and 7), -- 1 = Monday
  active boolean not null default true,
  last_applied date
);

-- ============================================================
-- Row Level Security: every table is user-scoped.
-- ============================================================
alter table profiles enable row level security;
alter table semesters enable row level security;
alter table goals enable row level security;
alter table weeks enable row level security;
alter table transactions enable row level security;
alter table goal_contributions enable row level security;
alter table recurring_expenses enable row level security;

create policy "own profile" on profiles for all using (id = auth.uid());
create policy "own semesters" on semesters for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own goals" on goals for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own weeks" on weeks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own transactions" on transactions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own contributions" on goal_contributions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own recurring" on recurring_expenses for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================
-- Weekly close / rollover
-- Closes every week whose Sunday has passed, snapshots spend,
-- moves the leftover into the semester's default goal, and the
-- next week starts fresh (created lazily by ensure_current_week).
-- Called from the app on load AND schedulable via pg_cron.
-- ============================================================
create or replace function close_due_weeks(p_user uuid default auth.uid())
returns int language plpgsql security definer set search_path = public as $$
declare
  w record;
  v_spent numeric(10,2);
  v_leftover numeric(10,2);
  v_goal uuid;
  v_count int := 0;
begin
  for w in
    select wk.*, s.default_goal_id
    from weeks wk join semesters s on s.id = wk.semester_id
    where wk.user_id = p_user and wk.status = 'open' and wk.end_date < current_date
    order by wk.start_date
  loop
    select coalesce(sum(amount),0) into v_spent
    from transactions
    where user_id = p_user and semester_id = w.semester_id
      and occurred_on between w.start_date and w.end_date;

    v_leftover := greatest(w.budget - v_spent, 0);
    v_goal := w.default_goal_id;

    update weeks set spent = v_spent, leftover = v_leftover,
                     status = 'closed', closed_at = now()
    where id = w.id;

    if v_goal is not null and v_leftover > 0 then
      insert into goal_contributions (user_id, goal_id, week_id, amount, source)
      values (p_user, v_goal, w.id, v_leftover, 'weekly_leftover');
      update goals set current_amount = current_amount + v_leftover where id = v_goal;
    end if;

    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Creates (if needed) and returns the week row containing p_date.
-- Weeks run Monday → Sunday. Custom per-week budgets survive because
-- the budget is stamped on the row at creation and editable afterward.
create or replace function ensure_current_week(p_semester uuid, p_date date default current_date)
returns weeks language plpgsql security definer set search_path = public as $$
declare
  s semesters;
  v_monday date;
  v_index int;
  result weeks;
begin
  select * into s from semesters where id = p_semester and user_id = auth.uid();
  if not found then raise exception 'semester not found'; end if;

  v_monday := p_date - ((extract(isodow from p_date))::int - 1);
  v_index  := floor((v_monday - (s.start_date - ((extract(isodow from s.start_date))::int - 1))) / 7.0)::int;
  if v_index < 0 or v_index >= s.length_weeks then
    raise exception 'date outside semester';
  end if;

  insert into weeks (user_id, semester_id, week_index, start_date, end_date, budget)
  values (auth.uid(), p_semester, v_index, v_monday, v_monday + 6,
          round(s.total_budget / s.length_weeks, 2))
  on conflict (semester_id, week_index) do nothing;

  select * into result from weeks where semester_id = p_semester and week_index = v_index;
  return result;
end $$;

-- Applies any active recurring expenses due since last_applied.
create or replace function apply_recurring(p_user uuid default auth.uid())
returns int language plpgsql security definer set search_path = public as $$
declare
  r record; d date; v_count int := 0;
begin
  for r in select * from recurring_expenses where user_id = p_user and active loop
    d := coalesce(r.last_applied + 1, current_date - 6);
    while d <= current_date loop
      if extract(isodow from d)::int = r.day_of_week then
        insert into transactions (user_id, semester_id, amount, category, merchant, notes, occurred_on)
        values (p_user, r.semester_id, r.amount, r.category, r.name, 'Recurring', d);
        v_count := v_count + 1;
      end if;
      d := d + 1;
    end loop;
    update recurring_expenses set last_applied = current_date where id = r.id;
  end loop;
  return v_count;
end $$;

-- Optional: run the close automatically every Sunday night with pg_cron
-- (Database → Extensions → enable pg_cron, then):
--
--   select cron.schedule('weekly-wallet-close', '5 0 * * 1', $$
--     select close_due_weeks(u.id) from (select distinct user_id as id from weeks) u;
--   $$);
--
-- The app also calls close_due_weeks() on load, so the rollover happens
-- even without cron — cron just makes it punctual.
