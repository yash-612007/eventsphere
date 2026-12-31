-- Read-only post-008 checks. Compare counts to the pre-migration baseline.
-- 002 and 007 describe previous grants and are superseded for registrations.
begin transaction isolation level repeatable read read only;
with attrs as (
  select attnum,atttypid,attnotnull from pg_attribute
  where attrelid='public.registrations'::regclass and attname='user_id' and not attisdropped
), idx as (
  select c.relname,i.indisunique,pg_get_indexdef(i.indexrelid) as definition
  from pg_index i join pg_class c on c.oid=i.indexrelid
  where i.indrelid='public.registrations'::regclass and i.indisvalid and i.indisready
), policies as (
  select polname,polpermissive,polcmd,pg_get_expr(polwithcheck,polrelid) as check_expr
  from pg_policy where polrelid='public.registrations'::regclass
    and 'authenticated'::regrole=any(polroles)
    and pg_get_expr(polqual,polrelid) like '%user_id = %auth.uid()%'
), rpc as (
  select p.* from pg_proc p where p.oid in (
    'public.register_for_event(uuid,text,text,text,text,text,text,boolean)'::regprocedure,
    'public.my_registrations(text,integer)'::regprocedure)
)
select
 (select count(*) from public.events) events,
 (select count(*) from public.registrations) registrations,
 (select count(*) from public.registrations where user_id is null) unassigned,
 (select count(*) from public.registrations where user_id is not null) owned,
 exists(select from attrs where atttypid='uuid'::regtype and not attnotnull) nullable_uuid,
 exists(select from pg_constraint k,attrs a where k.conrelid='public.registrations'::regclass
   and k.contype='f' and k.convalidated and k.conkey=array[a.attnum]
   and k.confrelid='auth.users'::regclass and k.confdeltype='n'
   and k.confkey=array[(select attnum from pg_attribute where attrelid=k.confrelid and attname='id')]) owner_fk,
 exists(select from idx where relname='eventsphere_event_owner' and indisunique
   and definition like '%(event_id, user_id)%WHERE (user_id IS NOT NULL)%') unique_owner,
 exists(select from idx where relname='eventsphere_registration_email_idx' and indisunique
   and definition ilike '%event_id%lower%trim%email%') unique_email,
 exists(select from idx where relname='eventsphere_owner_history'
   and definition like '%(user_id, registered_at DESC, id DESC)%') history_index,
 (select relrowsecurity from pg_class where oid='public.registrations'::regclass) rls_enabled,
 exists(select from policies where polname='eventsphere_owner_guard' and not polpermissive
   and polcmd='*' and check_expr='false') restrictive_guard,
 exists(select from policies where polname='eventsphere_owner_read' and polpermissive and polcmd='r') owner_read,
 not has_any_column_privilege('anon','public.registrations','SELECT')
   and has_table_privilege('authenticated','public.registrations','SELECT') read_grants,
 (select bool_and(not has_any_column_privilege(r,'public.registrations','UPDATE,INSERT')
   and not has_table_privilege(r,'public.registrations','DELETE,TRUNCATE'))
   from (values ('anon'),('authenticated'),('service_role')) roles(r)) direct_writes_denied,
 (select count(*)=2 and bool_and(prosecdef and prosrc like '%auth.uid()%'
   and has_function_privilege('authenticated',oid,'EXECUTE')
   and not has_function_privilege('anon',oid,'EXECUTE')
   and not has_function_privilege('service_role',oid,'EXECUTE')) from rpc) rpc_restricted,
 exists(select from pg_trigger where tgrelid='public.registrations'::regclass
   and tgname='eventsphere_registration_guard' and tgenabled in ('O','A')) insert_guard;
rollback;
