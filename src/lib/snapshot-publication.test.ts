import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as blobs from './blob-storage';
import { createJsonStorage, type JsonStorage } from './blob-storage';
import { captureRiverSnapshots } from './river-snapshots';
import { listScoredRivers } from './rivers';
import { scoreRiverCondition } from './scoring';
import { DETAIL_BATCH_FORMAT } from './snapshot-detail-batches';
import { collectAlertCoverage } from './alert-coverage';
import { closeProducerSlot, producerKey, type ProducerSlot } from './alert-producer-inventory';
import { alertCatalog } from './alert-publication';
import { audiencePath, audienceProof, type ShadowSubscriber } from './alert-audience';
import { observeAlertCommit, observeOpenPublication } from './alert-generation-owner';
import { reconcilePublicationSlot, sealPublicationSlot, workerPublicationJournal, type PublicationJournal } from './snapshot-publication';

vi.mock('./rivers', async importOriginal => {
  const real = await importOriginal<typeof import('./rivers')>();
  const rivers = real.listScoredRivers().slice(0, 2);
  return { ...real, listRivers: () => rivers, listScoredRivers: () => rivers };
});

const start = Date.parse('2026-12-12T14:00:00Z');
const slot = start + 7 * 60_000;
const closesAt = slot + 1_800_000;
const rivers = listScoredRivers();
const catalog = alertCatalog(rivers);
let root: string, storage: JsonStorage, now: number;
const clock = () => now;
const audienceKey = new Uint8Array(32).fill(42);
const recordAudience = (generated: number, subscribers: ShadowSubscriber[] = []) =>
  storage.writeJson(audiencePath(generated), audienceProof(generated, subscribers, audienceKey));
const capture = (publication: PublicationJournal, detailLayout: 'legacy' | typeof DETAIL_BATCH_FORMAT = 'legacy') =>
  captureRiverSnapshots({
    results: rivers.map(river => scoreRiverCondition({ river, gauge: null, weather: null })),
    generatedAt: new Date(now).toISOString(), detailLayout, publication,
  });
const audit = () => collectAlertCoverage(storage, catalog, start, 1, now);
const read = () => storage.readJson<ProducerSlot>(producerKey(slot));

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'snapshot-journal-'));
  now = slot + 100;
  vi.stubEnv('RIVER_SNAPSHOT_CONTAINER_SAS_URL', '');
  vi.stubEnv('RIVER_SNAPSHOT_DIR', join(root, 'snapshots'));
  vi.stubEnv('RIVER_SNAPSHOT_BLOB_PREFIX', 'test-prefix');
  storage = createJsonStorage({ localDirectory: join(root, 'evidence'), label: 'test', validate: () => true });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

it.each(['legacy', DETAIL_BATCH_FORMAT] as const)('observes the actual %s publication without waiting for a poll', async layout => {
  const generated = now;
  const subscribers: ShadowSubscriber[] = [{ id: '1'.repeat(32), riverSlug: rivers[0].slug, isActive: true,
    attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
    updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
    threshold: 'good', lastTriggeredAt: null, lastState: 'below_threshold' }];
  await recordAudience(generated, subscribers);
  const observe = vi.fn(async ({ commit, latest, source }: Parameters<NonNullable<PublicationJournal['observe']>>[0]) => {
    expect((await read())?.commits).toEqual([commit]);
    now += 1000;
    const result = await observeAlertCommit({
      slot, storage, commit, source, latest, catalog, clock,
      subscribers, audienceKey,
      stillActive: async () => true,
    });
    expect(result).toMatchObject({ state: 'checked', evaluated: 1, accepted: 0 });
  });
  await capture({ storage, slot, activeRecipients: 1, clock, observe }, layout);
  expect(observe).toHaveBeenCalledOnce();
  expect((await audit()).published).toBeNull();
  now = closesAt;
  await sealPublicationSlot(storage, slot, [generated], now);
  expect(await audit()).toMatchObject({ published: 1, timely: 1, checked: 1, timelyPercent: 100 });
});

