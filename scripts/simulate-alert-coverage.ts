// Offline only. Recreate the durable store from exported records to model a restart.
import { randomBytes } from 'node:crypto';
import { audiencePath, audienceProof, exportThresholdRoster } from '../src/lib/alert-audience';
import { archiveCommittedPublication, closeProducerSlot, producerCommit } from '../src/lib/alert-producer-inventory';
import { captureLocalPublicationHistory } from '../src/lib/history';
import { collectAlertCoverage, type PublicationEvent } from '../src/lib/alert-coverage';
import assert from 'node:assert/strict';
import { auditInterval, checkpointKey, shadowGeneration, type ShadowCheckpoint, type ShadowOutcome } from '../src/lib/alert-shadow';
import { simulateReceiptPoll } from '../src/lib/alert-shadow-receipts';
import { BlobPreconditionError, type JsonStorage } from '../src/lib/blob-storage';
import type { RiverThresholdAlert } from '../src/lib/alerts';
import type { RiverDetailSnapshot } from '../src/lib/river-snapshots';

const audienceKey = randomBytes(32);
function ledger(rows = new Map<string, string>()) {
  const io = { reads: 0, writes: 0, readBytes: 0, writeBytes: 0 };
  const read = (key: string) => {
    const text = rows.get(key);
    io.reads++;
    io.readBytes += Buffer.byteLength(text || '');
    return text ? JSON.parse(text) : null;
  };
  const storage: JsonStorage = {
    kind: 'local',
    async readJson(key) { return read(key); },
    async readJsonWithEtag(key) { return { value: read(key), etag: rows.get(key) ?? null }; },
    async writeJson(key, value, options) {
      if (options?.ifNoneMatch && rows.has(key) || options?.ifMatch && rows.get(key) !== options.ifMatch) throw new BlobPreconditionError();
      const text = JSON.stringify(value);
      rows.set(key, text);
      io.writes++;
      io.writeBytes += Buffer.byteLength(text);
    },
    async deleteJson() { throw new Error('No deletion in shadow'); },
    async listJsonNames() { return [...rows.keys()]; },
    async listJsonPage() { throw new Error('unused'); },
  };
  return { storage, io, rows };
}

const start = Date.parse('2026-12-01T00:07:00Z');
const minute = 60000;
const iso = (time: number) => new Date(time).toISOString();
function subscription(index: number): RiverThresholdAlert {
  return {
    id: 'synthetic-' + index, email: '', deliveryMethod: 'push', expoPushToken: null, type: 'river_threshold', riverId: null,
    riverName: 'Test', riverReach: 'Synthetic', riverSlug: 'fixture', threshold: 'good', isActive: true, lastState: 'below_threshold',
    belowSince: null, lastEvaluatedAt: iso(start - 30 * minute), lastTriggeredAt: null, createdAt: iso(start - 60 * minute), updatedAt: iso(start - 60 * minute),
  };
}
function snapshot(stamp: number, rating = 'Good', status = 'ready') {
  const generatedAt = iso(stamp);
  return new Map([['fixture', { generatedAt, result: {
    generatedAt, score: rating === 'Good' ? 85 : 60, rating, river: { slug: 'fixture' },
    readiness: { status }, confidence: { label: 'High' }, liveData: { overall: 'live' },
  } } as RiverDetailSnapshot]]);
}

