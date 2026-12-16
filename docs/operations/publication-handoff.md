# Merged-change publication

[Publish merged changes](../../.github/workflows/publish-merged-changes.yml) observes successful [Operations gates](../../.github/workflows/operations-gates.yml) PR runs. It resolves the tested PR through the commit API (the run's PR list can be empty after squash merging), reads its merge commit through GraphQL, checks that the same head was merged into this repository's `main`, and reconciles the current main commit against each component's most recent verified deployment. The current REST pull response does not provide `merge_commit_sha`.

The handoff uses the push-path filters in the frontend, API, and snapshot-worker workflow files. Unknown baselines and comparison lists that may exceed GitHub's 300-file limit conservatively require deployment. This catches changes from an intermediate handoff replaced in GitHub's pending queue. Asset-only checks and historical jobs without the explicit source/deploy title are not accepted as publication baselines.

Each requested workflow receives a full `source_revision` SHA. Checkout, API package identity, API revision gates, worker image tag, and worker `SOURCE_REVISION` use that pinned input. The workflow definition is dispatched on `main`; its GitHub `head_sha` can therefore differ from the pinned source. Use the source in the run title and handoff artifact when inspecting the actual deployed content. Existing deployments for the same source are reused. An existing failed run is surfaced for inspection rather than silently retried.

After dispatch the handoff saves a source-indexed copy of its manifest and checks the requested run IDs once. This covers deployments already finished when the index becomes available. Each component on main has a final job that explicitly dispatches [Verify merged deployments](../../.github/workflows/verify-merged-deployments.yml) with its own run ID, including after a failed deploy step. Only the isolated request job needs Actions write permission for this dispatch. It runs no checkout or project code. The checker itself is read-only and allows up to a minute for the requesting workflow to finish. It looks up the pinned source, verifies the publisher workflow and branch, matches the exact deployment ID, and rechecks all siblings in each matching handoff. No runner stays assigned between completions. The worker workflow still waits for its exact verification execution to succeed with the expected image.

Check the handoff status first. `no-deployment-needed` completes publication without component runs. For `deployments-requested`, a green handoff confirms dispatch. Only `deployment-workflows-succeeded` in a result confirms every requested deployment succeeded. A check can record `waiting` while other components finish. A failed or cancelled component fails the check. Component timeouts still apply. There is no separate 65-minute observer alarm for queued runs or a missed check.

## Reusing a full test run

When the merged revision is still the tip of main, the handoff passes the gate run ID to website and API deployment. Compare the tree in the auto-merge job name with `git rev-parse 'HEAD^{tree}'` in the pinned checkout. The [verifier](../../scripts/lib/verified-gate.mjs) checks GitHub's same-repository PR run and job results, including the full gatekeeper step. It never executes PR artifacts.

Only an exact tree match with successful full tests can replace the broad deployment test suite. If main moved, the job ran only guide checks, or evidence is missing, deployment runs its usual tests. API package checks, builds, canary, deployment and smoke verification remain independent. Omit `gate_run_id` on a manual dispatch to run the broad tests again.

## Evidence and recovery

- `publication-handoff` records the merged PR, target source, component baselines, selection reasons, and requested or reused run IDs. A partial or unknown dispatch outcome is retained if a request fails.
- `publication-watch-<source SHA>` indexes successful requests for completion events. A direct deployment without a matching handoff has no aggregate result.
- `publication-result` in the handoff is an initial snapshot. Look in the **Check deployment <component run ID>** run for the latest result, one JSON per matching handoff. For a missing check (including a run cancelled before its final job) or read failure, run **Verify merged deployments** on main with the completed component ID as `deployment_run_id` while the watch artifact is retained. It cannot dispatch deployments. Workflow success is separate from release-specific verification of ordinary public URLs, API content, canonicals, and snapshot provenance.
- `snapshot-verification-execution` records the completed worker execution and image identity.

For a failed release, use [CI triage and component recovery](deployment-workflow.md) and [public verification](../deployment-readiness.md#recommended-deploy-flow).

If a handoff or observation fails, inspect these exact run/execution handles first. A POST timeout may already have created a deployment. Check for that source's named run before requesting another. For a known failed deployment, inspect or rerun that deployment; do not restart a live run because a local observation expired.

The handoff can be resumed with `workflow_dispatch` and the successful `Operations gates` run ID in `gate_run_id`. It repeats merge validation and baseline reconciliation and reuses existing runs. A PR still awaiting merge is recorded as `not-merged`; it is never dispatched as a release. No new personal access token, alert run, or notification send is involved.

## Snapshot wait timers

The worker deploy job hands the pinned digest and deployment start to a separate verification job. A GitHub environment delays runner allocation until 10–15 minutes after the next scheduled start at :07 or :37 UTC. The workflow keeps the production concurrency lock. The verifier checks the earliest matching execution, polls if it is still running, and requires successful completion with the expected digest. The timer alone never confirms a deployment.

Run `node scripts/snapshot-verification-timers.mjs` with GitHub CLI access to check the seven empty timer environments. A repository administrator can add missing ones with `--create-missing`. Keep these environments free of secrets and reviewers. A missing timer may cause GitHub to start the verifier immediately and use the original polling behavior. If observation fails, inspect the Azure execution before rerunning only the failed job. Avoid triggering an extra capture.

## Maintaining deployment paths

The website and the API both ship the built Astro site, including the operations dashboard. Keep changes to shared pages, geometry helpers, and dashboard data in both filters. API-only handlers and snapshot worker code have separate triggers. The worker uses its own lockfile and imports a subset of the shared libraries. Test files and archived run records alone do not require a deployment. PR checks still apply.

When adding a runtime dependency or a build step, update the affected workflow's `on.push.paths`. Run `npx vitest run scripts/lib/deployment-inputs.test.ts scripts/lib/merged-deployments.test.ts` to check traced imports and deployment selection. Include files read dynamically or by shell commands explicitly, since an import trace cannot discover them all.

Reference: [GitHub workflow event behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) and [workflow dispatch API](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event).
