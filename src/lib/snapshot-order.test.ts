import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { captureRiverSnapshots, openAlertCommit, openAreaAlertBoards } from './river-snapshots';
import { DETAIL_BATCH_FORMAT } from './snapshot-detail-batches';
import { publishDetails } from './snapshot-order';
import { scoreRiverCondition } from './scoring';
import { listScoredRivers } from './rivers';

vi.mock('./rivers', async original => {
  const real = await original<typeof import('./rivers')>();
  const routes = real.listScoredRivers().slice(0, 3);
  return { ...real, listRivers: () => routes, listScoredRivers: () => routes };
});

const results = listScoredRivers().map(river => scoreRiverCondition({ river, gauge: null, weather: null }));
const stamp = (minute: number) => new Date(Date.UTC(2026, 11, 12, 14, minute)).toISOString();
type Layout = 'legacy' | typeof DETAIL_BATCH_FORMAT;
const capture = (minute: number, detailLayout: Layout = 'legacy', writeConcurrency = 1) =>
  captureRiverSnapshots({ results, generatedAt: stamp(minute), detailLayout, writeConcurrency });

type Version = { etag: string; body: string; metadata: string | null };
const files = new Map<string, Version>();
let beforeWrite: (path: string, body: string) => Promise<void>;
let puts: number, reads: number, conflicts: number;
beforeEach(() => {
  files.clear();
  puts = reads = conflicts = 0;
  beforeWrite = async () => {};
  vi.stubEnv('RIVER_SNAPSHOT_CONTAINER_SAS_URL', 'https://storage.invalid/fixture?sig=test');
  vi.stubEnv('RIVER_SNAPSHOT_BLOB_PREFIX', 'test');
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: RequestInit) => {
    const { hostname, pathname } = new URL(input);
    expect(hostname).toBe('storage.invalid');
    const headers = new Headers(init.headers);
    const body = String(init.body);
    if (init.method === 'PUT') await beforeWrite(pathname, body);
    const prior = files.get(pathname);
    if (init.method === 'PUT') {
      if ((headers.has('if-match') && headers.get('if-match') !== prior?.etag) ||
          (headers.get('if-none-match') === '*' && prior)) {
        conflicts++;
        return new Response(null, { status: 412 });
      }
      files.set(pathname, { etag: '"' + ++puts + '"', body, metadata: headers.get('x-ms-meta-generatedat') });
      return new Response(null, { status: 201 });
    }
    if (!prior) return new Response(null, { status: 404, headers: { 'x-ms-error-code': 'BlobNotFound' } });
    const version = new Headers();
    if (prior.etag) version.set('etag', prior.etag);
    if (prior.metadata !== null) version.set('x-ms-meta-generatedat', prior.metadata);
    if (init.method === 'HEAD') return new Response(null, { headers: version });
    reads++;
    return new Response(prior.body, { headers: version });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it.each([
  ['legacy', '/details/'], [DETAIL_BATCH_FORMAT, '/detail-buckets-v1/'],
  ['legacy', '/weekend-summary.json'], [DETAIL_BATCH_FORMAT, '/summary.json'],
] as const)('protects %s %s when the previous worker resumes after the newer commit', async (layout, part) => {
  await capture(1, layout);
  let overlapped = false;
  beforeWrite = async (key, body) => {
    if (!overlapped && key.includes(part) && JSON.parse(body).generatedAt === stamp(2)) {
      overlapped = true;
      await capture(3, layout);
    }
  };
  await expect(capture(2, layout)).rejects.toThrow(/generation/i);
  expect(overlapped).toBe(true);
  expect(conflicts).toBe(1);
  for (const entry of files.values()) expect(JSON.parse(entry.body).generatedAt).toBe(stamp(3));
  expect((await openAlertCommit()).publication.generatedAt).toBe(stamp(3));
  const boards = await openAreaAlertBoards(true);
  expect(boards.generatedAt).toBe(stamp(3));
  expect(await boards.current(true)).toBe(true);
});

it('rejects older and reused generations before changing layout or writing any public key', async () => {
  await capture(4);
  const initial = puts;
  for (const time of [3, 4]) await expect(capture(time, DETAIL_BATCH_FORMAT)).rejects.toThrow(/generation/i);
  expect(puts).toBe(initial);
  await capture(5, DETAIL_BATCH_FORMAT);
  await capture(6);
  expect((await openAlertCommit()).publication.generatedAt).toBe(stamp(6));
});

it('retries a winning newer worker if an earlier write overtakes its create-only request', async () => {
  let blocked = false;
  beforeWrite = async path => {
    if (!blocked && path.includes('/details/')) {
      blocked = true;
      await capture(2);
    }
  };
  await capture(3);
  expect(conflicts).toBeGreaterThan(0);
  for (const entry of files.values()) expect(JSON.parse(entry.body).generatedAt).toBe(stamp(3));
});

it('migrates old blobs with one body read each and uses only version headers thereafter', async () => {
  await capture(1);
  for (const row of files.values()) row.metadata = null;
  await capture(2);
  expect(reads).toBe(files.size);
  await capture(3);
  expect(reads).toBe(files.size);
  const summary = files.get('/fixture/test/summary.json')!;
  summary.etag = '';
  await expect(capture(4)).rejects.toThrow(/version/i);
  expect(JSON.parse(summary.body).generatedAt).toBe(stamp(3));
});

it('drains already started detail writes and stops assigning new ones after a failure', async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const seen: string[] = [];
  let ended = false;
  const publish = publishDetails(['slow', 'failed', 'never'].map(name => ({
    name, payload: { generatedAt: stamp(1) },
  })), 2, async name => {
    seen.push(name);
    if (name === 'slow') await gate;
    if (name === 'failed') throw new Error('failed detail');
  }).finally(() => { ended = true; });
  const failure = expect(publish).rejects.toThrow('failed detail');
  await new Promise(resolve => setImmediate(resolve));
  expect(ended).toBe(false);
  release();
  await failure;
  expect(seen).toEqual(['slow', 'failed']);
});

it('bounds conflicts without a blind write or a summary change', async () => {
  await capture(1);
  beforeWrite = async key => { files.get(key)!.etag += 'x'; };
  await expect(capture(2)).rejects.toThrow(/changed/);
  expect(conflicts).toBe(4);
  for (const row of files.values()) expect(JSON.parse(row.body).generatedAt).toBe(stamp(1));
});

it('stops when a competing write has the same generation and recovers on the next one', async () => {
  let blocked = false;
  beforeWrite = async key => {
    if (!blocked && key.includes('/details/')) {
      blocked = true;
      await capture(2);
    }
  };
  await expect(capture(2)).rejects.toThrow(/generation/);
  expect(conflicts).toBe(1);
  await capture(3);
  expect((await openAlertCommit()).publication.generatedAt).toBe(stamp(3));
});

it('rejects invalid timestamps in a candidate or an existing generation', async () => {
  await expect(captureRiverSnapshots({ generatedAt: 'invalid', results })).rejects.toThrow();
  expect(puts).toBe(0);
  await capture(1);
  const count = puts;
  files.get('/fixture/test/summary.json')!.metadata = 'invalid';
  await expect(capture(2)).rejects.toThrow(/generation/);
  expect(puts).toBe(count);
});

it('reports one acknowledged summary write and never credits a failed summary', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await capture(1);
    beforeWrite = async name => {
      if (name.endsWith('/summary.json')) throw new Error('Write not acknowledged');
    };
    await expect(capture(2)).rejects.toThrow();
    const rows = log.mock.calls.filter(([tag]) => tag === '[snapshot-write]');
    expect(rows).toHaveLength(1);
    const row = JSON.parse(rows[0]![1]);
    expect(row.generationMs).toBe(Date.parse(stamp(1)));
    expect(row.acknowledgedMs).toBeGreaterThanOrEqual(row.startedMs);
  } finally { log.mockRestore(); }
});
