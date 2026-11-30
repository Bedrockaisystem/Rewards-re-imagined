-- Append-only double-entry ledger. Amounts are integer cents. Every balance is derived from entries.
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('user','platform_revenue','platform_budget','provider_clearing','payout_clearing')),
  user_id uuid,
  created_at timestamptz not null default now(),
  unique (kind, user_id)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  kind text not null,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.entries (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references public.transactions(id),
  account_id uuid not null references public.accounts(id),
  amount_cents bigint not null check (amount_cents <> 0),
  created_at timestamptz not null default now()
);
create index entries_account_idx on public.entries(account_id);
create index entries_tx_idx on public.entries(transaction_id);

create table public.earnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  provider text not null,
  provider_ref text not null,
  status text not null check (status in ('pending','confirmed','paid','reversed')),
  reason_code text not null,
  amount_cents bigint not null check (amount_cents > 0),
  updated_at timestamptz not null default now(),
  unique (provider, provider_ref)
);

create table public.callback_events (
  provider text not null,
  event_id text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  primary key (provider, event_id)
);

create table public.dead_letter (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text,
  payload jsonb,
  error text not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- Entries and transactions can never be changed or removed.
create function public.ledger_immutable() returns trigger language plpgsql as $$
begin raise exception 'ledger is append-only'; end $$;
create trigger entries_no_update before update or delete on public.entries
  for each row execute function public.ledger_immutable();
create trigger transactions_no_update before update or delete on public.transactions
  for each row execute function public.ledger_immutable();
create trigger entries_no_truncate before truncate on public.entries
  for each statement execute function public.ledger_immutable();
create trigger transactions_no_truncate before truncate on public.transactions
  for each statement execute function public.ledger_immutable();

-- Every transaction must balance to zero, checked at commit.
create function public.check_tx_balanced() returns trigger language plpgsql as $$
declare s bigint;
begin
  select coalesce(sum(amount_cents),0) into s from public.entries where transaction_id = new.transaction_id;
  if s <> 0 then raise exception 'transaction % is unbalanced by % cents', new.transaction_id, s; end if;
  return null;
end $$;
create constraint trigger entries_balanced after insert on public.entries
  deferrable initially deferred for each row execute function public.check_tx_balanced();

-- Idempotent posting: the same key returns the same transaction and writes nothing twice.
create function public.post_transaction(p_key text, p_kind text, p_entries jsonb, p_meta jsonb default '{}')
returns uuid language plpgsql as $$
declare tx uuid;
begin
  insert into public.transactions(idempotency_key, kind, meta) values (p_key, p_kind, p_meta)
    on conflict (idempotency_key) do nothing returning id into tx;
  if tx is null then
    select id into tx from public.transactions where idempotency_key = p_key;
    return tx;
  end if;
  insert into public.entries(transaction_id, account_id, amount_cents)
    select tx, (e->>'account_id')::uuid, (e->>'amount_cents')::bigint from jsonb_array_elements(p_entries) e;
  return tx;
end $$;

create view public.account_balances with (security_invoker = true) as
  select account_id, sum(amount_cents)::bigint as balance_cents from public.entries group by account_id;

-- Server-only: row-level security on, no policies. Only the secret key reaches these tables.
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.entries enable row level security;
alter table public.earnings enable row level security;
alter table public.callback_events enable row level security;
alter table public.dead_letter enable row level security;
revoke all on function public.post_transaction(text,text,jsonb,jsonb) from public, anon, authenticated;
