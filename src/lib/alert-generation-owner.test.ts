import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { createJsonStorage, type JsonStorage } from './blob-storage';
import { observeAlertCommit, recordPublicationHour } from './alert-generation-owner';
import { closeProducerSlot, producerCommit } from './alert-producer-inventory';
import { collectAlertCoverage } from './alert-coverage';
import { audiencePath, audienceProof } from './alert-audience';
import { checkpointKey } from './alert-shadow';

const minute = 60_000;
const start = Date.parse('2026-12-12T14:00:00Z');
const slot = start + 7 * minute;
const bucket = start / 3_600_000;
const catalog = { revision: 'fixture', slugs: ['sample'] };
let dir: string;
let storage: JsonStorage;
let latest: JsonStorage;
let now: number;
const clock = () => now;
const open = (folder: string) => createJsonStorage({ localDirectory: join(dir, folder), validate: () => true, label: 'fixture' });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'pt-owner-'));
  storage = open('evidence');
  latest = open('latest');
  now = slot + minute;
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

async function fixture(generated = slot, active = 1, published = generated + 1000) {
  const stamp = new Date(generated).toISOString();
  const row = {
    generatedAt: stamp, river: { slug: 'sample' }, rating: 'Good', score: 88,
    readiness: { status: 'ready' }, confidence: { label: 'High' }, liveData: { overall: 'live' },
    scoreBreakdown: { riverQuality: 85, windAdjustment: 2, temperatureAdjustment: 1, rainAdjustment: 0, comfortAdjustment: 0 },
    gaugeBandLabel: 'In range', gauge: { current: 7.1, unit: 'ft' }, weather: null,
  };
  const summary = { generatedAt: stamp, catalog: { revision: catalog.revision, scoredRoutes: 1 },
    rivers: [row], riverCount: 1 };
  const source = open(String(generated));
  await source.writeJson('summary.json', summary);
  await source.writeJson('details/sample.json', { generatedAt: stamp, result: row });
  await latest.writeJson('summary.json', summary);
  const commit = producerCommit(summary, published, active);
  const subscribers = active ? [{
    id: 'a'.repeat(32), riverSlug: 'sample', threshold: 'good' as const, isActive: true,
    attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
    updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
    lastState: 'below_threshold' as const, lastTriggeredAt: null,
  }] : [];
  const audienceKey = new Uint8Array(32).fill(42);
  await storage.writeJson(audiencePath(generated), audienceProof(generated, subscribers, audienceKey));
  return { storage, source, catalog, latest, slot: generated, commit, clock, audienceKey,
    subscribers, stillActive: vi.fn(async () => true) };
}

it.each([
  { id: 'b'.repeat(32) }, { threshold: 'strong' as const }, { registration: 'replaced' },
  { lastState: 'at_or_above_threshold' as const }, { lastTriggeredAt: new Date(slot - minute).toISOString() },
])('rejects changed inputs with the same count before evaluation and replay (%#)', async change => {
  const event = await fixture();
  const wrong = { ...event, subscribers: [{ ...event.subscribers[0], ...change }] };
  await expect(observeAlertCommit(wrong)).rejects.toThrow('audience');
  expect(await storage.readJson(checkpointKey(slot))).toBeNull();
  expect(await storage.readJson('shadow/watermark.json')).toBeNull();
  expect(event.stillActive).not.toHaveBeenCalled();
  const first = await observeAlertCommit(event);
  await expect(observeAlertCommit(wrong)).rejects.toThrow('audience');
  expect(await storage.readJson(checkpointKey(slot))).toEqual(first);
  expect(event.stillActive).toHaveBeenCalledTimes(1);
});

