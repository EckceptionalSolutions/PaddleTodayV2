import type { ServerResponse } from 'node:http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ApiRequest } from './http';
import { handleRiverSnapshotRefresh } from './routes/snapshots';
import { scoreRoutesForSnapshot } from '../lib/river-snapshots';
import { scoreRiverCondition } from '../lib/scoring';
import { listScoredRivers } from '../lib/rivers';
import { UsgsQuotaDeferred } from '../lib/usgs-quota';
import { reconcilePublicationSlot } from '../lib/snapshot-publication';
import { closeProducerSlot, producerKey } from '../lib/alert-producer-inventory';
import { collectAlertCoverage } from '../lib/alert-coverage';
import { createJsonStorage } from '../lib/blob-storage';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('./http', async orig => ({
  ...await orig<typeof import('./http')>(),
  sendJson: (_response: unknown, status: number, data: unknown) => ({ status, data }),
}));
vi.mock('../lib/rivers', async orig => {
  const real = await orig<typeof import('../lib/rivers')>();
  const sample = real.listScoredRivers().slice(0, 1);
  return { ...real, listScoredRivers: () => sample, listRivers: () => sample };
});
vi.mock('../lib/river-snapshots', async orig => ({
  ...await orig<typeof import('../lib/river-snapshots')>(), scoreRoutesForSnapshot: vi.fn(),
}));

const start = Date.parse('2026-12-10T00:00:00Z');
const minute = 60_000;
const slot = start + 7 * minute;
const evidence = '/private/' + producerKey(slot);
const score = vi.mocked(scoreRoutesForSnapshot);
const writes = new Map<string, string>();
const results = () => listScoredRivers().map(river => scoreRiverCondition({ river, gauge: null, weather: null }));
function refresh(background = false, token = 'test-token') {
  const url = '/api/snapshots/refresh?publication-slot-ms=0&archive=1' + (background ? '&async=1' : '');
  return handleRiverSnapshotRefresh({ url, headers: { 'x-history-token': token } } as unknown as ApiRequest,
    {} as ServerResponse, 'test-id', true);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(slot + 1);
  score.mockReset().mockImplementation(async () => results());
  writes.clear();
  vi.stubEnv('SNAPSHOT_REFRESH_TOKEN', 'test-token');
  vi.stubEnv('RIVER_SNAPSHOT_MANUAL_JOURNAL', 'metadata');
  vi.stubEnv('RIVER_SNAPSHOT_CONTAINER_SAS_URL', 'https://storage.invalid/public?sig=test');
  vi.stubEnv('RIVER_SNAPSHOT_JOURNAL_CONTAINER_SAS_URL', 'https://storage.invalid/private?sig=private-canary');
  vi.stubEnv('RIVER_SNAPSHOT_BLOB_PREFIX', 'fixture');
  vi.stubEnv('RIVER_SNAPSHOT_DETAIL_LAYOUT', 'legacy');
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    expect(url.hostname).toBe('storage.invalid');
    if (init.method === 'PUT') {
      writes.set(url.pathname, String(init.body));
      return new Response(null, { status: 201 });
    }
    const value = writes.get(url.pathname);
    return value ? new Response(value, { headers: { etag: 'first' } })
      : new Response(null, { status: 404, headers: { 'x-ms-error-code': 'BlobNotFound' } });
  }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('checks authorization and journal configuration before scoring or accepting background work', async () => {
  vi.stubEnv('RIVER_SNAPSHOT_JOURNAL_CONTAINER_SAS_URL', '');
  expect(await refresh(true, 'wrong')).toMatchObject({ status: 401 });
  expect(await refresh(true)).toMatchObject({ status: 503 });
  vi.stubEnv('RIVER_SNAPSHOT_MANUAL_JOURNAL', 'typo');
  expect(await refresh()).toMatchObject({ status: 503 });
  expect(score).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it('defaults to unchanged publication without allowing query parameters to enable storage', async () => {
  vi.stubEnv('RIVER_SNAPSHOT_MANUAL_JOURNAL', undefined);
  expect(await refresh()).toMatchObject({ status: 200 });
  expect([...writes.keys()].every(key => key.startsWith('/public/'))).toBe(true);
  expect(writes.has('/public/fixture/summary.json')).toBe(true);
});

it.each([false, true])('shares the initial request across callers, background first = %s', async background => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  let finish!: () => void;
  score.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(results()); }));
  const first = refresh(background);
  const denied = await refresh(true, 'wrong');
  const next = await refresh(true);
  const waiter = refresh();
  finish();
  const completed = await Promise.all([first, waiter]);
  expect(denied).toMatchObject({ status: 401 });
  expect(next).toMatchObject({ status: 202, data: { status: 'running' } });
  expect(completed[0]).toMatchObject({ status: background ? 202 : 200 });
  expect(completed[1]).toMatchObject({ status: 200 });
  expect(score).toHaveBeenCalledTimes(1);
  expect(JSON.parse(writes.get(evidence)!)).toMatchObject({ pending: [], commits: [{ manualStartedAt: slot + 1 }] });
  expect(JSON.stringify([completed, log.mock.calls])).not.toMatch(/test-token|private-canary|manualStartedAt/);
});

