-- LIGHTS OUT: saved progress for signed-in players.
-- Paste this whole file into Supabase → SQL Editor → New query → Run. Running it again is safe.
--
-- One row per player. A player can only read and change their own row (row-level security).
-- Progress is cosmetic only (hats, torch colours...), so the database just keeps it believable:
-- XP can't go down, can only rise a little per save, and never past the top level.

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nickname    text        not null default '' check (char_length(nickname) <= 24),
  xp          integer     not null default 0 check (xp >= 0 and xp <= 15370),
  level       integer     not null default 1,
  -- outfit code and colour, e.g. {"look": "crown.gold.stars.notes", "color": 3}
  equipped    jsonb       not null default '{}'::jsonb,
  -- matches, wins, today's challenge, last match id, "new items seen" level
  stats       jsonb       not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "create own profile" on public.profiles;
create policy "create own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- no delete policy: deleting the account (Authentication → Users) removes the row via "on delete cascade"

-- level from XP, the same rule as shared/progress.ts (80 + 30 × level to reach the next one, top level 30)
create or replace function public.lo_level_of(total integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare lvl integer := 1; left_xp integer := greatest(total, 0);
begin
  while lvl < 30 and left_xp >= 80 + lvl * 30 loop
    left_xp := left_xp - (80 + lvl * 30);
    lvl := lvl + 1;
  end loop;
  return lvl;
end $$;

-- keep saves believable: one save may add at most what a long match plus the daily challenge gives,
-- a bit more after a longer break; XP never goes down
create or replace function public.lo_guard_profile() returns trigger
language plpgsql set search_path = '' as $$
declare allowed integer;
begin
  new.xp := least(greatest(new.xp, 0), 15370);
  if tg_op = 'UPDATE' then
    allowed := least(1000, 150 + ceil(extract(epoch from (now() - old.updated_at)) / 60.0 * 200)::integer);
    new.xp := greatest(old.xp, least(new.xp, old.xp + allowed));
    new.id := old.id;
  end if;
  new.level := public.lo_level_of(new.xp);
  new.nickname := left(coalesce(new.nickname, ''), 24);
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists lo_guard_profile on public.profiles;
create trigger lo_guard_profile before insert or update on public.profiles
  for each row execute function public.lo_guard_profile();
