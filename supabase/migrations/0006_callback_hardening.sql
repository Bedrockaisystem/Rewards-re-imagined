-- Third Opus review: fixes for callback ingestion and the 0004 functions.

-- 1. confirm_earning: a NULL take rate used to slip through the range check and give users 100%.
create or replace function public.confirm_earning(p_id uuid, p_take_bps int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.earnings%rowtype; plat bigint; usr uuid; prv uuid; rev uuid; tx uuid;
begin
  if p_take_bps is null or p_take_bps < 0 or p_take_bps > 10000 then raise exception 'take_bps out of range'; end if;
  select * into e from public.earnings where id = p_id for update;
  if not found then raise exception 'earning % not found', p_id; end if;
  if e.status <> 'pending' then return null; end if;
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

-- 2. post_transaction: a NULL entries array used to pass the guard.
create or replace function public.post_transaction(p_key text, p_kind text, p_entries jsonb, p_meta jsonb default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare tx uuid; h text; old_h text;
begin
  if p_entries is null or jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) < 2 then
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

-- 3. reverse_earning: refuse when a confirmed/paid earning has no original transaction.
create or replace function public.reverse_earning(p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.earnings%rowtype; orig uuid; tx uuid;
begin
  select * into e from public.earnings where id = p_id for update;
  if not found then raise exception 'earning % not found', p_id; end if;
  if e.status = 'reversed' then return null; end if;
  if e.status in ('confirmed','paid') then
    select id into orig from public.transactions where idempotency_key = 'earn:' || p_id;
    if orig is null then raise exception 'earning % is % but has no earn transaction', p_id, e.status; end if;
    tx := public.post_transaction('reverse:' || p_id, 'reverse',
      (select jsonb_agg(jsonb_build_object('account_id', account_id, 'amount_cents', -amount_cents)) from public.entries where transaction_id = orig));
  end if;
  update public.earnings set status = 'reversed', reason_code = p_reason, updated_at = now() where id = p_id;
  return tx;
end $$;

-- 4. ingest_callback: a reused event_id with a different payload is an error, not a silent duplicate.
create or replace function public.ingest_callback(p_provider text, p_event_id text, p_payload jsonb, p_take_bps int)
returns text language plpgsql security definer set search_path = '' as $$
declare
  t text := p_payload->>'type';
  ref text := p_payload->>'provider_ref';
  uid uuid := (p_payload->>'user_id')::uuid;
  amt bigint := (p_payload->>'amount_cents')::bigint;
  e public.earnings%rowtype; n int; old jsonb;
begin
  if t not in ('pending','confirm','reverse') then raise exception 'unknown event type %', t; end if;
  if ref is null or length(ref) = 0 or length(ref) > 200 then raise exception 'bad provider_ref'; end if;
  if amt is null or amt <= 0 or amt > 1000000000000 then raise exception 'bad amount_cents'; end if;
  if uid is null then raise exception 'bad user_id'; end if;

  insert into public.callback_events(provider, event_id, payload) values (p_provider, p_event_id, p_payload)
    on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    select payload into old from public.callback_events where provider = p_provider and event_id = p_event_id;
    if old is distinct from p_payload then raise exception 'event_id % reused with a different payload', p_event_id; end if;
    return 'duplicate';
  end if;

  insert into public.earnings(user_id, provider, provider_ref, status, reason_code, amount_cents)
    values (uid, p_provider, ref, 'pending', 'awaiting_provider', amt)
    on conflict (provider, provider_ref) do nothing;
  select * into e from public.earnings where provider = p_provider and provider_ref = ref;
  if e.user_id <> uid or e.amount_cents <> amt then raise exception 'event disagrees with existing earning'; end if;

  if t = 'confirm' then perform public.confirm_earning(e.id, p_take_bps);
  elsif t = 'reverse' then perform public.reverse_earning(e.id, coalesce(nullif(p_payload->>'reason',''), 'provider_reversed'));
  end if;

  update public.callback_events set processed_at = now() where provider = p_provider and event_id = p_event_id;
  return 'processed';
end $$;

-- 5. Dead letters: one open letter per event; repeats are ignored.
create unique index dead_letter_open_event on public.dead_letter(provider, event_id) where resolved_at is null and event_id is not null;
create or replace function public.park_dead_letter(p_provider text, p_event_id text, p_payload jsonb, p_error text) returns void
language sql security definer set search_path = '' as $$
  insert into public.dead_letter(provider, event_id, payload, error) values (p_provider, p_event_id, p_payload, left(p_error, 500))
  on conflict do nothing;
$$;

-- 6. Least privilege: the secret key can only call the two entry points, and can no longer write money tables directly.
revoke execute on function public.post_transaction(text,text,jsonb,jsonb), public.get_or_create_account(text,uuid),
  public.confirm_earning(uuid,int), public.reverse_earning(uuid,text) from service_role;
revoke insert, update, delete, truncate on public.earnings, public.callback_events, public.dead_letter from anon, authenticated, service_role;
