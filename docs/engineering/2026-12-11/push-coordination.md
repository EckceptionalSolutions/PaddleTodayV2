# Coordination between Today and route alerts

Both workers could previously finish their last history check before the other worker reserved its send. For an individual push and a nearby Today proposal to the same trimmed, case-sensitive destination, acquire all proposed route slugs together before recording the durable attempt. A conflicting worker counts a deferral, leaves its crossing or window available and reports an incomplete run. A later run must evaluate eligibility again.

The individual alert history still suppresses Today for two hours. Read subscriptions before events since the threshold worker appends its event before marking the attempt recorded. A completed Today push does not suppress a subsequent requested threshold alert for two hours. Email and Weekend operate independently.

## Failure handling

* Each worker rechecks ownership before reading the final subscription. A lost or unverifiable reservation or a delay of 60 seconds or more prevents dispatch. A known non-send after reserving the attempt can be rejected so a fresh generation can qualify.
* After a safe non-send, definite rejection or persisted ticket, remove only the caller's random owner ID. A write conflict must reread and retry. This includes HTTP 412 and a create-only HTTP 409 with the BlobAlreadyExists storage code. Other 409 responses remain failures. A stale release cannot clear a replacement.
* A crash, lost acknowledgement, timeout or missing ticket write leaves up to 120 seconds of exclusion measured from acquisition start. Keep the underlying pending attempt for reconciliation. Expiry alone never clears that attempt. The other notification type may subsequently qualify under its own rules.
* The one-minute margin includes the ten-second provider timeout and time for persistence. These bounds are initial settings. Long process pauses, clock skew, a delayed provider result or lost storage can exceed them. This mechanism cannot guarantee exactly-once delivery. Investigate deferrals, failed writes and uncertain outcomes before retrying.

## Private storage and rollout

Use the same private alerts container, prefix, synchronized clocks and ALERTS_SIGNING_SECRET on both workers. Both workers require shared Blob storage for these handoffs even when NODE_ENV is unset. Local storage is allowed only in tests and serializes only within one process. The first SHA-256 byte of the destination selects one of 256 push-coordination shards below the alerts prefix. Each row contains a random owner, expiry, per-owner keyed route tags and a keyed integrity seal. Treat even this limited metadata as private. Different devices can share a shard. Conditional creation and versioned updates arbitrate writes. An uncontended success normally adds three reads and two writes. Contention increases cost.

Check shape and seals before trusting expiry. Each mutation prunes expired rows, so an idle shard can retain expired metadata. Include idle rows and storage versions in the private retention review. Before rotating the key, hold both senders, drain in-flight work for at least two minutes and reconcile and clear expired coordination rows under the old key. An incompatible row blocks its shard even after expiry. Preserve durable attempts, event records and receipts.

Keep delivery held during deployment and rollback. Isolate old workers, verify both new workers use the same storage and key, and rehearse contention and recovery in an approved private environment before enabling either. Do not run mixed sender versions. On rollback stop both workers, drain and reconcile unknown outcomes, then restore the prior pair together with delivery held. A deployment or local test does not authorize activation.
