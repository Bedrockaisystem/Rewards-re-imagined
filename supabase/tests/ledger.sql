-- Run as one statement. Always rolls back (raises RESULT at the end), so no test data persists.
-- Expected: every flag true (idempotent_same_tx, entries_written_once, update/delete/truncate_blocked, unbalanced_blocked, empty_blocked, replay_diff_blocked, late_entries_blocked, dup_platform_blocked, account_edit_blocked)
do $$
declare a uuid; b uuid; tx uuid; tx2 uuid; r text := ''; n int; e jsonb;
begin
  insert into public.accounts(kind) values ('platform_revenue') returning id into a;
  insert into public.accounts(kind, user_id) values ('user', gen_random_uuid()) returning id into b;
  e := jsonb_build_array(jsonb_build_object('account_id', a, 'amount_cents', -500), jsonb_build_object('account_id', b, 'amount_cents', 500));
  tx := public.post_transaction('k1','earn', e);
  tx2 := public.post_transaction('k1','earn', e);
  r := r || 'idempotent_same_tx=' || (tx = tx2) || '; ';
  select count(*) into n from public.entries where transaction_id = tx;
  r := r || 'entries_written_once=' || (n = 2) || '; ';
  begin update public.entries set amount_cents = 1 where transaction_id = tx; r := r || 'update_blocked=false; ';
  exception when others then r := r || 'update_blocked=true; '; end;
  begin delete from public.entries where transaction_id = tx; r := r || 'delete_blocked=false; ';
  exception when others then r := r || 'delete_blocked=true; '; end;
  begin truncate public.entries; r := r || 'truncate_blocked=false; ';
  exception when others then r := r || 'truncate_blocked=true; '; end;
  begin
    insert into public.transactions(idempotency_key, kind) values ('bad','x') returning id into tx2;
    insert into public.entries(transaction_id, account_id, amount_cents) values (tx2, a, 100);
    set constraints entries_balanced immediate;
    r := r || 'unbalanced_blocked=false; ';
  exception when others then r := r || 'unbalanced_blocked=true; '; end;
  begin perform public.post_transaction('empty','x','[]'::jsonb); r := r || 'empty_blocked=false; ';
  exception when others then r := r || 'empty_blocked=true; '; end;
  begin perform public.post_transaction('k1','earn', jsonb_build_array(jsonb_build_object('account_id', a, 'amount_cents', -900), jsonb_build_object('account_id', b, 'amount_cents', 900))); r := r || 'replay_diff_blocked=false; ';
  exception when others then r := r || 'replay_diff_blocked=true; '; end;
  begin
    insert into public.transactions(idempotency_key, kind, created_txid) values ('old','x', 0) returning id into tx2;
    insert into public.entries(transaction_id, account_id, amount_cents) values (tx2, a, -5), (tx2, b, 5);
    r := r || 'late_entries_blocked=false; ';
  exception when others then r := r || 'late_entries_blocked=true; '; end;
  begin insert into public.accounts(kind) values ('platform_revenue'); r := r || 'dup_platform_blocked=false; ';
  exception when others then r := r || 'dup_platform_blocked=true; '; end;
  begin update public.accounts set user_id = gen_random_uuid() where id = b; r := r || 'account_edit_blocked=false; ';
  exception when others then r := r || 'account_edit_blocked=true; '; end;
  raise exception 'RESULT: %', r;
end $$;
