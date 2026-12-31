# EventSphere implementation roadmap

## Phase 1 · Database audit (completed)

The reported baseline was 12 fictional events, two registrations and zero Auth accounts.
Recheck counts before migrations and seeding. Preserve all existing records.

## Phase 2 · Authentication and roles (manually verified)

Apply scripts/004_profiles_and_roles.sql once in the existing project's SQL Editor
and run scripts/005_verify_profiles.sql before and after account creation. Keep email
confirmation enabled and use the standard Supabase confirmation link. After confirmation
return to /login. Test /admin as a guest, ordinary user and verified administrator.
Only a trusted database owner may promote a confirmed account by its exact Auth UUID.
Review the verification counts and test logout before approving further work.

## Phase 3 · Admin dashboard, events and speakers (manually verified)

Apply 006 once and check 007 before testing. Verify aggregate counts, admin-only
updates, speaker assignments and public visibility. New events are immediately
public. Archive and restore preserve bookings. Speakers display alphabetically.
Recheck capacity and archive enforcement under concurrent registration load.

## Phase 4 · Registration ownership (manually verified)

Coordinate migration 008 with application release. It revokes the previous
service-role registration RPC access. Compare counts before and after using 009.
Existing unassigned rows remain private and count toward confirmed capacity.
Test two accounts, archived history, login returns and simultaneous last-seat requests.
Run the isolated regression suite from the repository root in PowerShell:

```powershell
npm.cmd ci
node tests/registration-ownership.cjs
```

## Phase 5 · Discovery and performance (manually verified)

Apply scripts/010_advanced_event_search.sql once before releasing the updated app.
Run scripts/011_verify_advanced_event_search.sql as postgres. A null data probe needs
an applicable example. Check optional pg_trgm availability and query plans after seeding.
Explore defaults to all public events in earliest-start order. Date ranges include any
overlap with the selected IST days. Category cards count upcoming events only.
The homepage requests limited lists, grouped counts and a server-only trending summary.

Run the Phase 4 test setup above, then `node tests/advanced-search.cjs` before the
production build clears .next. Fixtures are isolated in memory. Test search combinations,
date boundaries, six sort orders, browser navigation and small screens before approval.

## Phase 6 · Synthetic data (implemented locally, pending owner approval)

Before any live change, check the Supabase storage quota and available space. After
approval apply 012 once as postgres, keep eventsphere_seed private, and run 014 to
capture baseline counts. Review the UUID/title manifest against the original project.
Run 013 in its default preview mode. Its temporary tables disappear at commit.
Unclassified records stop the seed. Only after reviewing provenance may the owner
record a genuine event or manual speaker in the private registry using the exact ID.
Never classify records based on a matching title, email or count alone.

For the approved seed, change only the eventsphere.apply_seed setting in the SQL
Editor copy of 013 to 'true'. Run the entire transaction. Verify using 014, 009 and
011, then preview again for zero planned inserts. Targets are 20,000 fictional
profiles, 1,599 fictional events including originals and 500 fictional speakers.
The schedule is relative to the first seed time. Reruns do not reschedule events.
Check /admin/sample-profiles as admin and as an ordinary user.

Run `npm test` for isolated regression checks. The separate
`node tests/synthetic-dataset.cjs` regenerates in-memory fixtures and is excluded
from release checks unless specifically authorized.

## Phase 7 · Release checks

Follow [the release checklist](RELEASE_CHECKLIST.md). Outstanding gates include
credential rotation, isolated concurrent registration tests, hosted confirmation
and preview checks. Push and deploy only after separate approval.
