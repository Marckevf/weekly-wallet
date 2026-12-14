-- Weekly Wallet — period transition fix
-- Run in the Supabase SQL Editor after period-patch.sql. Safe to re-run.
--
-- 1. Only one active period per user, enforced by the database. Any user who
--    currently has several active periods keeps the newest one active.
-- 2. create_period(): ends the current period and starts the next in a single
--    transaction. The app used to send two separate requests (deactivate,
--    then insert) and ignore errors, so a failed first request or a double
--    tap could leave two periods active.
-- 3. Active recurring expenses move to the new period when one starts, and
--    apply_recurring() only posts into the active period. Before, recurring
--    charges kept landing in the ended period, where Settings no longer
--    showed them.
--
-- The query at the bottom is read-only: it lists your periods with their
-- purchase counts and date ranges, to check for a period whose purchases
-- predate its start date (i.e. an older period renamed in Settings rather
-- than a new one created).

begin;

-- ---------- 1. one active period per user ----------
update periods p set is_active = false
where p.is_active
  and exists (
    select 1 from periods newer
    where newer.user_id = p.user_id and newer.is_active
      and (newer.created_at, newer.id) > (p.created_at, p.id)
  );

create unique index if not exists periods_one_active_per_user
  on periods (user_id) where is_active;

-- ---------- 2. atomic create ----------
-- security invoker: runs as the signed-in user, so RLS still applies.
-- The advisory lock serializes two creates from the same user (double tap,
-- two devices) so the second waits and then cleanly replaces the first.
create or replace function create_period(
  p_name text,
  p_period_type period_type,
  p_total_budget numeric,
  p_start_date date,
  p_length_weeks int
) returns periods language plpgsql security invoker set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_ended uuid[];
  v_new periods;
begin
  if v_user is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext('create_period:' || v_user::text));

  with ended as (
    update periods set is_active = false
    where user_id = v_user and is_active
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_ended from ended;

  insert into periods (user_id, name, period_type, total_budget, start_date, length_weeks, is_active)
  values (v_user, p_name, p_period_type, p_total_budget, p_start_date, p_length_weeks, true)
  returning * into v_new;

  -- Subscriptions keep going between periods. Paused ones stay behind.
  update recurring_expenses set period_id = v_new.id
  where user_id = v_user and active and period_id = any (v_ended);

  return v_new;
end $$;

revoke all on function create_period(text, period_type, numeric, date, int) from public, anon;
grant execute on function create_period(text, period_type, numeric, date, int) to authenticated;

-- ---------- 3. recurring only posts into the active period ----------
-- Also never back-fills to before the period's start date, so an expense
-- carried into a new period doesn't post charges dated before it began.
create or replace function apply_recurring(p_user uuid default auth.uid())
returns int language plpgsql security definer set search_path = public as $$
declare
  r record; d date; v_count int := 0;
begin
  for r in
    select re.*, p.start_date as period_start
    from recurring_expenses re join periods p on p.id = re.period_id
    where re.user_id = p_user and re.active and p.is_active
  loop
    d := greatest(coalesce(r.last_applied + 1, current_date - 6), r.period_start);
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

commit;

-- ---------- diagnostic (read-only) ----------
-- earliest_purchase well before start_date means that period's purchases
-- came from an older period that was edited in Settings instead of a new
-- period being created.
select p.name, p.period_type, p.is_active, p.start_date,
       p.start_date + p.length_weeks * 7 - 1 as end_date,
       count(t.id) as purchases,
       min(t.occurred_on) as earliest_purchase,
       max(t.occurred_on) as latest_purchase,
       p.created_at
from periods p left join transactions t on t.period_id = p.id
group by p.id
order by p.created_at;
