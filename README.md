# EventSphere

EventSphere is a responsive event directory and registration app. Guests can explore featured and trending events, categories, details and speakers. Explore combines title and speaker search, category, city, single date or date range, event status, sorting and pagination. Dates use India time. Registration reserves a place without processing payments.

## Roles and architecture

- Both roles use /signup and /login. A confirmed **user** registers and views only their history at /my-registrations. An **admin** also gets /admin statistics, paginated event management, archive and restore, speaker editing and assignment, and read-only sample browsing. Multiple admins are supported.
- Next.js 16 App Router, React 19, TypeScript and Tailwind 4. Routes and server actions live under app, shared views under components, database clients, validation and queries under lib. Server rendering keeps result pages bounded. React request caching avoids duplicate reads within a render.
- Supabase Auth uses the SSR cookie client and proxy.ts for refresh. lib/auth.ts verifies the account with getUser and reads the profile on the server. Admin operations require a role check and PostgreSQL permissions. Only approved local registration and history paths survive login.
- Supabase PostgreSQL uses RLS. auth.users maps by UUID to profiles. A trigger always creates a user, ignoring role metadata. events and speakers join through event_speakers. registrations reference events and optionally auth.users for legacy compatibility. Unowned rows remain private and count toward capacity. The authenticated register_for_event function derives ownership from auth.uid(), locks the event and checks archive state, deadline, capacity and account/email duplicates. Archived events remain in owner history.
- sample_profiles contains fictional data only. It has no credentials, Auth linkage or application role. Admins browse through a checked RPC. The private eventsphere_seed schema records dataset provenance. The verified baseline was 20,000 sample profiles, 1,599 fictional events, 500 speakers and 3,958 assignments. These are independent of real accounts and bookings.

## Local setup

Use Node 24 (tested with 24.14). From the repository root install with `npx --yes pnpm@12.3.4 install --frozen-lockfile` per packageManager, or use `npm ci` with package-lock.json in a separate clean checkout. Keep both locks synchronized. Use one installer per checkout.

Use .env.example for local development. Keep an existing ignored .env.local and add only the missing configuration names. Use matching DEV keys.

| Variable | Purpose |
| --- | --- |
| EVENTSPHERE_ENVIRONMENT | development locally and on DEV, production on PROD |
| EVENTSPHERE_EXPECTED_PROJECT_REF | Independently approved project reference |
| NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL | Project API URL |
| NEXT_PUBLIC_EVENTSPHERE_SUPABASE_PUBLISHABLE_KEY | Publishable client key |
| EVENTSPHERE_SUPABASE_SECRET_KEY | Server-only privileged reads including counts and aggregates |
| EVENTSPHERE_API_ORIGINS | Exact allowed origins for [REST writes](docs/API.md). Use http://localhost:3000 locally and the dedicated HTTPS origin on each hosted environment. |

Never prefix the secret with NEXT_PUBLIC, commit it or put it in browser code or logs. The endpoint validator checks the environment, reference and Vercel branch. Local app operations reach DEV. Use isolated tests for writes.

Run `npm run dev` and open http://localhost:3000. Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm start` for production-like checks. On PowerShell use npm.cmd if script execution is restricted. Build needs font access. Tests use in-memory PGlite with stub Auth and cover ownership, search, permissions and admin workflows. Also run `node tests/api.cjs`, `node tests/bootstrap.cjs` and `node tests/synthetic-dataset.cjs` for offline API, installation and seed checks.

## Database history

DEV already has the schema through 014. Never replay bootstrap there. For an empty project use [the installation guide](docs/PRODUCTION_SETUP.md), including 000 and 012a. Run `node tests/bootstrap.cjs` for a fresh in-memory rehearsal.

| Stage | Change and checkpoint |
| --- | --- |
| 001–003 | Original registration RPC, historical verification and preflight inventory |
| 004–005 | Profiles, trigger, roles and RLS, then verify |
| 006–007 | Event administration, archive state, speakers and joins, then historical checks |
| 008–009 | Authenticated ownership, indexes, RPC grants and personal history, then verify |
| 010–011 | Search, indexes, counts, sorting and pagination, then verify |
| 012–014 | Synthetic schema and admin browsing, optional separate seed operation 013, then dataset verification 014 |

002 and 007 describe earlier permissions. Use current checks 005, 009, 011 and 014 where applicable. 013 is a seed operation even though it includes checks. After 008, anonymous and service-role calls to register_for_event are denied. Deploy only code that passes the signed-in session. Never restore old grants to support an obsolete build.

## Deployment and administrator access

The existing eventsphere project tracks develop. A separate production project will track main. Before the next deployment configure all six variables and verify the [installation guide](docs/PRODUCTION_SETUP.md) and [release checklist](RELEASE_CHECKLIST.md). Each project uses its own Auth Site URL and standard confirmation link followed by manual login.

After deployment, arrange a dedicated evaluation account with the supervisor using a mailbox they control. They sign up with a unique private password and confirm email. Never share owner credentials. Verify their identity and copy the exact confirmed UUID from Supabase Authentication → Users. As the project owner in SQL Editor replace the placeholder with that UUID only. The same process supports additional authorized administrators.

```sql
update public.profiles p set role = 'admin'
from auth.users u
where p.id = u.id and u.email_confirmed_at is not null
  and p.id = 'REPLACE_WITH_CONFIRMED_UUID'::uuid and p.role = 'user'
returning p.role;
```

Expect exactly one row. Stop and investigate otherwise. Sign in again and check /admin. This grants full event and speaker management on the target database. Agree on an expiry and permitted actions first. Prefer isolated evaluation for edits.

At expiry verify the UUID again and run only the following as owner, keeping a separate working owner admin.

```sql
update public.profiles p set role = 'user'
where p.id = 'REPLACE_WITH_DEMO_UUID'::uuid and p.role = 'admin'
  and exists (select 1 from public.profiles other
              where other.role = 'admin' and other.id <> p.id)
returning p.role;
```

Require one returned user row. Check a fresh /admin request is denied and owner access still works. Have the evaluator log out and revoke remaining demo sessions via authorized Auth controls. Demotion retains the account and its registrations.
