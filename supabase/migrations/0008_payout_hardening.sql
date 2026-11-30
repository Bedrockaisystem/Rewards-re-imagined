-- Opus review of payouts: single send attempt per payout, stored pending_review, evidence for manual fail,
-- late-sent recovery, per-user idempotency keys, reversal takes the account lock, reconciliation view.

-- Non-destructive on purpose (no DROP): the v1 payout functions are revoked from service_role and left in place;
-- a later cleanup migration can drop them. pending_review is a flag, so the status check constraint is untouched.
alter table public.payouts add column provider_ref text, add column send_started_at timestamptz,
  add column late_settled boolean not null default false, add column needs_review boolean not null default false;
create index payouts_user_idx on public.payouts(user_id);
revoke select on public.payouts from anon, authenticated;
revoke execute on function public.request_payout(uuid,bigint,text,bigint), public.settle_payout(uuid), public.fail_payout(uuid,text) from service_role;

-- Returns {id, status}. Replays return the stored payout, whatever its state.
create function public.request_payout_v2(p_user uuid, p_amount bigint, p_key text, p_min bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acct uuid; clr uuid; bal bigint; pid uuid; ex public.payouts%rowtype;
begin
  if p_user is null or p_key is null or length(p_key) = 0 or length(p_key) > 200 then raise exception 'bad request'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000000 then raise exception 'bad amount'; end if;
  if p_min is null or p_min < 1 then raise exception 'bad minimum'; end if;
  acct := public.get_or_create_account('user', p_user);
  perform 1 from public.accounts where id = acct for update;
  select * into ex from public.payouts where idempotency_key = p_user::text || ':' || p_key;
  if found then
    if ex.amount_cents <> p_amount then raise exception 'idempotency key reused with different details'; end if;
    return jsonb_build_object('id', ex.id, 'status', case when ex.needs_review and ex.status = 'requested' then 'pending_review' else ex.status end);
  end if;
  if p_amount < p_min then raise exception 'below minimum payout of % cents', p_min; end if;
  select coalesce(sum(amount_cents), 0) into bal from public.entries where account_id = acct;
  if bal < p_amount then raise exception 'insufficient balance'; end if;
  clr := public.get_or_create_account('payout_clearing', null);
  insert into public.payouts(user_id, amount_cents, idempotency_key) values (p_user, p_amount, p_user::text || ':' || p_key) returning id into pid;
  perform public.post_transaction('payout:' || pid, 'payout_request',
    jsonb_build_array(jsonb_build_object('account_id', acct, 'amount_cents', -p_amount),
                      jsonb_build_object('account_id', clr, 'amount_cents', p_amount)));
  return jsonb_build_object('id', pid, 'status', 'requested');
end $$;

-- True exactly once per payout: the caller that gets true is the only one allowed to ask the provider to send.
create function public.begin_send(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.payouts%rowtype;
begin
  select * into p from public.payouts where id = p_id for update;
  if not found then raise exception 'payout % not found', p_id; end if;
  if p.status <> 'requested' or p.send_started_at is not null then return false; end if;
  update public.payouts set send_started_at = now(), updated_at = now() where id = p_id;
  return true;
end $$;

-- Send outcome unknown: park it visibly. Never refunds.
create function public.mark_payout_review(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.payouts set needs_review = true, updated_at = now() where id = p_id and status = 'requested';
end $$;

-- Provider confirmed the money left. From requested or pending_review: books clearing -> external.
-- From failed (money was refunded but actually left): books user -> external so the user balance can go negative and be pursued.
create function public.settle_payout_v2(p_id uuid, p_provider_ref text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.payouts%rowtype; clr uuid; ext uuid; acct uuid; tx uuid;
begin
  if p_provider_ref is null or length(p_provider_ref) = 0 or length(p_provider_ref) > 200 then raise exception 'provider reference required'; end if;
  select * into p from public.payouts where id = p_id for update;
  if not found then raise exception 'payout % not found', p_id; end if;
  if p.status = 'settled' then return null; end if;
  ext := public.get_or_create_account('external_payout', null);
  if p.status = 'failed' then
    acct := public.get_or_create_account('user', p.user_id);
    tx := public.post_transaction('payout_late:' || p_id, 'payout_late_settle',
      jsonb_build_array(jsonb_build_object('account_id', acct, 'amount_cents', -p.amount_cents),
                        jsonb_build_object('account_id', ext, 'amount_cents', p.amount_cents)));
    update public.payouts set status = 'settled', late_settled = true, provider_ref = p_provider_ref, updated_at = now() where id = p_id;
    return tx;
  end if;
  clr := public.get_or_create_account('payout_clearing', null);
  tx := public.post_transaction('payout_settle:' || p_id, 'payout_settle',
    jsonb_build_array(jsonb_build_object('account_id', clr, 'amount_cents', -p.amount_cents),
                      jsonb_build_object('account_id', ext, 'amount_cents', p.amount_cents)));
  update public.payouts set status = 'settled', provider_ref = p_provider_ref, updated_at = now() where id = p_id;
  return tx;
end $$;

-- Provider definitively did not send. Evidence (the provider's own decline or cancel reference) is required, so a person
-- cannot refund a payout that may have been sent without naming proof. Refunds exactly once.
create function public.fail_payout_v2(p_id uuid, p_reason text, p_evidence text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.payouts%rowtype; clr uuid; acct uuid; tx uuid;
begin
  if p_evidence is null or length(p_evidence) = 0 or length(p_evidence) > 200 then raise exception 'evidence required'; end if;
  select * into p from public.payouts where id = p_id for update;
  if not found then raise exception 'payout % not found', p_id; end if;
  if p.status = 'failed' then return null; end if;
  if p.status = 'settled' then raise exception 'payout % already settled', p_id; end if;
  clr := public.get_or_create_account('payout_clearing', null);
  acct := public.get_or_create_account('user', p.user_id);
  tx := public.post_transaction('payout_fail:' || p_id, 'payout_fail',
    jsonb_build_array(jsonb_build_object('account_id', clr, 'amount_cents', -p.amount_cents),
                      jsonb_build_object('account_id', acct, 'amount_cents', p.amount_cents)));
  update public.payouts set status = 'failed', fail_reason = left(coalesce(p_reason, 'unknown'), 200), provider_ref = p_evidence, updated_at = now() where id = p_id;
  return tx;
end $$;

-- Reconciliation: anything not settled or failed after an hour needs a person.
create view public.payouts_needing_attention with (security_invoker = true) as
  select id, user_id, amount_cents, status, needs_review, send_started_at, created_at
  from public.payouts where status = 'requested' and created_at < now() - interval '1 hour';

-- Reversals take the same per-user lock as payout requests, so ordering is predictable.
-- Policy: a reversal after withdrawal can make the user balance negative; it is carried and netted against future earnings.
create or replace function public.reverse_earning(p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.earnings%rowtype; orig uuid; tx uuid; acct uuid;
begin
  select * into e from public.earnings where id = p_id;
  if not found then raise exception 'earning % not found', p_id; end if;
  acct := public.get_or_create_account('user', e.user_id);
  perform 1 from public.accounts where id = acct for update;
  select * into e from public.earnings where id = p_id for update;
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

revoke all on function public.request_payout_v2(uuid,bigint,text,bigint), public.begin_send(uuid), public.mark_payout_review(uuid),
  public.settle_payout_v2(uuid,text), public.fail_payout_v2(uuid,text,text) from public, anon, authenticated;
grant execute on function public.request_payout_v2(uuid,bigint,text,bigint), public.begin_send(uuid), public.mark_payout_review(uuid),
  public.settle_payout_v2(uuid,text), public.fail_payout_v2(uuid,text,text) to service_role;
revoke all on public.payouts_needing_attention from anon, authenticated;

-- Same lock order as reverse_earning (user account, then earning row) so confirm and reverse cannot deadlock.
create or replace function public.confirm_earning(p_id uuid, p_take_bps int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.earnings%rowtype; plat bigint; usr uuid; prv uuid; rev uuid; tx uuid;
begin
  if p_take_bps is null or p_take_bps < 0 or p_take_bps > 10000 then raise exception 'take_bps out of range'; end if;
  select * into e from public.earnings where id = p_id;
  if not found then raise exception 'earning % not found', p_id; end if;
  usr := public.get_or_create_account('user', e.user_id);
  perform 1 from public.accounts where id = usr for update;
  select * into e from public.earnings where id = p_id for update;
  if e.status <> 'pending' then return null; end if;
  plat := (e.amount_cents * p_take_bps) / 10000;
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
