-- One atomic entry point for provider callbacks: dedupe, upsert earning, confirm/reverse, all in one transaction.
-- Order-insensitive: a confirm or reverse arriving before 'pending' creates the earning row.
create function public.ingest_callback(p_provider text, p_event_id text, p_payload jsonb, p_take_bps int)
returns text language plpgsql security definer set search_path = '' as $$
declare
  t text := p_payload->>'type';
  ref text := p_payload->>'provider_ref';
  uid uuid := (p_payload->>'user_id')::uuid;
  amt bigint := (p_payload->>'amount_cents')::bigint;
  eid uuid; e public.earnings%rowtype; n int;
begin
  if t not in ('pending','confirm','reverse') then raise exception 'unknown event type %', t; end if;
  if ref is null or length(ref) = 0 or length(ref) > 200 then raise exception 'bad provider_ref'; end if;
  if amt is null or amt <= 0 or amt > 1000000000000 then raise exception 'bad amount_cents'; end if;
  if uid is null then raise exception 'bad user_id'; end if;

  insert into public.callback_events(provider, event_id, payload) values (p_provider, p_event_id, p_payload)
    on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return 'duplicate'; end if;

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

revoke all on function public.ingest_callback(text,text,jsonb,int) from public, anon, authenticated;
grant execute on function public.ingest_callback(text,text,jsonb,int) to service_role;

-- Dead letters are written outside the failed transaction, so they need their own function (direct table writes stay possible
-- for service_role, but a function keeps the shape and limits fixed).
create function public.park_dead_letter(p_provider text, p_event_id text, p_payload jsonb, p_error text) returns void
language sql security definer set search_path = '' as $$
  insert into public.dead_letter(provider, event_id, payload, error) values (p_provider, p_event_id, p_payload, left(p_error, 500));
$$;
revoke all on function public.park_dead_letter(text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.park_dead_letter(text,text,jsonb,text) to service_role;
