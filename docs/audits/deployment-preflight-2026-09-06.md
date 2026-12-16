# Deployment preflight audit, September 6, 2026

This record preserves the incident and original local verification. For current failures use [CI triage and component recovery](../operations/deployment-workflow.md).

## Monitoring permissions

[Snapshot Worker run 34000887461](https://github.com/EckceptionalSolutions/PaddleTodayV2/actions/runs/34000887461)
failed at job deployment because its identity lacked
`Microsoft.Insights/actionGroups/write` and
`Microsoft.Insights/scheduledQueryRules/write` for the template's monitoring resources.
Have the Azure resource owner review those exact scopes and the deployment identity's
role assignments. After the permission issue is resolved, validate under that
identity before rebuilding. Local workflow edits do not resolve the Azure permissions.

## Local verification of this change

- Repository type checks and associated audits passed.
- Fourteen focused CI/configuration and daily-brief tests passed, including branch
  isolation, superseded failures, real ARM error wording, and secret-safe reporting.
- All three workflow YAML documents parsed; preflight ordering was verified.
- Mocked Azure CLI integration verified Provider arguments and temporary-file
  cleanup for exit codes 0 and 3, without invoking Azure.
- Live read-only triage correctly identified the two missing monitoring operations;
  the daily brief included the findings.

Azure-side validation and deployments were not executed locally. Workflow changes
take effect after they are merged into a branch that triggers deployment.
