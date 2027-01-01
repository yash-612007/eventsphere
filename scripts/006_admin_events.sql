-- Apply once as postgres after 004. Abort on schema conflicts.
begin;
set local lock_timeout='5s';
alter table public.events add column archived_at timestamptz;
create table public.speakers (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 120),
 biography text not null default '' check(length(biography)<=3000),
 designation text not null default '' check(length(designation)<=150),
 organization text not null default '' check(length(organization)<=150),
 image_url text check(image_url like 'https://%' and length(image_url)<=2048)
);
create table public.event_speakers (
 event_id uuid references public.events(id) on delete restrict,
 speaker_id uuid references public.speakers(id) on delete restrict,
 primary key(event_id,speaker_id)
);
create index event_speakers_reverse on public.event_speakers(speaker_id,event_id);
create index speakers_by_name on public.speakers(name,id);
create index speakers_name_prefix on public.speakers(lower(name) text_pattern_ops);
create index events_admin_order on public.events(start_time desc,id);
create index events_active_end on public.events(end_time) where archived_at is null;
create index registrations_confirmed_event on public.registrations(event_id) where status='confirmed';

create function public.eventsphere_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=auth.uid() and role='admin')
$$;
revoke all on function public.eventsphere_admin() from public,anon,authenticated,service_role;
grant execute on function public.eventsphere_admin() to anon, authenticated;

alter table public.events enable row level security;
alter table public.speakers enable row level security;
alter table public.event_speakers enable row level security;
revoke all on public.events, public.speakers, public.event_speakers from public,anon,authenticated,service_role;
-- Retain only the historical registration RPC's event privileges until 008.
grant select, update(capacity) on public.events to service_role;
grant select on public.events, public.speakers, public.event_speakers to anon,authenticated;
grant insert(name,biography,designation,organization,image_url),
 update(name,biography,designation,organization,image_url) on public.speakers to authenticated;
-- Limit even pre-existing permissive SELECT policies. Keep 001's public read grant.
create policy eventsphere_archive_visibility on public.events as restrictive
 for select to anon,authenticated using(archived_at is null or (select public.eventsphere_admin()));
create policy assignment_read on public.event_speakers for select to anon,authenticated
 using(exists(select from public.events e where e.id=event_id));
create policy speaker_read on public.speakers for select to anon,authenticated
 using((select public.eventsphere_admin()) or exists(
 select from public.event_speakers es where es.speaker_id=speakers.id));
create policy speaker_create on public.speakers for insert to authenticated
 with check((select public.eventsphere_admin()));
create policy speaker_edit on public.speakers for update to authenticated
 using((select public.eventsphere_admin())) with check((select public.eventsphere_admin()));

-- 001 still locks the event, checks availability, and inserts as service_role.
-- Guard the final insert too, including direct calls that bypass the website.
create function public.eventsphere_registration_guard() returns trigger
language plpgsql set search_path='' as $$
begin
 perform from public.events where id=new.event_id and archived_at is null for update;
 if not found then raise exception 'EVENT_NOT_FOUND'; end if;
 return new;
end $$;
revoke all on function public.eventsphere_registration_guard() from public,anon,authenticated,service_role;
create trigger eventsphere_registration_guard before insert on public.registrations
 for each row execute function public.eventsphere_registration_guard();

create function public.admin_save_event(target uuid, fields jsonb, speakers_list uuid[])
returns uuid language plpgsql security definer set search_path='' as $$
declare
 e public.events%rowtype;
 saved uuid;
begin
 if not public.eventsphere_admin() then raise insufficient_privilege; end if;
 -- Map only the editable fields. Ignore caller-supplied identity and archive state.
 e := jsonb_populate_record(null::public.events, fields - array['id','archived_at','created_at']);
 if nullif(trim(e.title),'') is null or nullif(trim(e.description),'') is null
    or nullif(trim(e.category),'') is null or nullif(trim(e.city),'') is null
    or nullif(trim(e.venue),'') is null or nullif(trim(e.organizer),'') is null
    or e.start_time is null or e.end_time is null or e.start_time>=e.end_time
    or e.registration_deadline>e.start_time or e.price<0 or e.capacity<1
    or speakers_list is null then raise exception 'INVALID_EVENT'; end if;
 if target is null then
   insert into public.events(id,title,category,description,image_url,start_time,end_time,
     venue,city,organizer,price,capacity,registration_deadline,highlights,is_featured)
   values(gen_random_uuid(),e.title,e.category,e.description,e.image_url,e.start_time,e.end_time,
     e.venue,e.city,e.organizer,e.price,e.capacity,e.registration_deadline,e.highlights,e.is_featured)
   returning id into saved;
 else
   -- Same lock order as register_for_event. Count in a fresh statement after waiting.
   perform from public.events where id=target for update;
   if not found then raise exception 'EVENT_NOT_FOUND'; end if;
   if e.capacity is not null and e.capacity < (select count(*) from public.registrations
      where event_id=target and status='confirmed') then raise exception 'BELOW_BOOKINGS'; end if;
   update public.events set title=e.title, category=e.category, description=e.description,
    image_url=e.image_url,start_time=e.start_time,end_time=e.end_time,venue=e.venue,
    city=e.city,organizer=e.organizer,price=e.price,capacity=e.capacity,
    registration_deadline=e.registration_deadline,highlights=e.highlights,is_featured=e.is_featured
   where id=target;
   saved := target;
   delete from public.event_speakers where event_id=saved and not(speaker_id=any(speakers_list));
 end if;
 insert into public.event_speakers(event_id,speaker_id)
 select saved,s from unnest(speakers_list) s on conflict do nothing;
 return saved;
end $$;

create function public.admin_archive_event(target uuid, archived boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.eventsphere_admin() then raise insufficient_privilege; end if;
 update public.events set archived_at=case when archived then now() end where id=target;
 if not found then raise exception 'EVENT_NOT_FOUND'; end if;
end $$;

create function public.admin_stats() returns jsonb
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
  'speakers',(select count(*) from public.speakers)) from public.events);
end $$;

revoke all on function public.admin_stats(),public.admin_save_event(uuid,jsonb,uuid[]),
 public.admin_archive_event(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.admin_stats(),public.admin_save_event(uuid,jsonb,uuid[]),
 public.admin_archive_event(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