it('binds catalog holds to the verified roster and rejects unrecognized routes', async () => {
  const event = await fixture();
  const subscribers = [{ ...event.subscribers[0], riverSlug: 'planning' }];
  await storage.writeJson(audiencePath(slot), audienceProof(slot, subscribers, event.audienceKey));
  await expect(observeAlertCommit({ ...event, subscribers })).rejects.toThrow('Invalid shadow roster');
  const args = { ...event, subscribers, catalog: { ...catalog, knownUnscored: new Set(['planning']) } };
  const record = await observeAlertCommit(args);
  expect(record).toMatchObject({ state: 'checked', evaluated: 1, catalogHeld: 1, eligible: 0, failed: 0, reasons: [] });
  expect(event.stillActive).not.toHaveBeenCalled();
  await storage.writeJson(checkpointKey(slot), { ...record, catalogHeld: 0 });
  await expect(observeAlertCommit(args)).rejects.toThrow('checkpoint evidence');
});

it('checks the full mixed audience and only proposes the scored crossing', async () => {
  const event = await fixture(slot, 2);
  const subscribers = [...event.subscribers, { ...event.subscribers[0], id: 'b'.repeat(32), riverSlug: 'retired' }];
  const mixed = { ...catalog, knownUnscored: new Set(['retired']) };
  await storage.writeJson(audiencePath(slot), audienceProof(slot, subscribers, event.audienceKey));
  const record = await observeAlertCommit({ ...event, subscribers, catalog: mixed });
  expect(record).toMatchObject({ evaluated: 2, catalogHeld: 1, eligible: 1, wouldSend: 1, accepted: 0, failed: 0 });
  expect(event.stillActive).toHaveBeenCalledTimes(1);
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [event.commit] });
  expect(await collectAlertCoverage(storage, mixed, start, 1, now)).toMatchObject({
    published: 1, checked: 1, timely: 1, catalogHeld: 1, wouldSend: 1, totals: { accepted: 0, failed: 0 },
  });
});

it('freezes the evaluated roster on admission, before queued work gets the storage lock', async () => {
  const event = await fixture();
  const pending = observeAlertCommit(event);
  event.subscribers[0].id = 'b'.repeat(32);
  await pending;
  expect(event.stillActive).toHaveBeenCalledWith('a'.repeat(32));
});

it('keeps an independently published generation in the denominator after its audience evidence is lost', async () => {
  const event = await fixture();
  await observeAlertCommit(event);
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [event.commit] });
  await storage.writeJson('audience/' + slot + '.json', { generated: slot, recipients: 1 });
  const audit = await collectAlertCoverage(storage, catalog, start, 1, now);
  expect(audit).toMatchObject({ published: 1, verified: 1, checked: 0, timely: 0, timelyPercent: 0, totals: null });
  expect(audit.issues.map(item => item.reason)).toContain('audience_unverified');
  await expect(observeAlertCommit(event)).rejects.toThrow('audience');
});

it('binds replay to the original checkpoint even if the independent file is replaced', async () => {
  const event = await fixture();
  const first = await observeAlertCommit(event);
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [event.commit] });
  const replacement = [{ ...event.subscribers[0], id: 'b'.repeat(32) }];
  await storage.writeJson(audiencePath(slot), audienceProof(slot, replacement, event.audienceKey));
  await expect(observeAlertCommit({ ...event, subscribers: replacement })).rejects.toThrow('Conflicting shadow audience');
  expect(await storage.readJson(checkpointKey(slot))).toEqual(first);
  const report = await collectAlertCoverage(storage, catalog, start, 1, now);
  expect(report).toMatchObject({ verified: 1, checked: 0, timely: 0, wouldSend: null, totals: null });
  expect(JSON.stringify(report)).not.toContain('audienceMac');
  expect(event.stillActive).toHaveBeenCalledTimes(1);
});

it('preserves independent history when the roster is unavailable, then accepts a corrected capture', async () => {
  const event = await fixture();
  const proof = await storage.readJson(audiencePath(slot));
  await storage.deleteJson(audiencePath(slot));
  await expect(observeAlertCommit(event)).rejects.toThrow('audience');
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [event.commit] });
  expect(await recordPublicationHour(storage, catalog, bucket, clock)).toMatchObject({ generated: slot });
  await storage.writeJson(audiencePath(slot), proof);
  await expect(observeAlertCommit(event)).resolves.toMatchObject({ evaluated: 1 });
});

