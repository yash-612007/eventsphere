# EventSphere REST v1

Use /api/v1 on the EventSphere host. The [OpenAPI 3.1 contract](openapi.json) lists request shapes, returned fields and statuses. All paths below are relative to this base. IDs are UUIDs. Use GET for reads, POST for creation and transitions, and PUT for complete replacement of editable fields. No delete operation exists.

| Method | Path | Implementation |
|---|---|---|
| GET | `/events` | `app/api/v1/events/route.ts` |
| GET | `/events/{id}` | `app/api/v1/events/[id]/route.ts` |
| GET | `/events/{id}/speakers` | `app/api/v1/events/[id]/speakers/route.ts` |
| GET | `/events/{id}/related` | `app/api/v1/events/[id]/related/route.ts` |
| GET | `/events/{id}/availability` | `app/api/v1/events/[id]/availability/route.ts` |
| GET | `/events/featured` | `app/api/v1/events/featured/route.ts` |
| GET | `/events/upcoming` | `app/api/v1/events/upcoming/route.ts` |
| GET | `/events/trending` | `app/api/v1/events/trending/route.ts` |
| GET | `/categories` | `app/api/v1/categories/route.ts` |
| GET | `/filters` | `app/api/v1/filters/route.ts` |
| POST | `/auth/signup` | `app/api/v1/auth/signup/route.ts` |
| POST | `/auth/login` | `app/api/v1/auth/login/route.ts` |
| GET | `/auth/me` | `app/api/v1/auth/me/route.ts` |
| POST | `/auth/logout` | `app/api/v1/auth/logout/route.ts` |
| GET, POST | `/admin/events` | `app/api/v1/admin/events/route.ts` |
| GET, PUT | `/admin/events/{id}` | `app/api/v1/admin/events/[id]/route.ts` |
| POST | `/admin/events/{id}/archive` | `app/api/v1/admin/events/[id]/archive/route.ts` |
| POST | `/admin/events/{id}/restore` | `app/api/v1/admin/events/[id]/restore/route.ts` |
| GET, POST | `/admin/speakers` | `app/api/v1/admin/speakers/route.ts` |
| GET | `/admin/speakers/options` | `app/api/v1/admin/speakers/options/route.ts` |
| GET, PUT | `/admin/speakers/{id}` | `app/api/v1/admin/speakers/[id]/route.ts` |
| GET | `/admin/stats` | `app/api/v1/admin/stats/route.ts` |
| GET | `/admin/sample-profiles` | `app/api/v1/admin/sample-profiles/route.ts` |
| POST | `/events/{id}/registrations` | `app/api/v1/events/[id]/registrations/route.ts` |
| GET | `/me/registrations` | `app/api/v1/me/registrations/route.ts` |

## Reading events

GET /events?q=Workshop&city=Hyderabad&category=Technology&status=upcoming&price=free&sort=earliest&page=1

An empty result returns HTTP 200.

```json
{"success":true,"data":[],"pagination":{"page":1,"size":12,"total":0,"totalPages":1}}
```

Use /filters to build controls. Search accepts q (title), speaker, category, city, price (free or paid), status (all, upcoming, ongoing, finished), sort (earliest, latest, az, za, low, high), page and date. Pass today, tomorrow, weekend, week, month or YYYY-MM-DD for date. A date overrides from and to. Without date, pass either or both YYYY-MM-DD bounds. Search uses IST day overlap. Pass each parameter once, at most 80 characters, with page from 1 to 999999. Unknown keys and invalid choices return 400. Use the returned page because search may clamp the requested page.

The home page uses /events/upcoming (6), /events/featured (5, fall back to the first four upcoming cards), /events/trending (up to 3) and /categories (lowercase keys and upcoming counts, missing categories have zero). Detail, speakers, related (up to 4) and availability are separate reads. Public archived resources return 404. Availability returns registered, seatsLeft, open and reason. Null counts mean unknown availability. The registration RPC makes the final decision.

## Sessions and mutation rules

Set EVENTSPHERE_API_ORIGINS on Project 1 to a comma-separated list of exact browser origins for this environment, without paths or trailing slashes. For local DEV use http://localhost:3000. Include a future gateway origin only after verifying its ownership. HTTPS is required except for localhost or 127.0.0.1 in development. Missing configuration denies writes. No credentialed CORS is enabled.

Every POST and PUT, including login, signup, archive, restore and logout, needs all three headers below. Send {} for operations with no fields. Maximum JSON object size is 65536 bytes. No CSRF token fetch is needed. The CSRF check requires both an allowed Origin and a non-simple custom header. Cross-origin browser scripts cannot set this header without a successful preflight. Keep CORS disabled at the gateway. Origin is not a credential.

