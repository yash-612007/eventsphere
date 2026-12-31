-- Run as postgres after 004 and again after signup / promotion.
-- One row of aggregate counts and security checks. No account details.
begin transaction isolation level repeatable read read only;
select
  (select count(*) from auth.users) as auth_accounts,
  (select count(*) from public.profiles where role='user') as public_users,
  (select count(*) from public.profiles where role='admin') as admins,
  (select count(*) from auth.users u left join public.profiles p on p.id=u.id
    where p.id is null) as missing_profiles,
  (select count(*) from public.events) as events,
  (select count(*) from public.registrations) as registrations,
  (select relrowsecurity from pg_class where oid='public.profiles'::regclass) as rls_enabled,
  (select count(*)=1 and bool_and(polname='eventsphere_read_own_profile'
    and polcmd='r' and pg_get_expr(polqual,polrelid) like '%auth.uid()%')
    from pg_policy where polrelid='public.profiles'::regclass) as own_read_policy,
  exists (select from pg_trigger t join pg_proc f on f.oid=t.tgfoid
    where t.tgrelid='auth.users'::regclass and t.tgname='eventsphere_create_profile'
      and t.tgenabled in ('O','A') and f.prosecdef
      and f.oid='public.eventsphere_create_profile()'::regprocedure) as trigger_enabled,
  has_table_privilege('authenticated','public.profiles','SELECT') as authenticated_read,
  not has_any_column_privilege('anon','public.profiles','SELECT') as anonymous_read_denied,
  (select bool_and(
    not has_any_column_privilege(r,'public.profiles','INSERT, UPDATE')
    and not has_table_privilege(r,'public.profiles','DELETE, TRUNCATE')
    and not has_function_privilege(r,'public.eventsphere_create_profile()','EXECUTE')
  ) from (values ('anon'),('authenticated')) clients(r)) as client_mutations_denied;
rollback;
