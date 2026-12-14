import { checkpointKey, type ShadowCheckpoint } from '../../src/lib/alert-shadow';
import { areaCheckpointKey, verifiedAreaEnabled } from '../../src/lib/area-shadow';
import { producerKey, type ProducerCommit } from '../../src/lib/alert-producer-inventory';
import type { LocalReader } from '../../src/lib/alert-publication';
import { confirmedOpenCommit } from '../../src/lib/snapshot-publication';

export type Outcome = 'timely' | 'late' | 'unverified';
type Observe = (slot: number, generated: number, producer: LocalReader) => Promise<Outcome>;
type ReplayHint = (commit: ProducerCommit) => Promise<boolean>;
type RecordState = { identity: string; outcome?: Outcome; retryAt?: number };
type Candidate = { slot: number; commit: ProducerCommit; ledger: unknown };

const interval = 1_800_000;
export const grace = 600_000;

// Only scheduling uses this hint. Nothing counts until the regular observer
// rechecks the signed checkpoints, producer identity and archived route data.
export function replayHint(storage: LocalReader, key: Uint8Array): ReplayHint {
  if (storage.kind !== 'local') throw Error('Local evidence required');
  return async commit => {
    const generation = commit.generated;
    const threshold = await storage.readJson<ShadowCheckpoint>(checkpointKey(generation));
    if (threshold?.state !== 'checked' || threshold.published !== generation) return false;
    if (!await verifiedAreaEnabled(storage, commit, key)) return true;
    for (const mode of ['today', 'weekend'] as const) {
      const area = await storage.readJson<{ checked: number }>(areaCheckpointKey(generation, mode));
      if (!area || !Number.isSafeInteger(area.checked)) return false;
    }
    return true;
  };
}

// The producer ledger is the durable queue. Never advance a high-water mark
// past an unresolved generation. On restart the observer verifies its signed
// checkpoints again instead of trusting a second record of completion.
export function publicationConsumer(source: LocalReader, start: number, hours: number, observe: Observe, isReplay?: ReplayHint) {
  if (source.kind !== 'local' || !Number.isSafeInteger(start) || start < 0 || start % 3_600_000 ||
      !Number.isInteger(hours) || hours < 1 || hours > 168) throw Error('Invalid observation window');
  const first = start + 420_000;
  const known = new Map<number, RecordState>();

  return async function scan(now: number, replayLimit = Infinity) {
    const report = { attempted: 0, timely: 0, late: 0, unresolved: 0, overdue: 0,
      pending: 0, missing: 0, invalid: 0, remaining: 0 };
    const queue = new Map<number, Candidate | null>();
    const pending = new Set<number>();
    for (let i = 0; i < hours * 2; i++) {
      const slot = first + interval * i;
      if (slot > now) break;
      try {
        const ledger = await source.readJson<{ slot: number; pending: { generated: number }[]; commits: ProducerCommit[] }>(producerKey(slot));
        if (!ledger) {
          if (now >= slot + interval) report.missing++;
          continue;
        }
        if (ledger.slot !== slot || 'closedAt' in ledger || !Array.isArray(ledger.pending) ||
            !Array.isArray(ledger.commits)) throw Error('Invalid open ledger');
        const commits = ledger.commits.map(row => confirmedOpenCommit(ledger, slot, row.generated, now));
        for (const row of ledger.pending) {
          if (!Number.isSafeInteger(row?.generated) || row.generated < slot || pending.has(row.generated)) {
            report.invalid++;
          } else pending.add(row.generated);
        }
        report.pending += ledger.pending.length;
        if (!commits.length && !ledger.pending.length && now >= slot + interval) report.missing++;
        for (const commit of commits) {
          const { generated } = commit;
          queue.set(generated, queue.has(generated) ? null : { slot, commit, ledger });
        }
      } catch { report.invalid++; }
    }

    const replays: (() => Promise<void>)[] = [];
    for (const generated of known.keys()) if (!queue.has(generated)) report.invalid++;
    for (const [generated, candidate] of [...queue].sort(([a], [b]) => a - b)) {
      if (!candidate || pending.has(generated)) { report.invalid++; continue; }
      const { commit, slot, ledger } = candidate;
      const identity = JSON.stringify([slot, commit]);
      const record: RecordState = known.get(generated) ?? { identity };
      if (identity !== record.identity) { report.invalid++; continue; }
      known.set(generated, record);
      const overdue = now - commit.writeStarted! > grace;
      if (record.outcome === 'timely' || record.outcome === 'late') {
        report[record.outcome]++;
        continue;
      }
      if (record.retryAt && now < record.retryAt) {
        report.unresolved++;
        if (overdue) report.overdue++;
        continue;
      }
      const check = async () => {
        report.attempted++;
        // Pin the exact acknowledgement that passed the cross-slot checks.
        const pinned: LocalReader = {
          kind: 'local',
          async readJson<T>(path: string) {
            return path === producerKey(slot) ? ledger as T : source.readJson<T>(path);
          },
        };
        try { record.outcome = await observe(slot, generated, pinned); }
        catch { record.outcome = 'unverified'; }
        // An old incomplete export must not monopolize every new wake-up.
        if (overdue && record.outcome === 'unverified') record.retryAt = now + 300_000;
        if (record.outcome === 'unverified') {
          report.unresolved++;
          if (overdue) report.overdue++;
        } else report[record.outcome]++;
      };
      // Fresh audience proofs expire in 60 seconds. Retain generation order
      // among unfinished decisions, then independently revalidate old work.
      if (isReplay && await isReplay(commit).catch(() => false)) replays.push(check);
      else await check();
    }
    for (const replay of replays.splice(0, replayLimit)) await replay();
    report.remaining = replays.length;
    return report;
  };
}