async function shadowWeek(workers: number) {
  let data = ledger();
  const history = new Set<number>();
  const catalog = { revision: 'simulation', slugs: ['fixture'] };
  const slots = 7 * 48;
  const intervals: { slot: number; issues: string[] }[] = [];
  const acceptedKeys = new Set<string>();
  const totals = { expected: slots, published: 0, checked: 0, timely: 0, evaluated: 0, eligible: 0, accepted: 0,
    receipts: 0, unresolved: 0, failed: 0, suppressed: 0 };
  const recipients = Array.from({ length: 63 }, (_, i) => subscription(i));
  const failures = new Map<number, ShadowOutcome>([[48, 'configuration'], [96, '429'], [144, 'pending'], [192, 'crash-after-acceptance']]);
  const stamps = new Map<number, number>();
  for (let i = 0; i < slots; i++) {
    const published = start + i * 30 * minute;
    if (i === 47 || i === 77) { // quota deferred and missed producer window
      await closeProducerSlot(data.storage, { slot: published, closedAt: published + 30 * minute, commitCount: 0, commits: [] });
      continue;
    }
    totals.published++;
    stamps.set(i, published);
    const bucket = Math.floor(published / 3600000);
    const ready = i % 48 < 10;
    const status = i === 3 ? 'skip' : i === 4 ? 'verify' : i === 5 ? 'unknown' : 'ready';
    const outcome = failures.get(i) ?? 'receipt';
    const detail = snapshot(published, ready ? 'Good' : 'Fair', status).get('fixture')!;
    Object.assign(detail.result, {
      scoreBreakdown: { riverQuality: detail.result.score, windAdjustment: 0, temperatureAdjustment: 0,
        rainAdjustment: 0, comfortAdjustment: 0 },
      gaugeBandLabel: 'Synthetic', gauge: null, weather: null,
    });
    const summary = {
      catalog: { revision: catalog.revision, scoredRoutes: 1 }, generatedAt: detail.generatedAt,
      riverCount: 1, rivers: [detail.result],
    };
    // Freeze this acknowledgement before evaluation. The slot remains open.
    const commit = producerCommit(summary, published, i === 23 ? 0 : 63);
    const raw = ledger();
    await raw.storage.writeJson('details/fixture.json', detail);
    await raw.storage.writeJson('summary.json', summary);
    const subscribers = exportThresholdRoster(published, i === 23 ? [] : recipients, []);
    await data.storage.writeJson(audiencePath(published), audienceProof(published, subscribers, audienceKey));
    const publication = await archiveCommittedPublication(data.storage, raw.storage, catalog, published, commit, subscribers.length);
    if (!history.has(bucket)) {
      const saved = await captureLocalPublicationHistory(data.storage, [detail.result], published);
      await data.storage.writeJson('history/' + bucket + '.json', { generated: published, recordedAt: published + minute,
        routes: saved.routeCount, manifest: publication.manifest }, { ifNoneMatch: '*' });
      history.add(bucket);
    }
    const args = {
      storage: data.storage, published, now: published + (i === 7 ? 14 : i === 17 ? 131 : 2) * minute,
      subscribers, audienceKey, publication: { slot: published, commit }, ...publication,
      stillActive: async (id: string) => !(i === 0 && id === 'synthetic-0'),
      outcome: (key: string) => {
        assert.ok(ready && status === 'ready' && i !== 17, 'ineligible attempt');
        if (outcome !== 'configuration' && outcome !== '429') {
          assert.ok(!acceptedKeys.has(key), 'duplicate provider acceptance');
          acceptedKeys.add(key);
        }
        return outcome;
      },
    };
    if (i === 192) {
      await assert.rejects(shadowGeneration(args), /simulated_interruption/);
      data = ledger(new Map(data.rows));
      const retry = await shadowGeneration({ ...args, storage: data.storage });
      assert.equal(retry.state, 'claimed');
    } else {
      await Promise.all(Array.from({ length: workers }, () => shadowGeneration(args)));
      await shadowGeneration(args);
    }
    await closeProducerSlot(data.storage, { slot: published, closedAt: published + 30 * minute, commitCount: 1, commits: [commit] });
    if (i === 23) assert.equal((await data.storage.readJson<ShadowCheckpoint>(checkpointKey(published)))?.evaluated, 0);
    if (i === 193) assert.equal((await data.storage.readJson<ShadowCheckpoint>(checkpointKey(published)))?.accepted, 62);
  }
  for (let i = 0; i < slots; i++) {
    const slot = start + i * 30 * minute;
    const record = await data.storage.readJson<ShadowCheckpoint>(checkpointKey(slot));
    const issues = auditInterval(slot, start + slots * 30 * minute, stamps.get(i), record ?? undefined);
    if (i === 47) issues.push('quota_deferred');
    if (issues.length) intervals.push({ slot: i, issues });
    if (!record) continue;
    if (record.checked !== undefined) {
      totals.checked++;
      if (record.checked - slot <= 10 * minute) totals.timely++;
    }
    for (const key of ['evaluated', 'eligible', 'accepted', 'receipts', 'unresolved', 'failed', 'suppressed'] as const) totals[key] += record[key];
  }
  const journal = (await data.storage.readJson<PublicationEvent[]>('publications.json'))!;
  await data.storage.writeJson('publications.json', [...journal, journal[0]]);
  const observer = ledger(new Map(data.rows));
  const audit = await collectAlertCoverage(observer.storage, catalog, start - 7 * minute, 168, start + slots * 30 * minute, audienceKey);
  assert.equal(observer.io.writes, 0);
  assert.equal(audit.duplicates, 1);
  assert.equal(audit.captured, totals.published);
  // A downstream journal that omits an unchecked publication must not inflate coverage.
  const truncated = ledger(new Map(data.rows));
  const dropped = stamps.get(192)!;
  await truncated.storage.writeJson('publications.json', journal.filter(row => row.generated !== dropped));
  const partial = await collectAlertCoverage(truncated.storage, catalog, start - 7 * minute, 168, start + slots * 30 * minute, audienceKey);
  assert.equal(partial.published, totals.published);
  assert.equal(partial.captured, totals.published - 1);
  assert.equal(partial.timelyPercent, audit.timelyPercent);
  assert.ok(partial.issues.some(issue => issue.generated === dropped && issue.reason === 'capture_missing'));
  assert.ok(partial.issues.some(issue => issue.generated === dropped && issue.reason === 'outcome_unknown'));
  assert.equal(audit.zeroRecipients, 1);
  assert.equal(audit.expected, totals.expected);
  assert.equal(audit.verified, totals.published);
  assert.equal(audit.published, totals.published);
  assert.equal(audit.checked, totals.checked);
  assert.equal(audit.timely, totals.timely);
  assert.equal(audit.historyHours, history.size);
  for (const [key, value] of Object.entries(audit.totals!)) assert.equal(value, totals[key as keyof typeof totals]);
  assert.deepEqual([...new Set(audit.issues.map(i => (i.slot - start) / (30 * minute)))], intervals.map(i => i.slot));
  assert.equal(history.size, 168);
  assert.ok(totals.timely / totals.published >= .99);
  assert.equal(totals.accepted, totals.receipts + totals.unresolved);
  assert.equal(acceptedKeys.size, totals.accepted + 1);
  assert.deepEqual(intervals.map(i => i.slot), [7, 17, 47, 48, 77, 96, 144, 192]);
  assert.equal(totals.failed, 126);
  assert.equal(totals.suppressed, 1);
  // Preserve the as-evaluated counts. Show later reconciliation independently.
  const pendingAt = stamps.get(144)!;
  const sentAt = pendingAt + 2 * minute;
  const throttled = await simulateReceiptPoll(data.storage, pendingAt, sentAt + 15 * minute, 'unavailable');
  assert.equal(throttled.pending, 63);
  const restarted = ledger(new Map(data.rows));
  const recovery = await simulateReceiptPoll(restarted.storage, pendingAt, sentAt + 30 * minute, index =>
    index === 0 ? 'DeviceNotRegistered' : index === 1 ? 'InvalidCredentials' : index < 4 ? 'missing' : 'ok');
  assert.equal(recovery.pending, 2);
  const later = await simulateReceiptPoll(restarted.storage, pendingAt, sentAt + 60 * minute, index =>
    index === 2 ? 'ok' : 'missing');
  assert.equal(later.pending, 1);
  const settled = await simulateReceiptPoll(restarted.storage, pendingAt, sentAt + 1441 * minute, () => {
    throw new Error('expired ticket lookup');
  });
  assert.equal(settled.receiptOK, 60);
  assert.equal(settled.receiptFailed, 2);
  assert.equal(settled.expiredUnknown, 1);
  assert.equal(totals.accepted, totals.receipts + settled.receiptOK + settled.receiptFailed + settled.expiredUnknown);
  const settlement = { slot: 144, throttled, recovery, later, settled };
  return { ...totals, settlement,
    truncatedJournal: { published: partial.published, captured: partial.captured, timelyPercent: partial.timelyPercent },
    observer: { ...audit, rows: undefined, io: observer.io }, timelyPercent: 100 * totals.timely / totals.published, simulatedProviderAcceptances: acceptedKeys.size,
    unknownAfterCrash: 1, historyBuckets: history.size, duplicateAcceptances: 0, ineligibleSends: 0, intervals };
}

