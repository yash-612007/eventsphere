-- Read-only, as postgres after 012. Run before seeding for a baseline and after
-- 013 for verification. Before apply, original records have no provenance entries.
begin transaction isolation level repeatable read read only;
set local statement_timeout='60s';
set local timezone='Asia/Kolkata';
with inventory as (
  select e.*,k.origin,case when start_time>now() then 'upcoming'
    when end_time>now() then 'ongoing' else 'finished' end as phase
  from public.events e left join eventsphere_seed.events k on k.event_id=e.id
), demo as (
  select * from inventory where origin in ('original','v1')
), assignments as (
  select d.id,count(es.speaker_id) as n from demo d
    left join public.event_speakers es on es.event_id=d.id where d.origin='v1' group by d.id
), pages as materialized (
  select item->>'id' as id from generate_series(1,
    ceil((select count(*) from inventory where archived_at is null)/48.0)::int) p
  cross join lateral jsonb_array_elements(public.search_events(p_page=>p,p_size=>48)->'events') item
), profile_stats as (
  select count(*) as total,count(distinct email) as unique_emails,
    count(*)-count(distinct seed_no) as duplicate_keys,
    count(*) filter(where not synthetic or dataset<>'eventsphere-v1' or email not like '%@example.com') as invalid
  from public.sample_profiles
), speaker_stats as (
  select count(*) as total,count(*) filter(where k.origin in ('original','v1')) as synthetic,
    count(*) filter(where k.origin is null) as unclassified,
    count(*) filter(where k.origin='v1' and not exists(select from public.event_speakers es where es.speaker_id=s.id)) as unused
  from public.speakers s left join eventsphere_seed.speakers k on s.id=k.speaker_id
)
select
 now() as checked_at,
 (select row_to_json(p) from profile_stats p) as synthetic_profiles,
 exists(select from pg_index where indrelid='public.sample_profiles'::regclass
   and indisvalid and pg_get_indexdef(indexrelid) like '%gin_trgm_ops%') as optional_profile_trigram,
 (select count(*) from auth.users) as auth_accounts,
 (select count(*) from public.profiles) as real_profiles,
 (select count(*) from public.profiles p join public.sample_profiles s on p.id=s.id) as profile_id_overlap,
 (select count(*) from public.events) as all_events,
 (select count(*) from demo) as fictional_events,
 (select count(*) from demo where origin='v1') as generated_events,
 (select count(*) from inventory where origin is null) as unclassified_events,
 (select count(*) from inventory where origin='genuine') as genuine_events,
 (select count(*) from inventory where archived_at is null) as public_events,
 (select count(*) from inventory where archived_at is not null) as archived_events,
 (select jsonb_object_agg(phase,n) from (select phase,count(*) n from demo group by phase) t) as fictional_schedule,
 (select jsonb_object_agg(phase,n) from (select phase,count(*) n from inventory where archived_at is null group by phase) t) as public_schedule,
 (select jsonb_object_agg(category,n) from (select category,count(*) n from demo group by category) t) as fictional_categories,
 (select jsonb_object_agg(city,n) from (select city,count(*) n from demo group by city) t) as fictional_cities,
 (select count(*) from demo where coalesce(price,0)<=0) as free_events,
 (select count(*) from demo where price>0) as paid_events,
 (select count(*) from demo where is_featured) as featured_events,
 (select count(*) from demo where end_time::date>start_time::date and end_time-start_time<interval '24 hours') as overnight,
 (select count(*) from demo where end_time-start_time>=interval '24 hours') as multi_day,
 (select count(*) from inventory where start_time is null or end_time is null or start_time>=end_time
    or registration_deadline>start_time or price<0 or capacity<1) as invalid_events,
 (select row_to_json(s) from speaker_stats s) as speakers,
 (select count(distinct s.name) from public.speakers s join eventsphere_seed.speakers k
   on k.speaker_id=s.id where k.origin='v1') as unique_generated_speaker_names,
 (select count(*) from public.event_speakers) as total_assignments,
 (select count(*) from assignments where n not between 1 and 4) as invalid_generated_lineups,
 (select count(*) from (select es.event_id,split_part(s.name,' ',2) from public.event_speakers es
    join public.speakers s on s.id=es.speaker_id join demo d on d.id=es.event_id
    where d.origin='v1' group by 1,2 having count(*)>1) pairs) as shared_surname_groups,
 (select count(*)-count(distinct (event_id,speaker_id)) from public.event_speakers) as duplicate_assignments,
 (select duplicate_keys from profile_stats)
   +(select count(seed_no)-count(distinct seed_no) from eventsphere_seed.events)
   +(select count(seed_no)-count(distinct seed_no) from eventsphere_seed.speakers) as duplicate_seed_keys,
 (select count(*) from public.event_speakers es left join public.events e on e.id=es.event_id
   left join public.speakers s on s.id=es.speaker_id where e.id is null or s.id is null)
   +(select count(*) from public.registrations r left join public.events e on e.id=r.event_id
     left join auth.users u on u.id=r.user_id where e.id is null or (r.user_id is not null and u.id is null)) as orphaned_links,
 (select count(*) from public.registrations) registrations,
 (select count(*) from public.registrations where user_id is null) unassigned,
 (select count(user_id) from public.registrations) owned,
 (select bool_and(relrowsecurity) from pg_class where oid in ('public.sample_profiles'::regclass,
  'public.profiles'::regclass,'public.registrations'::regclass,'public.speakers'::regclass,
  'public.events'::regclass,'public.event_speakers'::regclass)) as rls_enabled,
 (select bool_and(not has_any_column_privilege(r,'public.sample_profiles','SELECT,UPDATE,INSERT')
   and not has_table_privilege(r,'public.sample_profiles','DELETE,TRUNCATE')
   and not has_schema_privilege(r,'eventsphere_seed','USAGE'))
   from (values('anon'),('authenticated')) clients(r)) as direct_access_denied,
 not has_function_privilege('anon','public.admin_sample_profiles(text,integer)','EXECUTE')
   and has_function_privilege('authenticated','public.admin_sample_profiles(text,integer)','EXECUTE')
   and (select prosecdef and prosrc like '%if not public.eventsphere_admin()%'
     from pg_proc where oid='public.admin_sample_profiles(text,integer)'::regprocedure) as admin_gate,
 (public.search_events()->>'total')::bigint=(select count(*) from inventory where archived_at is null)
   and (select count(*)=count(distinct id) from pages)
   and (select count(*) from pages)=(select count(*) from inventory where archived_at is null)
   and not exists(select from pages p left join inventory i on p.id=i.id::text where i.id is null or i.archived_at is not null)
   as public_pagination_ok,
 pg_size_pretty(pg_total_relation_size('public.sample_profiles')) as profile_storage,
 pg_size_pretty(pg_database_size(current_database())) as current_database_size;
rollback;
