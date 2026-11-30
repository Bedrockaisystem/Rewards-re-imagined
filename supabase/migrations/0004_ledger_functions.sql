-- Second Opus review: make the SQL functions the only write path for the ledger.

-- 1. Nobody (not even the secret key) writes ledger tables directly.
revoke insert, update, delete, truncate on public.transactions, public.entries, public.accounts from anon, authenticated, service_role;
create or replace function public.force_created_txid() returns trigger language plpgsql as $$
begin new.created_txid := txid_current(); return new; end $$;
create trigger transactions_force_txid before insert on public.transactions
  for each row execute function public.force_created_txid();

-- 2. Canonical, order-insensitive replay hash that also covers the transaction kind.
create or replace function public.entries_hash(p_kind text, p_entries jsonb) returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_kind || '|' || coalesce(string_agg((e->>'account_id') || ':' || ((e->>'amount_cents')::bigint)::text, ',' order by (e->>'account_id'), ((e->>'amount_cents')::bigint)), ''), 'utf8')), 'hex')
  from jsonb_array_elements(p_entries) e
$$;

create or replace function public.post_transaction(p_key text, p_kind text, p_entries jsonb, p_meta jsonb default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare tx uuid; h text; old_h text;
begin
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) < 2 then
    raise exception 'a transaction needs at least two entries';
  end if;
  h := public.entries_hash(p_kind, p_entries);
  insert into public.transactions(idempotency_key, kind, meta, entries_hash) values (p_key, p_kind, p_meta, h)
    on conflict (idempotency_key) do nothing returning id into tx;
  if tx is null then
    select id, entries_hash into tx, old_h from public.transactions where idempotency_key = p_key;
    if old_h is distinct from h then raise exception 'idempotency key % was already used with different entries', p_key; end if;
    return tx;
  end if;
  insert into public.entries(transaction_id, account_id, amount_cents)
    select tx, (e->>'account_id')::uuid, (e->>'amount_cents')::bigint from jsonb_array_elements(p_entries) e;
  return tx;
end $$;

-- 5. Accounts are created through a function (no upsert, which the immutability trigger would block).
create function public.get_or_create_account(p_kind text, p_user uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  insert into public.accounts(kind, user_id) values (p_kind, p_user) on conflict do nothing;
  select id into a from public.accounts where kind = p_kind and user_id is not distinct from p_user;
  return a;
end $$;

-- 3. Earning lifecycle. Row lock + fixed idempotency keys live in the database, not in caller discipline.
-- Confirming books: provider_clearing -gross, user +user share, platform_revenue +platform share (floored; user gets the remainder).
create function public.confirm_earning(p_id uuid, p_take_bps int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.earnings%rowtype; plat bigint; usr uuid; prv uuid; rev uuid; tx uuid;
begin
  if p_take_bps < 0 or p_take_bps > 10000 then raise exception 'take_bps out of range'; end if;
  select * into e from public.earnings where id = p_id for update;
  if not found then raise exception 'earning % not found', p_id; end if;
  if e.status <> 'pending' then return null; end if;   -- already confirmed, paid or reversed: nothing to do
  plat := (e.amount_cents * p_take_bps) / 10000;
  usr := public.get_or_create_account('user', e.user_id);
  prv := public.get_or_create_account('provider_clearing', null);
  rev := public.get_or_create_account('platform_revenue', null);
  tx := public.post_transaction('earn:' || p_id, 'earn', case when plat > 0
    then jsonb_build_array(jsonb_build_object('account_id', prv, 'amount_cents', -e.amount_cents),
                           jsonb_build_object('account_id', usr, 'amount_cents', e.amount_cents - plat),
                           jsonb_build_object('account_id', rev, 'amount_cents', plat))
    else jsonb_build_array(jsonb_build_object('account_id', prv, 'amount_cents', -e.amount_cents),
                           jsonb_build_object('account_id', usr, 'amount_cents', e.amount_cents)) end);
  update public.earnings set status = 'confirmed', reason_code = 'provider_confirmed', updated_at = now() where id = p_id;
  return tx;
end $$;

-- Reversal is absorbing. Pending: nothing was booked, just mark it. Confirmed or paid: book the exact negation once.
create function public.reverse_earning(p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.earnings%rowtype; orig uuid; tx uuid;
begin
  select * into e from public.earnings where id = p_id for update;
  if not found then raise exception 'earning % not found', p_id; end if;
  if e.status = 'reversed' then return null; end if;
  if e.status in ('confirmed','paid') then
    select id into orig from public.transactions where idempotency_key = 'earn:' || p_id;
    tx := public.post_transaction('reverse:' || p_id, 'reverse',
      (select jsonb_agg(jsonb_build_object('account_id', account_id, 'amount_cents', -amount_cents)) from public.entries where transaction_id = orig));
  end if;
  update public.earnings set status = 'reversed', reason_code = p_reason, updated_at = now() where id = p_id;
  return tx;
end $$;

revoke all on function public.post_transaction(text,text,jsonb,jsonb), public.get_or_create_account(text,uuid),
  public.confirm_earning(uuid,int), public.reverse_earning(uuid,text), public.entries_hash(text,jsonb)
  from public, anon, authenticated;
grant execute on function public.post_transaction(text,text,jsonb,jsonb), public.get_or_create_account(text,uuid),
  public.confirm_earning(uuid,int), public.reverse_earning(uuid,text) to service_role;
