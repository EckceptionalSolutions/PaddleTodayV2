# Daily workflow

## Daily brief

Run `npm run operations:brief` from the repository root. Node dependencies must be
installed with `npm ci`, and `gh auth status` should confirm GitHub access. The
command still produces a local brief when GitHub is unavailable, explicitly marking
CI health unknown. Missing task or run ledgers cause a nonzero exit after the report
is written. Output and the previous task baseline are in `.local/operations/`.

For a full daily refresh, follow the [report guide](improvement-runbook.md#durable-reports) in this order. Steps 1–3 update tracked files. Step 4 alone reads existing reports and writes local output.

1. Run `npm run operations:dossiers`.
2. Run `npm run operations:freshness`.
3. Run `npm run operations:adoption`.
4. Run `npm run operations:brief`.
5. Read the brief and investigate at most the highest-priority new failure.
6. Save one dated brief under `docs/operations/daily-reports/`, including source
   timestamps, refresh failures, the exact decision needed, and the next eligible work.

Execute refreshes sequentially. If one fails, continue gathering the other reports
and preserve the failure in the final brief. Never treat an older artifact as a
successful refresh. Local analytics export absence is unknown usage, not zero usage.
Metadata checks do not verify current gauge observations or closures. The separate
freshness monitor remains responsible for evidence review.

The brief does not schedule work or append history. To record a result, follow the [run history procedure](orchestrator-runbook.md#run-history) to preserve concurrent entries and archive metadata. Record refresh failures explicitly.
The brief also validates task structure. Inspect `npm run operations:tasks:check`
when it flags schema errors, quarantined status conflicts, or future-dated history.
It also runs bounded CI triage and includes the newest failure's diagnosis. Use
`npm run operations:ci:triage` to refresh that diagnosis separately. Follow the
[deployment workflow guide](deployment-workflow.md) for configuration checks and
Azure permission recovery. Use the included diagnosis before downloading another log.

## Queue discipline

Confirm enabled jobs and schedules in the automation app. Check the latest run separately. Saved local settings and dated audits can outlive a job. Leave paused workers paused.

Use the [planner preview](orchestrator-runbook.md) to check eligibility before starting research. An unchanged empty queue needs no build. Reopen blocked work only with fresh evidence or a satisfied retry condition. Follow the [overlap review loop](improvement-runbook.md#overlap-review-loop) if the queue needs a refresh. That command can write tasks and history.

Timestamp-only report regeneration, unchanged empty queues, and previously reported
missing analytics exports do not by themselves constitute meaningful changes.

## Verification

- Use `npm run verify` for the checks and workspace tests in `npm test`, then the production build without repeating type checks.
- Use `npm run operations:verify` for the full evidence, safety, independent verification, capacity, test, build and rollback gates. The [verification script](../../scripts/operations-verify.ts) records its result in the [run ledger](orchestrator-runbook.md#run-history).

For route changes, retain the route-specific checks required by the route workflow.
The combined command does not replace those requirements. No deployment, merge,
store submission, or external notification is performed by these commands.

## Audit and rollback

The [September workflow audit](workflow-audit-2026-09-06.md) and [follow-up](workflow-follow-up-2026-09-06.md) document prior schedules. Before changing an automation, record its current ID, project, enabled state and schedule in America/Chicago. Restore those settings in the app if a change must be reversed. Avoid recreating obsolete jobs from old backups.
