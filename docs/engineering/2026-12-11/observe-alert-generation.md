# Check one published generation locally

Use this command after copying a writer acknowledgement into a private local fixture. Run once for every confirmed generation, including manual publications and empty audiences. It observes threshold crossings and both area modes without sending, reading credentials or updating the producer. Nothing here schedules work.

```sh
node --import tsx scripts/observe-alert-generation.ts SOURCE EVIDENCE SLOT_MS GENERATED_MS KEY_FILE PINS_FILE
```

Use two separate existing directories. Keep a 32-byte private random audit key outside both. Use trusted local files, no directory links, atomic replacements for mutable inputs and one pinned scoring revision for the window. A generation can contain multiple private location records. Keep all inputs and evidence out of version control. Never supply email addresses, destination tokens or signing credentials.

## Input contract

Use Unix milliseconds. The slot is the UTC minute 07 or 37 boundary assigned by the producer. The generation is the exact published identity. Run immediately on acknowledgement, before closing the interval. In these paths, replace SLOT and GEN with the integer arguments.

- SOURCE/producer/SLOT.json contains the independent open ledger, with pending attempts and the confirmed commit including writeStarted. Include the immutable SOURCE/raw/GEN/ files or the producer's frozen envelope at SOURCE/raw/GEN.json when a detail manifest is present. Use the same layout as [publication capture](notification-followup.md).
- SOURCE/latest/summary.json and SOURCE/latest/weekend-summary.json are independently refreshed current boards. Keep a missing forecast absent. Today can still be verified.
- SOURCE/rosters/threshold/GEN.json holds an array of [ShadowSubscriber](../../../src/lib/alert-audience.ts) records. SOURCE/latest/threshold.json contains the refreshed array, required before claiming a nonempty roster. The observer rereads it for each proposed threshold handoff and suppresses removed, replaced or changed subscriptions. Explicitly export an empty array for zero recipients.
- SOURCE/rosters/area/GEN.json holds active [AreaMember](../../../src/lib/area-shadow.ts) records, including deduplication history, window and attempt fields. Locations remain in this private input. The area counts describe decisions at observation time. They do not predict later cancellations.
- Before evaluation, an independent exporter must supply EVIDENCE/audience/GEN.json from audienceProof and EVIDENCE/area/source/GEN.json from areaProof. Use the same audit key and confirmed commit. The effective area setting must be signed even when disabled. Never manufacture the proofs from the roster being evaluated to compensate for missing evidence.

## Subscriptions outside the scored catalog

Keep every active subscription in the signed audience. A route in the pinned route inventory but outside the scored catalog is a no-send decision. The scheduled evaluator reports these subscriptions as catalog holds separately from evaluated snapshots. The observer includes these decisions in its evaluated audience and signs the separate `catalogHeld` count. The weekly total counts decisions across publications, so it cannot be used to count unique people. Missing evidence stays unknown.

An unknown route, invalid publication or missing detail for a scored route still fails verification. Do not remove a subscription, redirect it to another route or change delivery settings to clear the failure.

## Match deployed runs to snapshot writes

For a timing investigation, compare the worker or manual API writer's `[snapshot-write]` line with the two `[alert-run]` lines from the alert workflow. Use the numeric `generationMs` from the actual board, in UTC epoch milliseconds. Never join by nearest scheduled time. Retain repeated attempts and flag conflicting records.

- A write record covers the final summary PUT, from `startedMs` to `acknowledgedMs`. It appears only after Blob Storage acknowledges the write. Readback and independent publication evidence are separate.
- A run record spans `startedMs` to `finishedMs` for `threshold` or `area`. A null generation means the command cannot identify a board. This includes disabled area processing, no applicable work and an exception. A thrown evaluator has outcome `threw`. A returned evaluator can still report failures, missing details, holds or an unavailable Weekend board. Check its aggregate counts and exit status.
- Use the matched times to investigate delays. A negative interval, a missing line, or an ambiguous identity requires reconciliation. Never infer an empty audience or a successful check from missing data.

The records contain timing, mode and outcome only. They cannot prove complete publication inventory, recipient eligibility, individual Today and Weekend decisions, provider acceptance or device delivery. Use the signed evidence below for the seven-day coverage calculation. These diagnostics do not start observation or change sending settings.

## Signed source captures

