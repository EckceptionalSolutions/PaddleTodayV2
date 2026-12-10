targetScope = 'resourceGroup'

@description('Azure region for the worker resources.')
param location string = resourceGroup().location

@description('GitHub account authorized to pull the private worker image.')
param registryUsername string

@secure()
@description('GitHub classic token with read:packages access.')
param registryPullToken string

@description('Container Apps environment that hosts the scheduled worker job.')
param containerAppsEnvironmentName string = 'paddletoday-jobs'

@description('Log Analytics workspace connected to the Container Apps environment.')
param logAnalyticsWorkspaceName string = '${containerAppsEnvironmentName}-logs'

@description('Scheduled river snapshot job name.')
param jobName string = 'paddletoday-river-snapshots'

@description('Digest-pinned worker image in GitHub Container Registry.')
param image string

@secure()
@description('Read/write SAS URL for the existing river snapshot Blob container.')
param snapshotContainerSasUrl string

@secure()
@description('USGS Water Data API key dedicated to the twice-hourly scoring worker.')
param usgsApiKey string

@description('Routes using winter conditions. Use * for all routes or an empty value to disable.')
param winterConditionsRoutes string = ''

@description('Blob prefix used by the snapshot worker and API.')
param snapshotBlobPrefix string = 'river-snapshots'

@description('Detail layout. Enable buckets only after a compatible API reader is deployed.')
@allowed(['legacy', 'detail-buckets-v1'])
param snapshotDetailLayout string = 'legacy'

@description('Operations mailbox that receives repeated snapshot failure alerts.')
param snapshotAlertEmail string = 'hello@paddletoday.com'

@description('Provision or update monitoring resources. Disable for routine worker deployments using the restricted CI identity; existing alerts are retained in Incremental mode.')
param provisionMonitoring bool = true

@description('UTC cron schedule. Azure Container Apps Jobs use five-field cron expressions.')
param cronExpression string = '7,37 * * * *'

@description('CPU cores allocated to the worker replica.')
param cpu int = 1

@description('Memory allocated to the worker replica.')
param memory string = '2Gi'

resource containerAppsEnvironment 'Microsoft.App/managedEnvironments@2025-01-01' existing = {
  name: containerAppsEnvironmentName
}

resource logAnalytics 'Microsoft.OperationalInsights/workspaces@2022-10-01' existing = {
  name: logAnalyticsWorkspaceName
}

resource job 'Microsoft.App/jobs@2025-01-01' = {
  name: jobName
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    environmentId: containerAppsEnvironment.id
    configuration: {
      triggerType: 'Schedule'
      replicaTimeout: 1800
      // A failed full capture can consume another snapshot’s gauge allowance on each replica retry.
      replicaRetryLimit: 0
      scheduleTriggerConfig: {
        cronExpression: cronExpression
        parallelism: 1
        replicaCompletionCount: 1
      }
      secrets: [
        {
          name: 'snapshot-container-sas-url'
          value: snapshotContainerSasUrl
        }
        {
          name: 'ghcr-pull-token'
          value: registryPullToken
        }
        {
          name: 'usgs-api-key'
          value: usgsApiKey
        }
      ]
      registries: [
        {
          server: 'ghcr.io'
          username: registryUsername
          passwordSecretRef: 'ghcr-pull-token'
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'snapshot-worker'
          image: image
          resources: {
            cpu: cpu
            memory: memory
          }
          env: [
            {
              name: 'WINTER_CONDITIONS_ROUTES'
              value: winterConditionsRoutes
            }
            {
              name: 'RIVER_SNAPSHOT_CONTAINER_SAS_URL'
              secretRef: 'snapshot-container-sas-url'
            }
            {
              name: 'USGS_SCORING_WORK'
              value: 'scheduled'
            }
            {
              name: 'USGS_API_KEY'
              secretRef: 'usgs-api-key'
            }
            {
              name: 'RIVER_SNAPSHOT_BLOB_PREFIX'
              value: snapshotBlobPrefix
            }
            {
              name: 'RIVER_SNAPSHOT_DETAIL_LAYOUT'
              value: snapshotDetailLayout
            }
            {
              name: 'RIVER_SCORE_CONCURRENCY'
              value: '24'
            }
            {
              name: 'RIVER_SNAPSHOT_WRITE_CONCURRENCY'
              value: '24'
            }
            {
              name: 'UPSTREAM_MONITOR_IGNORED_PROVIDERS'
              value: 'mapservices.weather.noaa.gov'
            }
          ]
        }
      ]
    }
  }
}

