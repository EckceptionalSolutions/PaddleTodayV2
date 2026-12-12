# Notification coverage follow-up · December 12, 2026

Offline only. The [owner proposal](notification-owner.proposed.json) remains disabled. The [initial ledger](shadow.json) is the as-evaluated baseline. The new simulator adds a separate settlement sequence.

## Current evidence

GitHub Actions metadata for scheduled main runs created from December 5 through 11 UTC showed 15 starts against 336 expected river-alert slots and 15 against 168 history slots. All returned success. Longest gaps between consecutive observed starts were 15.24 and 15.72 hours respectively. This measures schedule creation only. It gives no publication count, eligible population, missed-send count or device-delivery rate. Reproduce for each workflow with the same date filter and include all pages.

```sh
gh run list --workflow river-alerts.yml --branch main --event schedule --created "2026-12-05T00:00:00Z..2026-12-11T23:59:59Z" --limit 500 --json databaseId,createdAt,updatedAt,conclusion,status
gh run list --workflow history-snapshots.yml --branch main --event schedule --created "2026-12-05T00:00:00Z..2026-12-11T23:59:59Z" --limit 500 --json databaseId,createdAt,updatedAt,conclusion,status
node --import tsx scripts/simulate-alert-coverage.ts
node node_modules/vitest/vitest.mjs run src/lib/alert src/lib/expo-push src/lib/river-snapshots src/lib/history-snapshot
npm run typecheck
```

The current producer reads back one probe. The evaluator reads the latest detail, rechecks eligibility and subscription, sends and then appends a delivery record. A process exit between those operations can leave an unrecorded provider acceptance. A later poll cannot reconstruct a skipped generation. The simulation reserves the crossing first, preserves an unknown after interruption and checks immutable generation identity at both levels. A future event cannot advance its watermark. Incomplete and invalid checkpoints cannot hide an overdue consumer. A late publication still raises a producer issue when evaluation was prompt.

## Fault injection

In the one- and two-worker synthetic weeks, 334 of 336 slots published, 332 completed evaluation and 331 did so within ten minutes of publication (99.10%). Two producer gaps, a late check, an expired generation and an interrupted claim remain observable. Blocked advice, a concurrent cancellation, stale data, duplicate notifications and a competing newer publication caused no ineligible or duplicate acceptance. A rejected attempt waits for a new eligible generation.

| Stage | Synthetic counts |
|---|---|
| Eligible | 567 including 126 known rejections and 1 suppressed after unsubscribe |
| Fake provider | 441 acceptances, including 1 interrupted before recording |
| Recorded at evaluation | 440 acceptances, 377 receipts OK, 63 pending |
| Slot 144, after 15 min | Lookup throttled. All 63 remain pending |
| After restart at 30 min | 59 OK, 1 invalid device, 1 invalid configuration, 2 missing |
| After 60 min | Another OK, 1 missing |
| After 24 hours and 1 minute | 60 OK, 2 failures, 1 expired unknown among those 63 |
| All recorded outcomes | 437 OK, 2 failures, 1 expired unknown. The interrupted acceptance is separate |
| Device presentation | Unmeasured |

Synthetic tickets are ordinals scoped to an immutable generation. The local receipt ledger stores statuses and aggregate counts. It cannot call a provider or send a message. The original no-change comparison at 63, 630 and 6,300 subscriptions still uses three writes per generation. This excludes receipt settlement I/O, which occurs for pending acceptances. Avoid extrapolating it to an invoice.

## Before production

1. Require a separately reviewed, approved read-only shadow collector with a complete publication manifest, independent expected-slot clock, tagged latency, hourly history gaps and isolated checkpoints. Keep the existing sender as sole owner and shadow sends disabled. Real event ingestion, the queue, production monitoring and identity mapping remain unimplemented.
2. Measure seven complete days. Require at least 99% of published generations checked within ten minutes and no duplicate, stale or ineligible sends. Investigate missing publications, missing recipients, late checks, throttle failures and ambiguous claims independently. Include zero-recipient generations. Preserve evidence when observations are absent.
3. Follow the [operator checklist](PROGRESS.md#5-notification-shadow) for separately approved device tests. Confirm provider project, entitlements, release identity, permission, foreground, background, cold start and routing. Separate provider ticket, receipt and observed presentation. Never record raw credentials or destinations.
4. Require separate cutover approval and exactly one sender. On regression, pause the new owner, retain all watermarks, receipts and uncertain claims, and reconcile before restoring any sender. Never backfill expired advice. Reverting this offline change alone has no live effect.
