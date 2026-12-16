# Deployment Readiness

## Runtime shape

- Build the static app with `npm run build`.
- Cloudflare Workers Static Assets serves the public frontend; a fixed-origin Worker proxies `/api/*` to the existing B1 App Service. A separate www Worker preserves permanent redirects to the apex. The duplicate Azure Static Web App was retired on November 5, 2026; see the [frontend recovery procedure](operations/deployment-workflow.md#frontend).
- The App Service package also contains `dist/` and serves the built app plus `/api` from one Node process with `npm run start`. This makes the backend origin independently smoke-testable and provides a one-origin fallback without changing browser API paths.
- `npm run package:api` compiles the reachable server code to `deploy-package/server.mjs`, copies the eight declared operations/control-plane JSON resources, and retains the complete static fallback. HTML pages are stored as lossless gzip files with an inventory; the server streams gzip directly or decompresses for clients requesting identity. Gallery and geometry files remain available.
- The API workflow installs the packaged production dependencies once, verifies the isolated runtime and every static resource, and deploys that prepared directory. Its packaged `npm start` runs `server.mjs`; the root development startup continues to run the TypeScript source. `api-package-manifest.json` records inputs, dependency versions, resource hashes, and byte counts.
- API packages built in GitHub Actions bake `GITHUB_SHA` into the server bundle. The manifest and both health endpoints expose `buildRevision`; source-mode development and explicitly unversioned local packages report `null`. For a local versioned package, pass `--revision <full-commit-SHA>` to the packager. The running identifier is a compiled literal, so changing an environment variable or uploaded manifest cannot make an older worker claim a newer release.
- The Node server reads:
  - `PORT` or `CANOE_API_PORT`
  - `CANOE_API_HOST`
- The API uses a dedicated OpenTelemetry request tracer when `APPLICATIONINSIGHTS_CONNECTION_STRING` is present. Keep `ApplicationInsightsAgent_EXTENSION_VERSION` and `XDT_MicrosoftApplicationInsights_Mode` unset on the Linux API. The managed agent duplicated requests and captured raw URLs. The application tracer exports bounded route families, methods and status codes. Automatic dependency and exception reporting is outside this tracer.
- After configuration changes, wait for a new `startedAt` at `/api/health` and check the deployed revision and readiness. Send a health request with a synthetic query marker. After ingestion, group Application Insights requests since the restart by `sdkVersion` and `resultCode`. Confirm the application tracer has the expected status codes, no request URLs or marker values, and no parallel managed-agent stream. Use aggregate counts and exclude pre-restart traffic.
- Umami Cloud web analytics loads with PaddleToday's public website ID by default. `PUBLIC_UMAMI_WEBSITE_ID` can override the ID and `PUBLIC_UMAMI_SCRIPT_SRC` can select a custom or self-hosted script. The public website ID is not a credential.

## Health endpoints

- Public frontend origin: `/api/health` and `/api/health/ready`
- Direct App Service origin: `/health` and `/health/ready` are aliases; the `/api/...` forms work there too

The public Paddle Today origin uses the Cloudflare API proxy. Use `/api/health/ready` for public deploy-time checks. It verifies the static index is present when the App Service is running in one-origin mode. GitHub-hosted runners receive the existing public CDN bot challenge: frontend CI checks the staged release over HTTP and verifies production versions/domain ownership through the authenticated Cloudflare API. Public HTTP/search/mobile checks run separately from an allowed client; a challenge is not treated as a passing public response.

The API deployment action explicitly requests an App Service restart using the existing publish profile. Before capability checks, the workflow runs `scripts/wait-for-api-revision.mjs` against the configured App Service origin with `DEPLOYMENT_EXPECTED_REVISION` set to the workflow commit. It waits up to four minutes for a healthy process reporting that exact revision. An older healthy worker, a missing revision, redirects and startup failures do not satisfy the gate. The subsequent deployment smoke check independently requires the same revision from both health endpoints. These checks establish which API code is running; public cache withdrawal, route/source behavior and Google processing still need their own verification.

The restart option is provided by the existing [Azure deployment action](https://github.com/Azure/webapps-deploy/blob/v3/action.yml). The workflow also explicitly restarts App Service after upload and configuration succeed. Azure accepting a restart does not prove process replacement: when exercising a restart without changing source revision, compare health `startedAt` and continue observing until the new process is serving. These checks add no new credential or permission.

Both endpoints expose:

- in-memory cache stats, so a deploy can distinguish "server is up" from "server is repeatedly missing cache and upstreams"
- privacy-safe upstream telemetry grouped by hostname, including request success/failure rate, retries, rate limits, 5xx responses, timeouts, latency, consecutive failures, and the most recent failure category

The telemetry is process-local and resets on restart. It intentionally records hostnames rather than full URLs so gauge IDs, coordinates, and query parameters are not copied into health payloads. Readiness remains a process/static-asset check; a transient upstream failure is visible in telemetry but does not restart an otherwise healthy server.

The scheduled river-snapshot job evaluates the same telemetry in the process that actually contacts gauge and weather providers. It preserves the previous production snapshot and fails the workflow when the aggregate failure rate reaches 35% after 50 requests, a provider reaches 75% after 10 requests, a provider reaches eight consecutive failures, or the scoring run produces no telemetry. These deliberately require meaningful samples so a brief upstream wobble does not create a noisy incident. Override them only when needed with:

- `UPSTREAM_MONITOR_MIN_REQUESTS`
- `UPSTREAM_MONITOR_MAX_FAILURE_RATE`
- `UPSTREAM_MONITOR_MIN_PROVIDER_REQUESTS`
- `UPSTREAM_MONITOR_MAX_PROVIDER_FAILURE_RATE`
- `UPSTREAM_MONITOR_MAX_CONSECUTIVE_FAILURES`

## API runtime notes

- `/api/rivers/summary.json` returns a lean summary envelope for the homepage, not the full scoring object for every river.
- `/api/rivers/:slug.json` returns a slimmer detail envelope that keeps live scoring data but drops static editorial fields already baked into the HTML.
- `/api/rivers/:slug/preview-photo.json` returns the featured photo and its attribution without shipping the entire gallery catalog to browser boards. Deploy this endpoint before releasing the updated home/weekend scripts. Previously cached previews work offline for seven days; an uncached or unavailable photo leaves the board's neutral image fallback.
- Every JSON response includes a `requestId`, and the same value is sent in the `x-request-id` response header.
- Request logs now include the request ID so browser/API failures can be matched to server logs quickly.
- Manual history and river-snapshot refresh endpoints fail closed in production unless `HISTORY_SNAPSHOT_TOKEN` or `SNAPSHOT_REFRESH_TOKEN` is configured.

## Write-endpoint rate limits

Alerts, feedback, route contributions, and route requests each have an independent per-client sliding-window quota. The default is five attempts per ten minutes. A rejected request returns `429` with `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, and `Retry-After` headers. Rejected attempts do not extend the lockout.

Optional runtime overrides:

- `RATE_LIMIT_WINDOW_MS` and `RATE_LIMIT_MAX` set the shared defaults.
- `RATE_LIMIT_ALERTS_WINDOW_MS` / `RATE_LIMIT_ALERTS_MAX`
- `RATE_LIMIT_FEEDBACK_WINDOW_MS` / `RATE_LIMIT_FEEDBACK_MAX`
- `RATE_LIMIT_ROUTE_CONTRIBUTIONS_WINDOW_MS` / `RATE_LIMIT_ROUTE_CONTRIBUTIONS_MAX`
- `RATE_LIMIT_ROUTE_REQUESTS_WINDOW_MS` / `RATE_LIMIT_ROUTE_REQUESTS_MAX`
- `RATE_LIMIT_ADMIN_LOGIN_WINDOW_MS` / `RATE_LIMIT_ADMIN_LOGIN_MAX`

When the API is behind a reverse proxy, set `TRUSTED_PROXY_IPS` to a comma-separated list of the proxy socket addresses before enabling forwarded-client attribution. Forwarded headers from unlisted clients are ignored and the limiter uses the direct socket address. Configure a shared edge limit for multi-instance deployments.

The application limiter is a bounded, process-local abuse backstop. Multi-instance deployments must also configure and validate an edge limit at App Gateway, Front Door, Cloudflare, or an equivalent shared ingress layer.

The API deployment package and snapshot worker use committed lockfiles and `npm ci`; the API startup command assumes dependencies were installed during deployment. Run `npm run snapshots:capacity` against a captured summary before release to record payload headroom against the 4 MiB summary budget.

Contribution uploads are decoded, resized, re-encoded as JPEG, and metadata-stripped before they can become public derivatives. Apply the retention windows and deletion procedure in [`contribution-retention-policy.md`](contribution-retention-policy.md) before enabling long-term production retention.

Private paddle-log photos now store JPEG bytes under `trip-photo-bytes/` in the existing private trip container and Hot tier. The authorized log/index retains metadata and byte quotas; existing `trip-photos/*.json` objects remain supported. The HTTP upload and offline queue formats are unchanged. Deploy compatible readers to all API instances and retain a compatible rollback build before enabling new-format uploads. This change does not migrate existing objects or alter cloud retention.

An authenticated administrator can remove a contribution with `DELETE /api/admin/route-contributions/{submissionId}`; the handler removes the submission index entry, source files, and any approved community derivatives.

Exercise the complete HTTP contract against a local or staging API:

```sh
RATE_LIMIT_BASE_URL=https://staging.example.com npm run rate-limit:smoke
```

The command uses honeypot no-op alert submissions, confirms the configured number are accepted, and then validates the `429` payload and retry headers. It refuses to run against the public Paddle Today origin unless `RATE_LIMIT_ALLOW_PRODUCTION=true` is set intentionally. Set `RATE_LIMIT_EXPECTED_MAX` when the target uses a non-default alerts quota.

## Recommended deploy flow

For production publication, follow the [merged-change handoff](operations/publication-handoff.md). To rehearse locally and verify a release, use the following steps.

1. Install dependencies with `npm ci`.
2. Build with `npm run build`.
3. Start with `npm run start`.
4. Probe `/api/health/ready` through the public frontend origin.
5. Probe `/api/rivers/summary.json`.

Run the smoke suite against the public origin. To check the API revision too, set `DEPLOYMENT_EXPECTED_REVISION` to the API workflow's pinned SHA. The frontend and API can have different revisions.

```sh
DEPLOYMENT_BASE_URL=https://paddletoday.com npm run deployment:smoke
```

The suite checks readiness, health/cache/upstream telemetry, the static homepage, summary and weekend boards, a real route detail, GPX and calendar attachments, JSON request IDs, security headers, and the response-header/body request-ID match. It defaults to `/api/health` and `/api/health/ready`, which work through both the linked frontend origin and the App Service origin. `DEPLOYMENT_HEALTH_PATH` and `DEPLOYMENT_READINESS_PATH` can override those paths for a nonstandard ingress. The API deployment workflow runs the same suite after deployment with the expected revision and bounded retries for App Service startup. The [workflow](../.github/workflows/azure-app-service-api.yml) uses `AZURE_WEBAPP_URL`, then `API_ORIGIN`, then the default App Service origin. Check the public frontend separately.

## Pre-release checklist

- `npm test` passes.
- `npm run build` passes.
- `/api/health/ready` returns `200` through the public origin.
- `/api/rivers/summary.json` returns live river JSON.
- `/api/health` shows sane cache counters and no runaway `loadErrors`.
- `/api/health` shows upstream `failureRate`, `consecutiveFailures`, `rateLimitedResponses`, and `timeouts` within expected bounds for USGS, NWS, and NOAA hosts.
- Logo and map assets load under the deploy origin.
- At least one detail page loads score, checklist, outlooks, map, and gauge chart.
- The built frontend includes the deferred Umami script with website ID `ce97ebc3-44ba-4c12-898e-666c904bc6b6`.
- Logs and `/api/health` show normal request flow without repeated upstream failures.
- `npm run rate-limit:smoke` passes against staging, and any shared edge limiter has a separately recorded 429 test.
- The public ingress restricts direct App Service access as intended, terminates TLS, sends HSTS, and uses least-privilege SAS/IAM scopes; follow [`deployment-platform-verification.md`](deployment-platform-verification.md) and record the platform-side evidence with the deployment run.

## Current constraints

- The hot response cache is in-memory; scheduled river and history snapshots are persisted separately when blob storage is configured.
- Application rate-limit buckets are process-local; use an edge limit for a shared quota across scaled instances.
- A [scheduled Container Apps job](azure-container-apps-snapshots.md) captures snapshots independently of the API process.
- Summary, weekend, group, and detail endpoints use stored river snapshots when configured. Valid snapshots older than two hours are returned with `snapshotStatus: "stale"`, `snapshotAgeSeconds`, and degraded live-data states; the API does not fan out a full live-board recomputation merely because a stored snapshot is stale. If no valid stored snapshot exists at all, the endpoints retain their live fallback behavior.