it('evaluates immediately, before the slot closes, with only one decision for overlapping consumers', async () => {
  const event = await fixture();
  const records = await Promise.all([observeAlertCommit(event), observeAlertCommit(event)]);
  expect(records[0]).toEqual(records[1]);
  expect(records[0]).toMatchObject({ wouldSend: 1, accepted: 0, receipts: 0 });
  expect(event.stillActive).toHaveBeenCalledTimes(1);
  expect(await observeAlertCommit({ ...event, storage: open('evidence') })).toEqual(records[0]);
  expect(event.stillActive).toHaveBeenCalledTimes(1);
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [event.commit] });
  expect(await collectAlertCoverage(storage, catalog, start, 1, now)).toMatchObject({
    published: 1, checked: 1, timely: 1, wouldSend: 1, totals: { accepted: 0, receipts: 0, failed: 0 },
  });
  const changed = { ...event.commit, summaryHash: 'f'.repeat(64) };
  await expect(observeAlertCommit({ ...event, commit: changed })).rejects.toThrow('Conflicting');
});

it('rechecks the latest summary after roster lookup and never assumes a newer call is safe', async () => {
  const event = await fixture();
  event.stillActive.mockImplementation(async () => {
    await latest.writeJson('summary.json', { changed: true });
    return true;
  });
  expect(await observeAlertCommit(event)).toMatchObject({ suppressed: 1, accepted: 0, reasons: ['publication_changed'] });
});

it('refuses future events, wrong populations, duplicate recipients and nonlocal inputs', async () => {
  const event = await fixture();
  await expect(observeAlertCommit({ ...event, clock: () => slot })).rejects.toThrow();
  await expect(observeAlertCommit({ ...event, subscribers: [] })).rejects.toThrow();
  await expect(observeAlertCommit({ ...event, subscribers: [...event.subscribers, ...event.subscribers] })).rejects.toThrow();
  await expect(observeAlertCommit({ ...event, latest: { ...latest, kind: 'blob' } })).rejects.toThrow();
  expect(await storage.readJson(checkpointKey(slot))).toBeNull();
  expect(event.stillActive).not.toHaveBeenCalled();
});

it('recovers interrupted history separately, including an empty audience and a second publication in the hour', async () => {
  const first = await fixture(slot, 0);
  expect(await observeAlertCommit(first)).toMatchObject({ state: 'checked', evaluated: 0 });
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [first.commit] });
  const write = storage.writeJson.bind(storage);
  const broken = vi.spyOn(storage, 'writeJson').mockImplementation(async (key, value, options) => {
    if (key.includes('/hourly/')) throw new Error('interrupted history');
    return write(key, value, options);
  });
  await expect(recordPublicationHour(storage, catalog, bucket, clock)).rejects.toThrow('interrupted history');
  expect(await storage.readJson('history/' + bucket + '.json')).toBeNull();
  now = slot + 31 * minute;
  const next = await fixture(slot + 30 * minute);
  expect(await observeAlertCommit(next)).toMatchObject({ wouldSend: 1 });
  broken.mockRestore();
  const recovered = await recordPublicationHour(open('evidence'), catalog, bucket, clock);
  expect(recovered).toMatchObject({ generated: slot, routes: 1, recordedAt: now });
  const repeat = vi.spyOn(storage, 'writeJson');
  expect(await recordPublicationHour(storage, catalog, bucket, clock)).toEqual(recovered);
  expect(repeat).not.toHaveBeenCalled();
  const [name] = (await storage.listJsonNames('shadow/history-data/')).filter(path => path.includes('/hourly/'));
  expect(await storage.readJson(name)).toMatchObject({ routes: { sample: [{
    score: 88, gaugeNow: '7.10 ft', capturedAt: new Date(first.commit.published).toISOString(),
  }] } });
  now = next.slot + 30 * minute;
  await closeProducerSlot(storage, { slot: next.slot, closedAt: now, commitCount: 1, commits: [next.commit] });
  expect(await collectAlertCoverage(storage, catalog, start, 1, now)).toMatchObject({
    historyHours: 1, zeroRecipients: 1, checked: 2, timely: 2, issues: [],
  });
});

