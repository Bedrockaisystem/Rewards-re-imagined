-- Run as one statement; always rolls back. Expected: every flag true.
do $$
declare r text := ''; u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); s text; ub bigint; st text; n int;
begin
  s := public.ingest_callback('mock','e1', jsonb_build_object('type','pending','provider_ref','r1','user_id',u,'amount_cents',1000), 1000);
  r := r || 'pending_processed=' || (s = 'processed') || '; ';
  s := public.ingest_callback('mock','e1', jsonb_build_object('type','pending','provider_ref','r1','user_id',u,'amount_cents',1000), 1000);
  r := r || 'duplicate_event=' || (s = 'duplicate') || '; ';
  perform public.ingest_callback('mock','e2', jsonb_build_object('type','confirm','provider_ref','r1','user_id',u,'amount_cents',1000), 1000);
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  r := r || 'confirm_credits_900=' || (ub = 900) || '; ';
  perform public.ingest_callback('mock','e3', jsonb_build_object('type','confirm','provider_ref','r1','user_id',u,'amount_cents',1000), 1000);
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  r := r || 'second_confirm_event_no_double_credit=' || (ub = 900) || '; ';
  perform public.ingest_callback('mock','e4', jsonb_build_object('type','reverse','provider_ref','r1','user_id',u,'amount_cents',1000,'reason','reversed_fraud_check'), 1000);
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  r := r || 'reverse_zeroes=' || (ub = 0) || '; ';
  -- confirm arriving before pending, then reversal first for another ref
  perform public.ingest_callback('mock','e5', jsonb_build_object('type','confirm','provider_ref','r2','user_id',u2,'amount_cents',500), 1000);
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u2);
  r := r || 'confirm_without_pending=' || (ub = 450) || '; ';
  perform public.ingest_callback('mock','e6', jsonb_build_object('type','reverse','provider_ref','r3','user_id',u2,'amount_cents',300), 1000);
  perform public.ingest_callback('mock','e7', jsonb_build_object('type','confirm','provider_ref','r3','user_id',u2,'amount_cents',300), 1000);
  select status into st from public.earnings where provider_ref = 'r3';
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u2);
  r := r || 'reverse_first_stays_reversed=' || (st = 'reversed' and ub = 450) || '; ';
  begin perform public.ingest_callback('mock','e8', jsonb_build_object('type','confirm','provider_ref','r2','user_id',u2,'amount_cents',501), 1000); r := r || 'amount_mismatch_rejected=false; ';
  exception when others then r := r || 'amount_mismatch_rejected=true; '; end;
  begin perform public.ingest_callback('mock','e9', jsonb_build_object('type','confirm','provider_ref','r4','user_id',u2,'amount_cents',-5), 1000); r := r || 'negative_rejected=false; ';
  exception when others then r := r || 'negative_rejected=true; '; end;
  select count(*) into n from public.callback_events where event_id in ('e8','e9');
  r := r || 'failed_events_not_recorded=' || (n = 0) || '; ';
  begin set local role service_role; perform public.ingest_callback('mock','e10', jsonb_build_object('type','pending','provider_ref','r5','user_id',u2,'amount_cents',5), 1000); r := r || 'service_role_can_call=true; ';
  exception when others then r := r || 'service_role_can_call=false; '; end; reset role;
  begin set local role anon; perform public.ingest_callback('mock','e11', jsonb_build_object('type','pending','provider_ref','r6','user_id',u2,'amount_cents',5), 1000); r := r || 'anon_blocked=false; ';
  exception when others then r := r || 'anon_blocked=true; '; end; reset role;
  select count(*) into n from public.entries e where (select sum(amount_cents) from public.entries x where x.transaction_id = e.transaction_id) <> 0;
  r := r || 'all_balanced=' || (n = 0) || '; ';
  raise exception 'RESULT: %', r;
end $$;
