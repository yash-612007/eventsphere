-- Fresh Supabase projects only. Run as postgres before 001, with signup disabled.
-- PostgreSQL supplies gen_random_uuid(). 010 manages optional pg_trgm.
begin;
set local lock_timeout = '5s';

do $$
begin
  if exists (select from auth.users) then
    raise exception 'Expected a fresh instance without Auth accounts';
  end if;
end $$;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  description text not null,
  image_url text,
  start_time timestamptz not null,
  end_time timestamptz not null,
  venue text not null,
  city text not null,
  organizer text not null,
  price numeric(10,2) not null default 0 check (price >= 0),
  capacity integer not null check (capacity > 0),
  registration_deadline timestamptz not null,
  highlights text[] default '{}'::text[],
  is_featured boolean default false,
  created_at timestamptz default now(),
  constraint events_check check (end_time > start_time),
  constraint events_check1 check (registration_deadline <= start_time)
);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  full_name text not null check (length(trim(full_name)) >= 2),
  email text not null,
  phone text not null,
  city text,
  organization text,
  additional_requirements text,
  consent boolean not null check (consent = true),
  status text not null default 'confirmed' check (status in ('confirmed','cancelled')),
  registered_at timestamptz default now()
);

-- 001 owns normalized email uniqueness, 006 archive and 008 account ownership.
-- 006's (start_time desc,id) also supports start_time scans.
create index events_category_idx on public.events(category);

alter table public.events enable row level security;
alter table public.registrations enable row level security;
revoke all on public.events, public.registrations from public, anon, authenticated, service_role;
revoke create on schema public from public, anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- No client access until 001 installs policies and grants in one transaction.
commit;
