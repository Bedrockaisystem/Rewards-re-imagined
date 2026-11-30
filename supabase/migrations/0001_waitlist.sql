create extension if not exists citext with schema extensions;
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null unique,
  created_at timestamptz not null default now()
);
alter table public.waitlist enable row level security;
-- no policies: only the service role (server route) can read or write
