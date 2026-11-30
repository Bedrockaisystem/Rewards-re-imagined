-- Run as one statement; always rolls back. Expected: every flag true.
do $$
declare r text := ''; u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); j jsonb; p1 uuid; p2 uuid; p3 uuid; ub bigint; cb bigint; xb bigint; n int; clr uuid; ext uuid;
begin
  perform public.ingest_callback('mock','pe1', jsonb_build_object('type','confirm','provider_ref','pr1','user_id',u,'amount_cents',1000), 1000);  -- user gets 900
  clr := public.get_or_create_account('payout_clearing'); ext := public.get_or_create_account('external_payout');
  j := public.request_payout_v2(u, 500, 'k1', 100); p1 := (j->>'id')::uuid;
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  select balance_cents into cb from public.account_balances where account_id = clr;
  r := r || 'request_moves_to_clearing=' || (ub = 400 and cb = 500 and j->>'status' = 'requested') || '; ';
  j := public.request_payout_v2(u, 500, 'k1', 100);
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  r := r || 'same_key_replay_no_double_debit=' || ((j->>'id')::uuid = p1 and ub = 400) || '; ';
  begin perform public.request_payout_v2(u, 501, 'k1', 100); r := r || 'key_reuse_different_amount_rejected=false; ';
  exception when others then r := r || 'key_reuse_different_amount_rejected=true; '; end;
  -- another user using the same key string gets their own, independent payout (no cross-user collision or leak)
  perform public.ingest_callback('mock','pe2', jsonb_build_object('type','confirm','provider_ref','pr2','user_id',u2,'amount_cents',1000), 1000);
  j := public.request_payout_v2(u2, 500, 'k1', 100);
  r := r || 'keys_are_per_user=' || ((j->>'id')::uuid <> p1) || '; ';
  begin perform public.request_payout_v2(u, 500, 'k2', 100); r := r || 'overdraw_rejected=false; ';
  exception when others then r := r || 'overdraw_rejected=true; '; end;
  begin perform public.request_payout_v2(u, 50, 'k3', 100); r := r || 'below_min_rejected=false; ';
  exception when others then r := r || 'below_min_rejected=true; '; end;
  r := r || 'begin_send_true_once=' || (public.begin_send(p1) and not public.begin_send(p1)) || '; ';
  perform public.settle_payout_v2(p1, 'prov-1');
  select balance_cents into cb from public.account_balances where account_id = clr;
  r := r || 'settle_clears_user1=' || (cb = 500) || '; ';  -- clearing still holds user2's 500
  r := r || 'settle_twice_noop=' || (public.settle_payout_v2(p1, 'prov-1') is null) || '; ';
  begin perform public.fail_payout_v2(p1, 'x', 'ev'); r := r || 'fail_after_settle_rejected=false; ';
  exception when others then r := r || 'fail_after_settle_rejected=true; '; end;
  begin perform public.fail_payout_v2(p1, 'x', ''); r := r || 'fail_needs_evidence=false; ';
  exception when others then r := r || 'fail_needs_evidence=true; '; end;
  j := public.request_payout_v2(u, 400, 'k5', 100); p2 := (j->>'id')::uuid;
  perform public.begin_send(p2); perform public.mark_payout_review(p2);
  j := public.request_payout_v2(u, 400, 'k5', 100);
  r := r || 'review_flag_visible_on_replay=' || (j->>'status' = 'pending_review') || '; ';
  r := r || 'review_does_not_refund=' || ((select balance_cents from public.account_balances where account_id = public.get_or_create_account('user', u)) = 0) || '; ';
  perform public.fail_payout_v2(p2, 'provider_declined', 'prov-decline-9');
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  r := r || 'fail_refunds_exactly=' || (ub = 400) || '; ';
  r := r || 'fail_twice_noop=' || (public.fail_payout_v2(p2, 'again', 'ev') is null) || '; ';
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  r := r || 'fail_twice_no_double_refund=' || (ub = 400) || '; ';
  -- provider later reports it was actually sent: user is debited again, balance may go negative
  perform public.settle_payout_v2(p2, 'prov-late-9');
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  r := r || 'late_settle_after_fail_debits_user=' || (ub = 0 and (select late_settled from public.payouts where id = p2)) || '; ';
  -- reversal after withdrawal drives the balance negative (by policy), books stay balanced
  perform public.ingest_callback('mock','pe3', jsonb_build_object('type','reverse','provider_ref','pr1','user_id',u,'amount_cents',1000), 1000);
  select balance_cents into ub from public.account_balances where account_id = public.get_or_create_account('user', u);
  r := r || 'reversal_after_payout_goes_negative=' || (ub = -900) || '; ';
  r := r || 'evidence_and_provider_ref_both_kept=' || ((select evidence_ref = 'prov-decline-9' and provider_ref = 'prov-late-9' from public.payouts where id = p2)) || '; ';
  r := r || 'attention_view_has_late_settled=' || (exists (select 1 from public.payouts_needing_attention where id = p2)) || '; ';
  r := r || 'negative_balances_has_user=' || (exists (select 1 from public.negative_balances where user_id = u and balance_cents = -900)) || '; ';
  begin set local role service_role; perform public.request_payout_v2(u2, 100, 'k6', 100); r := r || 'service_role_can_request=true; ';
  exception when others then r := r || 'service_role_can_request=false; '; end; reset role;
  begin set local role service_role; perform public.request_payout(u2, 100, 'old', 100); r := r || 'v1_blocked=false; ';
  exception when others then r := r || 'v1_blocked=true; '; end; reset role;
  begin set local role anon; perform public.request_payout_v2(u2, 100, 'k7', 100); r := r || 'anon_blocked=false; ';
  exception when others then r := r || 'anon_blocked=true; '; end; reset role;
  begin set local role service_role; insert into public.payouts(user_id, amount_cents, idempotency_key) values (u, 1, 'forge'); r := r || 'direct_payout_insert_blocked=false; ';
  exception when others then r := r || 'direct_payout_insert_blocked=true; '; end; reset role;
  select count(*) into n from public.entries e where (select sum(amount_cents) from public.entries x where x.transaction_id = e.transaction_id) <> 0;
  r := r || 'all_balanced=' || (n = 0) || '; ';
  raise exception 'RESULT: %', r;
end $$;
