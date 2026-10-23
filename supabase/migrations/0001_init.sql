-- NetDrill: accounts + sync (spec §8.5). Run once in the Supabase SQL Editor.
-- Safe to run again: every statement replaces or skips what already exists.

-- Attempts: append-only learning events. Clients may insert and read their own rows only.
create table if not exists public.attempts (
  id            uuid primary key,                       -- generated on the client (idempotent sync)
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id   text not null,
  question_rev  int  not null,
  variant_seed  text,
  answered_at   timestamptz not null,
  outcome       text not null check (outcome in ('correct','partial','incorrect')),
  rating        smallint not null check (rating between 1 and 4),
  answer_mode   text not null check (answer_mode in ('choice','tokens','typed','ordered','lab')),
  hints_used    smallint not null default 0,
  guessed       boolean not null default false,
  duration_ms   int check (duration_ms >= 0),
  error_class   text,
  created_at    timestamptz not null default now()      -- server time, used as the pull cursor
);
create index if not exists attempts_user_created_idx on public.attempts (user_id, created_at, id);

alter table public.attempts enable row level security;
drop policy if exists "attempts: read own" on public.attempts;
create policy "attempts: read own"   on public.attempts for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "attempts: insert own" on public.attempts;
create policy "attempts: insert own" on public.attempts for insert to authenticated
  with check ((select auth.uid()) = user_id);
-- No update/delete policies: attempts are immutable for clients.

-- Settings: one row per user, last-write-wins.
create table if not exists public.user_settings (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings    jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);
alter table public.user_settings enable row level security;
drop policy if exists "settings: read own" on public.user_settings;
create policy "settings: read own"   on public.user_settings for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "settings: insert own" on public.user_settings;
create policy "settings: insert own" on public.user_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "settings: update own" on public.user_settings;
create policy "settings: update own" on public.user_settings for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Supabase no longer exposes new tables to the Data API by default: grant what the app uses.
revoke all on public.attempts, public.user_settings from anon, authenticated;
grant select, insert on public.attempts to authenticated;
grant select, insert, update on public.user_settings to authenticated;

-- Pull page (spec §8.6): rows after the cursor (created_at, id), oldest first.
-- PostgREST has no tuple comparison, so it is a small function (RLS still applies).
create or replace function public.pull_attempts(
  after_created timestamptz,
  after_id uuid,
  max_rows int default 1000
)
returns setof public.attempts
language sql
stable
security invoker
set search_path = ''
as $$
  select *
  from public.attempts
  where user_id = (select auth.uid())
    and (after_created is null or (created_at, id) > (after_created, after_id))
  order by created_at, id
  limit least(greatest(max_rows, 1), 1000);
$$;
revoke all on function public.pull_attempts(timestamptz, uuid, int) from public, anon;
grant execute on function public.pull_attempts(timestamptz, uuid, int) to authenticated;

-- Account deletion (D-P6-02): deletes the caller's auth user; attempts and settings cascade.
-- Runs as the function owner, so no service-role key is needed anywhere.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
