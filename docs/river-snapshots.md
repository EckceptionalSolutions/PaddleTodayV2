# River Snapshots

Paddle Today can precompute route snapshots so homepage and river APIs serve stored data instead of recomputing scores for every user request.

## What gets stored

Each refresh writes:

- `summary.json`
- `details/<slug>.json`
- `groups/<riverId>.json`

Those payloads match the existing API shapes for:

- `/api/rivers/summary.json`
- `/api/rivers/<slug>.json`
- `/api/river-groups/<riverId>.json`

## Runtime behavior

The API now works like this:

1. read the latest stored snapshot
2. return it immediately if available
3. fall back to live scoring only when no stored snapshot exists

This keeps page traffic from driving live recomputation under normal operation.

## Local development

No setup is required.

Refresh local snapshots with:

```powershell
npm run snapshots:refresh
```

Local files are written under:

- `.local/river-snapshots/summary.json`
- `.local/river-snapshots/details/<slug>.json`
- `.local/river-snapshots/groups/<riverId>.json`

## Production storage

Set `RIVER_SNAPSHOT_CONTAINER_SAS_URL` and `RIVER_SNAPSHOT_BLOB_PREFIX=river-snapshots` on the API to read published data. The [manual refresh endpoint](#manual-refresh-endpoint) also requires a refresh token.

## Scheduled refresh

The Azure Container Apps Job `paddletoday-river-snapshots` runs at minutes 07 and 37 UTC. For the schedule, deployment and execution checks, see the [Azure worker runbook](azure-container-apps-snapshots.md). The worker checks one USGS station, then loads the other distinct primary stations in bounded batches before scoring. The scheduled worker can wait once for a USGS cooldown within its first 20 minutes. It retries only the affected stations and reuses previously fetched observations with their original timestamps. A repeated cooldown or one beyond that deadline stops the refresh before publication. A failed full capture waits for the next scheduled slot, preserving quota when another provider is down. Let the provider’s retry interval expire before requesting an extra run.

The scheduled Azure worker can use the last 250 requests on its USGS key. Manual captures, history collection, on-demand scores, gauge context and camera lookups defer new keyed requests when the reported remaining balance is 250 or lower. Cached reads still work. Each process uses the provider’s response headers for its own credential, checks the balance before its first optional request and after an idle interval, and accounts for requests already in flight. A low balance is rechecked on demand after five minutes. A provider-supplied cooldown takes precedence. An optional capture that encounters the reserve leaves the published data in place.

The deployment workflow watches the next production execution that starts with the deployed image. A successful worker verifies its Blob write by reading a route detail with the same generation timestamp. Compare that timestamp with the public summary and route detail when checking live freshness.

The API keeps a bounded in-process read cache for published snapshots. Its
default revalidation window is 45 seconds; set
`RIVER_SNAPSHOT_READ_CACHE_TTL_MS` to tune it during a measured rollout. The
snapshot and history writers request the Hot Blob access tier for future writes;
the storage account remains RA-GRS and existing blobs can be migrated separately.

Before writing, the runner rejects broadly degraded captures so a large upstream outage cannot replace the last usable production snapshot.

## Manual refresh endpoint

The API still exposes:

- `POST /api/snapshots/refresh`
- `POST /api/snapshots/refresh?async=1` for a `202 Accepted` background refresh

When `SNAPSHOT_REFRESH_TOKEN` is set, the request must send the same token in:

- `x-history-token`

If `SNAPSHOT_REFRESH_TOKEN` is not set, the endpoint falls back to:

- `HISTORY_SNAPSHOT_TOKEN`

Overlapping manual requests on one API process share a capture. A synchronous request waits for its result. Background requests report started or running. After an ambiguous failure, check storage before retrying. Recording manual publication evidence is disabled by default. See [manual publication evidence and rollback](engineering/2026-12-11/notification-followup.md#manual-api-publications).

[Route score history](history-snapshots.md) captures a separate hourly record.