it('refuses a previously valid claim after a same-slug gauge reassignment', async () => {
  const { request, journal } = openEvidence();
  await recordAudience(now, request.subscribers);
  await capture(journal);
  expect(await observeOpenPublication(request)).toMatchObject({ state: 'checked', evaluated: 1 });
  const changed = alertCatalog(rivers.map((river, index) => index ? river : {
    ...river, gaugeSource: { ...river.gaugeSource, siteId: 'reassigned' },
  }));
  expect(changed.revision).toBe(catalog.revision);
  await expect(observeOpenPublication({ ...request, catalog: changed })).rejects.toThrow('Invalid alert detail');
  expect(await observeOpenPublication(request)).toMatchObject({ state: 'checked', evaluated: 1 });
});

it('keeps a missed manual evaluation in a mixed slot denominator without masking the scheduled run', async () => {
  const scheduled = now;
  await recordAudience(scheduled);
  const shared = { storage, slot, clock, activeRecipients: 0, archive: true };
  await capture({ ...shared, observe: async event => {
    await observeAlertCommit({ ...event, storage, slot, catalog, clock, subscribers: [], audienceKey, stillActive: async () => true });
  } });
  // A matching early scheduler export must not seal out a later API admission.
  const partial = { slot, pending: [], commits: (await read())!.commits };
  expect(() => reconcilePublicationSlot(partial, {
    slot, closedAt: closesAt - 1, attempts: partial.commits,
  }, closesAt)).toThrow('Invalid publication closure');
  await expect(sealPublicationSlot(storage, slot, [scheduled], now)).rejects.toThrow('Invalid publication inventory');
  now += 22 * 60_000;
  const manual = now;
  await capture({ ...shared, manualStartedAt: manual - 1500 }, DETAIL_BATCH_FORMAT);
  const commits = (await read())!.commits;
  expect(commits).toHaveLength(2);
  expect(commits[0].manualStartedAt).toBeUndefined();
  expect(commits[1].manualStartedAt).toBe(manual - 1500);
  await expect(sealPublicationSlot(storage, slot, [scheduled, manual], now)).rejects.toThrow();
  now = closesAt;
  await sealPublicationSlot(storage, slot, [scheduled, manual], now);
  const report = await audit();
  expect(report).toMatchObject({ published: 2, verified: 1, checked: 1, timely: 1, timelyPercent: 50 });
  expect(report.rows[1]).toMatchObject({ generated: manual, producerMs: 1500, evaluationMs: null });
  expect(report.issues).toContainEqual({ slot, generated: manual, reason: 'capture_missing' });
  expect(report.issues.some(row => row.reason === 'producer_stalled')).toBe(false);
});

it.each([-1, 1_800_000, 101, NaN])('rejects invalid manual admission time offset %s before reserving', async offset => {
  await expect(capture({ storage, slot, activeRecipients: 0, clock, manualStartedAt: slot + offset })).rejects.toThrow();
  expect(await read()).toBeNull();
});

it('retains a committed generation when observation fails and prohibits closure over a missing generation', async () => {
  const generated = now;
  await expect(capture({ storage, slot, activeRecipients: null, clock, observe: async () => {
    throw Error('private-canary');
  } })).rejects.toThrow(/^Summary committed but publication evidence is incomplete$/);
  await expect(sealPublicationSlot(storage, slot, [], now)).rejects.toThrow();
  now = closesAt;
  await sealPublicationSlot(storage, slot, [generated], now);
  expect(await audit()).toMatchObject({ published: 1, timely: 0, captured: 0, zeroRecipients: 0 });
  expect((await read())?.commits[0].activeRecipients).toBeNull();
  await expect(capture({ storage, slot, activeRecipients: 0, clock })).rejects.toThrow();
});

