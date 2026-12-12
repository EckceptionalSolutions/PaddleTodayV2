import { checkpointKey, type ShadowCheckpoint } from './alert-shadow';
import { readAlertPublication, type Catalog, type LocalReader } from './alert-publication';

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
    record.eligible <= record.evaluated && record.receipts + record.unresolved === record.accepted &&
    record.accepted + record.suppressed + record.failed === record.eligible &&
    Array.isArray(record.reasons) && !record.reasons.includes('missing_generation_detail');
}

type History = { generated: number; recordedAt: number };
type Issue = { slot: number; generated?: number; reason: string };
const known = new Set(['provider_configuration', 'rate_limited', 'receipt_pending', 'eligibility_expired']);

// Audit only local copies. The producer journal, subscriber totals, checkpoints
// and history confirmations must be independent exports, never inferred from
// one another. The observer has no storage mutation or provider capability.
export async function collectAlertCoverage(reader: LocalReader, catalog: Catalog, start: number, hours: number, now: number) {
  if (reader.kind !== 'local' || !count(start) || start % hour || !count(hours) || !hours || hours > 168 ||
    !count(now) || now < start) throw new Error('Invalid local audit window');
  const issues: Issue[] = [];
  const rows: { slot: number; generated: number; producerMs: number; evaluationMs: number | null }[] = [];
  const slots = new Map<number, PublicationEvent[]>();
  for (let i = 0; i < hours * 2; i++) {
    const slot = start + (7 + i * 30) * minute;
    if (slot <= now) slots.set(slot, []);
  }
  const journal = await reader.readJson<PublicationEvent[]>('publications.json').catch(() => null);
  let inventoryKnown = Array.isArray(journal);
  if (!inventoryKnown) issues.push({ slot: start, reason: 'publication_journal_missing' });
  const seen = new Map<number, PublicationEvent>();
  const conflicts = new Set<number>();
  let duplicates = 0;
  for (const event of Array.isArray(journal) ? journal : []) {
    if (!event || !slots.has(event.slot) || !count(event.generated) || !count(event.published) ||
      event.generated < event.slot || event.published < event.generated || event.published > now) {
      inventoryKnown = false;
      issues.push({ slot: slots.has(event?.slot) ? event.slot : start, reason: 'invalid_publication_event' });
      continue;
    }
    const previous = seen.get(event.generated);
    if (previous) {
      if (previous.slot === event.slot && previous.published === event.published &&
        previous.manifest === event.manifest && previous.recipients === event.recipients) duplicates++;
      else {
        conflicts.add(event.generated);
        inventoryKnown = false;
        issues.push({ slot: event.slot, generated: event.generated, reason: 'conflicting_publication' });
      }
      continue;
    }
    seen.set(event.generated, event);
    slots.get(event.slot)!.push(event);
  }

  let verified = 0, checked = 0, timely = 0, zeroRecipients = 0, historyHours = 0;
  const totals = { evaluated: 0, eligible: 0, accepted: 0, receipts: 0, unresolved: 0, failed: 0, suppressed: 0 };
  const first = new Map<number, PublicationEvent>();
  for (const [slot, events] of slots) {
    if (!events.length && now - slot > deadline) issues.push({ slot, reason: inventoryKnown ? 'producer_stalled' : 'publication_unknown' });
    for (const event of events) {
      const { generated, published, manifest } = event;
      const issue = (reason: string) => issues.push({ slot, generated, reason });
      const row = { slot, generated, producerMs: published - slot, evaluationMs: null as number | null };
      rows.push(row);
      if (row.producerMs > deadline) issue('producer_stalled');
      const overdue = now - published > deadline;
      if (conflicts.has(generated)) continue;
      try {
        const source: LocalReader = { kind: 'local', readJson: path => reader.readJson('archive/' + generated + '/' + path) };
        const actual = await readAlertPublication(source, catalog, generated);
        if (actual.manifest !== manifest) throw new Error('Digest mismatch');
      } catch {
        issue('unverified_publication');
        if (overdue) issue('evaluation_unverified');
        continue;
      }
      verified++;
      const bucket = Math.floor(published / hour);
      const prior = first.get(bucket);
      if (!prior || prior.published > published || prior.published === published && prior.generated > generated) first.set(bucket, event);
      if (!count(event.recipients)) {
        issue('population_unknown');
        continue;
      }
      const record = await reader.readJson<ShadowCheckpoint>(checkpointKey(generated)).catch(() => null);
      if (record?.state !== 'checked') {
        if (record?.state === 'claimed') issue('outcome_unknown');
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
      row.evaluationMs = finished - published;
      if (row.evaluationMs <= deadline) timely++;
      else issue('consumer_stalled');
      checked++;
      if (event.recipients === 0) zeroRecipients++;
      for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += record[key];
      for (const reason of record.reasons) issue(known.has(reason) ? reason : 'unclassified_failure');
      if (record.failed && !record.reasons.length) issue('unclassified_failure');
      if (record.unresolved && !record.reasons.includes('receipt_pending')) issue('receipt_pending');
    }
  }

  for (let slot = start; slot < start + hours * hour && slot <= now; slot += hour) {
    const bucket = slot / hour;
    const event = first.get(bucket);
    const history = await reader.readJson<History>('history/' + bucket + '.json').catch(() => null);
    if (history && event && history.generated === event.generated && count(history.recordedAt) &&
      history.recordedAt >= event.published && history.recordedAt <= now) {
      historyHours++;
      if (history.recordedAt >= slot + hour) issues.push({ slot, reason: 'history_late' });
    } else if (history || now >= slot + hour) issues.push({ slot, reason: history ? 'history_mismatch' : 'history_missing' });
  }
  return { expected: slots.size, published: inventoryKnown ? seen.size : null, duplicates, verified, checked, timely,
    timelyPercent: inventoryKnown && seen.size ? timely * 100 / seen.size : null,
    zeroRecipients, historyHours, totals: checked ? totals : null, devicePresentations: null, issues, rows };
}
