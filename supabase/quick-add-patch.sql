-- Weekly Wallet — quick-add patch
-- Lets an iOS Shortcut log a purchase without opening a URL with params:
-- the Shortcut POSTs to /api/quick-add with a per-user token, the row lands
-- in pending_quick_adds, and the app opens a pre-filled form on next launch.
-- Run this in the Supabase SQL Editor after the other patches. Safe to re-run.
--
-- Tokens are never stored in plain text — only their SHA-256 hash. The API
-- route talks to Supabase with the anon key and calls submit_quick_add(),
-- which is security definer, so no service-role key is needed in Vercel.

create extension if not exists pgcrypto;

-- ---------- tables ----------
-- One token per user. Regenerating replaces it; revoking deletes the row.
create table if not exists quick_add_tokens (
  user_id uuid primary key references profiles(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists pending_quick_adds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  amount numeric(10,2) not null check (amount > 0),
  category category,                     -- null → app falls back to Miscellaneous
  merchant text not null default '',
  notes text not null default '',
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists pending_quick_adds_user_idx
  on pending_quick_adds (user_id, created_at desc);

alter table quick_add_tokens enable row level security;
alter table pending_quick_adds enable row level security;

-- Users can see whether they have a token and revoke it, but can't write a
-- hash directly — new tokens only come from rotate_quick_add_token().
drop policy if exists "own token read" on quick_add_tokens;
drop policy if exists "own token delete" on quick_add_tokens;
create policy "own token read" on quick_add_tokens for select using (user_id = auth.uid());
create policy "own token delete" on quick_add_tokens for delete using (user_id = auth.uid());

-- The app reads and deletes pending rows; inserts only come via submit_quick_add().
drop policy if exists "own pending read" on pending_quick_adds;
drop policy if exists "own pending delete" on pending_quick_adds;
create policy "own pending read" on pending_quick_adds for select using (user_id = auth.uid());
create policy "own pending delete" on pending_quick_adds for delete using (user_id = auth.uid());

-- ---------- functions ----------
-- Generates a new token for the signed-in user, replacing any old one, and
-- returns it in plain text. This is the only time the token is visible.
create or replace function rotate_quick_add_token()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_token text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  v_token := 'wwq_' || encode(gen_random_bytes(24), 'hex');
  insert into quick_add_tokens (user_id, token_hash)
  values (auth.uid(), encode(digest(v_token, 'sha256'), 'hex'))
  on conflict (user_id) do update
    set token_hash = excluded.token_hash, created_at = now();
  return v_token;
end $$;

-- Called by /api/quick-add with the anon key. Validates the token, then
-- queues the purchase. Unknown categories become null rather than failing.
-- Caps the queue at 50 rows per user so a leaked token can't flood the table.
create or replace function submit_quick_add(
  p_token text,
  p_amount numeric,
  p_category text default null,
  p_merchant text default '',
  p_notes text default '',
  p_occurred_on date default null
) returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user uuid;
  v_id uuid;
begin
  select user_id into v_user from quick_add_tokens
    where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if v_user is null then raise exception 'invalid token' using errcode = '28000'; end if;

  if (select count(*) from pending_quick_adds where user_id = v_user) >= 50 then
    raise exception 'too many pending quick adds' using errcode = '54000';
  end if;

  insert into pending_quick_adds (user_id, amount, category, merchant, notes, occurred_on)
  values (
    v_user,
    p_amount,
    case when p_category = any (enum_range(null::category)::text[])
         then p_category::category end,
    left(coalesce(p_merchant, ''), 200),
    left(coalesce(p_notes, ''), 500),
    coalesce(p_occurred_on, current_date)
  )
  returning id into v_id;
  return v_id;
end $$;

revoke all on function rotate_quick_add_token() from public, anon;
grant execute on function rotate_quick_add_token() to authenticated;
revoke all on function submit_quick_add(text, numeric, text, text, text, date) from public;
grant execute on function submit_quick_add(text, numeric, text, text, text, date) to anon, authenticated;