Run each role separately on its own trusted host and immutable private copy. Provision one Ed25519 private PEM per role under separate custody. Share a 32-byte binary audit key for comparing the projections. Pin both public keys in an independently distributed JSON file with exactly two properties, `collector` and `witness`, each a PEM public key string. Keep all keys and pins outside the inputs, staging and evidence. Never derive pins from evidence. Use restricted, existing directories without links. Use separate staging directories on the two hosts.

```sh
node --import tsx scripts/capture-notification-source.ts collector PRIVATE_A STAGE_A SLOT_MS GENERATED_MS KEY_FILE COLLECTOR_PRIVATE_PEM
node --import tsx scripts/capture-notification-source.ts witness PRIVATE_B STAGE_B SLOT_MS GENERATED_MS KEY_FILE WITNESS_PRIVATE_PEM
```

Both copies need `producer/SLOT.json` with the open acknowledgement, `alerts.json`, `events.json`, `area-notifications/subscriptions.json`, and `acquisition.json`. Include the corresponding `weekend-summary.json` when area notifications are enabled. Each acquisition must come from its own read of the same publication. Record these fields at collection time.

- `slot` and `generated` match the arguments. `captureId` is a fresh random 16-byte identifier encoded as 32 lowercase hexadecimal digits. `areaEnabled` is the effective boolean setting.
- `startedAt` and `finishedAt` are Unix milliseconds from the acquisition clock. Start at or after generation and by the start of the summary write. Finish at or after acknowledgement and before signing. This requires coordinated collection during publication. A later copy cannot establish the original state.
- `before` and `after` each contain nonempty revision strings for `alerts`, `events`, `subscriptions`, `configuration` and `weekend`. Use `disabled` for the weekend revision when disabled. Require stable versions throughout and agreement across both hosts. Preserve disagreements for investigation.

Transfer the collector's `source/rosters` into SOURCE and both hosts' `evidence` contents into EVIDENCE, preserving paths. The witness supplies the audience and area proofs. Each role writes its own `captures/ROLE/GEN.json` last. Never overwrite partial staging outputs. Retain failures and use a fresh directory for reconciliation. Treat the location and history projections as private even after removing addresses and tokens.

Always supply PINS_FILE to both observer and combined audit. Even an empty audience with area disabled requires both signatures. Signed checkpoints bind the exact pair. The no-pins observer is a diagnostic for older fixtures. Keep it in a separate directory because these checkpoints cannot be upgraded. The combined command without pins exits 1.

Signatures establish which keys endorsed an acquisition. They cannot establish host independence, clock accuracy, honest collection, the completeness of upstream stores or fresh cancellation data. Verify those controls separately. No live collectors, key provisioning or device delivery are included.

## Threshold refresh and diagnostic exports

Keep each threshold subscription ID unchanged across capture, refresh and replay. The tools accept the app’s lowercase `alert_` prefix followed by a canonical lowercase version 4 UUID, or an existing 32-character lowercase hexadecimal ID. Rewriting the ID breaks the link to earlier delivery events. Keep IDs in private inputs and rosters only.

For an initial signed evaluation with any active threshold subscribers, wait for both publication receipts. Then acquire a fresh, immutable private pair of `alerts.json` and `events.json`. Include an explicit empty events array when there is no history. Missing data is unknown. Record `refresh.json` alongside the files using the acquisition clock in Unix milliseconds. The following example shows the shape only.

```json
{
  "generated": 1797000000000,
  "startedAt": 1797000004000,
  "finishedAt": 1797000005200,
  "before": { "alerts": "alerts-v8", "events": "events-v13" },
  "after": { "alerts": "alerts-v8", "events": "events-v13" }
}
```

Use the exact generation in both the file and command. Record nonempty alert and event revisions before and after the copy. If either changes, acquire a new pair. Reject history later than the end of the copy. Keep raw inputs, private staging and the 32-byte audit key separate. Use the same audit key as the original captures.

```sh
node --import tsx scripts/export-threshold-audience.ts --refresh REFRESHED_COPY GEN STAGE/threshold.json KEY_FILE
```

Atomically replace `SOURCE/latest/threshold.json` with the staged envelope. The observer verifies that collection began after both signatures and allows at most 60 seconds from acquisition start through decision completion. A successful export alone does not verify that window. If the evidence is missing, unsigned, stale or invalid, obtain a fresh copy before retrying. An originally empty signed threshold roster and a completed checkpoint replay need no new threshold refresh. A verified empty refresh suppresses original subscribers. Never substitute an unsigned empty array for a missing refresh.

