# Paddle Today

`canoe-adventures-v2` is the new codebase for a reset version of Paddle Today.

The product question is simple:

`Can I paddle this river today, and how good will it be?`

This app is intentionally narrow. The MVP currently ships:

- more than 900 tracked river routes across 18 states
- a live summary page
- a dedicated About page for methodology and trust notes
- a dedicated Request a river page for new reach submissions
- a detail page per river
- a score
- a confidence level
- a concise explanation
- key supporting factors
- explicit live-data status and freshness notes
- a summary-page current-read status strip with last backend scoring time
- a compact summary-page midpoint map with score markers and confidence rings
- a river-detail access map with direct links out to Google Maps and OpenStreetMap
- carried-over put-in and take-out data on river detail pages, including access maps and route logistics
- a Rice Creek access-planner prototype for selecting shorter in/out pairs on the same scored route
- API-backed source badges on summary cards so threshold quality stays visible after live reordering and filtering
- explicit flow-band calls, target bands, and hard bounds on river detail pages
- explicit threshold-model calls, including `minimum-only` guidance when only a low-water floor is defensible
- river detail timestamps for both latest gauge observation and latest score generation
- explicit threshold-evidence quality and confidence rationale on river detail pages
- river-detail gauge trend and compact weather visuals
- USGS river-camera views on route detail pages where the route's gauge has a public NIMS camera, with capture times and links to HIVIS
- summary-page search plus state, region, and chip filters
- summary-page board sort modes plus an always-visible score map
- manual refresh controls plus 5-minute auto-refresh on summary and detail pages
- detail-page Go / Watch / Skip checklist
- detail-page 5-second launch-readiness block
- cautious tomorrow and weekend outlooks that are withheld when confidence is too weak
- summary/detail evidence badges for gauge and threshold quality
- explicit summary and detail reliability banners for `live`, `degraded`, and `offline` states
- stable `riverId` grouping metadata on route objects to prepare for river > route organization

It does not ship:

- route catalog sprawl
- community features
- review systems
- SEO filler content
- broad national coverage

## Stack

River cameras use the official USGS NIMS imagery catalog through `/api/rivers/:slug/cameras.json`.
The backend caches the shared catalog for 15 minutes and matches exact USGS gauge IDs; it never infers a camera's coverage of the paddling reach.
Images older than two hours are labeled as older images. During an upstream outage, cached frames retain their original capture times; without a cached catalog, the camera panel stays hidden.
An optional server-side `USGS_API_KEY` increases the upstream request allowance. Camera images do not affect scoring.

