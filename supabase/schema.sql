-- CricBid Pro — Supabase PostgreSQL Schema & Realtime Setup
-- Run this in your Supabase SQL Editor before deploying to Vercel.

create extension if not exists pgcrypto;

create table if not exists public.auctions (
  id text primary key,
  name text not null,
  tagline text not null default '',
  main_sponsors text,
  scheduled_at text,
  logo_url text,
  currency_label text not null default '₹',
  default_purse integer not null default 10000,
  min_squad_size integer not null default 11,
  max_squad_size integer not null default 15,
  lowest_base_price integer not null default 0,
  increment_rules jsonb not null default '[{"upTo":1000,"increment":50},{"upTo":5000,"increment":100},{"upTo":15000,"increment":250},{"upTo":null,"increment":500}]'::jsonb,
  timer_seconds integer not null default 30,
  status text not null default 'draft' check (status in ('draft', 'live', 'paused', 'completed')),
  wallet_mode text not null default 'shared' check (wallet_mode in ('shared', 'category')),
  rollover_category_balance boolean not null default false,
  category_configs jsonb not null default '[]'::jsonb,
  admin_pin text not null default '1234',
  created_at timestamptz not null default now()
);

create table if not exists public.teams (
  id text primary key,
  auction_id text not null references public.auctions(id) on delete cascade,
  name text not null,
  short_code text not null,
  color_hex text not null default '#10b981',
  tshirt_color text not null default '',
  logo_url text,
  owner_name text not null default '',
  initial_purse integer not null,
  remaining_purse integer not null,
  category_wallets jsonb not null default '{}'::jsonb,
  share_token text not null unique
);

create table if not exists public.players (
  id text primary key,
  auction_id text not null references public.auctions(id) on delete cascade,
  name text not null,
  role text not null check (role in ('Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper')),
  category_set text not null default 'General',
  base_price integer not null,
  photo_url text,
  stats jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'active', 'sold', 'unsold')),
  sold_price integer,
  sold_to_team_id text references public.teams(id) on delete set null,
  sort_order integer not null default 0
);

create table if not exists public.auction_state (
  auction_id text primary key references public.auctions(id) on delete cascade,
  current_player_id text references public.players(id) on delete set null,
  current_bid integer not null default 0,
  leading_team_id text references public.teams(id) on delete set null,
  hammer_status text not null default 'idle' check (hammer_status in ('idle', 'bidding', 'sold', 'unsold', 'break')),
  active_category text,
  break_message text,
  timer_ends_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.bids_log (
  id text primary key,
  auction_id text not null references public.auctions(id) on delete cascade,
  player_id text not null references public.players(id) on delete cascade,
  team_id text not null references public.teams(id) on delete cascade,
  amount integer not null,
  created_at timestamptz not null default now()
);

create table if not exists public.wallet_transactions (
  id text primary key,
  auction_id text not null references public.auctions(id) on delete cascade,
  team_id text not null references public.teams(id) on delete cascade,
  amount_delta integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);

-- Isolated Live Stream Director state (never interferes with auction bidding/state)
create table if not exists public.stream_state (
  auction_id text primary key references public.auctions(id) on delete cascade,
  view_mode text not null default 'screen' check (view_mode in ('live', 'screen', 'break', 'ended')),
  camera_live boolean not null default false,
  mic_enabled boolean not null default true,
  break_message text not null default 'Dinner Break — Live Stream Resumes Shortly',
  updated_at timestamptz not null default now()
);

create index if not exists idx_teams_auction on public.teams(auction_id);
create index if not exists idx_players_auction_status on public.players(auction_id, status, sort_order);
create index if not exists idx_bids_log_auction_player on public.bids_log(auction_id, player_id, created_at desc);
create index if not exists idx_wallet_tx_auction_team on public.wallet_transactions(auction_id, team_id, created_at desc);

-- Enable Realtime for live sync across /admin, /screen, /watch, /live, and /stream
alter publication supabase_realtime add table public.auctions;
alter publication supabase_realtime add table public.teams;
alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.auction_state;
alter publication supabase_realtime add table public.bids_log;
alter publication supabase_realtime add table public.stream_state;

-- Row Level Security (RLS)
alter table public.auctions enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.auction_state enable row level security;
alter table public.bids_log enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.stream_state enable row level security;

-- Public read access for live broadcast, team owner, player, and stream views
create policy "Public read auctions" on public.auctions for select using (true);
create policy "Public read teams" on public.teams for select using (true);
create policy "Public read players" on public.players for select using (true);
create policy "Public read auction_state" on public.auction_state for select using (true);
create policy "Public read bids_log" on public.bids_log for select using (true);
create policy "Public read wallet_transactions" on public.wallet_transactions for select using (true);
create policy "Public read stream_state" on public.stream_state for select using (true);

-- Note: For production hardening, replace permissive write policies below
-- with Supabase Auth UID checks or Edge Function / RPC PIN verification.
create policy "Allow organizer writes auctions" on public.auctions for all using (true) with check (true);
create policy "Allow organizer writes teams" on public.teams for all using (true) with check (true);
create policy "Allow organizer writes players" on public.players for all using (true) with check (true);
create policy "Allow organizer writes auction_state" on public.auction_state for all using (true) with check (true);
create policy "Allow organizer writes bids_log" on public.bids_log for all using (true) with check (true);
create policy "Allow organizer writes wallet_transactions" on public.wallet_transactions for all using (true) with check (true);
create policy "Allow organizer writes stream_state" on public.stream_state for all using (true) with check (true);

-- Storage bucket for tournament logos, team logos, and player photos
insert into storage.buckets (id, name, public)
values ('auction-media', 'auction-media', true)
on conflict (id) do nothing;

-- Explicit role grants for publishable key access
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;

create policy "Public read auction-media"
  on storage.objects for select
  using (bucket_id = 'auction-media');

create policy "Public upload auction-media"
  on storage.objects for insert
  with check (bucket_id = 'auction-media');

create policy "Public update auction-media"
  on storage.objects for update
  using (bucket_id = 'auction-media');
