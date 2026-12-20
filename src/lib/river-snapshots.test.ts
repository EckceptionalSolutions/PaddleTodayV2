import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getStoredRiverDetailSnapshot,
  getStoredRiverSummarySnapshot,
  getStoredWeekendSummarySnapshot,
  getStoredRiverGroupSnapshot,
  isStoredSnapshotFresh,
  storedSnapshotMetadata,
} from './river-snapshots';
import { getRiverBySlug } from './rivers';
import { forgetCache } from './server-cache';
import { readFile } from 'node:fs/promises';
import * as blobStorage from './blob-storage';
import { conditionZoneIdForRiver } from './condition-zones';

const NOW = new Date('2026-07-27T04:00:00.000Z');

async function mockCurrentSummary() {
  const original = JSON.parse(await readFile('tmp-summary.json', 'utf8'));
  // These tests isolate timestamp/cache behavior using a fixture explicitly
  // marked as produced by the current models. Legacy model identity is tested
  // separately; the historical on-disk fixture is never rewritten.
  for (const item of original.rivers) {
    const route = getRiverBySlug(item.river.slug);
    if (route) item.river.conditionZoneId = conditionZoneIdForRiver(route);
  }
  const createStorage = blobStorage.createJsonStorage;
  vi.spyOn(blobStorage, 'createJsonStorage').mockImplementation(options => ({
    ...createStorage(options),
    async readJson<T>(name: string) { return name.endsWith('/summary.json') ? original as T : null; },
  }));
  return original;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  forgetCache('snapshot:', { prefix: true });
});

