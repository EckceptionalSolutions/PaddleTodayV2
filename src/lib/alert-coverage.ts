import { producerKey, validProducerSlot, type ProducerCommit, type ProducerSlot } from './alert-producer-inventory';
import { checkpointKey, verifiedThresholdCheckpoint, type ShadowCheckpoint } from './alert-shadow';
import { readAlertPublication, type Catalog, type LocalReader } from './alert-publication';
import { audiencePath, readAudience } from './alert-audience';
import { localHistoryVerifier } from './history';

const minute = 60_000;
const hour = 60 * minute;
const deadline = 10 * minute;
export interface PublicationEvent {
  slot: number;       // scheduled UTC slot, independent of producer delay
  generated: number;  // snapshot identity, historically named published in the simulator
  published: number;  // actual summary commit time, not generation start
  manifest: string;
  recipients: number; // active population recorded independently of the evaluation
}
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
function consistent(record: ShadowCheckpoint, event: PublicationEvent) {
  return record.published === event.generated && record.manifest === event.manifest &&
    [record.evaluated, record.eligible, record.accepted, record.receipts, record.unresolved,
      record.failed, record.suppressed].every(count) && record.evaluated === event.recipients &&
    count(record.catalogHeld ?? 0) && (record.catalogHeld ?? 0) + record.eligible <= record.evaluated &&
    [record.priorPending ?? 0, record.priorRecovered ?? 0, record.priorBlocked ?? 0].every(count) &&
    record.eligible + (record.priorPending ?? 0) + (record.priorRecovered ?? 0) + (record.priorBlocked ?? 0) <= record.evaluated && record.receipts + record.unresolved === record.accepted &&
    (record.wouldSend === undefined || count(record.wouldSend)) &&
    record.accepted + record.suppressed + record.failed + (record.wouldSend ?? 0) === record.eligible &&
    Array.isArray(record.reasons) && !record.reasons.includes('missing_generation_detail');
}

// The open observer and the weekly no-send audit must credit the same decisions.
export function validThresholdDecision(record: ShadowCheckpoint, recipients: number): record is ShadowCheckpoint & { checked: number } {
  return record.state === 'checked' && record.checked !== undefined && record.reasons.length === 0 &&
    count(record.catalogHeld ?? 0) && (record.catalogHeld ?? 0) + record.eligible <= record.evaluated &&
    record.evaluated === recipients && record.failed === 0 && record.accepted === 0 && record.unresolved === 0 && record.receipts === 0 &&
    record.eligible === (record.wouldSend ?? 0) + record.suppressed;
}

type History = { generated: number; recordedAt: number; manifest?: string; routes?: number };
type Issue = { slot: number; generated?: number; reason: string };
const known = new Set(['provider_configuration', 'rate_limited', 'receipt_pending', 'eligibility_expired', 'publication_changed']);

