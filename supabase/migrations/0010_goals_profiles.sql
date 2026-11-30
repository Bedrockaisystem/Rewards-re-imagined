-- Per-user goals and the 18+ confirmation. Server-only: RLS on, no policies, writes only via security-definer functions.
create table public.profiles (
  user_id uuid primary key,
  adult_confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.goals (
  user_id uuid primary key,
  label text not null check (length(label) between 1 and 80),
  target_cents bigint not null check (target_cents between 100 and 10000000),
  due_date date,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.goals enable row level security;
revoke insert, update, delete, truncate on public.profiles, public.goals from anon, authenticated, service_role;
revoke select on public.profiles, public.goals from anon, authenticated;

create function public.confirm_adult(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.profiles(user_id, adult_confirmed_at) values (p_user, now())
  on conflict (user_id) do update set adult_confirmed_at = coalesce(public.profiles.adult_confirmed_at, now());
$$;
create function public.set_goal(p_user uuid, p_label text, p_target bigint, p_due date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_label is null or length(trim(p_label)) = 0 or length(p_label) > 80 then raise exception 'bad label'; end if;
  if p_target is null or p_target < 100 or p_target > 10000000 then raise exception 'bad target'; end if;
  insert into public.goals(user_id, label, target_cents, due_date) values (p_user, trim(p_label), p_target, p_due)
  on conflict (user_id) do update set label = excluded.label, target_cents = excluded.target_cents, due_date = excluded.due_date, updated_at = now();
end $$;
revoke all on function public.confirm_adult(uuid), public.set_goal(uuid,text,bigint,date) from public, anon, authenticated;
grant execute on function public.confirm_adult(uuid), public.set_goal(uuid,text,bigint,date) to service_role;