describe('stored river snapshot freshness', () => {
  it('reuses normalized data within a generation while updating age and stale readiness', async () => {
    const original = await mockCurrentSummary();
    vi.useFakeTimers();
    forgetCache('snapshot:', { prefix: true });
    vi.setSystemTime(new Date(Date.parse(original.generatedAt) + 1000));
    const first = await getStoredRiverSummarySnapshot({ allowStale: true });
    vi.advanceTimersByTime(1000);
    const second = await getStoredRiverSummarySnapshot({ allowStale: true });
    expect(second?.rivers).toBe(first?.rivers);
    expect(second?.snapshotAgeSeconds).toBe((first?.snapshotAgeSeconds ?? 0) + 1);
    vi.setSystemTime(new Date(Date.parse(original.generatedAt) + 7200001));
    const stale = await getStoredRiverSummarySnapshot({ allowStale: true });
    expect(stale?.snapshotStatus).toBe('stale');
    expect(stale?.rivers).not.toBe(first?.rivers);
    expect(stale?.rivers.every(item => item.readiness.status !== 'ready')).toBe(true);
    expect(first?.snapshotStatus).toBe('fresh');
    forgetCache('snapshot:', { prefix: true });
  });
  it('withdraws an expired assessment without marking a new publication or both observations stale', async () => {
    const original = await mockCurrentSummary();
    const start = Date.parse(original.generatedAt);
    vi.useFakeTimers();
    vi.setSystemTime(start + 87000);
    const route = original.rivers.find((item: { river: { slug: string } }) => getRiverBySlug(item.river.slug));
    original.rivers = [{ ...route, generatedAt: original.generatedAt, winterValidUntil: new Date(start + 88000).toISOString(),
      gaugeObservedAt: original.generatedAt, weatherObservedAt: new Date(start - 180 * 60000).toISOString(),
      liveData: { ...route.liveData, gaugeState: 'live', weatherState: 'live' } }];
    const before = await getStoredRiverSummarySnapshot();
    expect(before?.riverCount).toBe(1);
    vi.advanceTimersByTime(1000);
    const expired = await getStoredRiverSummarySnapshot();
    expect(expired?.rivers).not.toBe(before?.rivers);
    expect(expired?.snapshotStatus).toBe('fresh');
    expect(expired?.rivers[0]).toMatchObject({ readiness: { status: 'withheld' },
      liveData: { gaugeState: 'live', weatherState: 'stale', summary: expect.stringContaining('assessment expired') } });
    expect(before?.rivers[0].liveData.weatherState).toBe('live');
    const detail = await getStoredRiverDetailSnapshot(route.river.slug);
    expect(detail?.result).toMatchObject({ readiness: { status: 'withheld' },
      liveData: { gauge: { state: 'live' }, weather: { state: 'stale' } } });
    vi.advanceTimersByTime(1000);
    const repeat = await getStoredRiverSummarySnapshot();
    expect(repeat?.rivers).toBe(expired?.rivers);
    expect(repeat?.snapshotAgeSeconds).toBe(89);
    vi.advanceTimersByTime(1000);
    const later = await getStoredRiverSummarySnapshot();
    expect(later?.rivers).not.toBe(expired?.rivers);
    expect(later?.rivers[0].liveData.gaugeDetail).toContain('2m old');
  });

  it('accepts a recent snapshot and small producer clock skew', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    expect(isStoredSnapshotFresh({ generatedAt: '2026-07-27T02:00:00.000Z' })).toBe(true);
    expect(isStoredSnapshotFresh({ generatedAt: '2026-07-27T04:05:00.000Z' })).toBe(true);
  });

  it('rejects stale, invalid, and implausibly future snapshots', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    expect(isStoredSnapshotFresh({ generatedAt: '2026-07-27T01:59:59.999Z' })).toBe(false);
    expect(isStoredSnapshotFresh({ generatedAt: 'not-a-date' })).toBe(false);
    expect(isStoredSnapshotFresh({ generatedAt: '2026-07-27T04:05:00.001Z' })).toBe(false);
  });

  it('retains valid old snapshots as stale fallback candidates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    expect(storedSnapshotMetadata({ generatedAt: '2026-07-27T01:59:59.999Z' })).toEqual({
      snapshotStatus: 'stale',
      snapshotAgeSeconds: 7_200,
    });
    expect(storedSnapshotMetadata({ generatedAt: 'not-a-date' })).toBeNull();
    expect(storedSnapshotMetadata({ generatedAt: '2026-07-27T04:05:00.001Z' })).toBeNull();
  });

  it('rebuilds a missing detail blob from an older summary and applies the stale policy on read', async () => {
    const original = await mockCurrentSummary();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.parse(original.generatedAt) + 1000));
    const summary = await getStoredRiverSummarySnapshot();
    const item = summary!.rivers[0];
    const fresh = await getStoredRiverDetailSnapshot(item.river.slug);
    // Display fallbacks must never populate the worker's detail cache.
    await expect(getStoredRiverDetailSnapshot(item.river.slug, {
      commit: { publication: { generatedAt: original.generatedAt, detailLayout: undefined }, matches: () => true },
    })).resolves.toBeNull();
    expect(fresh).toMatchObject({
      snapshotStatus: 'fresh',
      result: {
        river: { slug: item.river.slug, gaugeSource: { siteName: getRiverBySlug(item.river.slug)!.gaugeSource.siteName } },
        readiness: item.readiness,
        scoreBreakdown: { finalScore: item.score, windAdjustment: 0 },
        confidence: { score: item.confidence.score, label: item.confidence.label },
        gauge: null, weather: null, outlooks: [],
      },
    });

    vi.setSystemTime(new Date(Date.parse(original.generatedAt) + 7_200_001));
    await expect(getStoredRiverDetailSnapshot(item.river.slug)).resolves.toBeNull();
    const stale = await getStoredRiverDetailSnapshot(item.river.slug, { allowStale: true });
    expect(stale?.snapshotStatus).toBe('stale');
    expect(stale?.result.scoreBreakdown).toEqual(fresh!.result.scoreBreakdown);
    expect(stale?.result.liveData.summary).toContain('latest successful Paddle Today snapshot');
  });

  it('serves an allowed stale summary with degraded route states', async () => {
    await mockCurrentSummary();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T00:00:00.000Z'));

    await expect(getStoredRiverSummarySnapshot()).resolves.toBeNull();
    const snapshot = await getStoredRiverSummarySnapshot({ allowStale: true });

    expect(snapshot).toMatchObject({
      snapshotStatus: 'stale',
      snapshotAgeSeconds: expect.any(Number),
    });
    expect(snapshot?.rivers[0]?.liveData).toMatchObject({
      overall: 'degraded',
      gaugeState: 'stale',
      weatherState: 'stale',
    });
    expect(snapshot?.rivers[0]?.liveData.summary).toContain('latest successful Paddle Today snapshot');
    expect(snapshot?.rivers.every((item) => Boolean(getRiverBySlug(item.river.slug)))).toBe(true);
  });
  it.each([
    { name: 'all forecasts withheld', changes: {}, valid: true },
    { name: 'no evaluated routes', changes: { withheldCount: 0 }, valid: false },
    { name: 'invalid withheld count', changes: { withheldCount: -1 }, valid: false },
    { name: 'missing rows', changes: { riverCount: 1 }, valid: false },
    { name: 'obsolete rows', changes: { rivers: [{ river: { slug: 'retired-route' } }] }, valid: false },
  ])('distinguishes a published empty Weekend board from missing data ($name)', async ({ changes, valid }) => {
    const board = { generatedAt: NOW.toISOString(), label: 'Weekend', riverCount: 0, withheldCount: 1393, rivers: [], ...changes };
    const createStorage = blobStorage.createJsonStorage;
    vi.spyOn(blobStorage, 'createJsonStorage').mockImplementation(options => ({
      ...createStorage(options),
      async readJson<T>(name: string) { return name.endsWith('/weekend-summary.json') ? board as T : null; },
    }));
    vi.useFakeTimers();
    vi.setSystemTime(new Date(+NOW + 60_000));
    const snapshot = await getStoredWeekendSummarySnapshot({ allowStale: true });
    if (valid) {
      expect(snapshot).toMatchObject({ ...board, snapshotStatus: 'fresh', snapshotAgeSeconds: 60 });
      vi.advanceTimersByTime(86_400_000);
      await expect(getStoredWeekendSummarySnapshot()).resolves.toBeNull();
    } else {
      expect(snapshot).toBeNull();
    }
  });

  it('serves an allowed stale Weekend snapshot without requiring a summary-only readiness field', async () => {
    await mockCurrentSummary();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T00:00:00.000Z'));
    await expect(getStoredWeekendSummarySnapshot()).resolves.toBeNull();
    const snapshot = await getStoredWeekendSummarySnapshot({ allowStale: true });
    expect(snapshot?.snapshotStatus).toBe('stale');
    expect(snapshot?.rivers.length).toBeGreaterThan(0);
    expect(snapshot?.rivers[0].liveData.summary).toContain('latest successful Paddle Today snapshot');
    expect(snapshot?.rivers[0].liveData.overall).not.toBe('live');
    expect(snapshot?.rivers[0].weekend.label).toBeTruthy();
  });

  it('keeps difficulty choices and gauge identity when rebuilding a river group from summary data', async () => {
    await mockCurrentSummary();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T00:00:00.000Z'));
    const summary = await getStoredRiverSummarySnapshot({ allowStale: true });
    const riverId = summary?.rivers[0].river.riverId;
    expect(riverId).toBeTruthy();
    const snapshot = await getStoredRiverGroupSnapshot(riverId!, { allowStale: true });
    expect(snapshot?.result.routes.length).toBeGreaterThan(0);
    for (const route of snapshot!.result.routes) {
      expect(snapshot!.result.group.difficultyOptions).toContain(route.river.profile.difficulty);
      expect(route.river.gaugeSource.metric).toBe(getRiverBySlug(route.river.slug)!.gaugeSource.metric);
      expect(route.river.gaugeSource.siteName).toBe(getRiverBySlug(route.river.slug)!.gaugeSource.siteName);
    }
  });

});