The keyed refresh can veto a proposed handoff when a subscription disappears or changes. A generation-specific destination binding detects a changed push token or email even when the ID and timestamps are unchanged. No new subscriber is added to the publication. The refreshed pair cannot establish what happened after the copy.

Only use the following commands for older, separate diagnostic fixtures. Their arrays and proofs cannot replace the signed captures or the authenticated refresh.

```sh
node --import tsx scripts/export-threshold-audience.ts --roster PRIVATE_COPY GEN SOURCE/rosters/threshold/GEN.json
node --import tsx scripts/export-threshold-audience.ts --proof INDEPENDENT_COPY GEN EVIDENCE/audience/GEN.json KEY_FILE
```

The exporter only creates new files. It prints aggregate counts and returns exit 2 for invalid or missing files, conflicting event identities or an existing output. Enforce file permissions on the private directory on Windows.

The projection includes channel, registration, update times, threshold, crossing state, previous decision generation, reservations, and the timestamps of any matching handoffs. It omits destinations, management tokens, messages and provider and delivery identifiers. Keep even the projected IDs private. A failed receipt remains evidence of a handoff. A pending attempt without a matching event blocks a new handoff and raises `prior_attempt_unknown` in the coverage audit. Inspect the original journal before resolving it. An observed decision can be timely even though delivery remains unknown.

Use fresh exports and an empty observation directory when moving to authenticated threshold refreshes. Earlier active checkpoints cannot establish the final roster or destination. A version change or expiry before the claim allows a fresh recheck. A failure after reservation leaves an uncertain claim. Preserve it for reconciliation. The weekly audit keeps rejected eligibility and publication changes in the denominator and reports their reasons and suppression counts without awarding timely credit. Preserve the old records separately and reconcile pending attempts before switching. The observer cannot prove a send is authorized, a device received a message or the refreshed export reflects a later cancellation.

## Final area eligibility

For new observations, export the original collector and witness copies with the same current version. The private projection includes separate keyed comparisons of the destination, label and attempt key for Today and Weekend. Neither the raw values nor the projections belong in public reports. Previously completed positive decisions without recheck evidence cannot earn new credit. Keep the older evidence intact and start a fresh window.

After both publication receipts are signed, take a new private copy of `alerts.json`, `events.json` and `area-notifications/subscriptions.json`. Record a `refresh.json` alongside them with the numeric `generated`, acquisition `startedAt` and `finishedAt` in Unix milliseconds, the effective boolean `areaEnabled`, and two objects named `before` and `after`. Both must contain matching nonempty version strings for `alerts`, `events`, `subscriptions` and `configuration`. Repeat collection on version drift. Use a private staging directory separate from the raw copy and the audit key.

```sh
node --import tsx scripts/refresh-area-audience.ts REFRESHED_COPY STAGE/area.json GEN KEY_FILE
```

Atomically replace `SOURCE/latest/area.json` with this staged file. Use a local filesystem with restricted access. Only a new output is created. Allow at most 60 seconds from starting this copy to finishing the decision, a conservative local rehearsal limit. A later retry needs a new copy if that limit passed. Missing, changed or unverifiable evidence leaves affected modes incomplete. Investigate the affected inputs, then rerun the observer. The first successful checkpoint replays without new mutable inputs. A mode with no candidates needs no recheck. A verified empty refresh or a disabled setting suppresses every original candidate.

A refreshed record can cancel a proposal. It cannot add members or substitute routes. Today checks recent push history including pending threshold reservations. Weekend keeps its own attempt and cooldown state. Expiry of any original route or delivery window cancels the entire proposal. The final count includes the time spent checking other members. Refresh evidence uses the audit key and is separate from the two independently signed publication copies. Its integrity does not prove real-time freshness, independent collection or protection against simultaneous provider handoffs. Keep senders disabled during this rehearsal.

## Checkpoint integrity

The threshold observer authenticates each completed check with the existing 32-byte audit key. The authentication covers the generation, slot, producer timestamps, summary and detail identity, audience, completion time, outcomes and reasons. Keep the key outside both export folders. The independent recipient count can arrive at closure. The audit compares it with the authenticated count, including an empty audience.

