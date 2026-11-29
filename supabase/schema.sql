-- Enable pgcrypto if UUID generation is needed
create extension if not exists "pgcrypto";

-- Single Master account table
create table if not exists public.master_account (
  id uuid primary key default gen_random_uuid(),
  login text not null,
  encrypted_password text not null,
  server text not null,
  status text not null default 'DISCONNECTED', -- CONNECTING | CONNECTED | DISCONNECTED | STOPPED
  last_error text,
  last_heartbeat timestamptz,
  updated_at timestamptz not null default now()
);

-- Subscriber accounts controlled by your site's Copy button, risk rules, and symbol map
create table if not exists public.subscriber_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  label text,
  login text not null,
  encrypted_password text not null,
  server text not null,
  is_copying boolean not null default false,
  risk_mode text not null default 'multiplier', -- multiplier | fixed_lot | risk_percent
  risk_value numeric(12, 4) not null default 1.0,
  symbol_map jsonb not null default '{}'::jsonb,
  terminal_slot text,
  status text not null default 'CONNECTING', -- CONNECTING | CONNECTED | DISCONNECTED | STOPPED
  balance numeric(14, 2),
  equity numeric(14, 2),
  last_error text,
  last_heartbeat timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Trade & execution event log for dashboard visibility
create table if not exists public.trade_events (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid references public.subscriber_accounts(id) on delete set null,
  master_ticket bigint,
  symbol text not null,
  mapped_symbol text,
  side text not null, -- BUY | SELL
  volume numeric(12, 4) not null,
  action text not null, -- OPEN | MODIFY | CLOSE | ERROR
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists idx_subscriber_accounts_user_id on public.subscriber_accounts(user_id);
create index if not exists idx_subscriber_accounts_status on public.subscriber_accounts(status);
create index if not exists idx_trade_events_created_at on public.trade_events(created_at desc);

-- Auto-update updated_at on row modification
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_master_account_updated_at on public.master_account;
create trigger trg_master_account_updated_at
before update on public.master_account
for each row execute function public.set_updated_at();

drop trigger if exists trg_subscriber_accounts_updated_at on public.subscriber_accounts;
create trigger trg_subscriber_accounts_updated_at
before update on public.subscriber_accounts
for each row execute function public.set_updated_at();

-- Enable Row Level Security
alter table public.master_account enable row level security;
alter table public.subscriber_accounts enable row level security;
alter table public.trade_events enable row level security;

-- Authenticated users can manage their own subscriber rows (never expose encrypted_password to browser reads if using a view/projection)
drop policy if exists "Users manage own subscriber accounts" on public.subscriber_accounts;
create policy "Users manage own subscriber accounts"
on public.subscriber_accounts
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Authenticated users read master status" on public.master_account;
create policy "Authenticated users read master status"
on public.master_account
for select
using (auth.role() = 'authenticated');

drop policy if exists "Users read own trade events" on public.trade_events;
create policy "Users read own trade events"
on public.trade_events
for select
using (
  exists (
    select 1 from public.subscriber_accounts s
    where s.id = trade_events.subscriber_id
      and s.user_id = auth.uid()
  )
);