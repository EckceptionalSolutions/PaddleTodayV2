# Azure efficiency review, December 16, 2026

Keep the current App Service size and snapshot schedule. The first experiment should measure redundant writes inside a snapshot run. The second should test deployment packaging away from production. No resources, billing settings, retention policies or schedules changed during this review.

## Cost mix

The scope is the application resource group. Services in other groups, external hosting, CI minutes, taxes and store accounts are outside this analysis. Cost Management returned 28 distinct UTC usage dates from November 17 through December 14 inclusive, with no continuation page. The table uses posted pre-tax actual costs in one currency. Unposted charges can change the result.

| Service | Share |
| --- | ---: |
| App Service | 61.10% |
| Storage | 28.43% |
| Container Apps | 10.18% |
| Bandwidth | 0.26% |
| Email | 0.03% |

App Service charges were flat across the two 14-day halves. Storage rose 14.49%. Container Apps posted all nonzero charges during the first half, so extrapolating the second half alone would understate the observed cost.

Hot replicated writes accounted for **51.22% of storage charges**, geo-replication transfer 14.72%, and list or container-create operations 14.49%. The account default remains Cool, but actual charges include both Hot and Cool operations. A blanket tier change would miss the main question of which writes can be avoided. A hypothetical 20% reduction in that write meter at the same rates would reduce the group total by roughly 2.9%. Actual savings depend on how many writes prove redundant.

## Usage and constraints

Azure Monitor and log queries cover December 8 through December 14 UTC. Hourly plan and storage series had 168 observations each.

- App Service averaged 16.5% CPU and 73.8% memory. The highest hourly average memory was 77.1%. The hourly HTTP queue average stayed at zero. Hourly means can hide short spikes. Measure peak memory and recovery during deployments before changing capacity.
- App Service counted 5xx responses on 0.12% of requests. Application Insights captured a different request population. Its approximate median and p95 durations were 55 ms and 2,015 ms. The mobile API subset had a p95 of 3,652 ms. These are server timings. Break down slow requests by operation and snapshot availability before optimizing client behavior around these numbers.
- Blob capacity averaged 18.37 decimal GB. Storage ingress was about 12.43 GB and egress 15.36 GB. These counters include internal activity. They cannot be used as a billable Internet transfer estimate.
- The worker runs twice an hour. The most recent 20 execution records checked separately on December 16 were all successful. Mean duration was 587 seconds and maximum was 691 seconds. This recent sample does not establish the earlier week's success rate. The job workspace reported about 4 MB of billable log ingestion in the week. Reducing retention has little evidence of benefit here.

## Recommended sequence

1. Count requests, writes, lists, bytes and retries per completed refresh. Separate history, current snapshots and auxiliary records. Compare the same routes and observation times before and after a change. Retain history records, freshness timestamps and failure reporting. Never reuse one reach's decision for another.
2. Investigate slow mobile requests and repeated snapshot reads. Compare end-to-end p95 by operation across equally sized periods and record stale or unavailable rates alongside latency.
3. Measure package preparation, transfer, platform processing and revision readiness separately. Require a successful rollback rehearsal with identical static resources and native dependencies before any platform change.
4. Recheck spend after a complete billing period. Retain current redundancy, log retention and refresh cadence unless measured savings justify a separately reviewed change.

## Reproduction

Use a read-only account scoped to the application resources. In Cost Management query ActualCost with daily granularity, sum PreTaxCost and group by ServiceName and Meter. Check currency and pagination before reducing the rows. Split the window at December 1 UTC. Use Azure Monitor hourly averages for plan CPU, memory, HTTP queue and blob capacity. Sum request, 5xx and transfer counters. Compute duration percentiles from individual Application Insights request records. For the job, use execution start and end times with status. Sum billable workspace Usage quantities separately. Keep billing exports, identifiers, log text and request URLs out of source control.
