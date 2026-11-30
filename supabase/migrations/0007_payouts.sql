-- Payouts: request moves money user -> payout_clearing; settle moves it out of the system; fail returns it exactly once.
-- Everything goes through security-definer functions callable only by the secret key. Money moves only via post_transaction.

alter table public.accounts drop constraint accounts_kind_check;
alter table public.accounts add constraint accounts_kind_check
  check (kind in ('user','platform_revenue','platform_budget','provider_clearing','payout_clearing','external_payout'));

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 1000000000000),
  status text not null default 'requested' check (status in ('requested','settled','failed')),
  idempotency_key text not null unique,
  fail_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payouts enable row level security;
revoke insert, update, delete, truncate on public.payouts from anon, authenticated, service_role;

-- One request per idempotency key. The user's account row is locked, so two concurrent requests cannot both spend one balance.
create function public.request_payout(p_user uuid, p_amount bigint, p_key text, p_min bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare acct uuid; clr uuid; bal bigint; pid uuid; ex public.payouts%rowtype;
begin
  if p_user is null or p_key is null or length(p_key) = 0 or length(p_key) > 200 then raise exception 'bad request'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000000 then raise exception 'bad amount'; end if;
  if p_min is null or p_min < 1 then raise exception 'bad minimum'; end if;
  acct := public.get_or_create_account('user', p_user);
  perform 1 from public.accounts where id = acct for update;
  select * into ex from public.payouts where idempotency_key = p_key;
  if found then
    if ex.user_id <> p_user or ex.amount_cents <> p_amount then raise exception 'idempotency key reused with different details'; end if;
    return ex.id;
  end if;
  if p_amount < p_min then raise exception 'below minimum payout of % cents', p_min; end if;
  select coalesce(sum(amount_cents), 0) into bal from public.entries where account_id = acct;
  if bal < p_amount then raise exception 'insufficient balance'; end if;
  clr := public.get_or_create_account('payout_clearing', null);
  insert into public.payouts(user_id, amount_cents, idempotency_key) values (p_user, p_amount, p_key) returning id into pid;
  perform public.post_transaction('payout:' || pid, 'payout_request',
    jsonb_build_array(jsonb_build_object('account_id', acct, 'amount_cents', -p_amount),
                      jsonb_build_object('account_id', clr, 'amount_cents', p_amount)));
  return pid;
end $$;

-- Provider confirmed the money left. Idempotent; refuses to settle a failed payout.
create function public.settle_payout(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.payouts%rowtype; clr uuid; ext uuid; tx uuid;
begin
  select * into p from public.payouts where id = p_id for update;
  if not found then raise exception 'payout % not found', p_id; end if;
  if p.status = 'settled' then return null; end if;
  if p.status = 'failed' then raise exception 'payout % already failed', p_id; end if;
  clr := public.get_or_create_account('payout_clearing', null);
  ext := public.get_or_create_account('external_payout', null);
  tx := public.post_transaction('payout_settle:' || p_id, 'payout_settle',
    jsonb_build_array(jsonb_build_object('account_id', clr, 'amount_cents', -p.amount_cents),
                      jsonb_build_object('account_id', ext, 'amount_cents', p.amount_cents)));
  update public.payouts set status = 'settled', updated_at = now() where id = p_id;
  return tx;
end $$;

-- Provider refused or failed. Returns the money to the user exactly once; refuses to fail a settled payout.
create function public.fail_payout(p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.payouts%rowtype; clr uuid; acct uuid; tx uuid;
begin
  select * into p from public.payouts where id = p_id for update;
  if not found then raise exception 'payout % not found', p_id; end if;
  if p.status = 'failed' then return null; end if;
  if p.status = 'settled' then raise exception 'payout % already settled', p_id; end if;
  clr := public.get_or_create_account('payout_clearing', null);
  acct := public.get_or_create_account('user', p.user_id);
  tx := public.post_transaction('payout_fail:' || p_id, 'payout_fail',
    jsonb_build_array(jsonb_build_object('account_id', clr, 'amount_cents', -p.amount_cents),
                      jsonb_build_object('account_id', acct, 'amount_cents', p.amount_cents)));
  update public.payouts set status = 'failed', fail_reason = left(coalesce(p_reason, 'unknown'), 200), updated_at = now() where id = p_id;
  return tx;
end $$;

revoke all on function public.request_payout(uuid,bigint,text,bigint), public.settle_payout(uuid), public.fail_payout(uuid,text) from public, anon, authenticated;
grant execute on function public.request_payout(uuid,bigint,text,bigint), public.settle_payout(uuid), public.fail_payout(uuid,text) to service_role;
