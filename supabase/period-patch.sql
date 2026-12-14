-- Weekly Wallet — period patch
-- Generalizes "semester" into a budget "period" (semester, break, summer,
-- custom). Run this in the Supabase SQL Editor AFTER every other patch
-- (history, rollover, quick-add). Safe to re-run.
--
-- What it does:
--   * renames table semesters → periods, and semester_id → period_id on
--     weeks, transactions and recurring_expenses. Postgres renames keep every
--     row, foreign key, index and RLS policy attached — nothing is copied;
--   * adds periods.period_type (enum), defaulting existing rows to 'semester';
--   * recreates the SQL functions that referenced the old names, with
--     p_semester parameters renamed to p_period.
--
-- Everything runs in one transaction: if any step fails, nothing changes.
--
-- Heads-up: once this runs, the previous app build (which still says
-- "semesters") stops loading data, and the new build needs this to have run.
-- Run it right as the new build deploys. Don't re-run history-patch.sql or
-- rollover-patch.sql afterwards — they'd recreate functions against the old
-- table name.

begin;

-- ---------- type ----------
do $$ begin
  create type period_type as enum ('semester', 'break', 'summer', 'custom');
exception when duplicate_object then null;
end $$;

-- ---------- renames ----------
do $$ begin
  if to_regclass('public.semesters') is not null and to_regclass('public.periods') is null then
    alter table semesters rename to periods;
  end if;

  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'weeks' and column_name = 'semester_id') then
    alter table weeks rename column semester_id to period_id;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'transactions' and column_name = 'semester_id') then
    alter table transactions rename column semester_id to period_id;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'recurring_expenses' and column_name = 'semester_id') then
    alter table recurring_expenses rename column semester_id to period_id;
  end if;

  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'periods' and policyname = 'own semesters') then
    alter policy "own semesters" on periods rename to "own periods";
  end if;
end $$;

-- Constraint names (and the indexes behind pkeys/uniques) still say
-- "semester" — e.g. weeks_semester_id_fkey. Cosmetic, but keeps \d tidy.
do $$
declare c record;
begin
  for c in
    select con.conname, rel.relname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    where ns.nspname = 'public' and con.conname like '%semester%'
  loop
    execute format('alter table %I rename constraint %I to %I',
                   c.relname, c.conname, replace(c.conname, 'semester', 'period'));
  end loop;
end $$;

-- ---------- new column ----------
alter table periods add column if not exists period_type period_type not null default 'semester';
-- rollover-patch.sql adds this; repeated here so the functions below can't
-- fail on a project that skipped it.
alter table periods add column if not exists rollover_overspend boolean not null default false;

-- ---------- functions ----------
-- Old signatures used p_semester; Postgres can't rename parameters in place.
drop function if exists ensure_current_week(uuid, date);
drop function if exists reconcile_week_for_date(uuid, date);

-- Same as schema.sql, against periods.
create or replace function ensure_current_week(p_period uuid, p_date date default current_date)
returns weeks language plpgsql security definer set search_path = public as $$
declare
  s periods;
  v_monday date;
  v_index int;
  result weeks;
begin
  select * into s from periods where id = p_period and user_id = auth.uid();
  if not found then raise exception 'period not found'; end if;

  v_monday := p_date - ((extract(isodow from p_date))::int - 1);
  v_index  := floor((v_monday - (s.start_date - ((extract(isodow from s.start_date))::int - 1))) / 7.0)::int;
  if v_index < 0 or v_index >= s.length_weeks then
    raise exception 'date outside period';
  end if;

  insert into weeks (user_id, period_id, week_index, start_date, end_date, budget)
  values (auth.uid(), p_period, v_index, v_monday, v_monday + 6,
          round(s.total_budget / s.length_weeks, 2))
  on conflict (period_id, week_index) do nothing;

  select * into result from weeks where period_id = p_period and week_index = v_index;
  return result;
end $$;

-- Same as rollover-patch.sql (Discipline mode), against periods.
create or replace function close_due_weeks(p_user uuid default auth.uid())
returns int language plpgsql security definer set search_path = public as $$
declare
  w record;
  v_spent numeric(10,2);
  v_leftover numeric(10,2);
  v_over numeric(10,2);
  v_base numeric(10,2);
  v_goal uuid;
  v_count int := 0;
