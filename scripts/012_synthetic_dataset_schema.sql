-- Phase 6, run once as postgres after 010. Never add this schema to exposed API schemas.
begin;
set local lock_timeout='5s';
create schema eventsphere_seed;
revoke all on schema eventsphere_seed from public,anon,authenticated,service_role;

-- Provenance stays separate: no rewrite of the original events or speakers.
create table eventsphere_seed.events (
  event_id uuid primary key references public.events(id) on delete restrict,
  origin text not null check(origin in ('original','v1','genuine')),
  seed_no integer unique check(seed_no between 1 and 1599),
  recorded_at timestamptz not null default now(),
  check((origin='v1')=(seed_no is not null))
);
create table eventsphere_seed.speakers (
  speaker_id uuid primary key references public.speakers(id) on delete restrict,
  origin text not null check(origin in ('original','v1','manual')),
  seed_no integer unique check(seed_no between 1 and 500),
  specialty text,
  check((origin='v1')=(seed_no is not null))
);
revoke all on all tables in schema eventsphere_seed from public,anon,authenticated,service_role;

-- Stop on an unfamiliar existing table instead of repurposing its contents.
do $$ begin
 if to_regclass('public.sample_profiles') is not null then
   raise exception 'Review pre-existing sample_profiles before applying Phase 6';
 end if;
end $$;
create table if not exists public.sample_profiles (
  id uuid primary key default gen_random_uuid(),
  seed_no integer not null unique check(seed_no between 1 and 20000),
  dataset text not null default 'eventsphere-v1' check(dataset='eventsphere-v1'),
  synthetic boolean not null default true check(synthetic),
  full_name text not null,
  email text not null unique check(email='demo.'||lpad(seed_no::text,5,'0')||'@example.com'),
  city text not null,
  organization text not null,
  occupation text not null,
  created_at timestamptz not null,
  search_text text generated always as (lower(full_name||' '||email||' '||city)) stored
);
alter table public.sample_profiles enable row level security;
revoke all on public.sample_profiles from public,anon,authenticated,service_role;
-- No client-facing table grants or policies. Only the checked, bounded RPC reads rows.
do $$
declare ext_schema text;
begin
  select n.nspname into ext_schema from pg_extension e join pg_namespace n on n.oid=e.extnamespace
    where e.extname='pg_trgm';
  if ext_schema is not null then
    -- This table has one bulk load and read-only browsing thereafter.
    execute format('create index sample_search_trgm on public.sample_profiles using gin(search_text %I.gin_trgm_ops) with (fastupdate=off)',ext_schema);
  end if;
end $$;

create function public.admin_sample_profiles(p_search text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  term text := lower(left(trim(coalesce(p_search,'')),80));
  total integer;
  page_no integer;
begin
  if not public.eventsphere_admin() then raise insufficient_privilege; end if;
  term := '%'||replace(replace(replace(term,'!','!!'),'%','!%'),'_','!_')||'%';
  select count(*) into total from public.sample_profiles where term='%%' or search_text like term escape '!';
  page_no := greatest(1,least(coalesce(p_page,1),(total+24)/25));
  return jsonb_build_object('total',total,'page',page_no,'rows',coalesce((
    select jsonb_agg(to_jsonb(p) order by p.seed_no) from (
      select seed_no,full_name,email,city,organization,occupation
      from public.sample_profiles where term='%%' or search_text like term escape '!'
      order by seed_no limit 25 offset (page_no-1)*25
    ) p
  ),'[]'::jsonb));
end $$;

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare samples bigint;
begin
 if not public.eventsphere_admin() then raise insufficient_privilege; end if;
 if to_regclass('public.sample_profiles') is not null then
   select count(*) into samples from public.sample_profiles;
 end if;
 return (select jsonb_build_object(
  'total', count(*), 'archived',count(archived_at),
  'upcoming',count(*) filter(where archived_at is null and start_time>now()),
  'ongoing',count(*) filter(where archived_at is null and start_time<=now() and end_time>now()),
  'finished',count(*) filter(where archived_at is null and end_time<=now()),
  'accounts',(select count(*) from auth.users),
  'samples',samples,
  'registrations',(select count(*) from public.registrations),
  'assignments',(select count(*) from public.event_speakers),
  'speakers',(select count(*) from public.speakers)) from public.events);
end $$;
revoke all on function public.admin_sample_profiles(text,integer),public.admin_stats()
 from public,anon,authenticated,service_role;
grant execute on function public.admin_sample_profiles(text,integer),public.admin_stats() to authenticated;
notify pgrst,'reload schema';
commit;
