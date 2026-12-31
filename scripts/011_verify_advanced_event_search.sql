-- Run as postgres after 010. One read-only report, no record contents.
-- NULL for a data-dependent probe means no suitable public example was found.
begin transaction isolation level repeatable read read only;
set local statement_timeout='30s';
with visible as materialized (
  select * from public.events where archived_at is null
), sample as (
  select e.*, (e.start_time at time zone 'Asia/Kolkata')::date as day
  from visible e order by e.id limit 1
), speaker as (
  select e.id,left(trim(e.title),80) as title,trim(left(trim(s.name),4)) as fragment
  from visible e join public.event_speakers es on es.event_id=e.id
    join public.speakers s on s.id=es.speaker_id order by e.id,s.id limit 1
), multi as (
  select e.id from visible e where (e.start_time at time zone 'Asia/Kolkata')::date
    < (e.end_time at time zone 'Asia/Kolkata')::date and
    (e.end_time at time zone 'Asia/Kolkata')::time > time '00:00' limit 1
), indexes as (
  select i.indrelid::regclass as rel, pg_get_indexdef(i.indexrelid) as def
  from pg_index i where i.indisvalid and i.indisready
), funcs as (
  select * from pg_proc where oid in (
    'public.search_events(text,text,text,text,text,text,date,date,text,integer,integer)'::regprocedure,
    'public.upcoming_category_counts()'::regprocedure)
), sort_checks as (
  select mode, array(select item->>'id'
      from jsonb_array_elements(public.search_events(p_sort=>mode)->'events') item) as actual,
    array(select id::text from visible order by
      case when mode='earliest' then start_time end,
      case when mode='latest' then start_time end desc,
      case when mode='az' then lower(title) end,
      case when mode='za' then lower(title) end desc,
      case when mode='low' then coalesce(price,0) end,
      case when mode='high' then coalesce(price,0) end desc,id limit 12) as expected
  from (values ('earliest'),('latest'),('az'),('za'),('low'),('high')) sorts(mode)
), first_page as (
  select public.search_events() as result
), all_rows as materialized (
  select value->>'id' as id, (value->>'start_time')::timestamptz as starts,
    p.n, item.ord
  from generate_series(1,ceil((select count(*) from visible)/48.0)::int) p(n)
    cross join lateral jsonb_array_elements(public.search_events(p_page=>p.n,p_size=>48)->'events')
      with ordinality item(value,ord)
)
select
 (select count(*) from visible) as public_total,
 (select count(*) from visible)=(result->>'total')::bigint as exact_total,
 (select count(*) from all_rows)=(select count(*) from visible)
   and (select count(distinct id) from all_rows)=(select count(*) from visible)
   and not exists(select from all_rows a left join visible e on e.id=a.id::uuid where e.id is null)
   as complete_unique_unarchived_pages,
 jsonb_array_length(result->'events')=least(12,(select count(*) from visible))
   and (public.search_events(p_size=>999)->>'size')::int=48 as page_limits,
 not exists(select from (select starts,lag(starts) over(order by n,ord) prev from all_rows) x
   where prev>starts) as earliest_order,
 (select bool_and(actual=expected) from sort_checks) as six_sort_orders,
 (select (public.search_events(p_title=>upper(left(trim(s.title),40)))->>'total')::bigint=
   (select count(*) from visible v where strpos(lower(v.title),lower(trim(left(trim(s.title),40))))>0) from sample s) as title_match,
 (select (public.search_events(p_title=>s.title,p_speaker=>upper(s.fragment))->>'total')::bigint=
   (select count(distinct v.id) from visible v join public.event_speakers es on es.event_id=v.id
    join public.speakers sp on sp.id=es.speaker_id where strpos(lower(v.title),lower(s.title))>0
    and strpos(lower(sp.name),lower(s.fragment))>0) from speaker s) as combined_speaker_dedup,
 (select bool_and((public.search_events(p_from=>s.day,p_to=>s.day+d)->>'total')::bigint=
   (select count(*) from visible v where v.end_time>(s.day::timestamp at time zone 'Asia/Kolkata')
    and v.start_time<((s.day+d+1)::timestamp at time zone 'Asia/Kolkata')))
   from sample s cross join (values (0),(3)) days(d)) as day_and_range,
 (select (public.search_events(p_from=>day,p_to=>day)->>'total')::bigint=
    (select count(*) from visible where end_time>(day::timestamp at time zone 'Asia/Kolkata')
     and start_time<((day+1)::timestamp at time zone 'Asia/Kolkata'))
    from (select (end_time at time zone 'Asia/Kolkata')::date as day from visible join multi using(id)) m)
   as overnight_overlap,
 (public.search_events(p_status=>'upcoming')->>'total')::bigint=(select count(*) from visible where start_time>now())
   and (public.search_events(p_status=>'ongoing')->>'total')::bigint=(select count(*) from visible where start_time<=now() and end_time>now())
   and (public.search_events(p_status=>'finished')->>'total')::bigint=(select count(*) from visible where end_time<=now())
   as status_counts,
 (select coalesce(sum(total),0) from public.upcoming_category_counts())=
   (select count(*) from visible where start_time>now()) as upcoming_categories,
 (select count(*)=2 and bool_and(not prosecdef and has_function_privilege('anon',oid,'EXECUTE')
    and has_function_privilege('authenticated',oid,'EXECUTE') and exists
      (select from unnest(proconfig) setting where setting like 'search_path=%')) from funcs) as public_invoker_grants,
 (select bool_and(not has_function_privilege(r,'public.trending_events()','EXECUTE'))
   from (values('anon'),('authenticated')) clients(r))
   and has_function_privilege('service_role','public.trending_events()','EXECUTE') as private_trending,
 (select bool_and(relrowsecurity) from pg_class where oid in ('public.events'::regclass,'public.speakers'::regclass,
  'public.event_speakers'::regclass,'public.registrations'::regclass,'public.profiles'::regclass))
  and not has_any_column_privilege('anon','public.registrations','SELECT')
  and not has_any_column_privilege('anon','public.profiles','SELECT')
  and exists(select from pg_policy where polrelid='public.events'::regclass
    and polname='eventsphere_archive_visibility' and not polpermissive)
  and exists(select from pg_policy where polrelid='public.registrations'::regclass
    and polname='eventsphere_owner_guard' and not polpermissive) as rls_guards,
 (select bool_or(def like '%(start_time%') and bool_or(def like '%(end_time%')
   and bool_or(def like '%lower(%category%') and bool_or(def like '%lower(%city%')
   from indexes where rel='public.events'::regclass) as event_indexes,
 (select bool_or(def like '%(event_id, speaker_id)%') and bool_or(def like '%(speaker_id, event_id)%')
   from indexes where rel='public.event_speakers'::regclass) as relationship_indexes,
 exists(select from pg_extension where extname='pg_trgm') as trigrams_available,
 exists(select from indexes where rel='public.events'::regclass and def like '%title%gin_trgm_ops%')
   and exists(select from indexes where rel='public.speakers'::regclass and def like '%name%gin_trgm_ops%')
   as trigram_indexes
from first_page;
rollback;
