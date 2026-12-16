# Azure Container Apps snapshot worker

River snapshot generation runs as a scheduled Azure Container Apps Job. The
job is the authoritative production scheduler; the GitHub Actions snapshot
workflow remains available for manual fallback and verification.

## Architecture

```text
Azure Container Apps scheduled job
  -> snapshot-worker container
  -> npm run snapshots:refresh
  -> existing river-snapshots Blob container
  -> API reads the published summary/detail blobs
```

The worker uses one replica, a 30-minute UTC schedule at minute 7 and 37,
a 1,800-second replica timeout, and no automatic replica retries. The schedule is
intentionally offset from the GitHub Actions load boundaries that caused the
previous gaps.

Resources are defined in:

- `infra/azure/container-apps-platform.bicep`
- `infra/azure/container-apps-job.bicep`
- `infra/azure/snapshot-worker/Dockerfile`
- `.github/workflows/azure-container-apps-snapshot-worker.yml`

The worker runs in the `paddletoday-jobs` Azure environment with Log Analytics.
The deployment publishes the worker image to GitHub Container Registry and
configures Azure to pull the selected digest with a read-only package credential.
See [deployment checks and CI recovery](operations/deployment-workflow.md#fail-early-in-ci)
for registry setup and [component recovery](operations/deployment-workflow.md#snapshot-worker) for rollback.

The optional monitoring deployment creates an Azure Monitor log-search alert and action
group. It evaluates terminal job executions every 15 minutes and emails the
operations mailbox only when the two most recent executions both exhausted
their retry limit. A later successful execution automatically resolves the
alert. Set the optional GitHub Actions variable `SNAPSHOT_ALERT_EMAIL` to
override the default `hello@paddletoday.com` recipient.

## Deployment

Worker changes reach the [deployment workflow](../.github/workflows/azure-container-apps-snapshot-worker.yml) through matching pushes to main or the [merged-change handoff](operations/publication-handoff.md). The platform check compares the compiled
template with the last successful `container-apps-platform` deployment and checks
the environment and logging workspace. A changed template triggers an incremental
platform deployment. An unchanged, healthy platform is reused. Worker deployment
still publishes or reuses the selected image, deploys its digest and verifies a
successful scheduled execution using the [wait timers](operations/publication-handoff.md#snapshot-wait-timers).

A failed read, missing deployment record, unexpected target or resource drift stops
routine deployment. Inspect the environment and workspace first. For initial setup
or a reviewed repair, run the worker workflow on main with `provision_platform`
enabled. This explicitly applies the platform template and continues the worker
deployment. The separate `provision_monitoring` flag controls the optional alerts.
The check only needs read access to the environment, workspace and deployment
record, including template export. It does not request logging keys.

The worker currently receives the existing
`RIVER_SNAPSHOT_CONTAINER_SAS_URL` through a Container Apps secret. The next
security hardening step is replacing that SAS-based Blob adapter with Azure
Entra authentication and assigning the job and API only the required Blob
data roles. Azure-hosted runs also treat the NOAA MRMS rainfall endpoint as an
optional provider because its Azure responses currently return HTTP 403;
NWS weather and gauge coverage remain protected by the normal quality gates.

Station observations older than three hours fall back to the hourly forecast,
using the forecast hour's timestamp and source label. Supplemental NWS grid
failures leave hourly temperature, wind, and rain probability available. The
snapshot quality gate requires fresh weather on at least 85% of scored routes;
stale observations do not count toward that threshold.

## Operations

List recent executions:

```sh
az containerapp job execution list \
  --name paddletoday-river-snapshots \
  --resource-group paddletoday
```

Start a manual execution:

```sh
az containerapp job start \
  --name paddletoday-river-snapshots \
  --resource-group paddletoday
```

The existing manual GitHub workflow can be run from the Actions tab when a
runner-based verification is needed. It should not be used as the normal
production schedule.

## Failure behavior

The snapshot command already retries individual upstream reads and publishes
the summary blobs last. If a run fails, the previous complete summary remains
available. Once it is more than two hours old, public summary, weekend, group,
and detail endpoints keep serving it with `snapshotStatus: "stale"`, an age,
and degraded live-data states instead of recomputing the full board inside a
request. Clients show a visible stale-data warning. The [job template](../infra/azure/container-apps-job.bicep) disables replica retries. Check the next scheduled execution and the optional monitoring rule described under [Architecture](#architecture) before starting a manual capture.
