-- EventSphere Phase 1. Run the entire file as postgres in Supabase SQL Editor.
-- One report. No row samples, auth identities, defaults, raw policy expressions,
-- function bodies, trigger arguments, or index/constraint literals are returned.
-- Object names are schema metadata. Review them before sharing outside the team.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
SET LOCAL search_path = pg_catalog;
-- Fail instead of silently counting a subset under RLS.
SET LOCAL row_security = off;

WITH targets(label, count_sql) AS (
  -- Only fixed aggregate queries. Never interpolate catalog or user data into SQL.
  VALUES
    ('public.events', 'SELECT count(*) AS n FROM public.events'),
    ('public.registrations', 'SELECT count(*) AS n FROM public.registrations'),
    ('public.profiles', 'SELECT count(*) AS n FROM public.profiles'),
    ('public.sample_profiles', 'SELECT count(*) AS n FROM public.sample_profiles'),
    ('auth.users', 'SELECT count(*) AS n FROM auth.users')
), relations AS (
  SELECT t.*, c.oid, c.relkind, c.relrowsecurity, c.relforcerowsecurity
  FROM targets t LEFT JOIN pg_class c ON c.oid = to_regclass(t.label)
), tables AS (
  SELECT * FROM relations WHERE relkind IN ('r','p')
), cols AS (
  SELECT t.label, a.*
  FROM tables t JOIN pg_attribute a ON a.attrelid = t.oid
  WHERE a.attnum > 0 AND NOT a.attisdropped
), checks(item, count_sql) AS (
  SELECT 'events explicitly marked sample',
    'SELECT count(*) AS n FROM public.events WHERE is_sample IS TRUE'
  FROM cols WHERE label='public.events' AND attname='is_sample' AND atttypid='bool'::regtype
  UNION ALL
  SELECT 'duplicate event and normalized email groups',
    'SELECT count(*) AS n FROM (SELECT 1 FROM public.registrations
     WHERE event_id IS NOT NULL AND email IS NOT NULL
     GROUP BY event_id, lower(trim(email)) HAVING count(*) > 1) d'
  WHERE EXISTS (SELECT FROM cols WHERE label='public.registrations' AND attname='event_id'
    AND atttypid='uuid'::regtype)
    AND EXISTS (SELECT FROM cols WHERE label='public.registrations' AND attname='email'
      AND atttypid IN ('text'::regtype,'varchar'::regtype))
  UNION ALL
  SELECT 'registrations with no linked account',
    'SELECT count(*) AS n FROM public.registrations WHERE user_id IS NULL'
  FROM cols WHERE label='public.registrations' AND attname='user_id'
), clients(client) AS (
  VALUES ('anon'), ('authenticated'), ('service_role')
), routines AS (
  SELECT p.* FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prokind = 'f'
    AND (p.proname LIKE '%regist%' OR p.proname IN ('is_admin','handle_new_user'))
), report(section, item, details) AS (
  SELECT '01 inventory', label, jsonb_build_object(
    'kind', coalesce(relkind::text,'missing'), 'rls', relrowsecurity,
    'force_rls', relforcerowsecurity,
    'rows', CASE WHEN relkind IN ('r','p') AND has_table_privilege(oid,'SELECT')
      THEN ((xpath('/table/row/n/text()', query_to_xml(count_sql,false,false,'')))[1]::text)::bigint
      END)
  FROM relations
  UNION ALL
  SELECT '02 columns', label || '.' || attname, jsonb_build_object(
    'type', format_type(atttypid,atttypmod), 'required', attnotnull,
    'has_default', atthasdef, 'generated', attgenerated, 'identity', attidentity)
  FROM cols
  UNION ALL
  -- Include incoming foreign keys from other tables as well.
  SELECT '03 constraints', k.conrelid::regclass::text || '.' || k.conname,
    jsonb_build_object('type', CASE k.contype WHEN 'f' THEN 'foreign key'
      WHEN 'p' THEN 'primary key' WHEN 'u' THEN 'unique' WHEN 'c' THEN 'check'
      WHEN 'x' THEN 'exclusion' ELSE k.contype::text END,
      'validated', k.convalidated, 'deferrable', k.condeferrable,
      'columns', ARRAY(SELECT a.attname FROM unnest(k.conkey) WITH ORDINALITY x(num,pos)
        JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=x.num ORDER BY x.pos),
      'references', nullif(k.confrelid,0)::regclass::text,
      'target_columns', ARRAY(SELECT a.attname FROM unnest(k.confkey) WITH ORDINALITY x(num,pos)
        JOIN pg_attribute a ON a.attrelid=k.confrelid AND a.attnum=x.num ORDER BY x.pos),
      'on_delete', CASE k.confdeltype WHEN 'a' THEN 'no action' WHEN 'r' THEN 'restrict'
        WHEN 'c' THEN 'cascade' WHEN 'n' THEN 'set null' WHEN 'd' THEN 'set default' END)
  FROM pg_constraint k WHERE k.conrelid IN (SELECT oid FROM tables)
    OR k.confrelid IN (SELECT oid FROM tables)
  UNION ALL
  SELECT '04 indexes', t.label || '.' || i.relname, jsonb_build_object(
    'method', am.amname, 'unique', ix.indisunique, 'valid', ix.indisvalid,
    'ready', ix.indisready, 'partial', ix.indpred IS NOT NULL,
    'columns', ARRAY(SELECT coalesce(a.attname::text,'<expression>')
      FROM unnest(ix.indkey) WITH ORDINALITY x(num,pos)
      LEFT JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=x.num ORDER BY x.pos),
    'normalized_email_hint', coalesce(pg_get_expr(ix.indexprs,t.oid)
      ~* 'lower.*(trim|btrim).*email',false))
  FROM tables t JOIN pg_index ix ON ix.indrelid=t.oid
    JOIN pg_class i ON i.oid=ix.indexrelid JOIN pg_am am ON am.oid=i.relam
  UNION ALL
  SELECT '05 policies', t.label || '.' || p.polname, jsonb_build_object(
    'permissive', p.polpermissive, 'command', CASE p.polcmd WHEN '*' THEN 'ALL'
      WHEN 'r' THEN 'SELECT' WHEN 'a' THEN 'INSERT' WHEN 'w' THEN 'UPDATE' WHEN 'd' THEN 'DELETE' END,
    'roles', ARRAY(SELECT CASE WHEN r=0 THEN 'PUBLIC' WHEN pg_get_userbyid(r) IN
      ('anon','authenticated','service_role') THEN pg_get_userbyid(r)::text ELSE 'other' END
      FROM unnest(p.polroles) r),
    'using', CASE WHEN p.polqual IS NULL THEN 'omitted'
      WHEN pg_get_expr(p.polqual,t.oid) IN ('true','false') THEN pg_get_expr(p.polqual,t.oid) ELSE 'conditional' END,
    'check', CASE WHEN p.polwithcheck IS NULL THEN 'omitted'
      WHEN pg_get_expr(p.polwithcheck,t.oid) IN ('true','false') THEN pg_get_expr(p.polwithcheck,t.oid) ELSE 'conditional' END)
  FROM tables t JOIN pg_policy p ON p.polrelid=t.oid
  UNION ALL
  SELECT '06 grants before RLS', t.label || ' / ' || client, jsonb_build_object(
    'read_any_column', has_any_column_privilege(client,t.oid,'SELECT'),
    'insert_any_column', has_any_column_privilege(client,t.oid,'INSERT'),
    'update_any_column', has_any_column_privilege(client,t.oid,'UPDATE'),
    'delete', has_table_privilege(client,t.oid,'DELETE'),
    'update_role', CASE WHEN t.label='public.profiles' AND EXISTS
      (SELECT FROM cols WHERE attrelid=t.oid AND attname='role')
      THEN has_column_privilege(client,t.oid,'role','UPDATE') END)
  FROM tables t CROSS JOIN clients
  UNION ALL
  -- Text matches are review hints only. Never print the body or configuration.
  SELECT '07 functions', p.oid::regprocedure::text, jsonb_build_object(
    'security_definer', p.prosecdef, 'returns_set', p.proretset,
    'search_path_set', EXISTS (SELECT FROM unnest(p.proconfig) s WHERE s LIKE 'search_path=%'),
    'execute', (SELECT jsonb_object_agg(client,has_function_privilege(client,p.oid,'EXECUTE')) FROM clients),
    'row_lock_hint', p.prosrc ~* 'for[[:space:]]+update',
    'checks_mentioned', ARRAY(SELECT marker FROM unnest(ARRAY['ALREADY_REGISTERED',
      'EVENT_FULL','EVENT_STARTED','REGISTRATION_CLOSED','CONSENT_REQUIRED','auth.uid']) marker
      WHERE strpos(p.prosrc,marker)>0))
  FROM routines p
  UNION ALL
  SELECT '08 triggers', t.label || '.' || g.tgname, jsonb_build_object(
    'enabled_mode',g.tgenabled,'function',g.tgfoid::regprocedure::text)
  FROM tables t JOIN pg_trigger g ON g.tgrelid=t.oid WHERE NOT g.tgisinternal
  UNION ALL
  SELECT '09 compatibility', 'baseline', jsonb_build_object(
    'read_only', current_setting('transaction_read_only'),
    'expected_rpc_present', to_regprocedure(
      'public.register_for_event(uuid,text,text,text,text,text,text,boolean)') IS NOT NULL,
    'pg_trgm_installed', EXISTS (SELECT FROM pg_extension WHERE extname='pg_trgm'),
    'event_provenance_columns', ARRAY(SELECT attname FROM cols WHERE label='public.events'
      AND attname IN ('is_sample','seed_key','seed_version','is_fictional','is_demo')),
    'sample_target',1599,'fictional_origin_confirmed', 'requires independent provenance')
  UNION ALL
  SELECT '10 applicable counts', item, jsonb_build_object('count',
    ((xpath('/table/row/n/text()', query_to_xml(count_sql,false,false,'')))[1]::text)::bigint)
  FROM checks
)
SELECT section, item, details FROM report ORDER BY section, item;
ROLLBACK;
