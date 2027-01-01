-- Apply once as postgres after 006. Coordinate the cutover with the app:
-- the previous service_role registration path stops working on commit.
begin;
set local lock_timeout = '5s';

alter table public.registrations add column if not exists user_id uuid;
do $$
begin
  if not exists (
    select from pg_constraint k
    where k.conrelid='public.registrations'::regclass and k.contype='f'
      and k.confrelid='auth.users'::regclass
      and k.conkey=array[(select attnum from pg_attribute where attrelid=k.conrelid and attname='user_id')]
      and k.confkey=array[(select attnum from pg_attribute where attrelid=k.confrelid and attname='id')]
      and k.confdeltype='n' and k.convalidated
  ) then
    if exists (select from pg_constraint k join pg_attribute a on a.attrelid=k.conrelid
      and a.attnum=any(k.conkey) where k.conrelid='public.registrations'::regclass
      and k.contype='f' and a.attname='user_id') then
      raise exception 'Review conflicting registration owner foreign key';
    end if;
    alter table public.registrations add constraint eventsphere_owner_fk
      foreign key(user_id) references auth.users(id) on delete set null;
  end if;
end $$;
-- No ownership backfill. Keep the normalized email index from 001.
create unique index eventsphere_event_owner on public.registrations(event_id,user_id)
  where user_id is not null;
create index eventsphere_owner_history on public.registrations(user_id,registered_at desc,id desc);

alter table public.registrations enable row level security;
revoke all on public.registrations from public,anon,authenticated;
-- The server now only reads counts and calls trending_events.
revoke all on public.events, public.registrations from service_role;
grant select on public.events, public.registrations to service_role;
grant select on public.registrations to authenticated;
drop policy if exists eventsphere_private_registrations on public.registrations;
-- The restrictive guard bounds any additional permissive policies.
create policy eventsphere_owner_guard on public.registrations as restrictive
  for all to authenticated,anon using(user_id=(select auth.uid())) with check(false);
create policy eventsphere_owner_read on public.registrations
  for select to authenticated using(user_id=(select auth.uid()));

-- Preserve the 006 before-insert trigger, also rejecting orphaned inserts.
create or replace function public.eventsphere_registration_guard() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.user_id is null or new.user_id is distinct from auth.uid() then
    raise insufficient_privilege;
  end if;
  perform from public.events where id=new.event_id and archived_at is null for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  return new;
end $$;

-- Keep the existing signature. p_email is a consistency check only.
create or replace function public.register_for_event(
  p_event_id uuid, p_full_name text, p_email text, p_phone text, p_city text,
  p_organization text, p_additional_requirements text, p_consent boolean
) returns table(registration_id uuid,registered_at timestamptz,status text)
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
  account_email text;
  ev public.events%rowtype;
begin
  select lower(trim(u.email)) into account_email from auth.users u
    where u.id=owner_id and u.email_confirmed_at is not null;
  if nullif(account_email,'') is null or lower(trim(p_email)) is distinct from account_email then
    raise exception 'ACCOUNT_REQUIRED';
  end if;
  if p_consent is not true then raise exception 'CONSENT_REQUIRED'; end if;
  if coalesce(length(trim(p_full_name)),0) not between 2 and 100
    or coalesce(p_phone,'') !~ '^[+]91[6-9][0-9]{9}$'
    or length(p_city)>80 or length(p_organization)>120 or length(p_additional_requirements)>500 then
    raise exception 'INVALID_DETAILS';
  end if;

  select * into ev from public.events where id=p_event_id for update;
  if not found or ev.archived_at is not null then raise exception 'EVENT_NOT_FOUND'; end if;
  if ev.start_time<=clock_timestamp() then raise exception 'EVENT_STARTED'; end if;
  if ev.registration_deadline<clock_timestamp() then raise exception 'REGISTRATION_CLOSED'; end if;
  if exists(select from public.registrations r where r.event_id=p_event_id
    and (r.user_id=owner_id or lower(trim(r.email))=account_email)) then
    raise exception 'ALREADY_REGISTERED';
  end if;
  if ev.capacity is not null and ev.capacity <= (select count(*) from public.registrations r
    where r.event_id=p_event_id and r.status='confirmed') then raise exception 'EVENT_FULL'; end if;

  return query
    insert into public.registrations as r
      (event_id,user_id,full_name,email,phone,city,organization,additional_requirements,consent,status,registered_at)
    values(p_event_id,owner_id,trim(p_full_name),account_email,p_phone,p_city,p_organization,
      p_additional_requirements,true,'confirmed',clock_timestamp())
    returning r.id,r.registered_at,r.status::text;
exception when unique_violation then raise exception 'ALREADY_REGISTERED';
end $$;

-- Archived event metadata is available only through the caller's existing booking.
-- Fetch one extra row to detect another page. No account or event selector.
create function public.my_registrations(p_filter text,p_page integer)
returns table(event_id uuid,title text,image_url text,category text,start_time timestamptz,
  venue text,city text,registered_at timestamptz,event_status text)
language sql stable security definer set search_path='' as $$
  select e.id,e.title::text,e.image_url::text,e.category::text,e.start_time,
    e.venue::text,e.city::text,r.registered_at,s.state
  from public.registrations r join public.events e on e.id=r.event_id
  cross join lateral (select case when e.archived_at is not null then 'archived'
    when e.start_time>now() then 'upcoming' when e.end_time>now() then 'ongoing'
    else 'finished' end as state) s
  where r.user_id=(select auth.uid()) and (p_filter='all' or s.state=p_filter)
  order by r.registered_at desc,r.id desc
  limit 11 offset (least(100000,greatest(1,p_page))-1)*10
$$;
revoke all on function public.register_for_event(uuid,text,text,text,text,text,text,boolean),
  public.my_registrations(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.register_for_event(uuid,text,text,text,text,text,text,boolean),
  public.my_registrations(text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
