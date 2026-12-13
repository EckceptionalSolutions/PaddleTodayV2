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

1. Review the local export observer below and require separate approval for a live read-only shadow collector with a complete publication manifest, independent expected-slot clock, tagged latency, hourly history gaps and isolated checkpoints. Keep the existing sender as sole owner and shadow sends disabled. Real event ingestion, the queue, production monitoring and identity mapping remain unimplemented.
2. Measure seven complete days. Require at least 99% of published generations checked within ten minutes and no duplicate, stale or ineligible sends. Investigate missing publications, missing recipients, late checks, throttle failures and ambiguous claims independently. Include zero-recipient generations. Preserve evidence when observations are absent.
3. Follow the [operator checklist](PROGRESS.md#5-notification-shadow) for separately approved device tests. Confirm provider project, entitlements, release identity, permission, foreground, background, cold start and routing. Separate provider ticket, receipt and observed presentation. Never record raw credentials or destinations.
4. Require separate cutover approval and exactly one sender. On regression, pause the new owner, retain all watermarks, receipts and uncertain claims, and reconcile before restoring any sender. Never backfill expired advice. Reverting this offline change alone has no live effect.

## Read-only publication audit · December 12

The local observer now verifies every raw detail in an exported generation. It never reads the normalized API, writes checkpoints or calls a provider. Nothing invokes it on a schedule. It accepts two existing layouts, individual files or all 32 buckets, including empty ones. It checks the independent catalog revision and exact scored slug set, both generation stamps, route identity and the fields used by the positive-call guard. A second summary read must still match. The SHA-256 digest binds the serialized summary followed by each wrapped detail in slug order with newline separators. Preserve object key order on export. This detects mix-ups and changes and does not authenticate a publisher.

### Inputs and operation

Run from the matching catalog checkout. Use a private, read-only export directory with a journal scoped to the requested UTC hours. Times in records are Unix milliseconds. Supply an aligned starting hour, 1–168 hours and the observation clock. Do not include destinations, credentials, subscriber records or raw errors.

- `publications.json` is the downstream capture journal, separate from the independent producer inventory described below. Each PublicationEvent names the slot, generation time, commit time, manifest and collected population count. Identical duplicate entries count once.
- `archive/<generated>/` contains summary.json and details/<slug>.json or detail-buckets-v1/00.json through 31.json. Always retain the original files, never rebuild missing generations from latest. A reported publication with an unverifiable archive remains in the denominator.
- `shadow/generations/<generated>.json` is the isolated ShadowCheckpoint. Its historical published field identifies the generation. The observer measures elapsed time from the separate journal publication to actual completion, including the whole evaluation. A record must match the digest, recipient count and outcome totals. A confirmed empty audience is valid. An unfinished claim remains unknown.
- `history/<UTC-hour-number>.json` confirms the first verified publication in that UTC hour with generated and recordedAt. A missing or mismatched confirmation raises a separate signal. A very late publication belongs to the hour it actually reached storage. Retain adjacent-hour evidence when reviewing boundary delays.

```sh
node --import tsx scripts/audit-alert-publications.ts ./private-export 2026-12-05T00:00:00Z 168 2026-12-12T00:10:00Z --threshold-only ../private/observation.key
node --import tsx scripts/simulate-alert-coverage.ts
node node_modules/vitest/vitest.mjs run src/lib/alert src/lib/expo-push src/lib/river-snapshots src/lib/history-snapshot src/lib/snapshot-detail-batches
npm run typecheck
```

Exit 1 means gaps, outstanding issues or incomplete observation. Exit 2 means invalid invocation or setup failure. A clean local report covers only the records supplied. Receipt counts are at evaluation time. Later settlement remains a separate ledger. Device presentation is always unknown in this report.

### Independent publication inventory

The offline observer requires a producer record for every due slot, including a confirmed empty slot. Each record comes from a closed interval in the producer's commit log. Never reconstruct this from a collector journal, workflow run count, checkpoint or the latest summary. A complete journal alone used to yield 100% even when another publication in the same slot had disappeared. No production hook, retention job, live subscriber access or schedule is enabled.

Prepare a private input directory with these independent exports. Use Unix milliseconds for all times and keep one catalog revision per audit window.

- `producer/<slot>.json` contains `slot`, `closedAt`, `commitCount` and `commits`. The slot is the expected UTC minute 07 or 37. Close only after the source has accounted for all attempts, including delayed publishes and retries. An empty list with count zero explicitly confirms no summary commit. Missing source evidence is unknown. Each commit contains `generated`, actual summary commit time `published`, `summaryHash` and `activeRecipients`. Compute the hash using `producerCommit` on the original summary at publication. It uses SHA-256 of JSON.stringify in the original key order. Get the active threshold subscription count from a separate, generation-specific registration tally, including zero. Use null if unavailable. A count alone cannot prove which recipients matched.
- `raw/<generated>/` holds the original summary and detail layout for that exact generation. `audience/<generated>.json` holds `generated`, `recipients` and `audienceMac` from an independent population export. See [audience checks](#confirming-which-subscriptions-were-evaluated). Preserve the two counts separately. Do not export identities, destinations, tokens, connection details or provider errors.
- Use a dedicated local output folder, one writer and one audit window. Run the following for each slot with the corresponding millisecond value. The example is December 5 at 00:07 UTC. The importer has no network client or subscriber lookup. It writes a closed producer record first, validates raw inputs, saves the original snapshots, then appends the collector entry. It cannot supply a missing checkpoint or history confirmation. Add those independent exports to the audit folder before running the read-only observer.

```sh
node --import tsx scripts/capture-alert-publications.ts ./producer-export ./private-export 1796429220000
```

Exit 1 from the importer means individual captures or audience checks failed. Exit 2 means setup or producer evidence failed. Correct missing inputs and rerun from the preserved export. Exact replays are idempotent. Stop and investigate a conflicting archive or closed record. Retain that evidence and build a separate export if a correction is necessary. A process crash can damage a local file during a write. The local locks cover one process only. Private archives can be large. Set retention, access and cost limits before authorizing a real collector.

An absent, malformed or conflicting producer inventory suppresses the overall publication count and percentage. A missing capture, broken archive, missing population count or count disagreement cannot remove a confirmed publication from the denominator. The observer reports the collector's distinct matched rows as `captured` and checks raw files before crediting `verified`. A checkpoint must still be consistent and timely to count toward the ten-minute goal. A missing journal does not erase independently confirmed publications. The hashes detect mismatches but cannot prove an upstream export is complete or authentic. Legacy exports without independent producer records can no longer establish a rate.

The offline week now makes 1,841 observer reads and zero writes. Removing the journal entry for the interrupted claim leaves 334 published, 333 captured and 331 timely. The claim remains observable. In a separate three-generation run over 1,393 synthetic route results, losing one of two commits in the first slot reduced verified coverage from 3/3 to 2/3. Removing the independent slot file yielded an unknown rate. These exercises do not measure live service coverage.

For rollback, stop the local importer and keep the evidence directory. Older versions ignore producer records and must not certify coverage from the collector journal alone. This tooling does not change the sender, production data or the schedule.

### Earlier observation before the independent inventory

The observer independently reread the simulated week with one duplicate event, 334 complete archives, 332 completed checks, 331 timely, one zero-recipient checkpoint and 168 confirmed history hours. It found the same eight affected slots as the fault schedule. It performed 1,505 reads and zero writes. The original subscriber benchmarks exclude this additional observer I/O. Two new delay tests initially allowed the fake provider after advice or winter expiry during the subscription lookup. The final check now suppresses both and allows a new qualified generation. All 90 focused tests and type checks passed.

A separate local replay rescored 1,393 archived December 10 inputs, serialized them through captureRiverSnapshots and verified both actual output layouts against the same synthetic audience, one armed Good subscription per route. Both produced eight fake pending acceptances. The raw generation read cost 1,395 reads and 34,934,296 compact JSON bytes for individual files versus 34 reads and 34,866,353 bytes for buckets. Both observer runs exited 1 as intended when given only one slot and no history confirmation. They flagged the missing publication, missing history and pending receipts. This benchmark measures offline logical reads and excludes transfer overhead. The comparison supports testing buckets for audit reads, without changing production layout.

The current live publisher still overwrites files. It does not retain this journal or archives. A separately approved observation requires a trusted publisher manifest after durable commit, independent recipient and history exports, retention limits, isolated access and an external watchdog. Monitor failures of the collector itself. Preserve the existing single owner. Removing this offline tooling requires no production rollback.

## Nearby Today and Weekend delivery

The area evaluator uses the committed summary for Today. Weekend also requires the matching weekend export. A missing forecast never borrows a Today score. An eligible forecast must start on the upcoming local Saturday and end Sunday or Monday, since the last Sunday night period can end Monday morning. The sender rechecks publication versions, time, registration, preferences, interim individual route alerts and evidence expiry before handoff. Version checks and the provider request are separate operations. A change during that final network boundary can still race the request.

Each subscription keeps one optional claim per kind. The key covers subscription, kind and local day or Saturday. A changed route list does not create a new opportunity. Conditional writes protect concurrent cloud workers. Local storage serializes mutations within one process only. Keep one scheduler and one sender version active. An active individual push attempt for the same route and device suppresses a nearby Today send for two hours. A [shared push reservation](push-coordination.md) also guards against overlapping handoffs by the two workers.

### Reading the run

- `evaluated` counts active subscriptions. A single subscription may have both windows open. A closed or already completed window needs no evaluation against the boards.
- `simulated` counts eligible dry runs. With `AREA_NOTIFICATIONS_DRY_RUN=true`, the evaluator reads current data and does not reserve, send, record an event, repair a claim or advance the window. It does not undo records from older dry runs.
- `accepted` counts returned Expo tickets. `sent` counts durable ticket events written in this run. `recovered` counts interrupted claim updates completed from existing tickets. Track receipts separately. Device display or user action requires separate evidence.
- `skipped` covers suppressed windows, including lost races. `unavailable` covers missing, stale or superseded boards affecting a due window. A missing or invalid summary fails the run. An empty but valid forecast board is distinct from an unavailable one.
- `failures` includes worker errors and provider rejections. An explicit ticket rejection or HTTP 429 allows another attempt only on a newer publication. An ambiguous result, including a timeout or missing ticket, leaves the claim pending. `uncertain` can count the same outstanding attempt over several runs. It can also count an overlapping worker still in flight. A pending claim without an event suppresses that window even if the worker crashed before sending. The next window can proceed.
- Failures, uncertainty and unavailability cause nonzero exit. Counters can overlap. They cannot establish publication coverage or a delivery rate. A delayed unregistered-device receipt only disables the matching registration. Replacement or reactivation rotates the registration marker without copying the token into events.

### Verification and rollback

Run `node node_modules/vitest/vitest.mjs run src/lib/area-notification- src/lib/alert-coverage.test.ts src/lib/alert-push-receipts.test.ts` against isolated fixtures. No live send or scheduler change is part of verification. Before any rollout, measure contention and full subscription-file rewrite costs at the intended audience size. The pre-send claim adds a write per eligible window. Rechecking history, versions and subscriber state adds reads. Confirm alerts on approved devices separately.

For an authorized rollback, pause area scheduling first. Preserve claims, ticket events and receipt state. Reconcile outstanding tickets and keep ambiguous windows suppressed until they close. Earlier workers ignore these claims and treat dry runs as sends. Do not overlap them with this worker or restart them in a window with uncertain outcomes. Restore only one approved owner and confirm the next scheduled evaluation. No layout conversion is required.

## Recovering push receipt failures

### Receipt identity and conflicts

Treat a ticket as evidence for one event. The command reads both event histories once at startup and checks the entire retained set, including terminal events and tickets too young for lookup. A storage failure on either initial read prevents both polls. After that check, provider lookups run independently. Before applying a nonempty response, the worker rereads the other history once per batch and checks its own history on every conditional settlement attempt. This costs one extra history read per batch with results. It does not provide a distributed lock across histories. Preserve the single-sender requirement and investigate any collisions before activation.

- An append retry reuses its original event ID. Identical stored copies of one event count once and settle together. Inconsistent records with the same ID fail the poll. Preserve the original files for investigation.
- The ambiguous count is included in missing. A ticket shared between distinct events stays pending until expiry. A pending invalidation with ambiguous ownership stays on hold for review. Do not disable an active registration using that receipt. Check event and registration identity privately, without exposing tokens or IDs in logs. A provider response with conflicting top-level errors is rejected as a whole for that batch. Retry the lookup with a clean response.
- Run `node node_modules/vitest/vitest.mjs run src/lib/alert-push-receipts.test.ts src/lib/expo-push-receipts.test.ts` for local fault injection. These tests use synthetic storage and responses. For rollback, stop the poller and preserve both histories, pending cleanup and delivery reservations. Resolve ambiguous records before resuming a compatible worker. Never send another message to reconstruct a receipt.

### Poll results

The receipt poller has two independent inputs, the threshold and nearby event histories. A lookup failure in one still prints the other's result. Each channel has its own counts and either channel can fail the command. A provider receipt marked OK cannot establish that the device displayed the notification.

- `pending` counts accepted events seen on entry, including young tickets. The worker uses a 15-minute minimum age, a 24-hour maximum age and a 15-second request timeout. Missing ticket IDs or missing, invalid or contradictory receipt statuses count as missing once due. A future poll retries the lookup if it has an ID. After the maximum age, record unresolved and cease lookup. Never send the notification again to resolve a receipt.
- `checked` counts new settlements won by this poll. Another worker can win first. Its terminal record prevails even if a slower lookup returns a conflicting status. `configuration failures` counts explicit InvalidCredentials results among failures. A failed lookup reports a limited category for throttling, authorization, network, invalid response or storage/worker error. Check provider configuration and storage health separately. A failed partial run can already have committed earlier batches.
- DeviceNotRegistered saves a failure and a pending invalidation together. The worker disables only the matching active registration and acknowledges the invalidation separately. A crash anywhere after settlement leaves recoverable work. The next poll retries the cleanup without contacting the provider for that ticket. It compares registration markers again on storage conflicts. Reactivation rotates the marker, including when the device token is unchanged. Events store no additional token.
- Old rows without registration markers represent the original registration. Previously settled failures lack a pending marker and are never retroactively applied. A reactivation predating version tracking cannot be reconstructed from these fields. Reconcile outstanding legacy tickets under a single owner before switching versions. A provider acceptance with no durable event is a separate gap. Retain the original claim and report uncertainty.
- With up to 1,000 results per lookup, write one conditional event update for the batch. Invalid devices can add one subscription update and one acknowledgement. Expiry and outstanding invalidations are separate operations. Files are still read and rewritten in full. In a synthetic history of 6,300 rows with 100 ready successes, the threshold worker wrote 2,537,690 bytes versus 253,348,250 previously. The nearby worker wrote 1,515,482 versus 151,206,650. One success still requires one write. Repeating the settled batch requires none. These fixture payloads exclude request overhead and are not measured hosting charges.

Run `node node_modules/vitest/vitest.mjs run src/lib/alert src/lib/area-notification src/lib/expo-push-receipts.test.ts` with fixtures. Do not use the real reconciliation command as a dry run. It can contact the provider and modify subscriptions.

For an authorized rollback, pause the scheduler and all writers. Preserve both histories, registration markers and claims. Resolve pending invalidations with the compatible worker before reverting. If cleanup cannot finish, keep delivery paused. An older worker cannot recover those markers or safely apply delayed failures to reactivated alerts. Do not run overlapping versions. Check old and new registrations on approved devices separately before cutover.

## Local publication and history rehearsal

Run `node --import tsx scripts/simulate-alert-owner.ts` in a checkout with dependencies installed. It creates synthetic snapshots, registrations and producer records in a temporary directory, then removes that directory. The observer has no sender, uses only local storage and never starts a schedule. The existing history command keeps its configured destination. The rehearsal uses the same writer with its own local prefix.

The motivation is timing. During December 5–11 UTC, 2026 the scheduled GitHub runs showed 15 threshold evaluation steps, 15 history steps and 15 receipt steps. The schedule would have allowed 336 threshold checks and 168 history captures. The longest gap between threshold step starts was 15.23 hours. Median time from run creation to the evaluation step was 79 seconds. For hypothetical half-hourly publications at minutes 07 and 37 UTC, only six of the 336 ten-minute windows overlapped a threshold step. Adding two to twelve minutes of producer delay in four scenarios gave five or six overlaps. These are workflow observations and timing assumptions. The actual production schedule overrides, publication times and other possible workers require independent confirmation.

- Start evaluation at summary commit. Archive and verify raw details against the producer summary and catalog. Compare the mutable head at entry and again immediately before a simulated crossing. Record a replaced generation without advancing recipient state. Use the generation time for expiry and the commit time for the ten-minute target.
- Advancing a watermark and creating a claim are separate steps. A retry can win the first missing claim. An existing claim with no outcome stays unresolved. Repeated events cannot send again. Dry runs update synthetic cooldowns and separate possible sends from provider acceptance, receipts and presentation.
- A confirmation records the original history write. Before crediting an hour in an immutable local export, recheck its manifest, route count, active storage layout and samples against the first archived publication. A missing, changed or duplicate sample can invalidate a bucket shared by multiple hours. A marker with no matching retained data earns no credit. Investigate `history_unverified`, restore trusted original data and repeat the audit on a fresh export. Do not replace a missing first publication with a later one. Evaluate threshold timing independently.
- Reconcile against closed producer slots. Save the first verified publication per UTC hour using its original publication timestamp, including hours with no active roster. A missing first archive must block substitution. Read back each hourly sample before recording success. Keep the original source files for retry. The historical comparison uses the same timestamp and input scores for both paths.
- The synthetic week includes two empty producer slots, an empty audience, repeated submissions, blocked calls, a deactivation, one late evaluation, a replacement and an interrupted history confirmation. Of 334 commits, 332 met the simulated deadline. All 168 history hours were confirmed. Fourteen possible sends produced zero provider requests. The simulation clock and one-route workload cannot predict live latency.

The rehearsal assumes a complete local producer export and a single process. The history scan reads earlier slot files and is unsuitable for unbounded retention. It cannot prove that the initial export includes every delayed producer, that a roster count identifies the right subscribers, or that storage and worker failures across hosts are coordinated. Before activation, prove completeness and retention, measure capacity, arrange a durable trigger with one active owner, and separately approve observation, device checks and live cutover. Leave the existing schedule in place during this work.

For rollback, stop the local replay and keep any independent evidence. Revert this change as a unit. Earlier observers cannot interpret the new dry-run counts. No production migration or provider action is required.

## Provider tickets and threshold expiry

Keep each reservation until the result of that one-device request is known. A single success with a nonblank string ID and no conflicting provider error records acceptance. A definite rejection without an ID, or HTTP 429, allows a later eligible generation. Multiple tickets, conflicting fields, transport failures and stalled response bodies leave the outcome unknown. Never retry an unknown handoff automatically. Reconcile the provider receipt if a ticket was recorded. Without a ticket the observation remains unresolved.

The threshold request timeout covers headers and body. Limit provider retention to the earliest of the snapshot and underlying result age limits and any winter deadline. Use the smaller of the existing two-hour maximum and the caller's limit. Round the [Expo expiration](https://docs.expo.dev/push-notifications/sending-notifications/) down to whole epoch seconds and withhold a request at or past that deadline. Nearby alerts retain their own local hours and expiry limits. A requested expiry cannot guarantee presentation time, prevent a later change in conditions or confirm delivery.

Run the evaluator, adapter and receipt tests against synthetic inputs with the network disabled. The stalled-body case uses a fake clock and a second recipient whose evidence expires in 45 seconds. Check the second request starts after 10 seconds, no ambiguous send repeats, and a later eligible generation can retry a definite rejection. Check both channels with accepted, rejected and contradictory ticket fields. Before live use, validate actual provider receipts and installed devices with separate authorization.

If send outcomes become uncertain, stop the affected sender, preserve reservations and receipt state, and reconcile before resuming. Do not drain the queue by clearing pending markers. Revert the two adapters and their common ticket check together if needed. Keep stale or unresolved sends suppressed.

## Publisher timing and attempt recovery

Default operation is unchanged. No schedule, credentials, automatic activation or delivery are added. The production snapshot worker and the manual API capture normally receive no journal. Do not count uninstrumented publishers as observed, infer coverage from workflow success or assume that one scheduled worker is the only publisher.

### Reproduce locally

Run from the repository root with the workspace dependencies available.

~~~sh
node --import tsx scripts/verify-snapshot-publication.ts
node node_modules/vitest/vitest.mjs run src/lib/snapshot-publication.test.ts src/lib/alert-coverage.test.ts src/lib/alert-generation-owner.test.ts src/lib/snapshot-detail-batches.integration.test.ts
~~~

The first command uses a temporary directory, two synthetic July slots and one local subscriber per scored route. It calls the actual snapshot writer once per layout, then the local dry-run observer. Rice Creek has a synthetic crossing and stays above threshold. The other routes have missing inputs. Exactly one would-send and zero provider acceptances are required. The clock advances between slots and measures real elapsed work within each. The observer runs only on local snapshots with a local evidence store. This does not measure production latency, actual demand or device presentation.

### Approval boundary

After separate approval, an owner capable of issuing one explicit UTC slot per snapshot worker invocation can supply the argument `--publication-slot-ms=<epoch milliseconds>` and a distinct, private journal container in `RIVER_SNAPSHOT_JOURNAL_CONTAINER_SAS_URL`. Use a restricted credential through the deployment secret store. Never include a signed URL in command arguments, artifacts or logs. Keep the existing snapshot container separate. A persistent slot argument on a recurring job would corrupt assignment. Do not enable the option on a schedule that cannot supply the original 07 or 37 minute slot, including retries that cross the next interval.

This option records metadata only. It needs read, create and conditional write access to its own ledger. It does not read subscribers, emit notifications or invoke a shadow reader in the deployed worker. It adds two conditional updates per successful publication. Before any live exercise, review retention, access, cost, all manual and scheduled writers, independent attempt and registration evidence, and the read-only consumer. A private container and separate deployment approval are prerequisites for a real trial.

### Preserving a generation across refreshes

The flag above records metadata only. A delayed evaluator otherwise depends on a separate raw export because latest can change before it reads the details. An additional, separately approved `--archive-publication` flag writes one create-only file at `raw/<generated>.json` in the private journal container after reserving the attempt and before modifying latest. No schedule enables either flag. Only threshold summaries and original route detail files are included. The Weekend board, recipients, provider responses and checkpoints are separate.

The envelope holds the slot, generation and a gzip-compressed JSON map encoded as base64. The uncompressed map is limited to 128 MiB. The commit's `detailManifest` covers the serialized summary and all wrapped details in slug order. Preserve the digest through closure. Do not remove it to fall back to older raw directories. The local consumer also verifies the expected catalog. The envelope is evidence of staged content only. Neither its existence nor a matching digest proves a successful publication.

After independent closure, put the separate audience tallies under the closed export and retain the original journal export as the fourth argument. Use a new private directory for the audit. For example, with the first slot of December 5 frozen locally, run

~~~sh
node --import tsx scripts/close-snapshot-publication.ts ./journal-export ./closed-export 1796429220000
node --import tsx scripts/capture-alert-publications.ts ./closed-export ./audit-export 1796429220000 ./journal-export
~~~

The importer reads a bundle only for a commit bearing that digest. It never falls back to latest. Missing, corrupt or conflicting files leave the confirmed publication in the denominator without evaluation credit. The reproduction command above imports both synthetic generations into a fresh folder after the second refresh. Both must verify and neither can count as evaluated in that folder. This is a recovery exercise. Checking the separate latest version remains necessary before any live decision.

The archive adds CPU, peak memory and a private write on the publication path. Measure realistic data sizes and worker limits, scope permissions, review retention and approve costs before use. At 336 successful attempts per week even 3 MB per generation would use roughly 1 GB per week before retries or extra copies. Do not enable when storage availability could interrupt required publication. A failed archive write leaves a pending attempt and stops before latest changes. Reconcile failed or ambiguous writes with independent records. Preserve original files. To stop archival, remove the additional flag and retain old bundles for their approved retention period.

### Manual API publications

Both request modes on `POST /api/snapshots/refresh` share one active refresh per API process. Each caller must pass the existing authorization check. A synchronous caller waits for the shared result. A background caller receives the original start time and a status of started or running. A 202 response never proves publication. Other API processes and scheduled workers can still publish concurrently. The shared ledger protects attempts across writers, but it does not serialize their public detail writes.

Manual recording is off unless the API owner sets `RIVER_SNAPSHOT_MANUAL_JOURNAL` to `metadata` or `archive` after approval. It uses the same private container and journal protocol as the worker. Neither mode enables the scheduled writer, a consumer or a sender. Client parameters cannot select the storage, mode or time. A configuration error returns 503 before accepting work. Storage errors can occur after acceptance. Reconcile ambiguous results before repeating a request. Restore the setting to `off` to stop manual recording and retain existing evidence. Revert the API change to restore independent synchronous refresh behavior.

The API assigns `manualStartedAt` in epoch milliseconds after authorization and before scoring. The containing half-hour starts at UTC minute 07 or 37. For example, a 00:36 request belongs to 00:07 even if publication occurs at 00:42. A request at 00:03 belongs to the previous day's 23:37 slot. Include adjacent intervals in boundary reviews. Delayed worker attempts retain the scheduler's original slot.

Use independent API admission and completion records alongside scheduler records. The closure must match the exact manual start time for each manual generation. Wait until the half-hour ends and all admitted work is reconciled before closing **every** interval, even when only scheduled writes or no writes were observed. A :37 UTC slot closes no earlier than :07 of the next hour. For a seven-day audit starting at midnight UTC, the earliest final observation is 00:07 UTC on day eight. Allow more time for outstanding admissions. A partial cut at exactly :37 covers slot starts before :37. Never change a premature closure timestamp to pass validation. Reconcile against independent admission and completion records in a new export. A manual entry cannot substitute for a scheduled publication. The report measures manual producer delay from request start, and counts both kinds of confirmed publication in the evaluation denominator. The ten-minute evaluation clock still starts at the summary write. If the independent record is absent, disagreeing or incomplete, do not certify coverage.

Run the local regression checks with `node node_modules/vitest/vitest.mjs run src/server/snapshot-manual.test.ts src/server/snapshots-auth.test.ts src/lib/snapshot-publication.test.ts src/lib/alert-coverage.test.ts`. They use artificial scores, clocks and storage. No production flag is needed.

### Evidence and failure handling

The worker reserves the generated timestamp and SHA-256 of the serialized summary in `producer/<slot>.json` before updating any details. Reservation failure stops the instrumented invocation before the first write. An unresolved attempt stays pending even if a subsequent attempt succeeds. The worker commits details, Weekend and Today in that order. After successful Today storage it invalidates the read cache and records the acknowledgment. The optional writeStarted field bounds the earliest possible commit. A slow acknowledgment must not give artificial credit toward the ten-minute goal. Older exports retain their historical clock. Producer evidence is unavailable while the ledger is open.

The immutable source and scheduler exports must come from independently verified closed intervals. An extra command converts a frozen copy of the open ledger and a separate `scheduler/<slot>.json` to the inventory consumed by the existing importer. The scheduler record has slot, closedAt and attempts. Each attempt needs generated, summaryHash and activeRecipients. Use null for an unconfirmed count. An audience from the consumer cannot establish the producer count. Keep the source directory private and read-only.

~~~sh
node --import tsx scripts/close-snapshot-publication.ts ./frozen-evidence ./producer-export 1796429220000
~~~

Exit 0 confirms the join only. Exit 1 retains the publication with unknown population and prevents evaluation credit. Exit 2 requires investigation. Never fill a missing attempt with an empty list. An independently proven slot with no attempts uses the existing empty-slot protocol. Preserve the original immutable raw snapshots and independent audience exports for the next capture step. Stop if a late or manual publish makes a prior closure incomplete.

On failure after a summary write, inspect the summary hash, journal, underlying storage versions and the original scheduler record before retrying. Do not republish or resend merely to repair missing evidence. A lost storage response can mean the summary was committed. Preserve the ledger and mark the period unknown until independently resolved. For rollback remove the per-invocation option, retain the evidence, restore the prior observation configuration and keep delivery ownership unchanged.

## Overlapping snapshot writers

Scheduled and manual refreshes share fixed public keys. Each writer checks the published generation before reserving a journal entry, then compares the generation and version at every detail or bucket, Weekend and final summary write. The summary is still the commit point. A newer or equal generation stops the older attempt. A lost response does not prove ownership. Keep incomplete journal attempts unresolved until checked independently.

The producer uses Azure [blob properties](https://learn.microsoft.com/en-us/rest/api/storageservices/get-blob-properties) for the ETag and generatedAt metadata and [conditional writes](https://learn.microsoft.com/en-us/rest/api/storageservices/put-blob) for replacement or creation. The first refresh reads the prior body of each existing key without metadata. Check that old JSON still validates, the public SAS supports reads and conditional writes, and a sample HEAD returns the metadata and ETag. Expect one additional HEAD per public key on a normal run. At 1,393 routes, that is 1,395 for legacy or 34 for batched detail. Check worker duration and capacity before rollout.

This orders generation timestamps assigned after scoring. It does not guarantee newer upstream observations or atomically publish the entire catalog. A newer interrupted run can leave detail ahead of the committed summary. The alert consumer must continue checking exact generation agreement. Local files support one writer process only.

Upgrade both producers together, draining older workers first. Keep delivery inactive until overlapping writes and readback are verified in the target environment. If rollback is required, stop concurrent publication, retain journals and the last verified commit, and enable only one known-compatible writer. Restore with a newly verified generation. Never force an older timestamp over live data or replay provider attempts.

## Confirming which subscriptions were evaluated

A subscriber count cannot detect an opt-out followed by a new signup. In the local threshold rehearsal, capture the roster independently at the generation boundary. Use `audienceProof(generated, rows, key)` from `src/lib/alert-audience.ts` on the frozen source records. Store only the returned generation, count and keyed digest in the private audience file. The observer must receive its own roster and calculate its digest separately. Never construct missing evidence from the checkpoint or current subscriptions.

Use 32 random bytes for the audit key. Pass it in memory to both capture and observer and retain it separately from the evidence if a private run must resume. The included scripts use a fresh in-memory fixture key. Follow the [private threshold export procedure](observe-alert-generation.md#threshold-export). Bind the generation, active IDs, registration versions, channel, route, threshold, crossing state, update times, previous decision, attempts and matching event timestamps. Order and inactive entries do not matter. Identical settings for two successive opt-ins require a rotated registration marker to distinguish them. No contact addresses or provider tokens belong in the projection, reports or logs.

- If a positive audience lacks valid independent evidence, keep the publication in the denominator and withhold checked and timely credit. The importer can preserve the route archive even when audience evidence is incomplete. Investigate `audience_unverified` and `audience_conflict` before replay. An independently confirmed zero still represents an empty audience.
- A replay must match both the independent proof and the existing claim. A lost claim or different binding cannot be completed by the earlier worker. Preserve the evidence and investigate uncertain outcomes without resending.
- The synthetic owner week replaces one subscriber in each of two audience files after the baseline. The same headcount must lose two timely checks with no reduction in publications or hourly history. Run `node --import tsx scripts/simulate-alert-owner.ts`, `node --import tsx scripts/simulate-alert-coverage.ts` and `node --import tsx scripts/verify-snapshot-publication.ts` from a clean test checkout.
- Use a fresh private directory for this version. Registration-specific state filenames and claims are incompatible with earlier shadow files. To roll back, stop the local observer, preserve the evidence and run older tooling only against its own earlier directory. Do not certify old counts as identity checks.

This verifies consistency of separately supplied records. The simulations use generated inputs for both sides. They cannot establish independent sourcing in production, complete coverage of other alert modes, provider acceptance or device presentation. No live capture, key distribution or scheduling is configured.
