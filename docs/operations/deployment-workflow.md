# Deployment checks and CI recovery

For component selection and pinned revisions, start with the [publication handoff](publication-handoff.md). For post-deployment HTTP checks, use [deployment readiness](../deployment-readiness.md). For a known bad release, use [component recovery](#component-recovery).

## Triage a failed run

`npm run operations:ci:triage` reads GitHub Actions through the authenticated `gh`
CLI and writes `.local/operations/ci-triage.md` and `.json`. It inspects the newest
outstanding failure among the latest run for each workflow/branch in the most
recent 100 runs. At most one failed log is downloaded per invocation. A newer
success supersedes an older failure on the same branch; a pending replacement is
unverified. Other failures remain counted as uninspected. This is a bounded sample,
not a complete repository health check.

The daily brief runs triage automatically. Reports retain recognized Azure operation
names and fixed recovery guidance, not raw logs, credential values, or principal
identifiers. An unavailable GitHub API or log is reported as unknown rather than
healthy. Neither command retries a workflow or changes Azure resources.

## Fail early in CI

The API, frontend, and snapshot deployment workflows now check required configuration
before dependency installation or Azure login. To check a deployment target locally, run
`npm run deployment:config:check -- api` (or `frontend`, `snapshot`), supplying the
matching environment variables through your normal secret mechanism.

- API: `AZURE_WEBAPP_NAME`, `AZUREAPPSERVICE_PUBLISHPROFILE`.
- The frontend checks `AZURE_CREDENTIALS` for Blob publishing and `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_ZONE_ID` for Workers. The workflow maps `CLOUDFLARE_WORKERS_API_TOKEN` to `CLOUDFLARE_API_TOKEN` and verifies production domain ownership before publishing.
- Snapshot: `AZURE_CREDENTIALS`, `GHCR_PULL_TOKEN`, and `SNAPSHOT_SAS_URL` (the workflow maps the SAS from
  `RIVER_SNAPSHOT_CONTAINER_SAS_URL`). Credentials must contain the four service
  principal fields expected by the existing Azure login. SAS must use HTTPS, have
  a signature, and not have an invalid or expired explicit expiry. Stored-policy
  SAS without an explicit expiry is allowed.

The snapshot workflow publishes to the private package
`ghcr.io/eckceptionalsolutions/paddletoday-worker`. It uses the
`GHCR_PUSH_TOKEN` repository secret with `write:packages` access for builds.
Azure pulls the image using the separate `GHCR_PULL_TOKEN` classic token with
`read:packages` access. The package is linked to the private
`azure-workload-images` repository. Keep both repository secrets and the
deployed job's pull credential current when rotating the tokens.
Deployment resolves the source commit tag to an image digest, then
uses the [worker deployment script](../../scripts/snapshot-worker-deployment.sh) to validate and deploy the same
job parameters. Azure CLI 2.76+ supports explicit `--validation-level Provider`.

The validation script passes secure parameters through a temporary file, removes
it on success or failure, and suppresses normal Azure result output. Do not enable
shell tracing or Azure debug output for secret-bearing deployment steps.
The existing `deployment:azure:verify` command checks deployed platform posture;
it serves a different purpose from deployment template validation.

Azure documents Provider validation and permission checks in
[deployment group validate](https://learn.microsoft.com/en-us/cli/azure/deployment/group?view=azure-cli-latest#az-deployment-group-validate)
and [server-side preflight](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-preflight).

If a failure names an Azure monitoring operation, check whether the run requested
`provision_monitoring`. Have the resource owner review the exact failing scope
and validate with the deployment identity before retrying. The [September 2026 incident](../audits/deployment-preflight-2026-09-06.md) documents one example.

## Component recovery

Record the failed run ID, pinned revision and last verified revision for the affected component. Check for a [pending deployment or missing verification](publication-handoff.md#evidence-and-recovery) before dispatching anything. A rollback changes production. Coordinate it with pending releases and fix or revert the offending change on main so a later deployment cannot reintroduce it.

### Frontend

1. Get the verified apex and www Worker version UUIDs and matching full source SHA from the same known-good release. Check the [frontend workflow](../../.github/workflows/azure-static-web-apps.yml) evidence and Cloudflare version history.
2. On main run [Paddle Today Frontend Cutover](../../.github/workflows/cloudflare-frontend-cutover.yml) with `operation=rollback-worker`, `worker_version_id`, `www_worker_version_id` and `source_revision`. The two rollbacks run sequentially. If either fails, inspect both active versions before retrying.
3. Confirm both version tags and domain ownership. Check `sourceRevision` at `/.well-known/paddletoday-frontend-release.json` against the chosen frontend SHA. Then check the homepage, www redirect, mobile association files and [public smoke suite](../deployment-readiness.md#recommended-deploy-flow) from an allowed client.

The old `rollback-azure` operation depends on a retired resource. The [November cutover record](../audits/frontend-production-rollout-2026-11-05.md) preserves the migration and recovery test results.

### API

Check the [App Service workflow](../../.github/workflows/azure-app-service-api.yml) and the running `buildRevision` at `/api/health`. Before redeploying a known-good `source_revision` from main, confirm compatibility with current storage, web and installed mobile clients. Check the deployed revision, account and trip readiness and [smoke results](../deployment-readiness.md#recommended-deploy-flow). A code deployment leaves stored data in place.

### Snapshot worker

Dispatch the [worker workflow](../../.github/workflows/azure-container-apps-snapshot-worker.yml) on main with the previously verified full commit SHA as `source_revision` and enable `reuse_image`. The image must already exist in GHCR. Verify a [scheduled execution on that digest](publication-handoff.md#snapshot-wait-timers). For platform drift, provisioning and stale data follow [worker operations](../azure-container-apps-snapshots.md#deployment).