begin
  loop
    select wk.*, p.default_goal_id, p.rollover_overspend, p.total_budget, p.length_weeks
    into w
    from weeks wk join periods p on p.id = wk.period_id
    where wk.user_id = p_user and wk.status = 'open' and wk.end_date < current_date
    order by wk.start_date
    limit 1;
    exit when not found;

    select coalesce(sum(amount),0) into v_spent
    from transactions
    where user_id = p_user and period_id = w.period_id
      and occurred_on between w.start_date and w.end_date;

    v_leftover := greatest(w.budget - v_spent, 0);
    v_over     := greatest(v_spent - w.budget, 0);
    v_goal     := w.default_goal_id;

    update weeks set spent = v_spent, leftover = v_leftover,
                     status = 'closed', closed_at = now()
    where id = w.id;

    if v_goal is not null and v_leftover > 0 then
      insert into goal_contributions (user_id, goal_id, week_id, amount, source)
      values (p_user, v_goal, w.id, v_leftover, 'weekly_leftover');
      update goals set current_amount = current_amount + v_leftover where id = v_goal;
    end if;

    -- Discipline mode: shrink next week, unless this was the last week.
    if w.rollover_overspend and v_over > 0 and w.week_index + 1 < w.length_weeks then
      v_base := round(w.total_budget / w.length_weeks, 2);

      insert into weeks (user_id, period_id, week_index, start_date, end_date, budget)
      values (p_user, w.period_id, w.week_index + 1,
              w.start_date + 7, w.end_date + 7, greatest(v_base - v_over, 0))
      on conflict (period_id, week_index) do update
        set budget = greatest(weeks.budget - v_over, 0)
        where weeks.status = 'open';
    end if;

    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Same as schema.sql, against period_id.
create or replace function apply_recurring(p_user uuid default auth.uid())
returns int language plpgsql security definer set search_path = public as $$
declare
  r record; d date; v_count int := 0;
begin
  for r in select * from recurring_expenses where user_id = p_user and active loop
    d := coalesce(r.last_applied + 1, current_date - 6);
    while d <= current_date loop
      if extract(isodow from d)::int = r.day_of_week then
        insert into transactions (user_id, period_id, amount, category, merchant, notes, occurred_on)
        values (p_user, r.period_id, r.amount, r.category, r.name, 'Recurring', d);
        v_count := v_count + 1;
      end if;
      d := d + 1;
    end loop;
    update recurring_expenses set last_applied = current_date where id = r.id;
  end loop;
  return v_count;
end $$;

-- Same as history-patch.sql, against period_id.
create or replace function reconcile_closed_week(p_week uuid)
returns weeks language plpgsql security definer set search_path = public as $$
declare
  w weeks;
  v_new_spent numeric(10,2);
  v_new_leftover numeric(10,2);
  v_delta numeric(10,2);
  v_contrib goal_contributions;
begin
  select * into w from weeks where id = p_week and user_id = auth.uid();
  if not found then raise exception 'week not found'; end if;
  if w.status <> 'closed' then return w; end if;

  select coalesce(sum(amount),0) into v_new_spent
  from transactions
  where user_id = auth.uid() and period_id = w.period_id
    and occurred_on between w.start_date and w.end_date;

  v_new_leftover := greatest(w.budget - v_new_spent, 0);

  select * into v_contrib
  from goal_contributions
  where user_id = auth.uid() and week_id = w.id and source = 'weekly_leftover'
  limit 1;

  if found then
    v_delta := v_new_leftover - v_contrib.amount;
    if v_new_leftover = 0 then
      update goals set current_amount = current_amount - v_contrib.amount
        where id = v_contrib.goal_id;
      delete from goal_contributions where id = v_contrib.id;
    else
      update goal_contributions set amount = v_new_leftover where id = v_contrib.id;
      update goals set current_amount = current_amount + v_delta
        where id = v_contrib.goal_id;
    end if;
  elsif v_new_leftover > 0 then
    declare v_goal uuid;
    begin
      select default_goal_id into v_goal from periods where id = w.period_id;
      if v_goal is not null then
        insert into goal_contributions (user_id, goal_id, week_id, amount, source)
        values (auth.uid(), v_goal, w.id, v_new_leftover, 'weekly_leftover');
        update goals set current_amount = current_amount + v_new_leftover where id = v_goal;
      end if;
    end;
  end if;

  update weeks set spent = v_new_spent, leftover = v_new_leftover where id = w.id;
  select * into w from weeks where id = p_week;
  return w;
end $$;

create or replace function reconcile_week_for_date(p_period uuid, p_date date)
returns void language plpgsql security definer set search_path = public as $$
declare v_week uuid;
begin
  select id into v_week from weeks
    where period_id = p_period
      and user_id = auth.uid()
      and status = 'closed'
      and p_date between start_date and end_date;
  if v_week is not null then perform reconcile_closed_week(v_week); end if;
end $$;

commit;

-- Optional sanity check after running — should show your active period as
-- a 'semester' with all its weeks and transactions still attached:
--
--   select p.name, p.period_type, p.is_active,
--          (select count(*) from weeks w where w.period_id = p.id) as weeks,
--          (select count(*) from transactions t where t.period_id = p.id) as transactions
--   from periods p order by p.created_at;
