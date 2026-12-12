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
import { producerKey, type ProducerSlot } from './alert-producer-inventory';
import { catalogRevision } from './catalog-coverage';
import { observeAlertCommit } from './alert-generation-owner';
import { reconcilePublicationSlot, sealPublicationSlot, workerPublicationJournal, type PublicationJournal } from './snapshot-publication';

vi.mock('./rivers', async importOriginal => {
  const real = await importOriginal<typeof import('./rivers')>();
  const rivers = real.listScoredRivers().slice(0, 2);
  return { ...real, listRivers: () => rivers, listScoredRivers: () => rivers };
});

const start = Date.parse('2026-12-12T14:00:00Z');
const slot = start + 7 * 60_000;
const rivers = listScoredRivers();
const catalog = { revision: catalogRevision(rivers), slugs: rivers.map(r => r.slug) };
let root: string, storage: JsonStorage, now: number;
const clock = () => now;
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
  const observe = vi.fn(async ({ commit, latest, source }: Parameters<NonNullable<PublicationJournal['observe']>>[0]) => {
    expect((await read())?.commits).toEqual([commit]);
    now += 1000;
    const result = await observeAlertCommit({
      slot, storage, commit, source, latest, catalog, clock,
      subscribers: [{ id: '1'.repeat(32), riverSlug: rivers[0].slug, isActive: true,
        threshold: 'good', lastTriggeredAt: null, lastState: 'below_threshold' }],
      stillActive: async () => true,
    });
    expect(result).toMatchObject({ state: 'checked', evaluated: 1, accepted: 0 });
  });
  await capture({ storage, slot, activeRecipients: 1, clock, observe }, layout);
  expect(observe).toHaveBeenCalledOnce();
  expect((await audit()).published).toBeNull();
  await sealPublicationSlot(storage, slot, [generated], now);
  expect(await audit()).toMatchObject({ published: 1, timely: 1, checked: 1, timelyPercent: 100 });
});

it('retains a committed generation when observation fails and prohibits closure over a missing generation', async () => {
  const generated = now;
  await expect(capture({ storage, slot, activeRecipients: null, clock, observe: async () => {
    throw Error('private-canary');
  } })).rejects.toThrow(/^Summary committed but publication evidence is incomplete$/);
  await expect(sealPublicationSlot(storage, slot, [], now)).rejects.toThrow();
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

it('records only bounded publication metadata in the private container before and after public writes', async () => {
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
      if (key.startsWith('/private/')) {
        expect(key).toBe('/private/' + producerKey(slot));
        const headers = new Headers(init.headers);
        if (ledger) expect(headers.get('if-match')).toBe('one');
        else expect(headers.get('if-none-match')).toBe('*');
        ledger = String(init.body);
        expect(ledger).not.toMatch(/canary|storage\.invalid|riverSlug|subscriber|gauge|@/);
      }
      return new Response(null, { status: 201 });
    }
    expect(key).toBe('/private/' + producerKey(slot));
    if (!ledger) return new Response(null, { status: 404, headers: { 'x-ms-error-code': 'BlobNotFound' } });
    return new Response(ledger, { headers: { etag: 'one' } });
  });
  vi.stubGlobal('fetch', transport);
  try {
    const publication = workerPublicationJournal([flag], settings)!;
    await capture(publication);
    expect(paths).toEqual([
      '/private/' + producerKey(slot), expect.stringMatching(/^\/public\/test-prefix\/details\//),
      expect.stringMatching(/^\/public\/test-prefix\/details\//), '/public/test-prefix/weekend-summary.json',
      '/public/test-prefix/summary.json', '/private/' + producerKey(slot),
    ]);
    expect(JSON.parse(ledger!)).toMatchObject({ slot, pending: [], commits: [{ activeRecipients: null, generated: now }] });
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
  interceptSummary(() => { now += 9 * 60_000; });
  await capture({ storage, slot, activeRecipients: 0, clock, observe: async ({ commit, source, latest }) => {
    now += 2 * 60_000;
    await observeAlertCommit({ storage, slot, source, latest, catalog, clock, commit, subscribers: [], stillActive: async () => true });
  } });
  await sealPublicationSlot(storage, slot, [generated], now);
  expect(await audit()).toMatchObject({ published: 1, checked: 1, timely: 0, rows: [{ evaluationMs: 660_000 }] });
});

it('rejects malformed inventory and overlapping claims, even with equal counts', async () => {
  const observed = { storage, slot, activeRecipients: 0, clock };
  const result = await Promise.allSettled([capture(observed), capture(observed)]);
  expect(result.filter(row => row.status === 'fulfilled')).toHaveLength(1);
  await expect(sealPublicationSlot(storage, slot, [now - 1], now)).rejects.toThrow();
  const receipt = await sealPublicationSlot(storage, slot, [now], now);
  await storage.writeJson(producerKey(slot), { ...receipt, pending: [{ generated: now + 1 }] });
  expect((await audit()).published).toBeNull();
  await expect(sealPublicationSlot(storage, slot, [now], now)).rejects.toThrow();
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
