-- Apply after 008. No table data, grants on tables or RLS policies are changed.
begin;
set local lock_timeout='5s';
-- 006 already covers start_time, active end_time and both assignment directions.
-- Inspect the live catalog too, since pre-existing indexes may use other names.
do $$
declare ext_schema text; field text; rel text;
begin
  foreach field in array array['category','city'] loop
    if not exists (select from pg_index where indrelid='public.events'::regclass
      and indisvalid and pg_get_indexdef(indexrelid,1,true) = format('lower(%s)',field)
      and (indpred is null or pg_get_expr(indpred,indrelid)='(archived_at IS NULL)')) then
      execute format('create index %I on public.events(lower(%I),start_time,id) where archived_at is null',
        'eventsphere_active_'||field,field);
    end if;
  end loop;
  if exists(select from pg_available_extensions where name='pg_trgm') then
    begin
      if not exists(select from pg_extension where extname='pg_trgm') then
        if to_regnamespace('extensions') is not null then
          create extension pg_trgm with schema extensions;
        else
          create extension pg_trgm;
        end if;
      end if;
    exception when insufficient_privilege then
      raise notice 'pg_trgm unavailable. Literal search still works without trigram indexes.';
    end;
  end if;
  select n.nspname into ext_schema from pg_extension e join pg_namespace n on n.oid=e.extnamespace
    where e.extname='pg_trgm';
  if ext_schema is not null then
    foreach rel in array array['events','speakers'] loop
      field := case when rel='events' then 'title' else 'name' end;
      if not exists(select from pg_index i join pg_opclass o on o.oid=i.indclass[0]
        where i.indrelid=to_regclass('public.'||rel) and i.indisvalid and o.opcname='gin_trgm_ops'
        and pg_get_indexdef(i.indexrelid,1,true)=field and (i.indpred is null or
          (rel='events' and pg_get_expr(i.indpred,i.indrelid)='(archived_at IS NULL)'))) then
        execute format('create index %I on public.%I using gin(%I %I.gin_trgm_ops) %s',
          'eventsphere_'||field||'_trgm',rel,field,ext_schema,
          case when rel='events' then 'where archived_at is null' else '' end);
      end if;
    end loop;
  end if;
end $$;

-- All parameters are data. Escape LIKE metacharacters with ! for literal substring matching.
create function public.search_events(
  p_title text default '', p_speaker text default '', p_status text default 'all',
  p_category text default '', p_city text default '', p_price text default '',
  p_from date default null, p_to date default null, p_sort text default 'earliest',
  p_page integer default 1, p_size integer default 12
) returns jsonb language sql stable security invoker set search_path='' as $$
with args as (
  select least(48,greatest(1,coalesce(p_size,12))) as size,
    replace(replace(replace(left(trim(p_title),80),'!','!!'),'%','!%'),'_','!_') as title_term,
    replace(replace(replace(left(trim(p_speaker),80),'!','!!'),'%','!%'),'_','!_') as speaker_term
), matches as materialized (
  select e.id,e.start_time,e.title,coalesce(e.price,0) as cost
  from public.events e cross join args a
  where e.archived_at is null
    and (a.title_term='' or e.title ilike '%'||a.title_term||'%' escape '!')
    and (a.speaker_term='' or exists (
      select from public.event_speakers es join public.speakers s on s.id=es.speaker_id
      where es.event_id=e.id and s.name ilike '%'||a.speaker_term||'%' escape '!'))
    and (p_category='' or lower(e.category)=lower(p_category))
    and (p_city='' or lower(e.city)=lower(p_city))
    and (p_price='' or (p_price='free' and coalesce(e.price,0)<=0) or (p_price='paid' and e.price>0))
    and (p_status='all' or (p_status='upcoming' and e.start_time>now())
      or (p_status='ongoing' and e.start_time<=now() and e.end_time>now())
      or (p_status='finished' and e.end_time<=now()))
    and (p_from is null or p_to is null or p_from<=p_to)
    and (p_from is null or e.end_time > (p_from::timestamp at time zone 'Asia/Kolkata'))
    and (p_to is null or e.start_time < ((p_to+1)::timestamp at time zone 'Asia/Kolkata'))
), bounds as (
  select total,size,least(greatest(1,p_page),greatest(1,(total+size-1)/size)) as page
  from (select count(*) as total from matches) c cross join args
), windowed as (
  select id,row_number() over w as pos from matches
  window w as (order by
    case when p_sort='latest' then start_time end desc,
    case when p_sort='az' then lower(title) end,
    case when p_sort='za' then lower(title) end desc,
    case when p_sort='low' then cost end,
    case when p_sort='high' then cost end desc,
    case when coalesce(p_sort,'') not in ('latest','az','za','low','high') then start_time end,
    id)
  order by pos
  limit (select size from bounds) offset (select (page-1)*size from bounds)
)
select jsonb_build_object('total',total,'page',page,'size',size,'events',coalesce((
  select jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'category',e.category,
    'city',e.city,'venue',e.venue,'image_url',e.image_url,'price',e.price,
    'start_time',e.start_time,'end_time',e.end_time) order by w.pos)
  from windowed w join public.events e on e.id=w.id
),'[]'::jsonb)) from bounds
$$;

create function public.upcoming_category_counts() returns table(category_key text,total bigint)
language sql stable security invoker set search_path='' as $$
  select lower(category),count(*) from public.events
  where archived_at is null and start_time>now() group by lower(category)
$$;

-- Only the existing server client may aggregate bookings. Return no attendee data.
create function public.trending_events() returns table(id uuid,title text,category text,city text)
language sql stable security invoker set search_path='' as $$
  select e.id,e.title::text,e.category::text,e.city::text
  from public.events e join public.registrations r on r.event_id=e.id and r.status='confirmed'
  where e.archived_at is null and e.end_time>now()
  group by e.id,e.title,e.category,e.city
  order by count(*) desc,e.id limit 3
$$;

revoke all on function public.search_events(text,text,text,text,text,text,date,date,text,integer,integer),
 public.upcoming_category_counts(),public.trending_events() from public,anon,authenticated,service_role;
grant execute on function public.search_events(text,text,text,text,text,text,date,date,text,integer,integer),
 public.upcoming_category_counts() to anon,authenticated;
grant execute on function public.trending_events() to service_role;
notify pgrst,'reload schema';
commit;