it('requires closed earlier inventory before choosing the first publication of the next UTC hour', async () => {
  const spill = await fixture(slot + 30 * minute, 0, start + 61 * minute);
  now = start + 62 * minute;
  await observeAlertCommit(spill);
  const second = await fixture(slot + 60 * minute, 0);
  now = start + 68 * minute;
  await observeAlertCommit(second);
  now = start + 97 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 0, commits: [] });
  await closeProducerSlot(storage, { slot: second.slot, closedAt: now, commitCount: 1, commits: [second.commit] });
  const save = () => recordPublicationHour(storage, catalog, bucket + 1, clock, bucket);
  await expect(save()).rejects.toThrow('Incomplete history inventory');
  expect(await storage.readJson('history/' + (bucket + 1) + '.json')).toBeNull();
  await closeProducerSlot(storage, { slot: spill.slot, closedAt: now, commitCount: 1, commits: [spill.commit] });
  const saved = await save();
  expect(saved).toMatchObject({ generated: spill.slot, recordedAt: now, routes: 1 });
  now += 60 * minute;
  expect(await save()).toEqual(saved);
});

it('does not let an operator discard earlier inventory by narrowing the window', async () => {
  const event = await fixture(slot + 60 * minute);
  now = start + 68 * minute;
  await observeAlertCommit(event);
  now = start + 97 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 0, commits: [] });
  await closeProducerSlot(storage, { slot: event.slot, closedAt: now, commitCount: 1, commits: [event.commit] });
  await expect(recordPublicationHour(storage, catalog, bucket + 1, clock, bucket + 1)).rejects.toThrow('Outside history window');
  expect(await storage.readJson('history/' + (bucket + 1) + '.json')).toBeNull();
});

it('uses publication time for the history hour but generation time for freshness', async () => {
  const event = await fixture(slot, 1, start + 61 * minute);
  now = start + 62 * minute;
  expect(await observeAlertCommit(event)).toMatchObject({ state: 'expired', evaluated: 0 });
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [event.commit] });
  await expect(recordPublicationHour(storage, catalog, bucket, clock)).rejects.toThrow('Missing history');
  expect(await recordPublicationHour(storage, catalog, bucket + 1, clock)).toMatchObject({ generated: slot });
});

it('leaves recipient state alone when a publication was already replaced', async () => {
  const event = await fixture();
  await latest.writeJson('summary.json', { generatedAt: new Date(slot + minute).toISOString() });
  expect(await observeAlertCommit(event)).toMatchObject({ state: 'superseded', evaluated: 0 });
  expect(event.stillActive).not.toHaveBeenCalled();
  expect(await storage.listJsonNames('shadow/state/')).toEqual([]);
});

it('suppresses a deactivation or expiration during the final check', async () => {
  const event = await fixture();
  event.stillActive.mockResolvedValue(false);
  expect(await observeAlertCommit(event)).toMatchObject({ suppressed: 1, accepted: 0 });
  now += 30 * minute;
  const next = await fixture(slot + 30 * minute);
  next.stillActive.mockImplementation(async () => { now += 30 * minute; return true; });
  expect(await observeAlertCommit(next)).toMatchObject({ suppressed: 1, reasons: ['eligibility_expired'] });
});

