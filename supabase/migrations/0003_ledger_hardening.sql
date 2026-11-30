-- Fixes from the Opus review of 0002.
-- 1. Entries may only be added in the same database transaction that created their ledger transaction.
alter table public.transactions add column created_txid bigint not null default txid_current();
alter table public.transactions add column entries_hash text;
create function public.entries_same_txn() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.transactions t where t.id = new.transaction_id and t.created_txid = txid_current()) then
    raise exception 'entries can only be added when the transaction is created';
  end if;
  return new;
end $$;
create trigger entries_same_txn before insert on public.entries
  for each row execute function public.entries_same_txn();

-- 2. Posting needs 2+ entries; a replay with different entries is an error, not a silent no-op.
create or replace function public.post_transaction(p_key text, p_kind text, p_entries jsonb, p_meta jsonb default '{}')
returns uuid language plpgsql as $$
declare tx uuid; h text; old_h text;
begin
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) < 2 then
    raise exception 'a transaction needs at least two entries';
  end if;
  h := md5(p_entries::text);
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
revoke all on function public.post_transaction(text,text,jsonb,jsonb) from public, anon, authenticated;

-- 5. One platform account per kind; accounts cannot be edited or removed.
alter table public.accounts drop constraint accounts_kind_user_id_key;
alter table public.accounts add constraint accounts_kind_user_key unique nulls not distinct (kind, user_id);
alter table public.accounts add constraint accounts_user_iff_kind check ((kind = 'user') = (user_id is not null));
create trigger accounts_immutable before update or delete on public.accounts
  for each row execute function public.ledger_immutable();
