-- Weekly Wallet — history patch
-- Adds two RPCs that let the app safely edit closed weeks without desyncing
-- goal balances. Run this in Supabase SQL Editor after the initial schema.

-- Recomputes a closed week's spent/leftover from its transactions and
-- adjusts the linked goal_contribution + goal balance by the exact delta.
-- Safe to call after: adding, editing, or deleting a transaction dated
-- inside a closed week; changing a closed week's budget.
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
  where user_id = auth.uid() and semester_id = w.semester_id
    and occurred_on between w.start_date and w.end_date;

  v_new_leftover := greatest(w.budget - v_new_spent, 0);

  -- Find the rollover contribution for this week, if any.
  select * into v_contrib
  from goal_contributions
  where user_id = auth.uid() and week_id = w.id and source = 'weekly_leftover'
  limit 1;

  if found then
    v_delta := v_new_leftover - v_contrib.amount;
    if v_new_leftover = 0 then
      -- Zero-out: delete the contribution row entirely.
      update goals set current_amount = current_amount - v_contrib.amount
        where id = v_contrib.goal_id;
      delete from goal_contributions where id = v_contrib.id;
    else
      update goal_contributions set amount = v_new_leftover where id = v_contrib.id;
      update goals set current_amount = current_amount + v_delta
        where id = v_contrib.goal_id;
    end if;
  elsif v_new_leftover > 0 then
    -- No contribution existed (week closed with $0 leftover, now has some).
    -- Send it to the semester's current default goal.
    declare v_goal uuid;
    begin
      select default_goal_id into v_goal from semesters where id = w.semester_id;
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

-- Convenience wrapper: reconcile every closed week that contains p_date.
-- Called by the app whenever a transaction is added/edited/deleted so the
-- caller doesn't have to know which week owns the date.
create or replace function reconcile_week_for_date(p_semester uuid, p_date date)
returns void language plpgsql security definer set search_path = public as $$
declare v_week uuid;
begin
  select id into v_week from weeks
    where semester_id = p_semester
      and user_id = auth.uid()
      and status = 'closed'
      and p_date between start_date and end_date;
  if v_week is not null then perform reconcile_closed_week(v_week); end if;
end $$;
