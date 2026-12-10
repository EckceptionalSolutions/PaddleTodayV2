import { snapshotFreshnessMetadata, staleSnapshotReadiness } from '@paddletoday/api-contract';

export function ageBoardSnapshot(entry) {
  if (!Array.isArray(entry?.payload?.rivers)) return null;
  const { payload } = entry;
  if (snapshotFreshnessMetadata(payload)?.snapshotStatus === 'fresh' && payload.snapshotStatus !== 'stale') return entry;
  return { ...entry, payload: { ...payload, snapshotStatus: 'stale',
    rivers: payload.rivers.map(item => ({ ...item, readiness: item.readiness && staleSnapshotReadiness(item.readiness) })) } };
}