// Audit only local copies. The producer journal, subscriber totals, checkpoints
// and history confirmations must be independent exports, never inferred from
// one another. The observer has no storage mutation or provider capability.
export async function collectAlertCoverage(reader: LocalReader, catalog: Catalog, start: number, hours: number, now: number,
  evidenceKey?: Uint8Array,
  captureFor?: (slot: number, commit: ProducerCommit) => Promise<import('./notification-capture').CaptureBinding | null>) {
  const key = evidenceKey && new Uint8Array(evidenceKey);
  if (key && key.byteLength !== 32) throw new Error('Invalid evidence key');
  if (reader.kind !== 'local' || !count(start) || start % hour || !count(hours) || !hours || hours > 168 ||
    !count(now) || now < start) throw new Error('Invalid local audit window');
  const issues: Issue[] = [];
  const rows: { slot: number; generated: number; manualStartedAt?: number; producerMs: number; evaluationMs: number | null }[] = [];
  const slots = new Map<number, ProducerCommit[] | null>();
  const committed = new Set<number>();
  const conflicts = new Set<number>();
  let inventoryKnown = true;
  for (let i = 0; i < hours * 2; i++) {
    const slot = start + (7 + i * 30) * minute;
    // The cut is exclusive for slot starts. At :37 the :07 interval can
    // be audited independently of the slot that has just opened.
    if (slot >= now) break;
    const source = await reader.readJson<ProducerSlot>(producerKey(slot)).catch(() => null);
    if (!validProducerSlot(source, slot, now)) {
      inventoryKnown = false;
      slots.set(slot, null);
      issues.push({ slot, reason: 'producer_inventory_unknown' });
      continue;
    }
    slots.set(slot, source.commits);
    for (const { generated } of source.commits) {
      if (committed.has(generated)) {
        conflicts.add(generated);
        inventoryKnown = false;
        issues.push({ slot, generated, reason: 'conflicting_publication' });
      }
      committed.add(generated);
    }
  }
  const journal = await reader.readJson<PublicationEvent[]>('publications.json').catch(() => null);
  if (!Array.isArray(journal)) issues.push({ slot: start, reason: 'publication_journal_missing' });
  const seen = new Map<number, PublicationEvent>();
  let duplicates = 0;
  for (const event of Array.isArray(journal) ? journal : []) {
    if (!event || !slots.has(event.slot) || !count(event.generated) || !count(event.published) ||
      event.generated < event.slot || event.published < event.generated || event.published > now) {
      inventoryKnown = false;
      issues.push({ slot: slots.has(event?.slot) ? event.slot : start, reason: 'invalid_publication_event' });
      continue;
    }
    const expected = slots.get(event.slot)?.find(row => row.generated === event.generated);
    if (!expected || expected.published !== event.published) {
      inventoryKnown = false;
      conflicts.add(event.generated);
      issues.push({ slot: event.slot, generated: event.generated, reason: 'publication_not_confirmed' });
      continue;
    }
    const previous = seen.get(event.generated);
    if (previous) {
      if (previous.manifest === event.manifest && previous.recipients === event.recipients) duplicates++;
      else {
        conflicts.add(event.generated);
        inventoryKnown = false;
        issues.push({ slot: event.slot, generated: event.generated, reason: 'conflicting_publication' });
      }
      continue;
    }
    seen.set(event.generated, event);
  }

  let catalogHeld = 0, wouldSend = 0, verified = 0, checked = 0, timely = 0, zeroRecipients = 0, historyHours = 0;
  let hasOutcomes = false;
  const priorAttempts = { pending: 0, recovered: 0, blocked: 0 };
  const totals = { evaluated: 0, eligible: 0, accepted: 0, receipts: 0, unresolved: 0, failed: 0, suppressed: 0 };
  const first = new Map<number, ProducerCommit>();
  const verifyHistory = localHistoryVerifier(reader);
  const retained = new Set<number>();
  const manifests = new Map<number, string>();
  for (const [slot, events] of slots) {
    if (!events) continue;
    // A manual refresh cannot mask a missed scheduled run.
    if (!events.some(event => event.manualStartedAt === undefined) && now - slot > deadline) {
      issues.push({ slot, reason: 'producer_stalled' });
    }
    for (const commit of events) {
      const { generated, published, summaryHash } = commit;
      const issue = (reason: string) => issues.push({ slot, generated, reason });
      const { manualStartedAt } = commit;
      const row = { slot, generated, ...(manualStartedAt === undefined ? {} : { manualStartedAt }),
        producerMs: published - (manualStartedAt ?? slot), evaluationMs: null as number | null };
      rows.push(row);
      const capture = await captureFor?.(slot, commit);
      if (row.producerMs > deadline) issue('producer_stalled');
      // Include time awaiting storage acknowledgment. A slow response cannot improve coverage.
      const earliestCommit = commit.writeStarted ?? published;
      const overdue = now - earliestCommit > deadline;
      const bucket = Math.floor(published / hour);
      const prior = first.get(bucket);
      if (!prior || prior.published > published || prior.published === published && prior.generated > generated) first.set(bucket, commit);
      if (conflicts.has(generated)) continue;
      const record = await reader.readJson<ShadowCheckpoint>(checkpointKey(generated)).catch(() => null);
      if (record?.state === 'claimed') issue('outcome_unknown');
      const event = seen.get(generated);
      if (!event) {
        issue('capture_missing');
        if (overdue) issue('evaluation_unverified');
      }
      try {
        const source: LocalReader = { kind: 'local', readJson: path => reader.readJson('archive/' + generated + '/' + path) };
        const actual = await readAlertPublication(source, catalog, generated);
        if ((commit.detailManifest !== undefined && actual.manifest !== commit.detailManifest) ||
            actual.summaryHash !== summaryHash || (event && actual.manifest !== event.manifest)) throw new Error('Digest mismatch');
        manifests.set(generated, actual.manifest);
        if (first.get(bucket) === commit) {
          const results = [...actual.snapshots.values()].map(row => row.result);
          // Missing samples must not invalidate an independent threshold evaluation.
          await verifyHistory(results, published).then(() => retained.add(generated), () => undefined);
        }
        if (!event) continue;
      } catch {
        issue('unverified_publication');
        if (event && overdue) issue('evaluation_unverified');
        continue;
      }
      verified++;

      if (!count(event.recipients) || commit.activeRecipients === null || !count(commit.activeRecipients)) {
        issue('population_unknown');
        if (overdue) issue('evaluation_unverified');
        continue;
      }
      if (commit.activeRecipients !== event.recipients) {
        issue('population_mismatch');
        if (overdue) issue('evaluation_unverified');
        continue;
      }
      if (record?.state !== 'checked') {
        if (record?.state === 'expired' || record?.state === 'superseded') issue(record.state);
        if (overdue) issue('consumer_stalled');
        continue;
      }
      const finished = record.checked;
      if (!consistent(record, event) || finished === undefined || !count(finished) || finished < published || finished > now) {
        issue('invalid_checkpoint');
        if (overdue) issue('consumer_stalled');
        continue;
      }
      // An independently confirmed count of zero has only one possible membership.
      // For a positive population, neither count nor the route digest proves who was checked.
      if (event.recipients > 0) {
        const expected = readAudience(await reader.readJson(audiencePath(generated)).catch(() => null),
          generated, event.recipients);
        if (!expected || expected.audienceMac !== record.audienceMac) {
          issue('audience_unverified');
          if (overdue) issue('evaluation_unverified');
          continue;
        }
      }
      if (capture === null || (key && !verifiedThresholdCheckpoint(record, { slot, commit, capture }, key))) {
        issue('threshold_checkpoint_unverified');
        if (overdue) issue('evaluation_unverified');
        continue;
      }
      // A genuine checkpoint can document a suppression without proving a
      // completed decision. Keep the outcomes even if no row earns credit.
      hasOutcomes = true;
      catalogHeld += record.catalogHeld ?? 0;
      priorAttempts.pending += record.priorPending ?? 0;
      priorAttempts.recovered += record.priorRecovered ?? 0;
      priorAttempts.blocked += record.priorBlocked ?? 0;
      if (record.priorPending) issue('prior_attempt_unknown');
      wouldSend += record.wouldSend ?? 0;
      if (event.recipients === 0) zeroRecipients++;
      for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += record[key];
      for (const reason of record.reasons) issue(known.has(reason) ? reason : 'unclassified_failure');
      if (record.failed && !record.reasons.length) issue('unclassified_failure');
      if (record.unresolved && !record.reasons.includes('receipt_pending')) issue('receipt_pending');

      // Diagnostic provider simulations can include receipts and failures.
      // Independent no-send captures must also pass the observer's checks.
      if (record.reasons.includes('eligibility_expired') || record.reasons.includes('publication_changed')) continue;
      if (capture && !validThresholdDecision(record, event.recipients)) {
        if (!record.reasons.length && !record.failed && !record.unresolved) issue('threshold_checkpoint_unverified');
        continue;
      }
      row.evaluationMs = finished - earliestCommit;
      if (row.evaluationMs <= deadline) timely++;
      else issue('consumer_stalled');
      checked++;
    }
  }

  for (let slot = start; slot < start + hours * hour && slot <= now; slot += hour) {
    const bucket = slot / hour;
    const event = first.get(bucket);
    const history = await reader.readJson<History>('history/' + bucket + '.json').catch(() => null);
    if (history && event && history.generated === event.generated && count(history.recordedAt) &&
      manifests.has(event.generated) && (history.manifest === undefined ? seen.has(event.generated) :
        history.manifest === manifests.get(event.generated)) &&
      history.recordedAt >= event.published && history.recordedAt <= now) {
      if (history.routes === catalog.slugs.length && history.manifest && retained.has(event.generated)) historyHours++;
      else issues.push({ slot, reason: 'history_unverified' });
      if (history.recordedAt >= slot + hour) issues.push({ slot, reason: 'history_late' });
    } else if (history || now >= slot + hour) issues.push({ slot, reason: history ? 'history_mismatch' : 'history_missing' });
  }
  return { thresholdIntegrity: key ? 'authentication-required' : 'unchecked', expected: slots.size, published: inventoryKnown ? committed.size : null, captured: seen.size, duplicates, verified, checked, timely,
    timelyPercent: inventoryKnown && committed.size ? timely * 100 / committed.size : null,
    zeroRecipients, catalogHeld: hasOutcomes ? catalogHeld : null, historyHours, prior: hasOutcomes ? priorAttempts : null, wouldSend: hasOutcomes ? wouldSend : null, totals: hasOutcomes ? totals : null, devicePresentations: null, issues, rows };
}