// Comparison counts logical JSON operations and UTF-8 payload bytes, excluding transport
// headers and provider I/O. The original fixed-width timestamp rewrite is identical in
// length on each iteration, so count those operations without allocating N squared bytes.
async function benchmark(n: number) {
  const data = ledger();
  const alerts = Array.from({ length: n }, (_, i) => subscription(i));
  const snapshots = snapshot(start, 'Fair');
  data.rows.set('subscribers', JSON.stringify({ alerts }));
  data.rows.set('detail', JSON.stringify(snapshots.get('fixture')));
  const bytes = Buffer.byteLength(data.rows.get('subscribers')!);
  const details = Buffer.byteLength(data.rows.get('detail')!);
  const control = { reads: n + 2, writes: n, readBytes: bytes * (n + 1) + details, writeBytes: n * bytes };
  const subscribers = exportThresholdRoster(start, (await data.storage.readJson<{ alerts: RiverThresholdAlert[] }>('subscribers'))!.alerts, []);
  const detail = await data.storage.readJson<RiverDetailSnapshot>('detail');
  const result = await shadowGeneration({ storage: data.storage, audienceKey, published: start, now: start, subscribers,
    snapshots: new Map([['fixture', detail!]]), stillActive: async () => true, outcome: () => { throw new Error('unexpected send'); } });
  assert.equal(result.evaluated, n);
  assert.equal(data.io.writes, 3);
  return { n, control, proposed: data.io };
}

