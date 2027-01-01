# EventSphere production release checklist

Release is blocked until the owner completes the outstanding gates. Record date, commit, environment and outcome for each step without credentials or personal data.

## Before publishing

- [ ] Review git status including untracked prior phases, SQL, tests and lockfiles on develop. Exclude private .env files, build artifacts and local tooling. Review staged diff, check whitespace and scan secrets.
- [ ] Owner follows [Supabase key rotation](https://supabase.com/docs/guides/security/rotate-leaked-api-keys). Replace the exposed secret in approved local and Vercel scopes, inventory consumers, retire the compromised key promptly, check logs and confirm revocation. Rebuild dependent deployments. Never use a privileged browser key.
- [ ] Verify the six README variables privately, including the environment-specific EVENTSPHERE_API_ORIGINS, project reference and deployment branch, Node runtime, package manager and build settings. Check [Auth URL configuration](https://supabase.com/docs/guides/auth/redirect-urls), mail delivery, confirmation template, allowed origins, rate limits and production domain. Keep real credentials away from untrusted previews.
- [ ] Confirm backups and migration state through 014. Compare current grants with 009, 011 and 014 results. Never replay bootstrap in DEV. For a new project follow [production setup](docs/PRODUCTION_SETUP.md).
- [ ] In a clean checkout run frozen install, typecheck, lint, npm test, node tests/api.cjs, node tests/bootstrap.cjs, node tests/synthetic-dataset.cjs, dependency audit and production build. Review browser assets for secrets. Verify no shared cache of authenticated responses.
- [ ] Prepare a tested rollback artifact supporting authenticated registration under 008 and current keys. The legacy guest form deployment is incompatible. If unavailable prepare a maintenance response and forward fix before cutover.

## Isolated acceptance

- [ ] With two separate users and two admins test signup, actual email link, manual login, safe registration return, cookie refresh and expiry, logout, demotion and retained second admin access. Confirm user and guest denial for admin pages, mutations and sample browsing.
- [ ] Test owner-only history, legacy privacy, duplicate email/account, deadline, archive and simultaneous last seat from independent sessions. Require exactly one success and no overbooking.
- [ ] Create and edit a dedicated test event, assign multiple speakers, verify details, reject invalid dates, prices and capacity, archive and restore. Verify dashboard account totals exclude samples and sample pages are bounded.
- [ ] Check search combinations, sorting, IST boundaries, empty states, last page, history, loading and error recovery. Compare response times on representative data and review slow query plans under expected load.
- [ ] Test phone, tablet and desktop layouts, keyboard focus, Escape, reduced motion, zoom, screen reader labels and contrast. Include Safari and real mobile devices.

## Controlled release and follow-up

- [ ] After approval commit reviewed changes on develop. Check Git integration triggers before push. Open a PR to main, run CI and verify an isolated preview. Confirm exact release SHA and owner approval before merging.
- [ ] Merge only during the release window. Build once from main using the dedicated PROD project and its Production-scoped configuration.
- [ ] Check /login and /signup, guest redirects for /my-registrations, /admin and registration, Explore filters and last page, images, TLS and headers. With owner approval check authenticated access, stats and confirmation delivery. Keep write tests isolated unless separately authorized.
- [ ] Monitor errors, Auth failures, RPC denials, latency and database load. On regression pause affected operations and restore only the compatible artifact. Preserve database records and RLS.
- [ ] After acceptance provision the supervisor account per README, record its expiry, demote it afterward and verify access removal.