it('never certifies zero after a lost journal acknowledgment or a subsequent retry', async () => {
  const generated = now;
  const write = storage.writeJson.bind(storage);
  let count = 0;
  const spy = vi.spyOn(storage, 'writeJson').mockImplementation(async (...args) => {
    if (++count === 2) throw Error('lost acknowledgment');
    return write(...args);
  });
  await expect(capture({ storage, slot, activeRecipients: 0, clock })).rejects.toThrow(/Summary committed/);
  spy.mockRestore();
  now += 3000;
  await capture({ storage, slot, activeRecipients: 0, clock });
  await expect(sealPublicationSlot(storage, slot, [now], now)).rejects.toThrow();
  await expect(sealPublicationSlot(storage, slot, [generated, now], now)).rejects.toThrow();
  expect(await audit()).toMatchObject({ published: null, timelyPercent: null });
});

it('requires every original slot attempt, even after the next half-hour begins', async () => {
  const first = now;
  await capture({ storage, slot, activeRecipients: 0, clock });
  now += 31 * 60_000;
  await capture({ storage, slot, activeRecipients: 0, clock });
  await expect(sealPublicationSlot(storage, slot, [now], now)).rejects.toThrow();
  await sealPublicationSlot(storage, slot, [first, now], now);
  expect((await read())?.commits.map(row => row.generated)).toEqual([first, now]);
  now += 500;
  await expect(capture({ storage, slot, activeRecipients: 0, clock })).rejects.toThrow();
});

const settings = {
  RIVER_SNAPSHOT_CONTAINER_SAS_URL: 'https://storage.invalid/public?sig=not-a-key',
  RIVER_SNAPSHOT_JOURNAL_CONTAINER_SAS_URL: 'https://storage.invalid/private?sig=private-canary',
};
const flag = '--publication-slot-ms=' + slot;

it('leaves the scheduled writer unchanged by default and requires a distinct private destination', () => {
  vi.spyOn(Date, 'now').mockReturnValue(now);
  expect(workerPublicationJournal([], settings)).toBeUndefined();
  expect(workerPublicationJournal([], {})).toBeUndefined();
  for (const invalid of ['', 'invalid', 'http://storage.invalid/private?sig=unsafe', 'https://storage.invalid/public?sig=other']) {
    expect(() => workerPublicationJournal([flag], { ...settings, RIVER_SNAPSHOT_JOURNAL_CONTAINER_SAS_URL: invalid }))
      .toThrow(/^A scheduled UTC slot/);
  }
  for (const args of [[flag, flag], ['--publication-slot-ms'], [flag + '0'], ['--publication-slot-ms=' + (slot + 1)]]) {
    expect(() => workerPublicationJournal(args, settings)).toThrow();
  }
});

