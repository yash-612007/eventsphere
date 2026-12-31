-- Run as postgres. Counts only, no attendee or account identifiers.
begin transaction read only;
select
 (select count(*) from public.events) as total,
 (select count(*) from public.events where archived_at is not null) as archived,
 (select count(*) from public.events where archived_at is null and start_time>now()) as upcoming,
 (select count(*) from public.events where archived_at is null and start_time<=now() and end_time>now()) as ongoing,
 (select count(*) from public.events where archived_at is null and end_time<=now()) as finished,
 (select count(*) from auth.users) as accounts,
 (select count(*) from public.registrations) as registrations,
 (select count(*) from public.speakers) as speakers,
 (select count(*) from public.event_speakers) as assignments,
 (select count(*)=4 and bool_and(relrowsecurity) from pg_class where oid in
 ('public.events'::regclass,'public.speakers'::regclass,'public.event_speakers'::regclass,'public.registrations'::regclass)) as rls_enabled,
 exists(select from pg_policy where polrelid='public.events'::regclass
   and polname='eventsphere_archive_visibility' and not polpermissive) as archive_restricted,
 exists(select from pg_trigger where tgrelid='public.registrations'::regclass
   and tgname='eventsphere_registration_guard' and tgenabled in ('O','A')) as archive_guard,
 (select bool_and(not has_any_column_privilege(r,t,'INSERT,UPDATE')
   and not has_table_privilege(r,t,'DELETE,TRUNCATE'))
   from (values ('anon'),('authenticated')) clients(r)
   cross join (values ('public.events'),('public.event_speakers'),('public.registrations')) tables(t)) as direct_writes_denied,
 (select bool_and(not has_function_privilege('anon',f,'EXECUTE')
   and has_function_privilege('authenticated',f,'EXECUTE'))
   from (values ('public.admin_stats()'),('public.admin_archive_event(uuid,boolean)'),
     ('public.admin_save_event(uuid,jsonb,uuid[])')) funcs(f)) as admin_rpc_grants,
 (select count(*)=2 from pg_policy where polrelid='public.speakers'::regclass
   and polname in ('speaker_create','speaker_edit')) as speaker_policies,
 (select bool_and(has_function_privilege(r,
   'public.register_for_event(uuid,text,text,text,text,text,text,boolean)','EXECUTE')=(r='service_role'))
   from (values ('anon'),('authenticated'),('service_role')) clients(r)) as registration_rpc_restricted;
rollback;