Use `--include-area KEY_FILE PINS_FILE` for the combined gate. Use `--threshold-only KEY_FILE` for older threshold diagnostics alone. The threshold-only command cannot verify checkpoints bound to the paired signatures. A keyless report marks integrity unchecked and exits 1. Missing, altered or unsigned completions receive no credit in either keyed report. Retain older records as diagnostics and start a new observation window. Never sign a historical checkpoint after collection or discard an unresolved claim to force a retry.

A matching code cannot prove that the trusted observer clock was accurate, the key stayed private or the producer exported every attempt. Reconcile independent exports before relying on the report.

## Record the first publication of each UTC hour

Use a separate EVIDENCE directory for one audit window of at most 168 hours. Keep AUDIT_START_UTC fixed throughout the run. Use exact UTC hour timestamps such as `2026-12-13T09:00:00Z`. The collector and witness still need to capture each publication when it happens. Keep observing new generations while reconciling older ones. Serialize writes to this directory.

1. Close each producer slot using the independent scheduler tally after the full 30-minute interval and every admitted attempt have finished. Supply the slot start in epoch milliseconds. Close the previous hour's :37 slot before this hour's :07 slot.
2. After the :07 slot closes at :37, run the history command immediately for this UTC hour, before the next hour starts. Do this even for an empty audience. The command requires all closed slots from the window start through that :07 slot. A late publication from a previous slot can be first. Missing archives must be recovered from the original generation. A later summary cannot replace them.
3. Close the :37 slot at or after :07 of the next hour. Reconcile every remaining publication, including manual updates, before the final audit. Wait through :07 after the last hour. The threshold and area evaluations still have their own ten-minute deadlines.

```sh
node --import tsx scripts/close-snapshot-publication.ts SOURCE EVIDENCE SLOT_MS
node --import tsx scripts/observe-alert-generation.ts --history EVIDENCE AUDIT_START_UTC HOUR_START_UTC
```

History uses only the local inventory, archived snapshots and system clock. It requires no key, network or provider. Exit 0 confirms the samples and original on-time record for that hour alone. Exit 1 preserves a late result. Exit 2 means invalid arguments, missing evidence or a conflict. Exit 3 means the observation lock is busy. Retry after the owner finishes or restore missing evidence before retrying. Never backdate a record. If only a :37 publication exists, close that slot before recovering history and keep the missed cadence and late record visible. A successful retry cannot repair a missed deadline.

## Follow an observation window locally

With signed exports, use one local owner to discover confirmed publications in order. Both commands below require independent public key pins. They use the same private inputs as the single-generation command and never contact a sender. Use a dedicated evidence directory for the entire window. Keep all open producer ledgers in SOURCE, including those already reconciled into separate closed exports.

```sh
node --import tsx scripts/observe-alert-generation.ts --drain SOURCE EVIDENCE START_UTC HOURS KEY_FILE PINS_FILE
node --import tsx scripts/observe-alert-generation.ts --follow SOURCE EVIDENCE START_UTC HOURS KEY_FILE PINS_FILE
```

Use a full UTC hour such as `2026-12-07T00:00:00Z` and an integer from 1 through 168 for HOURS. The window covers the :07 and :37 producer slots in each hour. Start the follower before the first write. It stops ten minutes after the last half-hour interval closes. An expired window gets one recovery scan. For an interrupted run, preserve the same source, evidence, key, pins and catalog revision, inspect any outstanding lock and restart with the original arguments.

- `--drain` scans once. `--follow` scans at startup and on changes in SOURCE/producer. A 15-second idle timer rescans even if a file event is lost. Replace mutable inputs atomically. If proof or roster exports arrive later, the next scan can recover them.
- Each scan takes the same evidence lock as the single-generation and history commands, then releases it before waiting. Each scan handles unfinished decisions in timestamp order, including manual updates. A delayed publication can still be discovered in an earlier slot. A pending attempt never authorizes a decision.
- A signed subscriber refresh expires after 60 seconds. To avoid spending that window rereading archives, the observer checks unfinished decisions before replaying records that appear complete. It looks for a checked threshold record and, when enabled, both area modes. These checks only set the order. A replay still needs full verification before it counts.
- During recovery, `--follow` rechecks up to eight older records per scan and releases the lock between batches. A positive `remaining` count means the next scan starts immediately. Both `--drain` and the final scan at the deadline process the entire remaining queue. Large unfinished backlogs or slow storage can still delay evaluation.
- Only the first verified completion counts. Completed generations are cached for the process lifetime. A restart rechecks the original signed checkpoints. Unverified work can retry without preventing later work. After ten minutes overdue checks retry at five-minute intervals. Use a fresh drain after restoring evidence if the follower has stopped.
- A changed report prints aggregate counts. `attempted` covers this scan. `timely` and `late` count complete observations. `overdue` is the unresolved subset past the ten-minute deadline. `pending` counts open attempts. `missing` counts elapsed slots without an attempt or commit. `invalid` flags malformed, conflicting or disappearing records. Investigate these against the independent scheduler inventory.
- Exit 0 means at least one timely observation with no reported gaps on the last scan. Exit 1 includes an empty scan, interruption, late or unresolved work and inventory problems. Exit 2 indicates an input or setup error. A busy owner yields 3 for a single scan. The follower retries on its next wake-up.

