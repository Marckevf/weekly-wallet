-- Weekly Wallet — rollover patch ("Discipline mode")
-- Adds the opt-in "roll overspend forward" setting. Run this in the Supabase
-- SQL Editor after schema.sql (and history-patch.sql). Safe to re-run.
--
-- With the setting ON, a week that closes over budget shrinks the NEXT week's
-- budget by the overspend amount (never below $0). Underspend is unchanged:
-- it still goes to the semester's default goal. The final week of a semester
-- has no next week, so nothing is shrunk there.

alter table semesters
  add column if not exists rollover_overspend boolean not null default false;

-- Same signature and return type as schema.sql, so the app and any pg_cron
-- job keep working. Differences from the original:
--   * weeks are processed one at a time and re-read each pass, so a budget
--     shrunk by an earlier week in the same run is honored by the next one;
--   * when the setting is on and the week was overspent, the next week's row
--     is created (if it doesn't exist yet) or updated with the reduced budget.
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
    select wk.*, s.default_goal_id, s.rollover_overspend, s.total_budget, s.length_weeks
    into w
    from weeks wk join semesters s on s.id = wk.semester_id
    where wk.user_id = p_user and wk.status = 'open' and wk.end_date < current_date
    order by wk.start_date
    limit 1;
    exit when not found;

    select coalesce(sum(amount),0) into v_spent
    from transactions
    where user_id = p_user and semester_id = w.semester_id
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

      insert into weeks (user_id, semester_id, week_index, start_date, end_date, budget)
      values (p_user, w.semester_id, w.week_index + 1,
              w.start_date + 7, w.end_date + 7, greatest(v_base - v_over, 0))
      on conflict (semester_id, week_index) do update
        set budget = greatest(weeks.budget - v_over, 0)
        where weeks.status = 'open';
    end if;

    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
