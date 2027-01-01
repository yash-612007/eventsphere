# EventSphere production installation

This runbook is for a **new, empty Supabase project** and a separate Vercel project.
Every infrastructure change, push, migration, seed, deployment and account promotion requires release approval.
Keep the existing DEV project and data intact. Never restore a DEV backup into PROD.

## Deployment map and configuration

| Setting | Local and existing DEV | New PROD |
| --- | --- | --- |
| GitHub | yash-612007/eventsphere, develop | Same repository, main |
| Vercel | eventsphere, Production tracks develop | Dedicated project, Production tracks main |
| EVENTSPHERE_ENVIRONMENT | development | production |
| EVENTSPHERE_EXPECTED_PROJECT_REF | zjbhaeogmbopjpupdyfy | New project's 20-letter reference |
| NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL | https://zjbhaeogmbopjpupdyfy.supabase.co | https://<new-ref>.supabase.co |
| NEXT_PUBLIC_EVENTSPHERE_SUPABASE_PUBLISHABLE_KEY | DEV publishable key | PROD publishable key |
| EVENTSPHERE_SUPABASE_SECRET_KEY | DEV server key | PROD server key |
| EVENTSPHERE_API_ORIGINS | http://localhost:3000 locally or https://dev.example.com on hosted DEV | https://app.example.com |
| Auth Site URL | https://eventsphere-six-navy.vercel.app | Exact new HTTPS origin |

Replace the example domains with the exact HTTPS origin for each deployment. Do not mix environments or include paths, wildcards or trailing slashes. Missing EVENTSPHERE_API_ORIGINS blocks REST writes.
Configure all six settings in the DEV Vercel project's Production scope for develop. Keep matching existing values. Add only missing settings from .env.example to the ignored .env.local. For a new local checkout copy
.env.example to .env.local and supply DEV keys privately. Local app operations reach DEV.
Use isolated tests for writes. Never download PROD variables to a workstation.

