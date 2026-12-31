-- Read-only checks for the Supabase SQL editor. No attendee records returned.
select tablename, rowsecurity
from pg_tables
where schemaname = 'public' and tablename in ('events', 'registrations');

select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename in ('events', 'registrations');

select role_name,
  has_table_privilege(role_name, 'public.events', 'SELECT') as read_events,
  has_any_column_privilege(role_name, 'public.registrations', 'SELECT') as read_attendees,
  has_any_column_privilege(role_name, 'public.registrations', 'INSERT') as insert_attendees,
  has_function_privilege(role_name,
    'public.register_for_event(uuid,text,text,text,text,text,text,boolean)',
    'EXECUTE') as call_registration
from (values ('anon'), ('authenticated'), ('service_role')) as roles(role_name);