it('keeps history independent when the roster cannot be confirmed and permits a corrected replay', async () => {
  const first = await fixture();
  await expect(observeAlertCommit({ ...first, subscribers: [] })).rejects.toThrow('Unconfirmed');
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [first.commit] });
  expect(await recordPublicationHour(storage, catalog, bucket, clock)).toMatchObject({ generated: slot });
  expect(await collectAlertCoverage(storage, catalog, start, 1, now)).toMatchObject({
    checked: 0, captured: 0, totals: null, historyHours: 1,
  });
  expect(await observeAlertCommit(first)).toMatchObject({ wouldSend: 1 });
});

it('never substitutes a later archive for a lost first publication', async () => {
  const first = await fixture();
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [first.commit] });
  now = slot + 31 * minute;
  const next = await fixture(slot + 30 * minute);
  await observeAlertCommit(next);
  now = next.slot + 30 * minute;
  await closeProducerSlot(storage, { slot: next.slot, closedAt: now, commitCount: 1, commits: [next.commit] });
  await expect(recordPublicationHour(storage, catalog, bucket, clock)).rejects.toThrow('Missing history archive');
  await storage.writeJson('history/' + bucket + '.json', { generated: next.slot, recordedAt: now });
  expect(await collectAlertCoverage(storage, catalog, start, 1, now)).toMatchObject({ historyHours: 0 });
});

it('keeps both UTC samples when the Chicago clock repeats an hour', async () => {
  const fall = Date.parse('2026-11-01T06:00:00Z');
  for (const offset of [0, 60]) {
    const generated = fall + (offset + 7) * minute;
    now = generated + minute;
    const event = await fixture(generated, 0);
    await observeAlertCommit(event);
    now = generated + 30 * minute;
    await closeProducerSlot(storage, { slot: generated, closedAt: now, commitCount: 1, commits: [event.commit] });
    await recordPublicationHour(storage, catalog, Math.floor(generated / 3_600_000), clock);
  }
  const [name] = (await storage.listJsonNames('shadow/history-data/')).filter(path => path.includes('/hourly/'));
  expect(await storage.readJson(name)).toMatchObject({ routes: { sample: [
    { localHour: '01:00', capturedAt: '2026-11-01T06:07:01.000Z' },
    { localHour: '01:00', capturedAt: '2026-11-01T07:07:01.000Z' },
  ] } });
});

it.each(['missing', 'altered', 'duplicated', 'unbound'])('does not credit %s history after confirmation', async fault => {
  const first = await fixture();
  await observeAlertCommit(first);
  now = slot + 30 * minute;
  await closeProducerSlot(storage, { slot, closedAt: now, commitCount: 1, commits: [first.commit] });
  const confirmation = await recordPublicationHour(storage, catalog, bucket, clock);
  const [name] = (await storage.listJsonNames('shadow/history-data/')).filter(path => path.includes('/hourly/'));
  const saved = await storage.readJson<{ routes: { sample: { score: number }[] } }>(name);
  const damaged = structuredClone(saved!);
  if (fault === 'missing') await storage.deleteJson(name);
  else if (fault === 'unbound') await storage.writeJson('history/' + bucket + '.json', { ...confirmation, routes: 0 });
  else {
    if (fault === 'altered') damaged.routes.sample[0].score++;
    else damaged.routes.sample.push(damaged.routes.sample[0]);
    await storage.writeJson(name, damaged);
  }
  const write = vi.spyOn(storage, 'writeJson');
  const report = await collectAlertCoverage(storage, catalog, start, 1, now);
  expect(report).toMatchObject({ historyHours: 0, checked: 1, timely: 1, issues: [{ slot: start, reason: 'history_unverified' }] });
  await expect(recordPublicationHour(storage, catalog, bucket, clock)).rejects.toThrow();
  expect(write).not.toHaveBeenCalled();
  await storage.writeJson(name, saved);
  await storage.writeJson('history/' + bucket + '.json', confirmation);
  expect(await recordPublicationHour(storage, catalog, bucket, clock)).toEqual(confirmation);
  expect(await collectAlertCoverage(storage, catalog, start, 1, now)).toMatchObject({ historyHours: 1, issues: [] });
});