Route pages and the mobile More section also load `/api/rivers/:slug/gauge-context.json` near the gauge details.
This uses the modern USGS OGC v1 continuous/latest-daily APIs and Statistics v0 API for observation qualifiers, one-/three-hour gauge changes, water temperature and its 24-hour change, turbidity (parameter 63680), and seasonal flow context where available.
Changes require the same sensor series and a nearby baseline (within 20 minutes for short windows, one hour for temperature's 24-hour window); ice-affected comparisons are withheld.
Seasonal context compares a completed daily mean with approved historical daily-mean quartiles for the same calendar day and series, requiring at least ten historical daily values. It is separate from paddling suitability.
Each measurement retains its observation date; older observations and cached updates are labeled. Shared per-gauge results cache for five minutes, with a bounded 30-minute outage fallback; historical statistics cache for one day.
The supplementary endpoint does not change score generation. The scoring reader in `src/lib/usgs.ts` also uses OGC v1 `continuous`, independently of the detail panel. It keeps the seven-day observation window and 56-point chart, uses the freshest sensor series for each metric (with a stable tie break), and skips non-measurements such as the old `-999999` sentinel. It attributes a 24-hour change only when there is a same-series observation at or up to one hour before the comparison time. The scoring weights and thresholds are unchanged.

**USGS scoring rollout:** Configure `USGS_SNAPSHOT_API_KEY` in GitHub for the Azure scheduled worker and manual snapshot workflow, `USGS_HISTORY_API_KEY` for the independent hourly history capture, and `USGS_API_KEY` in the API App Service for detail context and live fallback. Use dedicated keys or verify the combined hourly allowance. Existing deployments and secrets are not changed by this code until deployed. The scoring reader batches up to three nearby concurrent site loads, shares a five-minute per-site cache, and uses bounded OGC pagination. Before promoting, run a full worker capture against nonproduction snapshot storage with a real key; compare live gauge coverage, `api.waterdata.usgs.gov` request/retry/429 counts, and wall time against the job interval, and check the API serves the verified snapshot revision. A successful single-gauge anonymous request does not establish full-catalog capacity. Never put keys in URLs or commit their values. See [USGS API key and quota guidance](https://api.waterdata.usgs.gov/docs/ogcapi/keys/).

- Astro 5
- static Astro UI
- thin Node API/cache layer in `src/server/api-server.ts`
- client fetches app-owned `/api` endpoints instead of talking directly to USGS and Open-Meteo
- lean summary/detail API envelopes with per-request IDs
- lightweight MapLibre map surfaces loaded on demand from CDN
- Azure Blob-backed river-request intake, reusing the old Paddle Today storage pattern
- plain TypeScript
- no React for the MVP

This bootstrap is deliberate. The first slice is proving the river scoring model, not building deployment complexity early. The current backend is intentionally small: a standalone Node process with in-memory caching, fronted by the Astro dev server proxy.

## Commands

```sh
npm install
npm run api
npm run dev
npm run build
npm run preview
npm run preview:local
npm run start
npm run test
```

Run `npm run api` in one terminal and `npm run dev` in another during local development. The Astro dev server proxies `/api` to the local backend on port `4322`.

For one-command local startup, use `npm run dev:all`. It reuses matching healthy
servers or starts a local API and Astro frontend, prints the selected URL, and
writes logs for its child services to `.local/dev/`. Stop with Ctrl+C; servers that
were already running are left alone. Run `npm run doctor` to check the environment
without installing dependencies or stopping anything. See the
[local development guide](docs/local-development.md) for ports and startup checks.

For a complete test and production-build pass, run `npm run verify`. It runs the
existing test checks followed by `build:app`, so type checking runs once. Standalone
`npm test` and `npm run build` retain their existing checks. Use
`npm run operations:verify` when evidence, safety, and rollback gates are also required.

For focused verification, `npm run test:workspaces` runs the root and all shared
package/mobile unit suites. `npm run typecheck` includes runtime TypeScript under
`src`, route data, shared packages, mobile, and generated-data checks;
`npm run typecheck:runtime` checks just the runtime TypeScript. These commands do
not run browser interaction tests.

Run `npm run test:mobile:web` for the mobile browser suite. It starts Expo on port
8082 and uses mocked API responses in Chromium. To run one flow, use
`npm run test:mobile:web -- tests/mobile-web/saved-notes.spec.ts`.
Native permission prompts, camera, calendar, and device sharing still need device
verification. For website recovery checks, build first if no local site is running,
then run `npx playwright test tests/visual/favorites-recovery.spec.ts`; the website
harness reuses port 4323 or starts the built preview there.

Run `npm run operations:brief` for an actionable operations summary. It reads local
reports and recent GitHub Actions runs using the authenticated `gh` CLI, writes
`.local/operations/daily-brief.md` and `.json`, and remembers task lanes for the next
comparison. It flags stale or missing evidence, repeated no-work runs, and CI
failures. It does not refresh sources or modify route data or the shared task board.
See [the workflow runbook](docs/operations/workflow-runbook.md) for scheduled reporting.
Run `npm run operations:ci:triage` for the latest CI failure diagnosis; see
[deployment checks and recovery](docs/operations/deployment-workflow.md).

For a one-origin preview of the built app, run `npm run preview`. That serves the built `dist/` files and the `/api` endpoints from the same Node process on `4321`.

If the Astro dev server is already using `4321`, run `npm run preview:local` instead. That serves the same one-origin runtime on `4323`.

For deployment-style startup after a build, run `npm run start`. The Node server respects `PORT` or `CANOE_API_PORT`.

## Mobile app

The repo now includes an Expo / React Native MVP app in `apps/mobile`.

Under **More → Appearance**, choose **System**, **Light**, or **Dark**. System is
the default and follows device changes while the app is open. The choice is saved
on this device; if storage fails, the app keeps the current session usable and
shows a retry message. Theme palettes and cached styles live in
`apps/mobile/src/theme`. Screens and sheets use `useAppTheme` and
`useThemedStyles` so changing appearance preserves their current state.

Native builds include `expo-system-ui` and automatic interface style support.
Rebuild the native app to include these changes; verify system changes, keyboards,
date pickers, map colors, and status/navigation bars on iOS and Android. Run
`npm run test:mobile:web:export -- tests/mobile-web/appearance.spec.ts` for the
browser checks, alongside `npm run mobile:typecheck` and
`npm run test --workspace @paddletoday/mobile`.

Shared mobile-safe code is intentionally small:

- `packages/api-contract`: portable API response types
- `packages/api-client`: thin fetch client for the existing PaddleToday JSON endpoints

Mobile commands:

```sh
npm run mobile:start
npm run mobile:android
npm run mobile:ios
npm run mobile:typecheck
```

Set `EXPO_PUBLIC_API_BASE_URL` in `apps/mobile/.env.local` when you want the app to point at a specific local or deployed API origin. If you do not set it, the mobile app falls back to the Expo dev host with port `4322`.

For the mobile web download prompt, set `PUBLIC_APPLE_APP_ID` or `PUBLIC_APP_STORE_URL` for iOS, and optionally set `PUBLIC_PLAY_STORE_URL` for Android. Android defaults to the `com.paddletoday.mobile` Play Store package URL.

## Production deployment

Current production shape:

- Cloudflare Workers Static Assets for the frontend, with a fixed-origin `/api` proxy and a separate www redirect Worker
- Azure App Service B1 for the Node `/api` backend

The Azure Static Web App was retired on November 5, 2026 after production, authentication, publishing and rollback verification. The frontend remains static; the live API remains a custom Node server. See the [completed hosting rollout and recovery instructions](./docs/audits/frontend-production-rollout-2026-11-05.md).

Deployment files:

- [routing and security-header source](./staticwebapp.config.json), translated for Cloudflare during packaging
- [frontend workflow](./.github/workflows/azure-static-web-apps.yml)
- [backend workflow](./.github/workflows/azure-app-service-api.yml)
- [deployment readiness](./docs/deployment-readiness.md)

The frontend workflow retains its original filename and uses repository variable `FRONTEND_HOSTING_PROVIDER=cloudflare`. It publishes deduplicated Blob assets, packages `tmp/frontend`, verifies the same release and authentication on the canary, then publishes the two production Workers. The API workflow deploys App Service independently. Native apps retain `https://paddletoday.com` as their API origin.

Health and runtime notes:

- `/api/health` returns uptime, river count, cache stats, and upstream telemetry through the public Cloudflare origin
- `/api/health/ready` is the public deploy-time readiness check
- the App Service also accepts `/health` and `/health/ready` directly
- `/api` responses carry a request ID in both the JSON body and the `x-request-id` response header
- `/api/river-request` and `/api/route-request` both accept the request form payload and write JSON blobs when storage is configured
- `/api/feedback` accepts mobile app feedback, stores it as JSON, and can send a best-effort inbox notification

Request intake env vars:

- `ROUTE_REQUESTS_CONTAINER_SAS_URL`
- `ROUTE_REQUESTS_BLOB_PREFIX`
- `FEEDBACK_CONTAINER_SAS_URL` (optional; falls back to `ROUTE_REQUESTS_CONTAINER_SAS_URL`)
- `FEEDBACK_BLOB_PREFIX` (optional; defaults to `app-feedback`)
- `FEEDBACK_TO_EMAIL` (optional; defaults to `hello@paddletoday.com`)
- `FEEDBACK_FROM_EMAIL` (optional; falls back to an existing configured ACS sender)
- `FEEDBACK_EMAIL_PROVIDER` (optional, `azure`, `log`, or `disabled`)
- `ROUTE_CONTRIBUTIONS_CONTAINER_SAS_URL`
- `ROUTE_CONTRIBUTIONS_BLOB_PREFIX`
- `PADDLETODAY_ADMIN_PASSWORD`
- `PADDLETODAY_ADMIN_SESSION_SECRET`
- `TRUSTED_PROXY_IPS` (optional; comma-separated proxy addresses allowed to supply `X-Forwarded-For`)
- `ACS_EMAIL_CONNECTION_STRING`
- `ROUTE_REPLIES_FROM_EMAIL`
- `ROUTE_REPLIES_REPLY_TO_EMAIL` (optional)
- `ROUTE_REPLIES_EMAIL_PROVIDER` (optional, `azure` or `log`)

Route request storage needs a container SAS with read, create, write, and list permissions. See [route request storage](./docs/route-requests.md).

If request storage is not configured or the write fails, the request page falls back to opening the user's email client with a prefilled message to `routes@paddletoday.com`.
When ACS Email and `ROUTE_REPLIES_FROM_EMAIL` are configured, the admin page can send a one-off reply to route requests that include a reply email. The sender must match a configured Azure Email sender username, such as `route-requests@paddletoday.com`. Local development can set `ROUTE_REPLIES_EMAIL_PROVIDER=log` to exercise the flow without sending mail.

The mobile app uses the native store review API for automatic review prompts. The public iOS App Store URL and Android package URL are configured in `apps/mobile/app.config.base.json`; `EXPO_PUBLIC_APP_STORE_URL` or `PUBLIC_APP_STORE_URL` can override the iOS URL for a build.
On mobile web, the review action sends Android browsers to Google Play and iPhone/iPad browsers to the App Store. Desktop or unknown browsers are shown a two-store chooser.

Route contributions and moderation:

- route pages accept trip reports and photo uploads at `/api/route-photo-submissions`
- approved community photos and reports are loaded live from `/api/rivers/:slug/community.json`
- admin moderation lives at `/admin/`
- route contribution storage details are documented in [docs/route-contributions.md](./docs/route-contributions.md)

## Current seed rivers

- Cannon River: Cannon Falls to Welch
- Straight River: Krogh's Landing to Faribault
- Zumbro River: Green Bridge to Zumbro Falls
- Black Hawk Creek: Franck Park to Ranchero Road
- Rice Creek: Peltier Lake to Long Lake
- Kettle River: #5 trailer access to #6 trailer access
- South Fork Zumbro: 90th Street NW to Lake Zumbro
- Upper Iowa River: Kendallville Park to Bluffton Fir Stand Access
- Sugar River: Belleville Community Park to County Road X
- Black Hawk Creek: Ranchero Road to Hope Martin Park
- Bark River: Highway 164 to Merton Millpond
- Kickapoo River: Ontario to Rockton
- Zumbro River: Theilman Access to Kruger Access
- Zumbro River: Kruger Access to West Newton
- Upper Iowa River: Trout Run Park to Lower Dam

Working threshold calibration notes for those seeded rivers live in [docs/seed-river-calibration.md](./docs/seed-river-calibration.md).

## Immediate next actions

1. Slim the detail payload further and make per-source degraded states more explicit when only gauge or only weather is stale.
2. Expand only to additional direct-gauge rivers with defensible thresholds and logistics, including explicit `minimum-only` handling where upper guidance is incomplete.
3. Keep the scheduled persistent river snapshots healthy and verify production reads the latest successful capture.
4. Review the scheduled snapshot workflow when its quality or upstream-health gate fails; the previous successful snapshot is preserved automatically.
