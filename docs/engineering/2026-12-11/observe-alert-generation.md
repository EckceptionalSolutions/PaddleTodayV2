# Check one published generation locally

Use this command after copying a writer acknowledgement into a private local fixture. Run once for every confirmed generation, including manual publications and empty audiences. It observes threshold crossings and both area modes without sending, reading credentials or updating the producer. Nothing here schedules work.

```sh
node --import tsx scripts/observe-alert-generation.ts SOURCE EVIDENCE SLOT_MS GENERATED_MS KEY_FILE
```

Use two separate existing directories. Keep a 32-byte private random audit key outside both. Use trusted local files, no directory links, atomic replacements for mutable inputs and one pinned scoring revision for the window. A generation can contain multiple private location records. Keep all inputs and evidence out of version control. Never supply email addresses, destination tokens or signing credentials.

## Input contract

Use Unix milliseconds. The slot is the UTC minute 07 or 37 boundary assigned by the producer. The generation is the exact published identity. Run immediately on acknowledgement, before closing the interval. In these paths, replace SLOT and GEN with the integer arguments.

- SOURCE/producer/SLOT.json contains the independent open ledger, with pending attempts and the confirmed commit including writeStarted. Include the immutable SOURCE/raw/GEN/ files or the producer's frozen envelope at SOURCE/raw/GEN.json when a detail manifest is present. Use the same layout as [publication capture](notification-followup.md).
- SOURCE/latest/summary.json and SOURCE/latest/weekend-summary.json are independently refreshed current boards. Keep a missing forecast absent. Today can still be verified.
- SOURCE/rosters/threshold/GEN.json holds an array of [ShadowSubscriber](../../../src/lib/alert-audience.ts) records. SOURCE/latest/threshold.json contains the refreshed array, required before claiming a nonempty roster. The observer rereads it for each proposed threshold handoff and suppresses removed, replaced or changed subscriptions. Explicitly export an empty array for zero recipients.
- SOURCE/rosters/area/GEN.json holds active [AreaMember](../../../src/lib/area-shadow.ts) records, including deduplication history, window and attempt fields. Locations remain in this private input. The area counts describe decisions at observation time. They do not predict later cancellations.
- Before evaluation, an independent exporter must supply EVIDENCE/audience/GEN.json from audienceProof and EVIDENCE/area/source/GEN.json from areaProof. Use the same audit key and confirmed commit. The effective area setting must be signed even when disabled. Never manufacture the proofs from the roster being evaluated to compensate for missing evidence.

## Threshold export

Use private, immutable copies of the alert store's `alerts.json` and `events.json` at the publication boundary. Include an explicit empty events array if there were no events. Missing data is unknown. Prepare separate restricted directories for each export and keep the random 32-byte key outside them. The two original captures must be independent. The command cannot verify the origin or completeness of the inputs.

```sh
node --import tsx scripts/export-threshold-audience.ts --roster PRIVATE_COPY GEN SOURCE/rosters/threshold/GEN.json
node --import tsx scripts/export-threshold-audience.ts --proof INDEPENDENT_COPY GEN EVIDENCE/audience/GEN.json KEY_FILE
node --import tsx scripts/export-threshold-audience.ts --roster REFRESHED_COPY GEN SOURCE/latest/threshold.json
```

Replace GEN with the same numeric generation in every argument. The refreshed pair must reflect current subscriptions and event history at recheck. Stage updates to a new private file and replace the latest copy atomically. The command only creates new files. It prints aggregate counts and returns exit 2 for invalid or missing files, conflicting event identities, or an existing output. File permissions on Windows must be enforced on the private directory.

The projection includes channel, registration, update times, threshold, crossing state, previous decision generation, reservations, and the timestamps of any matching handoffs. It omits destinations, management tokens, messages and provider and delivery identifiers. Keep even the projected IDs private. A failed receipt remains evidence of a handoff. A pending attempt without a matching event blocks a new handoff and raises `prior_attempt_unknown` in the coverage audit. Inspect the original journal before resolving it. An observed decision can be timely even though delivery remains unknown.

Use fresh exports and an empty observation directory when moving to version 2 of threshold evidence. Earlier records cannot establish the event history. Preserve the old records separately and reconcile pending attempts before switching. The observer cannot prove a send is authorized, a device received a message or the refreshed export reflects a later cancellation.

## Checkpoint integrity

The threshold observer authenticates each completed check with the existing 32-byte audit key. The authentication covers the generation, slot, producer timestamps, summary and detail identity, audience, completion time, outcomes and reasons. Keep the key outside both export folders. The independent recipient count can arrive at closure. The audit compares it with the authenticated count, including an empty audience.

Use `--include-area KEY_FILE` for the combined gate. Use `--threshold-only KEY_FILE` for the threshold diagnostic alone. A keyless report marks integrity unchecked and exits 1. Missing, altered or unsigned completions receive no credit in either keyed report. Retain older records as diagnostics and start a new observation window. Never sign a historical checkpoint after collection or discard an unresolved claim to force a retry.

A matching code cannot prove that the trusted observer clock was accurate, the key stayed private or the producer exported every attempt. Reconcile independent exports before relying on the report.

## Results and recovery

The command reports aggregate counts and elapsed milliseconds from the start of the summary write. Threshold and both enabled area modes must finish within ten minutes for exit 0. A signed disabled area setting exempts both area modes. A hypothetical handoff is not a send, receipt or device presentation.

- Exit 1 means late or unverified work. Keep the first completion time. Restore missing exports and retry the same identity. Successful modes reuse their records. A claimed checkpoint with unknown outcome requires reconciliation.
- Exit 2 indicates invalid inputs, an unconfirmed publication or a local failure. Check directories, clocks, key size and ledger without logging private records.
- Exit 3 indicates another invocation holds the evidence directory. Retry after it finishes. An interrupted process can leave an empty .observe-generation.lock directory. Confirm the process exited and inspect pending claims before removing just that empty directory. Never delete the journal to retry.

Use one ordered consumer per evidence directory. The local lock does not coordinate different directories or hosts. Keep history and receipt reconciliation independent. Close and reconcile producer slots separately, at least 30 minutes after each slot opens and only after every admitted attempt is accounted for, then run the [combined coverage audit](../../../scripts/audit-alert-publications.ts) with --include-area and the private key file. A single result cannot prove that the exporter captured every generation or meet the seven-day target.