resource snapshotFailureActionGroup 'Microsoft.Insights/actionGroups@2023-01-01' = if (provisionMonitoring) {
  name: '${jobName}-failures'
  location: 'global'
  properties: {
    groupShortName: 'snapshots'
    enabled: true
    emailReceivers: [
      {
        name: 'snapshot-operations'
        emailAddress: snapshotAlertEmail
        useCommonAlertSchema: true
      }
    ]
  }
}

resource consecutiveSnapshotFailures 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = if (provisionMonitoring) {
  name: '${jobName}-consecutive-failures'
  location: location
  properties: {
    displayName: 'Paddle Today snapshot job failed twice consecutively'
    description: 'The two most recent terminal snapshot job executions both failed.'
    severity: 1
    enabled: true
    evaluationFrequency: 'PT15M'
    windowSize: 'PT2H'
    scopes: [
      logAnalytics.id
    ]
    criteria: {
      allOf: [
        {
          query: format('''
            let outcomes = ContainerAppSystemLogs_CL
            | where JobName_s == '{0}'
            | where isnotempty(ExecutionName_s)
            | where Reason_s in ('Completed', 'BackoffLimitExceeded')
            | summarize arg_max(TimeGenerated, Reason_s) by ExecutionName_s
            | top 2 by TimeGenerated desc;
            outcomes
            | summarize ExecutionCount=count(), FailureCount=countif(Reason_s == 'BackoffLimitExceeded')
            | where ExecutionCount == 2 and FailureCount == 2
          ''', jobName)
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: {
            numberOfEvaluationPeriods: 1
            minFailingPeriodsToAlert: 1
          }
        }
      ]
    }
    autoMitigate: true
    actions: {
      actionGroups: [
        snapshotFailureActionGroup.id
      ]
    }
  }
}

resource snapshotFreshnessAlert 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = if (provisionMonitoring) {
  name: '${jobName}-freshness'
  location: location
  properties: {
    displayName: 'Paddle Today snapshot job has no recent success'
    description: 'Alerts when no successful snapshot execution has completed in the expected two-hour window.'
    severity: 1
    enabled: true
    evaluationFrequency: 'PT15M'
    windowSize: 'PT4H'
    scopes: [
      logAnalytics.id
    ]
    criteria: {
      allOf: [
        {
          query: format('''
            let latestSuccess = ContainerAppSystemLogs_CL
            | where JobName_s == '{0}'
            | where Reason_s == 'Completed'
            | summarize LatestSuccess=max(TimeGenerated);
            latestSuccess
            | where isnull(LatestSuccess) or datetime_diff('minute', now(), LatestSuccess) > 120
          ''', jobName)
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: {
            numberOfEvaluationPeriods: 1
            minFailingPeriodsToAlert: 1
          }
        }
      ]
    }
    autoMitigate: true
    actions: {
      actionGroups: [
        snapshotFailureActionGroup.id
      ]
    }
  }
}

output jobId string = job.id
output snapshotFailureAlertId string = resourceId('Microsoft.Insights/scheduledQueryRules', '${jobName}-consecutive-failures')
output snapshotFreshnessAlertId string = resourceId('Microsoft.Insights/scheduledQueryRules', '${jobName}-freshness')
