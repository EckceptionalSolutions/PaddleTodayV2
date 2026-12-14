import type { LocalReader } from '../../src/lib/alert-publication';
import { producerKey, validProducerCommit, type ProducerCommit } from '../../src/lib/alert-producer-inventory';
import { areaCheckpointKey, areaProofKey } from '../../src/lib/area-shadow';
import { checkpointKey, type ShadowCheckpoint } from '../../src/lib/alert-shadow';
import { capturePath, verifyCapture, type CapturePins } from '../../src/lib/notification-capture';
import { confirmedOpenCommit } from '../../src/lib/snapshot-publication';

const interval = 30 * 60_000;
const deadline = 10 * 60_000;
type Attempt = Pick<ProducerCommit, 'generated' | 'summaryHash' | 'manualStartedAt' | 'activeRecipients'>;
type Ledger = { slot: number; pending: Attempt[]; commits: ProducerCommit[] };
type Stage = 'scheduled' | 'confirmation' | 'capture' | 'threshold' | 'today' | 'weekend';
type Problem = { slot: number; generated?: number; stage: Stage | 'inventory'; reason: 'missing' | 'late' | 'invalid' };

// A separate timing probe, never a source of evaluation credit. No subscriber
// exports, private keys, raw boards, locks or cached consumer results are needed.
export async function watchAlertProgress(source: LocalReader, evidence: LocalReader,
  start: number, hours: number, now: number, pins: CapturePins) {
  if (source.kind !== 'local' || evidence.kind !== 'local' || source === evidence ||
      !Number.isSafeInteger(start) || start < 0 || start % 3_600_000 ||
      !Number.isInteger(hours) || hours < 1 || hours > 168 ||
      !Number.isSafeInteger(now) || now < start) throw Error('Invalid local watchdog window');

  const problems: Problem[] = [];
  const seen = new Set<number>();
  let due = 0, confirmed = 0, waiting = 0;
  function progress(slot: number, stage: Stage, from: number, at?: number, generated?: number) {
    if (at === undefined && now - from <= deadline) { waiting++; return; }
    if (at !== undefined && at - from <= deadline) return;
    problems.push({ slot, generated, stage, reason: at === undefined ? 'missing' : 'late' });
  }

  for (let i = 0; i < hours * 2; i++) {
    const slot = start + 420_000 + i * interval;
    if (slot > now) break;
    due++;
    let ledger: Ledger | null;
    try {
      ledger = await source.readJson<Ledger>(producerKey(slot));
      if (ledger) {
        if (ledger.slot !== slot || 'closedAt' in ledger ||
            !Array.isArray(ledger.pending) || !Array.isArray(ledger.commits)) throw Error();
        for (const attempt of ledger.pending) {
          if (!validProducerCommit({ ...attempt, published: attempt.generated }, slot, now) ||
              'published' in attempt || 'writeStarted' in attempt) throw Error();
        }
        for (const row of ledger.commits) confirmedOpenCommit(ledger, slot, row.generated, now);
        for (const row of [...ledger.commits, ...ledger.pending]) {
          if (seen.has(row.generated)) throw Error();
          seen.add(row.generated);
        }
      }
    } catch {
      problems.push({ slot, stage: 'inventory', reason: 'invalid' });
      continue;
    }

    // Use the weekly audit's producer clock for every attempt. A prompt
    // first write must not hide a delayed retry or manual refresh.
    const scheduled = ledger?.commits.filter(c => c.manualStartedAt === undefined);
    if (!scheduled?.length) progress(slot, 'scheduled', slot);
    else for (const row of scheduled) {
      progress(slot, 'scheduled', slot, row.published, scheduled.length > 1 ? row.generated : undefined);
    }
    if (!ledger) continue;
    for (const row of ledger.pending) progress(slot, 'confirmation', row.manualStartedAt ?? slot, undefined, row.generated);
    for (const commit of ledger.commits) {
      confirmed++;
      const { generated, published } = commit;
      if (commit.manualStartedAt !== undefined) progress(slot, 'confirmation', commit.manualStartedAt, published, generated);
      const from = commit.writeStarted!;
      let stage: Stage = 'capture';
      try {
        const proof = await evidence.readJson<{ enabled: boolean; seal: string }>(areaProofKey(generated));
        const receipts = await Promise.all((['collector', 'witness'] as const).map(role =>
          evidence.readJson<unknown>(capturePath(role, generated))));
        if (!proof || !receipts[0] || !receipts[1]) {
          progress(slot, stage, from, undefined, generated);
          continue;
        }
        if (typeof proof.enabled !== 'boolean') throw Error();
        // Public pins can authenticate acquisition timing without the audit
        // secret. Evaluation seals still belong to the independent full audit.
        const { ready } = await verifyCapture(evidence, slot, commit, proof.seal, pins, now);
        progress(slot, stage, from, ready, generated);

        // A claimed or expired record is not a completed evaluation.
        stage = 'threshold';
        const threshold = await evidence.readJson<ShadowCheckpoint>(checkpointKey(generated));
        if (threshold && (threshold.published !== generated ||
            !['claimed', 'checked', 'expired', 'superseded'].includes(threshold.state))) throw Error();
        function check(mode: Stage, time: number | undefined, present: boolean) {
          if (present && (time === undefined || !Number.isSafeInteger(time) || time < ready || time > now)) {
            problems.push({ slot, generated, stage: mode, reason: 'invalid' });
          } else progress(slot, mode, from, present ? time : undefined, generated);
        }
        check(stage, threshold?.checked, threshold?.state === 'checked');
        if (proof.enabled) {
          for (const mode of ['today', 'weekend'] as const) {
            stage = mode;
            const record = await evidence.readJson<{ checked: number }>(areaCheckpointKey(generated, mode));
            check(mode, record?.checked, !!record);
          }
        }
      } catch {
        problems.push({ slot, generated, stage, reason: 'invalid' });
      }
    }
  }
  return { timingOnly: true, observedAt: now, due, confirmed, waiting, problems };
}