The application requires an exact HTTPS project origin and an independently configured
reference. Record the approved reference from project settings and compare it to the URL.
Only the known DEV reference is accepted for development. Production requires a different
reference and Vercel Production on main. Both hosted projects must expose
[system variables](https://vercel.com/docs/environment-variables/system-environment-variables)
VERCEL_ENV and VERCEL_GIT_COMMIT_REF automatically. Never simulate these in local settings.
A Production deployment of development requires develop. Missing configuration blocks
client creation. A successful build alone does not exercise dynamic routes. Opaque keys
cannot be matched to a project offline. Verify public search, server counts and Auth after deployment.

Keep PROD variables in the new project's **Production scope only**. No shared team secrets,
branch overrides, preview secrets, automatic database integration defaults or deploy hooks
that inject PROD values. Disable automatic previews or leave them without database settings
for untrusted branches. The PROD configuration rejects preview runtimes. An approved
trusted preview can use DEV settings only if DEV access is authorized. Treat preview code
as capable of reading every variable it receives. Never promote a preview with stale public
variables. Build fresh from main.

## Provisioning after approval

1. Verify the prior credential incident in RELEASE_CHECKLIST.md is resolved. Check branch
   protection and deployment triggers for both projects before pushing. Record approved SHA.
2. In Supabase create a separate project in the approved organization and region. Select
   capacity and backups, store independent credentials privately, confirm the project reference
   twice and verify restore options. Keep signup disabled and the site offline during bootstrap.
3. Use a current Supabase PostgreSQL installation with Auth, API roles, PL/pgSQL,
   gen_random_uuid() and PostgREST. Keep eventsphere_seed outside exposed schemas.
   Confirm pg_trgm is available for 010. Check that no application tables or Auth users exist.
   Rehearse on a disposable Supabase instance before the real installation.
4. In the new project's SQL Editor as postgres, run each whole file separately in the
   following order. Confirm the destination before each operation. Stop on any error or
   unexpected result. Never bulk-run the directory or replay migrations on DEV.

## SQL sequence

All paths are under scripts/. Numbers refer to the matching filename prefix.

| Step | File | Kind and checkpoint |
| --- | --- | --- |
| 1 | 000_foundation_schema.sql | Migration. Empty Auth, events and registrations, RLS closed |
| 2 | 001_register_for_event.sql | Migration. Initial grants and unique normalized email |
| 3 | 002_verify_registration.sql | Historical verification. Only service_role can register here |
| 4 | 003_preflight_audit.sql | Read-only inventory. Expect empty base tables |
| 5 | 004_profiles_and_roles.sql | Migration. Signup trigger and profiles |
| 6 | 005_verify_profiles.sql | Verification. Zero accounts and missing profiles |
| 7 | 006_admin_events.sql | Migration. Archive visibility, admin RPCs, speakers and links |
| 8 | 007_verify_admin.sql | Historical verification before 008 |
| 9 | 008_registration_ownership.sql | Migration. Authenticated registration and history |
| 10 | 009_verify_registration_ownership.sql | Verification. Security checks true |
| 11 | 010_advanced_event_search.sql | Migration. Search, trending and optional trigram indexes |
| 12 | 011_verify_advanced_event_search.sql | Verification. Empty-data probes may be null |
| 13 | 012_synthetic_dataset_schema.sql | Migration. Private provenance and admin sample RPC |
| 14 | 012a_original_sample_events.sql | Seed. Twelve approved public events, existing IDs skipped |
| 15 | 014_verify_synthetic_dataset.sql | Baseline. 12 unclassified events, zero samples, speakers, accounts and bookings |
| 16 | 013_seed_synthetic_dataset.sql | Preview with apply_seed false. Temporary planning only |
| 17 | 013_seed_synthetic_dataset.sql | Approved seed. Change only eventsphere.apply_seed to true in the SQL Editor copy |
| 18 | 014_verify_synthetic_dataset.sql | Final dataset verification |
| 19 | 005, 009, 011 | Final verification with populated events. Repeat 005 after onboarding |

Check the preview reports 12 existing fictional events and additions of 20,000 profiles,
1,587 events, 500 speakers and 3,958 links. Require zero registrations and Auth accounts.
Keep the repository setting false. Generated UUIDs and schedules vary. At initialization
expect 900 upcoming, 100 ongoing and 599 finished using India time, with 533 per city.
Original dates remain fixed. Schedules change naturally. Rerunning 013 does not refresh dates.
The originals have zero assignments. Generated events have one to four each.
013 rejects unfamiliar rows and mismatched unclassified titles. Investigate conflicts
without overwriting edits. A successful repeat preview plans zero additions.

## Final gates before signup

Run the following read-only checks in the same project.

```sql
select
  (select count(*) from public.events) as events,
  (select count(*) from eventsphere_seed.events where origin='original') as originals,
  (select count(*) from eventsphere_seed.events where origin='v1') as generated,
  (select count(*) from public.sample_profiles) as samples,
  (select count(*) from public.speakers) as speakers,
  (select count(*) from public.event_speakers) as links,
  (select count(*) from auth.users) as accounts,
  (select count(*) from public.profiles) as profiles,
  (select count(*) from public.registrations) as bookings;

select
  has_any_column_privilege('service_role','public.events','UPDATE') as event_write,
  has_table_privilege('service_role','public.speakers','TRUNCATE') as speaker_truncate,
  has_function_privilege('service_role','public.admin_stats()','EXECUTE') as admin_rpc,
  has_schema_privilege('authenticated','eventsphere_seed','USAGE') as seed_access,
  has_table_privilege('anon','public.registrations','SELECT') as guest_read;
```

Expect 1599, 12, 1587, 20000, 500, 3958, 0, 0, 0 in order and all false in the second
result. In 014 require 20,000 unique sample emails, 500 unique generated speaker names,
zero unused speakers, invalid rows, overlaps, duplicates, unclassified rows, orphans
and invalid lineups. Require RLS, access denial, admin gate and pagination checks true.
Verify all trigram indexes in 011 and 014 for performance parity. Recheck as real API
roles on a disposable instance because SQL Editor ownership can bypass RLS.

## Audit decisions for fresh installs

- Query A defines numeric(10,2), empty text-array default, required capacity and deadline,
  seven base checks and restrictive event deletion. 006 adds archived_at and 008 adds
  nullable ownership with ON DELETE SET NULL. Preserve the plain category index.
  The 006 composite index covers start_time. 001 replaces duplicate unique_event_email.
- Use 001's public read policy with 006's restrictive archive guard. Omit the redundant
  Anyone can view events policy. 006 and 008 remove excess inherited service grants,
  including speaker/link truncation and event writes. Retain event and booking reads for
  counts and trending. No project-wide default ACL cloning. Check roles after each
  installation. Existing installations receive no changes from these source edits.
- The twelve application routine bodies match the Query B fingerprints. DEV's ensure_rls
  event trigger and rls_auto_enable helper are project-level automation of unconfirmed
  origin. Do not copy them or their broad execute grants. Explicitly enable RLS on
  application tables. Auth internals, API roles, Vault and platform extensions stay
  project-managed. pgcrypto, uuid-ossp and pg_stat_statements are not prerequisites here.
- Query C supplies only public content. Null images use committed category PNGs.
  sample_profiles contains no login accounts or role grants.

## Hosting, Auth and administrator onboarding

1. Import the same GitHub repository into a new Vercel project only after release approval.
   Under Settings, Environments, Production, [Branch Tracking](https://vercel.com/docs/git),
   choose main. Verify existing eventsphere still tracks develop. Review Git triggers,
   ignored builds, preview scope and domain protection. Keep any initial build inaccessible
   until verified. Use Next.js at repository root, Node 24, pnpm 12.3.4 with frozen
   pnpm-lock.yaml and pnpm run build. Compare with DEV's working build settings.
2. Set the six project variables above in Production before the approved build, configure
   TLS and reserve the final hostname. Secure the server secret. Rebuild after any changes.
   Check logs for configuration failures without printing keys.
3. Configure email/password and required confirmation separately in each Supabase project.
   Set [Site URL and redirect allowlist](https://supabase.com/docs/guides/auth/redirect-urls)
   to each project's own origin. Permit only exact intended return URLs, such as its own
   /login. Keep localhost:3000 on DEV only. No wildcard previews or cross-project redirects.
   The current app has no /auth/callback handler. Keep the standard confirmation link
   through each project's own Auth endpoint and sign in manually at /login after confirmation.
   Configure and test dedicated SMTP, sender identity, rate limits and delivery.
4. After database verification enable approved signup. Have each designated owner sign up
   and confirm independently. Verify their PROD UUID privately and use the confirmed UUID
   promotion procedure in [README](../README.md#deployment-and-administrator-access).
   Require exactly one affected row. Repeat 005. Check admin access, ordinary account denial,
   profile creation, logout and demotion. Do not import DEV identities, roles or sessions.
5. Follow [release acceptance](../RELEASE_CHECKLIST.md). On an isolated instance test
   two-user history isolation, duplicate booking, simultaneous last seat, archived visibility,
   deadline, search, speaker assignment and sample access. Empty trending before bookings
   is expected. Authorize any real PROD write tests separately.

## Recovery and releases

On SQL failure stop, roll back an open transaction and inspect the failing file and
catalog. Earlier files commit independently. Never assume a failed connection means the
seed failed. Inspect 014 and preview first. Rehearse again on a different disposable
instance if necessary. Preserve the failed project for investigation. Never clear tables
or replay foundation against populated data. Before later changes take a verified PROD
backup and rehearse restoration to an isolated target. For a live incident pause writes,
restore a compatible PROD deployment with matching configuration or use maintenance mode.
Use an approved forward fix or validated PROD recovery point with reconciliation of newer
bookings. Never point PROD at DEV.

Develop and test on develop. Run typecheck, lint, npm test, node tests/bootstrap.cjs,
node tests/synthetic-dataset.cjs and the production build. After approval push to develop,
verify DEV, then review a PR to protected main. Check migration compatibility and backup,
approve the exact SHA and release window, merge and monitor one PROD build. Apply only
new approved migrations to existing databases. Keep seeds out of automatic builds.
