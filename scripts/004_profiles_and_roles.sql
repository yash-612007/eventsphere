-- Run once as postgres. Unexpected existing objects abort the transaction.
begin;
set local lock_timeout = '5s';

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (char_length(full_name) <= 100),
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated, service_role;
grant select on public.profiles to authenticated;
create policy eventsphere_read_own_profile on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Supabase Auth calls the trigger. No client may invoke this function directly.
create function public.eventsphere_create_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, nullif(left(trim(new.raw_user_meta_data ->> 'full_name'),100),''), 'user');
  return new;
end;
$$;

revoke all on function public.eventsphere_create_profile()
  from public, anon, authenticated, service_role;
create trigger eventsphere_create_profile
  after insert on auth.users
  for each row execute function public.eventsphere_create_profile();

-- Cover any real accounts created since the audit. No existing row is updated.
insert into public.profiles (id, full_name, role)
select id, nullif(left(trim(raw_user_meta_data ->> 'full_name'),100),''), 'user'
from auth.users
on conflict (id) do nothing;

notify pgrst, 'reload schema';
commit;
