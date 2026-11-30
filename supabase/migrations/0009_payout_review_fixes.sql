-- Round 2 Opus review fixes. Non-destructive.
alter table public.payouts add column evidence_ref text;

-- v2 replay must also match the user (defence in depth; keys are already user-prefixed).
create or replace function public.request_payout_v2(p_user uuid, p_amount bigint, p_key text, p_min bigint) returns jsonb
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
    if ex.user_id <> p_user or ex.amount_cents <> p_amount then raise exception 'idempotency key reused with different details'; end if;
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

-- Decline evidence and settlement reference live in separate columns, so neither overwrites the other.
create or replace function public.fail_payout_v2(p_id uuid, p_reason text, p_evidence text) returns uuid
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
  update public.payouts set status = 'failed', fail_reason = left(coalesce(p_reason, 'unknown'), 200), evidence_ref = p_evidence, updated_at = now() where id = p_id;
  return tx;
end $$;

-- Needs a person at once if flagged for review or late-settled; otherwise after an hour.
create or replace view public.payouts_needing_attention with (security_invoker = true) as
  select id, user_id, amount_cents, status, needs_review, send_started_at, created_at, late_settled
  from public.payouts
  where (status = 'requested' and (needs_review or send_started_at is not null or created_at < now() - interval '1 hour'))
     or late_settled;

-- Users who owe the platform money (negative balance after a late reversal or late settle).
create view public.negative_balances with (security_invoker = true) as
  select a.user_id, b.balance_cents
  from public.account_balances b join public.accounts a on a.id = b.account_id
  where a.kind = 'user' and b.balance_cents < 0;
revoke all on public.negative_balances, public.payouts_needing_attention from anon, authenticated;
