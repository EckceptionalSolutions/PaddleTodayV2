# PaddleToday documentation

Start with the task you are doing. The [repository README](../README.md) maps product features to code and focused checks.

| Task | Start here | Related procedures |
| --- | --- | --- |
| Run or change the app | [Local website and API](local-development.md) · [Local mobile testing](mobile-local-development.md) | [Shared code roadmap](dry-maintainability-roadmap.md) · [Web map maintenance](web-map-maintenance.md) |
| Prepare a release | [Mobile store checklist](mobile-store-release-checklist.md) · [Account and trip releases](trip-features-release-setup.md) | [Native QA](mobile-native-qa-plan.md) · [Offline packet QA](mobile-offline-trip-qa.md) · [Verified links](mobile-verified-links.md) |
| Deploy or recover a component | [Merged-change publication](operations/publication-handoff.md) | [Runtime and smoke checks](deployment-readiness.md) · [CI recovery](operations/deployment-workflow.md) · [Component recovery](operations/deployment-workflow.md#component-recovery) |
| Operate snapshots and storage | [Scheduled snapshot worker](azure-container-apps-snapshots.md) | [River snapshots](river-snapshots.md) · [Historical observations](history-snapshots.md) · [Static assets](static-asset-hosting.md) · [Platform verification](deployment-platform-verification.md) |
| Add or change river coverage | [Route acceptance requirements](route-addition-requirements.md) · [Route QA](route-qa.md) | [Scoring sources](source-adapters.md) · [Safety policy](route-safety-policy.md) · [Corridor review](corridor-review-workflow.md) · [Publication policy](seo-route-publication-policy.md) |
| Verify access coordinates | [Access quality audit](access-point-quality-workflow.md) · [Remediation runbook](access-point-remediation-runbook.md) | [Coordinate failure review](route-coordinate-failure-review.md) · [Historical batch evidence](access-remediation/) |
| Plan or review operations work | [Daily workflow](operations/workflow-runbook.md) · [Operations records](#operations-records) | [Orchestrator](operations/orchestrator-runbook.md) · [Route automation](../automations/route-control-plane/README.md) · [State research](state-route-memories/README.md) |
| Review feedback or growth | [Support triage](mobile-support-triage.md) · [Growth measurement](growth-measurement-ops.md) | [Route requests](route-requests.md) · [Contributions](route-contributions.md) · [Cloudflare traffic](cloudflare-traffic-ops.md) · [Firebase diagnostics](firebase-diagnostics-ops.md) |

## Operations records

Use the runbook for the task below when changing a procedure. Update that guide alongside its command or workflow and link to it from related guides.

| Task | Maintained procedure | Source or output |
| --- | --- | --- |
| Prepare the daily brief | [Daily workflow](operations/workflow-runbook.md#daily-brief) | [Brief generator](../scripts/operations-daily-brief.ts) writes local files. Save reviewed summaries in [daily reports](operations/daily-reports/). |
| Select work and record a decision | [Orchestrator](operations/orchestrator-runbook.md) | [Task board](operations/tasks.json), [roles](operations/agent-roles.json) and [policy](operations/gate-policy.json) govern assignments. |
| Inspect or repair history | [Run history](operations/orchestrator-runbook.md#run-history) | [Active tail and archive manifest](operations/runs.json) plus [immutable chunks](operations/run-archive/) form the ledger. |
| Refresh a report or review its age | [Report commands and outputs](operations/improvement-runbook.md#durable-reports) | Use the generator and review its diff. Check the observation period separately from file timestamps. |
| Maintain tooling or reproduce a benchmark | [Script guide](../scripts/README.md) | [npm commands](../package.json) and [tool directories](../scripts/) identify the entry points and their effects. |

## Historical evidence

Use [audits](audits/), [daily reports](operations/daily-reports/), [batch evidence](access-remediation/) and [archived plans](archive/) to reconstruct past decisions. Preserve dates, original measurements and source attributions. Record a new observation separately. For example, the [hosting migration](audits/frontend-production-rollout-2026-11-05.md) records the November cutover and the [frontend recovery procedure](operations/deployment-workflow.md#frontend) covers a rollback today.