it('keeps the accepted slot across slow scoring and preserves the next independent refresh', async () => {
  const admitted = slot + 30 * minute - 1;
  vi.setSystemTime(admitted);
  score.mockImplementationOnce(async () => { vi.setSystemTime(admitted + 100); return results(); });
  expect(await refresh()).toMatchObject({ status: 200 });
  const ledger = JSON.parse(writes.get(evidence)!);
  const [commit] = ledger.commits;
  expect(commit).toMatchObject({ manualStartedAt: admitted, generated: admitted + 100, activeRecipients: null });
  expect(commit.detailManifest).toBeUndefined();
  expect(writes.get(evidence)).not.toMatch(/test-token|private-canary|fixture|test-id/);
  const closedAt = admitted + 1000;
  const { generated, summaryHash } = commit;
  const attempt = { generated, summaryHash, activeRecipients: 0 };
  const closure = { slot, closedAt, attempts: [attempt] };
  expect(() => reconcilePublicationSlot(ledger, closure, closedAt)).toThrow();
  const confirmed = reconcilePublicationSlot(ledger,
    { ...closure, attempts: [{ ...attempt, manualStartedAt: admitted }] }, closedAt);
  const dir = await mkdtemp(join(tmpdir(), 'manual-journal-'));
  try {
    const storage = createJsonStorage({ localDirectory: dir, label: 'test', validate: () => true });
    await closeProducerSlot(storage, confirmed);
    const report = await collectAlertCoverage(storage, { slugs: [], revision: 'test' }, start, 1, closedAt);
    expect(report.rows[0]).toMatchObject({ slot, generated, manualStartedAt: admitted, producerMs: 100 });
    expect(report.issues).toContainEqual({ slot, reason: 'producer_stalled' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  vi.stubEnv('RIVER_SNAPSHOT_MANUAL_JOURNAL', 'archive');
  vi.setSystemTime(closedAt);
  expect(await refresh()).toMatchObject({ status: 200 });
  const second = JSON.parse(writes.get('/private/' + producerKey(slot + 30 * minute))!);
  expect(second.commits[0].detailManifest).toMatch(/^[a-f0-9]{64}$/);
  expect(writes.has('/private/raw/' + closedAt + '.json')).toBe(true);
});

it('clears failed work and keeps errors private while allowing an independent retry', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  score.mockRejectedValueOnce(new Error('private-canary'));
  expect(await refresh(true)).toMatchObject({ status: 202 });
  await vi.waitFor(() => expect(log).toHaveBeenCalled());
  expect(log.mock.calls.flat().map(String).join(' ')).not.toContain('private-canary');
  score.mockRejectedValueOnce(new Error('private-canary'));
  const failed = await refresh();
  expect(failed).toMatchObject({ status: 500, data: { error: 'snapshot_failed' } });
  expect(JSON.stringify(failed)).not.toContain('private-canary');
  score.mockRejectedValueOnce(new UsgsQuotaDeferred());
  expect(await refresh()).toMatchObject({ status: 503, data: { status: 'deferred' } });
  expect(await refresh()).toMatchObject({ status: 200 });
  expect(score).toHaveBeenCalledTimes(4);
});
