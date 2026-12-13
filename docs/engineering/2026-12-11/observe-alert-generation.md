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

## Results and recovery

The command reports aggregate counts and elapsed milliseconds from the start of the summary write. Threshold and both enabled area modes must finish within ten minutes for exit 0. A signed disabled area setting exempts both area modes. A hypothetical handoff is not a send, receipt or device presentation.

- Exit 1 means late or unverified work. Keep the first completion time. Restore missing exports and retry the same identity. Successful modes reuse their records. A claimed checkpoint with unknown outcome requires reconciliation.
- Exit 2 indicates invalid inputs, an unconfirmed publication or a local failure. Check directories, clocks, key size and ledger without logging private records.
- Exit 3 indicates another invocation holds the evidence directory. Retry after it finishes. An interrupted process can leave an empty .observe-generation.lock directory. Confirm the process exited and inspect pending claims before removing just that empty directory. Never delete the journal to retry.

Use one ordered consumer per evidence directory. The local lock does not coordinate different directories or hosts. Keep history and receipt reconciliation independent. Close and reconcile producer slots separately, then run the [combined coverage audit](../../../scripts/audit-alert-publications.ts) with --include-area and the private key file. A single result cannot prove that the exporter captured every generation or meet the seven-day target.