async function verifyDenials() {
  const { storage } = ledger();
  const args = {
    storage, audienceKey, subscribers: exportThresholdRoster(start, [subscription(0)], []), stillActive: async () => true,
    outcome: (): never => { throw new Error('unexpected send'); },
  };
  let published = start;
  for (const status of ['skip', 'verify', 'unknown', 'withheld']) {
    const result = await shadowGeneration({ ...args, published, now: published, snapshots: snapshot(published, 'Good', status) });
    assert.equal(result.eligible, 0);
    published += 30 * minute;
  }
  const stale = await shadowGeneration({ ...args, published, now: published, snapshots: snapshot(start) });
  assert.deepEqual(stale.reasons, ['missing_generation_detail']);
  assert.ok(auditInterval(start, published, start, stale).includes('generation_mismatch'));
  const past = published - minute;
  const delayed = await shadowGeneration({ ...args, published: past, now: published, snapshots: snapshot(past) });
  assert.equal(delayed.state, 'superseded');
  published += 30 * minute;
  const newer = published + minute;
  const result = await shadowGeneration({ ...args, published, now: published, snapshots: snapshot(published),
    stillActive: async () => {
      await shadowGeneration({ ...args, published: newer, now: newer, snapshots: snapshot(newer, 'Good', 'skip') });
      return true;
    } });
  assert.equal(result.suppressed, 1);
}

await verifyDenials();
const week = await shadowWeek(2);
assert.deepEqual(await shadowWeek(1), week);
console.log(JSON.stringify({ week, benchmarks: await Promise.all([63, 630, 6300].map(benchmark)) }, null, 2));