it.each([false, true])('isolates private writes and explicit create-only archives (archive=%s)', async archive => {
  vi.spyOn(Date, 'now').mockImplementation(clock);
  vi.stubEnv('RIVER_SNAPSHOT_CONTAINER_SAS_URL', settings.RIVER_SNAPSHOT_CONTAINER_SAS_URL);
  let ledger: string | null = null;
  const paths: string[] = [];
  const transport = vi.fn(async (input: string, init: RequestInit = {}) => {
    const endpoint = new URL(input);
    expect(endpoint.hostname).toBe('storage.invalid');
    const key = endpoint.pathname;
    if (init.method === 'PUT') {
      paths.push(key);
      if (key.startsWith('/private/raw/')) {
        expect(new Headers(init.headers).get('if-none-match')).toBe('*');
        expect(JSON.parse(String(init.body))).toMatchObject({ slot, generated: now, data: expect.any(String) });
      } else if (key.startsWith('/private/')) {
        expect(key).toBe('/private/' + producerKey(slot));
        const headers = new Headers(init.headers);
        if (ledger) expect(headers.get('if-match')).toBe('one');
        else expect(headers.get('if-none-match')).toBe('*');
        ledger = String(init.body);
        expect(ledger).not.toMatch(/canary|storage\.invalid|riverSlug|subscriber|gauge|@/);
      }
      return new Response(null, { status: 201 });
    }
    if (key.startsWith('/public/')) {
      expect(init.method).toBe('HEAD');
      return new Response(null, { status: 404, headers: { 'x-ms-error-code': 'BlobNotFound' } });
    }
    expect(key).toBe('/private/' + producerKey(slot));
    if (!ledger) return new Response(null, { status: 404, headers: { 'x-ms-error-code': 'BlobNotFound' } });
    return new Response(ledger, { headers: { etag: 'one' } });
  });
  vi.stubGlobal('fetch', transport);
  try {
    const publication = workerPublicationJournal(archive ? [flag, '--archive-publication'] : [flag], settings)!;
    await capture(publication);
    expect(paths).toEqual([
      '/private/' + producerKey(slot), ...(archive ? ['/private/raw/' + now + '.json'] : []),
      expect.stringMatching(/^\/public\/test-prefix\/details\//),
      expect.stringMatching(/^\/public\/test-prefix\/details\//), '/public/test-prefix/weekend-summary.json',
      '/public/test-prefix/summary.json', '/private/' + producerKey(slot),
    ]);
    expect(JSON.parse(ledger!)).toMatchObject({ slot, pending: [], commits: [{ activeRecipients: null, generated: now }] });
    expect(!!JSON.parse(ledger!).commits[0].detailManifest).toBe(archive);
    expect(publication.observe).toBeUndefined();
    await expect(sealPublicationSlot(publication.storage, slot, [now], now)).rejects.toThrow();
  } finally { vi.unstubAllGlobals(); }
});

it('fails before public writes if the private attempt cannot be reserved and does not log the transport error', async () => {
  vi.spyOn(storage, 'readJsonWithEtag').mockRejectedValue(Error('signed-url-canary'));
  await expect(capture({ storage, slot, activeRecipients: 0, clock })).rejects.toThrow(/^Unable to reserve publication attempt$/);
  const snapshots = createJsonStorage({ localDirectory: join(root, 'snapshots'), validate: () => true, label: 'readback' });
  expect(await snapshots.listJsonNames()).toEqual([]);
});

it('joins only the exact independently closed inventory and never forwards untrusted fields', async () => {
  await capture({ storage, slot, activeRecipients: null, clock });
  const { commits } = (await read())!;
  const ledger = { slot, pending: [], commits: commits.map(row => ({ ...row, extra: 'private-canary' })) };
  const row = { generated: now, summaryHash: commits[0].summaryHash, activeRecipients: 3 };
  now = closesAt;
  const closure = { slot, closedAt: now, attempts: [row] };
  const confirmed = reconcilePublicationSlot(ledger, closure, now);
  expect(confirmed.commits[0].activeRecipients).toBe(3);
  expect(JSON.stringify(confirmed)).not.toContain('private-canary');
  expect(() => reconcilePublicationSlot(ledger, { ...closure, closedAt: now + 1 }, now)).toThrow();
  expect(() => reconcilePublicationSlot({ ...ledger, pending: [row] }, closure, now)).toThrow();
  for (const changed of [{ generated: now + 1 }, { summaryHash: '0'.repeat(64) }, { activeRecipients: -1 }]) {
    expect(() => reconcilePublicationSlot(ledger, { ...closure, attempts: [{ ...row, ...changed }] }, now)).toThrow();
  }
  expect(reconcilePublicationSlot(ledger, { ...closure, attempts: [{ ...row, activeRecipients: null }] }, now)
    .commits[0].activeRecipients).toBeNull();
});

it.each(['legacy', DETAIL_BATCH_FORMAT] as const)('retains %s for a delayed consumer while latest moves on', async layout => {
  const generated = now;
  let delayed!: Parameters<NonNullable<PublicationJournal['observe']>>[0];
  await capture({ storage, slot, activeRecipients: 0, clock, archive: true, observe: async e => { delayed = e; } }, layout);
  now += 500;
  await capture({ storage, slot, activeRecipients: 0, clock, archive: true }, layout);
  expect(await storage.listJsonNames('raw/')).toHaveLength(2);
  const { commit, latest, source } = delayed;
  expect((await latest.readJsonWithEtag<{ generatedAt: string }>('summary.json')).value?.generatedAt).toBe(new Date(now).toISOString());
  expect((await source.readJson<{ generatedAt: string }>('summary.json'))?.generatedAt).toBe(new Date(generated).toISOString());
  const { commits } = (await read())!;
  now = closesAt;
  const confirmed = reconcilePublicationSlot({ slot, pending: [], commits },
    { slot, closedAt: now, attempts: commits }, now);
  expect(commit.detailManifest).toMatch(/^[a-f0-9]{64}$/);
  expect(confirmed.commits[0].detailManifest).toBe(commit.detailManifest);
  await recordAudience(generated);
  const checked = await observeAlertCommit({
    storage, slot, clock, catalog, source, latest, commit, subscribers: [], audienceKey, stillActive: async () => true,
  });
  expect(checked.state).toBe('superseded');
  expect(checked.accepted).toBe(0);
  await expect(observeAlertCommit({
    storage, slot, clock, catalog, source, latest, commit: { ...commits[0], detailManifest: '0'.repeat(64) },
    subscribers: [], audienceKey, stillActive: async () => true,
  })).rejects.toThrow();
});

it('rejects a changed producer digest even when the summary and prior checkpoint still match', async () => {
  const publication = { storage, slot, clock, activeRecipients: 0, archive: true };
  await recordAudience(now);
  await capture({ ...publication, observe: async event => {
    await observeAlertCommit({ ...event, storage, slot, clock, catalog, subscribers: [], audienceKey, stillActive: async () => true });
  } });
  const closed = await sealPublicationSlot(storage, slot, [now], closesAt);
  now = closesAt;
  expect(await audit()).toMatchObject({ published: 1, verified: 1, checked: 1 });
  const commit = closed!.commits[0];
  await storage.writeJson(producerKey(slot), { ...closed, commits: [{ ...commit, detailManifest: '0'.repeat(64) }] });
  expect(await audit()).toMatchObject({ published: 1, verified: 0, checked: 0, timely: 0 });
  await storage.writeJson(producerKey(slot), { ...closed, commits: [{ ...commit, detailManifest: 'broken' }] });
  expect((await audit()).published).toBeNull();
});

it('does not overwrite frozen data or change latest after an archive collision', async () => {
  const path = 'raw/' + now + '.json';
  await storage.writeJson(path, { prior: true });
  await expect(capture({ storage, slot, activeRecipients: 0, clock, archive: true }))
    .rejects.toThrow(/^Unable to preserve publication archive$/);
  expect(await storage.readJson(path)).toEqual({ prior: true });
  const snapshots = createJsonStorage({ localDirectory: join(root, 'snapshots'), label: 'test', validate: () => true });
  expect(await snapshots.listJsonNames()).toEqual([]);
  expect(await read()).toMatchObject({ pending: [{ generated: now }], commits: [] });
  expect((await audit()).published).toBeNull();
});

it('requires a separate explicit archive flag with a journal', () => {
  vi.spyOn(Date, 'now').mockReturnValue(now);
  const option = '--archive-publication';
  expect(workerPublicationJournal([flag], settings)?.archive).toBeFalsy();
  expect(workerPublicationJournal([flag, option], settings)?.archive).toBe(true);
  for (const args of [[option], [flag, option, option], [flag, option + '=false']]) {
    expect(() => workerPublicationJournal(args, settings)).toThrow();
  }
});

function interceptSummary(after: () => void) {
  const create = blobs.createJsonStorage;
  vi.spyOn(blobs, 'createJsonStorage').mockImplementation(options => {
    const target = create(options);
    const write = target.writeJson.bind(target);
    if (options.label === 'snapshot') target.writeJson = async (key, value, opts) => {
      await write(key, value, opts);
      if (key === 'test-prefix/summary.json') after();
    };
    return target;
  });
}

it('cannot certify a committed summary when the writer lost its response', async () => {
  interceptSummary(() => { throw Error('response lost'); });
  const observe = vi.fn();
  await expect(capture({ storage, slot, activeRecipients: 0, clock, observe })).rejects.toThrow('response lost');
  expect(observe).not.toHaveBeenCalled();
  const snapshots = createJsonStorage({ localDirectory: join(root, 'snapshots'), validate: () => true, label: 'readback' });
  expect(await snapshots.readJson('test-prefix/summary.json')).toBeTruthy();
  await expect(sealPublicationSlot(storage, slot, [], now)).rejects.toThrow();
  expect(await audit()).toMatchObject({ timelyPercent: null, published: null });
});

it('includes time spent waiting for a slow write acknowledgment', async () => {
  const generated = now;
  await recordAudience(generated);
  interceptSummary(() => { now += 9 * 60_000; });
  await capture({ storage, slot, activeRecipients: 0, clock, observe: async ({ commit, source, latest }) => {
    now += 2 * 60_000;
    await observeAlertCommit({ storage, slot, source, latest, catalog, clock, commit, subscribers: [], audienceKey, stillActive: async () => true });
  } });
  now = closesAt;
  await sealPublicationSlot(storage, slot, [generated], now);
  expect(await audit()).toMatchObject({ published: 1, checked: 1, timely: 0, rows: [{ evaluationMs: 660_000 }] });
});

it('rejects malformed inventory and overlapping claims, even with equal counts', async () => {
  const observed = { storage, slot, activeRecipients: 0, clock };
  const result = await Promise.allSettled([capture(observed), capture(observed)]);
  expect(result.filter(row => row.status === 'fulfilled')).toHaveLength(1);
  const generated = now;
  now = closesAt;
  await expect(sealPublicationSlot(storage, slot, [generated - 1], now)).rejects.toThrow();
  const receipt = await sealPublicationSlot(storage, slot, [generated], now);
  await storage.writeJson(producerKey(slot), { ...receipt, pending: [{ generated: now + 1 }] });
  expect((await audit()).published).toBeNull();
  await expect(sealPublicationSlot(storage, slot, [generated], now)).rejects.toThrow();
});

it('does not initialize local observation on a blob writer', async () => {
  vi.stubEnv('RIVER_SNAPSHOT_CONTAINER_SAS_URL', 'https://storage.invalid/snapshots');
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  try {
    await expect(capture({ storage, slot, activeRecipients: 0, clock, observe: async () => {} })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    expect(await read()).toBeNull();
  } finally { vi.unstubAllGlobals(); }
});

function openEvidence() {
  const folder = (name: string) => createJsonStorage({
    localDirectory: join(root, name), label: 'offline', validate: () => true,
  });
  const producer = folder('producer');
  const latest = folder('snapshots/test-prefix');
  const journal = { storage: producer, slot, clock, activeRecipients: null, archive: true };
  const ledger = () => producer.readJson<Parameters<typeof reconcilePublicationSlot>[0]>(producerKey(slot));
  const subscribers: ShadowSubscriber[] = [{ id: 'b'.repeat(32), riverSlug: rivers[0].slug, isActive: true,
    attempt: null, decisionGeneration: null, generationSentAt: null, deliveryMethod: 'push' as const,
    updatedAt: new Date(0).toISOString(), lastEvaluatedAt: null,
    threshold: 'good', lastTriggeredAt: null, lastState: 'below_threshold' }];
  const request = { storage, slot, catalog, clock, latest, producer, subscribers, audienceKey,
    generated: now, stillActive: async () => true };
  return { journal, ledger, request };
}

it('observes scheduled and manual acknowledgments immediately but credits only an independent closure', async () => {
  const { journal, ledger, request } = openEvidence();
  const transport = vi.fn();
  vi.stubGlobal('fetch', transport);
  try {
    const scheduled = now;
    await capture(journal);
    await recordAudience(scheduled, request.subscribers);
    const first = await observeOpenPublication(request);
    expect(first).toMatchObject({ state: 'checked', evaluated: 1, accepted: 0, checked: scheduled });

    now += 4 * 60_000;
    const manual = now;
    await capture({ ...journal, manualStartedAt: manual - 1000 }, DETAIL_BATCH_FORMAT);
    await recordAudience(manual, request.subscribers);
    const original = (await ledger())!;
    expect(original.commits.map(row => row.activeRecipients)).toEqual([null, null]);
    const second = { ...request, generated: manual };
    const results = await Promise.all([observeOpenPublication(second), observeOpenPublication(second)]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toMatchObject({ state: 'checked', evaluated: 1, accepted: 0, checked: manual });
    expect(await observeOpenPublication(request)).toEqual(first);
    expect(await ledger()).toEqual(original);
    expect(await read()).toBeNull();
    expect(await audit()).toMatchObject({ published: null, timelyPercent: null, checked: 0 });

    const attempts = original.commits.map(row => ({ ...row, activeRecipients: 1 }));
    const close = () => reconcilePublicationSlot(original, { slot, closedAt: now, attempts }, now);
    expect(close).toThrow();
    now = closesAt;
    await closeProducerSlot(storage, close());
    now += 1_800_000;
    await closeProducerSlot(storage, { slot: closesAt, closedAt: now, commits: [], commitCount: 0 });
    const result = await audit();
    expect(result).toMatchObject({ published: 2, checked: 2, timely: 2, timelyPercent: 100,
      totals: { evaluated: 2, accepted: 0, receipts: 0 } });
    expect(JSON.stringify(result)).not.toContain(request.subscribers[0].id);
    expect(transport).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it.each([null, 2])('withholds credit when the independently closed count is %s', async count => {
  const { journal, ledger, request } = openEvidence();
  await capture(journal);
  await recordAudience(now, request.subscribers);
  expect(await observeOpenPublication(request)).toMatchObject({ evaluated: 1 });
  const source = (await ledger())!;
  const attempts = source.commits.map(row => ({ ...row, activeRecipients: count }));
  now = closesAt;
  await closeProducerSlot(storage, reconcilePublicationSlot(source, { slot, closedAt: now, attempts }, now));
  expect(await audit()).toMatchObject({ published: 1, checked: 0, timely: 0, wouldSend: null,
    issues: [{ reason: count === null ? 'population_unknown' : 'population_mismatch' }, { reason: 'evaluation_unverified' }] });
});

it('requires a separate proof even for zero recipients and rejects a same-size substitution', async () => {
  const { journal, request } = openEvidence();
  await capture(journal);
  const empty = { ...request, subscribers: [] };
  await expect(observeOpenPublication(empty)).rejects.toThrow('audience');
  await recordAudience(now, [{ ...request.subscribers[0], registration: 'changed' }]);
  await expect(observeOpenPublication(request)).rejects.toThrow('audience');
  expect(await storage.readJson('publications.json')).toBeNull();
  expect(await storage.readJson('shadow/watermark.json')).toBeNull();
  expect(await storage.readJson('archive/' + now + '/summary.json')).toBeTruthy();
  await recordAudience(now);
  expect(await observeOpenPublication(empty)).toMatchObject({ state: 'checked', evaluated: 0, accepted: 0 });
});

it('never treats a raw archive or a pending write as a commit, and checks latest after rollover', async () => {
  const { journal, ledger, request } = openEvidence();
  await capture(journal);
  await recordAudience(now, request.subscribers);
  const original = (await ledger())!;
  const replace = (value: unknown) => request.producer.writeJson(producerKey(slot), value);
  await replace({ slot, pending: original.commits, commits: [] });
  await expect(observeOpenPublication(request)).rejects.toThrow('Unconfirmed');
  await replace({ ...original, pending: original.commits });
  await expect(observeOpenPublication(request)).rejects.toThrow('Invalid publication attempt');
  await replace({ ...original, commits: [{ ...original.commits[0], published: now + 1 }] });
  await expect(observeOpenPublication(request)).rejects.toThrow('Unconfirmed');
  await replace(original);
  await expect(observeOpenPublication({ ...request, producer: { ...request.producer, kind: 'blob' } })).rejects.toThrow('local');
  expect(await storage.readJson('publications.json')).toBeNull();
  now += 60_000;
  await capture(journal);
  expect(await observeOpenPublication(request)).toMatchObject({ state: 'superseded', evaluated: 0, accepted: 0 });
});
