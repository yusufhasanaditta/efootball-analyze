-- eFScore cloud schema. Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

-- One row per synced item (match, player card, manager, profile) per user.
create table if not exists public.efs_items (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('match', 'card', 'manager', 'profile')),
  id         text        not null,
  data       jsonb,
  updated_at timestamptz not null default now(),
  deleted    boolean     not null default false,
  primary key (user_id, kind, id)
);

alter table public.efs_items enable row level security;

drop policy if exists "own items" on public.efs_items;
create policy "own items" on public.efs_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Player cards shared by users with everyone.
create table if not exists public.community_cards (
  id          uuid        primary key default gen_random_uuid(),
  name        text        not null check (char_length(name) between 2 and 60),
  position    text        not null check (position in ('GK','CB','LB','RB','DMF','CMF','LMF','RMF','AMF','LWF','RWF','SS','CF')),
  overall     int         not null check (overall between 40 and 110),
  club        text        check (char_length(club) <= 60),
  nationality text        check (char_length(nationality) <= 40),
  card_type   text        check (char_length(card_type) <= 30),
  created_by  uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (name, position, overall, card_type)
);

alter table public.community_cards enable row level security;

drop policy if exists "anyone reads cards" on public.community_cards;
create policy "anyone reads cards" on public.community_cards
  for select to anon, authenticated using (true);

drop policy if exists "users add cards" on public.community_cards;
create policy "users add cards" on public.community_cards
  for insert to authenticated with check (created_by = (select auth.uid()));

drop policy if exists "owners delete cards" on public.community_cards;
create policy "owners delete cards" on public.community_cards
  for delete to authenticated using (created_by = (select auth.uid()));