Do not rely on a running process, cached results or a clean scan for the weekly rate. The [combined audit](../../../scripts/audit-alert-publications.ts) still requires independent closure, history and signed evidence. A real deployment needs authorized capture, explicit producer slots, an independent watchdog and monitored recovery. These commands do not enable production scheduling, make network requests or reconcile device receipts.

## Independently check for stalled work

Use a separate read-only process with access to the open producer ledgers, public pins, audience proofs, area settings, acquisition receipts and decision checkpoints. No raw boards, rosters, signing keys or shared audit secret are needed. For example, inspect the same seven-day UTC window as the follower.

```sh
node --import tsx scripts/watch-alert-progress.ts SOURCE EVIDENCE 2026-12-06T00:00:00Z 168 PINS_FILE
```

This command runs once. It takes no observer lock, writes no evidence and makes no network requests. It rereads every due slot, including those the follower already finished. Run from a trusted local copy with separate directories and no links. Do not point it at the closed inventory.

- Each scheduled publication has ten minutes from its assigned :07 or :37 slot to acknowledge. A retry keeps that slot even if a previous write succeeded or the next interval has started. Manual writes have ten minutes from API admission and cannot satisfy the scheduled check. Pending reservations use the same deadlines. The confirmation stage covers pending attempts and late manual acknowledgements. Investigate unresolved writes before restarting a producer.
- A confirmed write starts the capture and evaluation clocks at writeStarted. A late acknowledgement never extends the deadline. The probe verifies both public signatures against the publication and flags missing or late threshold checks, plus Today and Weekend when the provided area setting is enabled. A claimed checkpoint is unfinished. Review the collector or witness output first if capture is missing.
- Exit 0 means there were due slots and no detected timing problems. Work inside its deadline can still be waiting. Exit 1 indicates no due slots or a detected problem. Exit 2 indicates invalid setup. Problems include only the stage, reason and timestamps. One slot can have multiple problems. Do not treat problem counts as missed generations.
- The probe cannot independently verify the keyed area setting, checkpoint seals, successful outcomes, inventory completeness or whether its own host is running. Keep the combined signed audit and independent scheduler reconciliation. Monitor the probe's own last completed timestamp from outside its process. A previous clean report cannot establish current progress. No monitor or schedule is enabled by this command.

## Results and recovery

The command reports aggregate counts and elapsed milliseconds from the start of the summary write. Threshold and both enabled area modes must finish within ten minutes for exit 0. A signed disabled area setting exempts both area modes. A hypothetical handoff is not a send, receipt or device presentation.

- Exit 1 means late or unverified work. Keep the first completion time. Restore missing exports and retry the same identity. Successful modes reuse their records. A claimed checkpoint with unknown outcome requires reconciliation.
- Exit 2 indicates invalid inputs, an unconfirmed publication or a local failure. Check directories, clocks, key size and ledger without logging private records.
- Exit 3 indicates another invocation holds the evidence directory. Retry after it finishes. An interrupted process can leave an empty .observe-generation.lock directory. Confirm the process exited and inspect pending claims before removing just that empty directory. Never delete the journal to retry.

Use one ordered consumer per evidence directory. The local lock does not coordinate different directories or hosts. Keep history and receipt reconciliation independent. Close and reconcile producer slots separately, at least 30 minutes after each slot opens and only after every admitted attempt is accounted for, then run the [combined coverage audit](../../../scripts/audit-alert-publications.ts) with `--include-area KEY_FILE PINS_FILE`. A single result cannot prove that the exporter captured every generation or meet the seven-day target.