```http
Origin: http://localhost:3000
Content-Type: application/json
X-EventSphere-CSRF: 1
```

POST /auth/signup accepts name, email, password and confirm. Use 2-100 characters for name and 8-256 for password. HTTP 202 with {"success":true,"data":{"confirmationRequired":true}} means check email. HTTP 201 means the provider issued a session. Confirmation uses the existing Supabase Auth Site URL and email template for that environment. No redirect URL is accepted from the request. Keep confirmation enabled and configure the correct environment-specific Site URL. After following the email link, return to the client login screen and sign in explicitly. There is no code exchange or automatic cross-host session transfer in v1.

POST /auth/login accepts email and password. HTTP 200 returns {"success":true,"data":{"confirmationRequired":false}} and sets the session in cookies. GET /auth/me returns id, email, fullName and role. Only confirmed users pass the protected account check. POST /auth/logout with {} ends the current session and clears cookies. For an already expired session handle 401 as signed out. The existing proxy.ts performs refresh on requests with session cookies. No refresh endpoint is required.

## Administration

Every /admin route verifies a confirmed account and the current profile role. GET /admin/events and /admin/speakers accept q and page (1-100000), size 15. Lists include archived events. GET /admin/sample-profiles searches synthetic profiles only, size 25, page up to 99999. GET /admin/stats returns aggregate counts. GET /admin/speakers/options returns all assignment options in one response using internal batches of 200.

POST /admin/events and PUT /admin/events/{id} accept this complete body.

```json
{
  "title": "EventSphere DEV Workshop",
  "category": "Technology",
  "city": "Hyderabad",
  "description": "Manual API verification",
  "venue": "Hall A",
  "organizer": "Example",
  "image_url": "",
  "start_time": "2099-01-02T10:00",
  "end_time": "2099-01-02T12:00",
  "registration_deadline": "2099-01-02T09:00",
  "price": "0",
  "capacity": "20",
  "highlights": "Demo\nQuestions",
  "is_featured": false,
  "speakerIds": []
}
```

Use IST wall times without Z or offset. Convert returned timestamps into IST before editing. Price and capacity are strings. Price allows eight digits and two decimals, capacity allows 1-9 digits and must be positive. Highlights are newline-separated. Send an empty image_url for no image. Use category and city from /filters. Map event_speakers[].speaker_id to speakerIds and send the full desired set. An empty list removes all assignments. Exclude database-managed fields. Creation returns HTTP 201, editing returns 200.

```json
{"success":true,"data":{"id":"12345678-1234-4234-8234-123456789abc"}}
```

POST archive or restore with {} returns id and archived. Speaker POST and PUT require name, designation, organization, biography and image_url as strings. Only name must be nonempty. Use HTTPS for remote images. Speaker writes return id.

## Registration

POST /events/{id}/registrations as a confirmed account.

```json
{"fullName":"Example User","phone":"9876543210","city":"Hyderabad","consent":true}
```

Optional fields are city, organization and additionalRequirements. The server normalizes the Indian mobile number, derives email from the account and binds the URL event. Do not send identity fields. Success returns HTTP 201 with data containing id, registeredAt and status. GET /me/registrations accepts status (the four search statuses plus archived) and page (1-100000). It returns up to 10 records with pagination.page, size and hasNext. Archived metadata is available only through owned bookings.

## Error handling

```json
{"success":false,"error":{"code":"ALREADY_REGISTERED","message":"This account or email is already registered for this event."}}
```

400 indicates invalid parameters, body, size or content type. 401 indicates failed authentication. 403 distinguishes FORBIDDEN and CSRF_REJECTED. 404 covers absent records. 409 covers ALREADY_REGISTERED, EVENT_FULL, EVENT_STARTED, REGISTRATION_CLOSED and BELOW_BOOKINGS. 422 covers signup or field validation including optional error.fields for registration. 429 means back off. 500 and 503 indicate server errors. Reconcile writes before retrying after a network interruption. Framework-level unknown routes, unsupported verbs and infrastructure failures can return non-JSON errors.

## Manual Postman walkthrough

1. Import ../postman/EventSphere-v1.postman_collection.json and both environment JSON files. Use a current Postman version supporting pm.execution.skipRequest(). Select DEV and check baseUrl and origin. Use individual requests. Avoid collection-wide execution. PROD has no default URL and its write requests are skipped. Keep the cookie jar enabled. Separate environments do not isolate a cookie jar on the same host.
2. Send Combined event filters. Inspect data and pagination, then set eventId locally from a returned id to try event details. Clear the host cookies before testing Unauthorized.
3. Only on an authorized write target, set DEV enableWrites to the string true. Create local, unsynced email and password variables for a confirmed administrator. Do not save credentials in a collection, export, shared environment or request log. The collection creates authPayload locally. Select POST auth/login. The collection provides Origin, JSON content type and X-EventSphere-CSRF automatically. The header value is the literal 1. There is no token to obtain. Send and verify GET auth/me returns role admin.
4. Open POST admin/events. Customize the example title and dates, check speakerIds, then send once. Verify 201. The test script stores data.id as eventId. Speaker creation similarly stores speakerId.
5. Send GET events/{id} and check the title. In EventSphere open /events/<eventId> and search the title under Explore. Use the same environment. PUT replaces all fields. Archive hides the public resource and restore makes it visible again.
6. Send POST auth/logout with {}. Verify GET auth/me now returns 401. For the Forbidden example log in separately as a confirmed ordinary user and send GET admin/stats. Log out again. Set enableWrites back to false and clear local variables and cookies.

The Postman guard is a convenience. Verify the actual host independently. Local Next.js can point to hosted DEV. Do not run writes there without separate approval.

## Future eventsphere-client

Use a same-origin /api/v1 gateway with one server-only EVENTSPHERE_API_UPSTREAM per environment, including the upstream /api/v1 path. Use a fixed relative browser base /api/v1. Keep DEV and PROD hosts, domains, credentials and deployments separate. Project 2 needs no database variables, SDK, SQL or auth tokens in JavaScript.

* Allow only the documented methods and paths. Validate the incoming browser Origin against the gateway's own configured origin before forwarding writes. Preserve Origin and the custom header unchanged. Never invent either for a browser request. Strip untrusted forwarding headers, reject redirects and never take an upstream address from the client.
* Forward all EventSphere session Cookie chunks, including verifier cookies, for each request. Isolate unrelated app cookies. Copy each upstream Set-Cookie separately, on success and failure including GET refreshes, expired chunks and logout deletions. Preserve attributes and host-only scope, Path=/, SameSite=Lax, HttpOnly and Secure for hosted HTTPS. Never split on commas. Use the gateway hostname consistently. Propagate private no-store and disable CDN caching and shared server fetch caches. For server rendering use a response-capable gateway that propagates refreshed cookies back to the browser.
* Generate TypeScript types from openapi.json or use a discriminated union of {success:true,data:T,pagination?:Page|HistoryPage} and {success:false,error:{code:string,message:string,fields?:Record<string,string>}}. A single request<T> helper uses credentials include and cache no-store. Add the two JSON and CSRF headers on writes. Browsers set Origin. Handle network and non-JSON failures separately. Drive account UI from /auth/me and clear local account state on logout or 401.
* Use components/ui, components/home, event cards, grids, images, filters, formatting and existing styles. Send URLSearchParams to /events, reset page on filter changes and use response pagination. Feed speakers and availability to presentation components. Replace auth-form, site-header, register-form, admin controls, lists, editors and server page queries with the operations above. Keep ownership, roles, date bounds, capacity checks and writes in Project 1.

## Operations

Project 1 uses EVENTSPHERE_ENVIRONMENT, EVENTSPHERE_EXPECTED_PROJECT_REF, NEXT_PUBLIC_EVENTSPHERE_SUPABASE_URL, NEXT_PUBLIC_EVENTSPHERE_SUPABASE_PUBLISHABLE_KEY, EVENTSPHERE_SUPABASE_SECRET_KEY and EVENTSPHERE_API_ORIGINS. Existing platform inputs are NODE_ENV, VERCEL, VERCEL_ENV and VERCEL_GIT_COMMIT_REF. Keep approvedEndpoint() and dedicated project configuration intact. No migration or new package is required assuming existing SQL through 012 is installed.

The API has a per-worker 120 login/signup attempts per minute ceiling, 60 protected writes per account per minute and provider auth limits. Counters reset on restart and are independent across instances. Before public rollout configure distributed gateway limits by trusted source IP for authentication and expensive reads, plus account-aware write limits where available. Block direct bypass at the upstream edge. Never use arbitrary forwarded IPs as identity. Monitor aggregate status codes without logging credentials, cookies or personal data.

Run the checks from the repository root with Node 24 and existing dependencies.

```powershell
node_modules\.bin\tsc.cmd --noEmit
npm.cmd run lint
npm.cmd test
node tests/api.cjs
node tests/bootstrap.cjs
node tests/synthetic-dataset.cjs
npm.cmd run build
git diff --check
```

REST tests intercept outbound HTTP and simulate the Next cookie store. PGlite runs isolated SQL tests on one connection. Before release verify real HTTPS cookie refresh, confirmation link destinations, browser navigation, role changes and simultaneous independent transactions on an approved isolated target. For a local read check set EVENTSPHERE_API_ORIGINS in the process, run npm.cmd run dev and request GET http://localhost:3000/api/v1/filters.
