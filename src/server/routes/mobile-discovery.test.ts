import type { ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogTransfer } from '../../lib/mobile-discovery';
import { catalogBlockRequest, restoreCatalog } from '../../../packages/api-client/src/catalog-transfer';
import { handleMobileDiscovery } from './mobile-discovery';
import * as snapshots from '../../lib/river-snapshots';
import * as rivers from '../../lib/rivers';
import { assembleMobileRoutes, unpackMobileConditions } from '@paddletoday/api-contract';
import { serializeSummaryResult } from '../../lib/api-contract';
import { scoreRiverCondition } from '../../lib/scoring';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
async function request(path: string) {
  const response = { writeHead: vi.fn(), end: vi.fn() };
  await handleMobileDiscovery(response as unknown as ServerResponse, 'mobile-test', true, new URL(path, 'http://localhost'));
  return { status: response.writeHead.mock.calls[0][0], payload: JSON.parse(response.end.mock.calls[0][0].toString()) };
}

describe('mobile discovery endpoints', () => {
  it('replaces only changed catalog blocks and detects access corrections and removals', async () => {
    const path = '/api/mobile/catalog.json?state=Minnesota';
    const { payload: first } = await request(path + '&blocks=v1');
    const { payload: legacy } = await request(path);
    expect(legacy.blockHashesV1).toBeUndefined();
    expect(first.rivers).toEqual(legacy.rivers);
    expect(first.rivers.length).toBeGreaterThan(128);
    const known = catalogBlockRequest(first);
    const { payload: unchanged } = await request(path + '&blocks=' + known);
    expect(unchanged.blocksV1.every((v: unknown) => v === null)).toBe(true);
    expect(restoreCatalog(unchanged, first)?.rivers).toEqual(first.rivers);
    const current = structuredClone(legacy);
    current.rivers[72].putIn = { name: 'Updated access', latitude: 46, longitude: -93 };
    current.catalogRevision = 'corrected';
    current.groupCounts = { updated: 1 };
    const patch = catalogTransfer(current, known);
    expect('blocksV1' in patch && patch.blocksV1.filter(Boolean)).toHaveLength(1);
    expect(restoreCatalog(patch, first)).toMatchObject(current);
    current.rivers.splice(90, 1);
    current.scope.returnedRoutes--;
    expect(restoreCatalog(catalogTransfer(current, known), first)).toMatchObject(current);
    expect(catalogTransfer(current, 'v1.invalid')).toEqual(current);
  });
  it('preserves every Explore field on a compact round trip without changing legacy output', async () => {
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockResolvedValue(null);
    const path = '/api/mobile/explore.json?state=Minnesota';
    const { payload: original } = await request(path);
    const { payload: packed } = await request(path + '&conditions=v1');
    expect(original.conditionTablesV1).toBeUndefined();
    expect(packed.conditionTablesV1).toBeDefined();
    expect(JSON.stringify(packed).length).toBeLessThan(JSON.stringify(original).length);
    expect(unpackMobileConditions(packed)).toEqual(original);
  });
  it.each(['summary', 'weekend'])('shares the %s deadline between storage and live scoring', async kind => {
    vi.useFakeTimers();
    const delayedMiss = () => new Promise<null>(resolve => setTimeout(() => resolve(null), 5_000));
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockImplementation(delayedMiss);
    vi.spyOn(snapshots, 'getStoredWeekendSummarySnapshot').mockImplementation(delayedMiss);
    const live = vi.spyOn(rivers, 'getAllRiverScores').mockReturnValue(new Promise(() => {}));
    const pending = request('/api/mobile/' + kind + '.json');
    await vi.advanceTimersByTimeAsync(8_999);
    expect(live).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ status: 503, payload: { error: 'snapshot_unavailable' } });
  });

  it('does not start live scoring after a stalled snapshot exhausted the deadline', async () => {
    vi.useFakeTimers();
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockReturnValue(new Promise(() => {}));
    const live = vi.spyOn(rivers, 'getAllRiverScores').mockReturnValue(new Promise(() => {}));
    const pending = request('/api/mobile/summary.json');
    await vi.advanceTimersByTimeAsync(9_000);
    expect((await pending).status).toBe(503);
    expect(live).not.toHaveBeenCalled();
  });

  it('returns source times for Saved through catalog assembly without growing broad mobile boards', async () => {
    const river = rivers.listRivers().find(route => route.scoreEligibility !== 'planning')!;
    const item = serializeSummaryResult(scoreRiverCondition({ river, gauge: null, weather: null }));
    const times = { gaugeObservedAt: '2026-10-06T10:45:00Z', weatherObservedAt: '2026-10-06T06:30:00-04:00' };
    const snapshot = { generatedAt: '2026-10-06T12:00:00Z', snapshotStatus: 'stale' as const,
      snapshotAgeSeconds: 3600, riverCount: 1 };
    const stored = vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot')
      .mockResolvedValue({ ...snapshot, rivers: [{ ...item, ...times }] });
    const live = vi.spyOn(rivers, 'getAllRiverScores').mockRejectedValue(new Error('No live requests expected'));
    const query = '?slugs=' + river.slug;
    const { payload: catalog } = await request('/api/mobile/catalog.json' + query);
    const { payload: saved } = await request('/api/mobile/summary.json' + query);
    expect(assembleMobileRoutes(catalog, saved).rivers[0]).toMatchObject(times);
    expect(saved.snapshotStatus).toBe('stale');
    expect(saved.rivers[0]).not.toHaveProperty('river');
    expect(saved.rivers[0]).not.toHaveProperty('gauge');
    expect(saved.rivers[0]).not.toHaveProperty('weather');

    for (const path of ['summary.json', 'explore.json' + query]) {
      const { payload } = await request('/api/mobile/' + path);
      const row = payload.rivers.find((entry: { slug: string }) => entry.slug === river.slug);
      expect(row).not.toHaveProperty('gaugeObservedAt');
      expect(row).not.toHaveProperty('weatherObservedAt');
    }
    stored.mockResolvedValue({ ...snapshot, rivers: [item] });
    const { payload: legacy } = await request('/api/mobile/summary.json' + query);
    expect(legacy.rivers[0]).not.toHaveProperty('gaugeObservedAt');
    expect(legacy.rivers[0]).not.toHaveProperty('weatherObservedAt');
    expect(live).not.toHaveBeenCalled();
  });

  it('retains live evaluation failover without inventing calls when the snapshot store is unavailable', async () => {
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockResolvedValue(null);
    vi.spyOn(snapshots, 'getStoredWeekendSummarySnapshot').mockResolvedValue(null);
    const river = rivers.listRivers().find(route => route.scoreEligibility !== 'planning')!;
    vi.spyOn(rivers, 'getAllRiverScores').mockResolvedValue([scoreRiverCondition({ river, gauge: null, weather: null })]);
    const summary = await request(`/api/mobile/summary.json?slugs=${river.slug}`);
    expect(summary.status).toBe(200);
    expect(summary.payload.snapshotStatus).toBe('live');
    expect(summary.payload.rivers[0].readiness.status).toBe('withheld');
    const weekend = await request('/api/mobile/weekend.json');
    expect(weekend.status).toBe(200);
    expect(weekend.payload.rivers).toEqual([]);
    expect(weekend.payload.withheldCount).toBe(1);
  });
  it('negotiates nearby summary metadata and refreshes it for an empty board', async () => {
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockResolvedValue(null);
    const river = rivers.listRivers().find(route => route.scoreEligibility !== 'planning')!;
    const scores = vi.spyOn(rivers, 'getAllRiverScores').mockResolvedValue([scoreRiverCondition({ river, gauge: null, weather: null })]);
    const path = `/api/mobile/summary.json?latitude=${river.latitude}&longitude=${river.longitude}&radiusMiles=100`;
    const { payload: cold } = await request(path + '&summaryCatalog=include');
    expect(cold.summaryCatalog.rivers.map((row: { slug: string }) => row.slug)).toEqual([river.slug]);
    expect(cold.summaryCatalog.states).toContain('Minnesota');
    expect((await request(path + '&summaryCatalog=' + cold.summaryCatalogKey)).payload.summaryCatalog).toBeUndefined();
    expect((await request(path + '&summaryCatalog=full-' + cold.catalogRevision)).payload.summaryCatalog).toBeUndefined();
    expect((await request(path)).payload.summaryCatalog).toBeUndefined();
    scores.mockResolvedValue([]);
    const { payload: empty } = await request(path + '&summaryCatalog=' + cold.summaryCatalogKey);
    expect(empty.summaryCatalogKey).not.toBe(cold.summaryCatalogKey);
    expect(empty.summaryCatalog.rivers).toEqual([]);
  });
  it('returns only forecast metadata and changes the cache key when the forecast gains a route', async () => {
    const routes = rivers.listRivers().filter(route => route.scoreEligibility !== 'planning').slice(0, 2);
    const snapshot = { generatedAt: '2026-10-06T12:00:00Z', snapshotStatus: 'stale',
      rivers: routes.map(river => ({ river, weekend: { rating: 'Good' } })) };
    const stored = vi.spyOn(snapshots, 'getStoredWeekendSummarySnapshot');
    type Snapshot = Awaited<ReturnType<typeof stored>>;
    stored.mockResolvedValue({ ...snapshot, rivers: snapshot.rivers.slice(0, 1) } as Snapshot);
    const path = '/api/mobile/weekend.json?forecastCatalog=';
    const { payload: first } = await request(path + 'include');
    expect(first.forecastCatalog.rivers.map((row: { slug: string }) => row.slug)).toEqual([routes[0].slug]);
    expect(first.snapshotStatus).toBe('stale');
    expect(first.forecastCatalog.states).toContain('Minnesota');
    expect((await request(path + first.forecastCatalogKey)).payload.forecastCatalog).toBeUndefined();
    expect((await request(path + 'full-' + first.catalogRevision)).payload.forecastCatalog).toBeUndefined();
    stored.mockResolvedValue(snapshot as Snapshot);
    const { payload: changed } = await request(path + first.forecastCatalogKey);
    expect(changed.forecastCatalogKey).not.toBe(first.forecastCatalogKey);
    expect(changed.forecastCatalog.rivers).toHaveLength(2);
    expect((await request('/api/mobile/weekend.json')).payload.forecastCatalog).toBeUndefined();
  });
  it('keeps the four nearest qualifying alternatives in stable forecast order using forecast coordinates', async () => {
    const routes = rivers.listRivers().filter(route => route.scoreEligibility !== 'planning' && Math.abs(route.latitude) < 70).slice(0, 8);
    const distances = [12, 5, 4, 4, 2, 1, 0, 8];
    const rows = routes.map((river, index) => ({
      river: { ...river, latitude: 80 - distances[index], longitude: 0 },
      weekend: { rating: index === 6 ? 'Fair' : 'Good' },
    }));
    const stored = vi.spyOn(snapshots, 'getStoredWeekendSummarySnapshot');
    stored.mockResolvedValue({ rivers: rows } as Awaited<ReturnType<typeof stored>>);
    const { payload } = await request('/api/mobile/weekend.json?latitude=80&longitude=0&radiusMiles=1&forecastCatalog=include');
    expect(payload.scope.totalRoutes).toBe(8);
    expect(payload.rivers).toEqual([]);
    expect(payload.alternatives.map((row: { slug: string }) => row.slug)).toEqual([5, 4, 2, 3].map(i => routes[i].slug));
    expect(payload.forecastCatalog.rivers).toHaveLength(4);
  });
  it('returns an unavailable response when both snapshots and live source evaluation fail', async () => {
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockResolvedValue(null);
    vi.spyOn(snapshots, 'getStoredWeekendSummarySnapshot').mockResolvedValue(null);
    vi.spyOn(rivers, 'getAllRiverScores').mockRejectedValue(new Error('unavailable'));
    expect((await request('/api/mobile/summary.json')).status).toBe(503);
    expect((await request('/api/mobile/weekend.json')).status).toBe(503);
  });
  it('serves nearby metadata on both sides of the Minnesota/Wisconsin border', async () => {
    const { status, payload } = await request('/api/mobile/catalog.json?latitude=45&longitude=-92.7&radiusMiles=100');
    expect(status).toBe(200);
    expect(payload.scope.kind).toBe('nearby');
    expect(payload.rivers.some((river: { state: string }) => river.state === 'Minnesota')).toBe(true);
    expect(payload.rivers.some((river: { state: string }) => river.state === 'Wisconsin')).toBe(true);
    expect(payload.scope.returnedRoutes).toBeLessThan(payload.scope.totalRoutes);
    expect(payload.states).toContain('New York');
    expect(payload.rivers.some((river: { safetyProfile?: unknown }) => river.safetyProfile)).toBe(true);
  });
  it('preserves planning discovery and withheld calls when snapshots are missing', async () => {
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockResolvedValue(null);
    const { payload } = await request('/api/mobile/explore.json?state=Minnesota');
    const { payload: catalog } = await request('/api/mobile/catalog.json?state=Minnesota');
    expect(payload.rivers.map((item: { slug: string }) => item.slug)).toEqual(catalog.rivers.map((river: { slug: string }) => river.slug));
    expect(payload.rivers.every((item: { readiness: { status: string } }) => item.readiness.status === 'withheld')).toBe(true);
    expect(payload.generatedAt).toBeNull();
    expect(payload.snapshotStatus).toBe('unavailable');
    expect(catalog.rivers.some((river: { scoreEligibility: string }) => river.scoreEligibility === 'planning')).toBe(true);
  });
  it('rejects invalid scopes and mismatched catalog revisions', async () => {
    expect((await request('/api/mobile/catalog.json?latitude=Infinity')).status).toBe(400);
    expect((await request('/api/mobile/catalog.json?revision=old')).status).toBe(409);
  });
  it('returns a lightweight search index and resolves matched slugs against the same catalog revision', async () => {
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockResolvedValue(null);
    const { payload: index } = await request('/api/mobile/search-index.json');
    const route = rivers.listRivers().find(route => route.aliases?.length)!;
    const entry = index.entries.find((item: { slug: string }) => item.slug === route.slug);
    expect(entry.terms).toContain(route.aliases![0]);
    expect(entry).not.toHaveProperty('liveData');
    const { payload: selected } = await request('/api/mobile/catalog.json?slugs=' + route.slug);
    expect(index.catalogRevision).toBe(selected.catalogRevision);
    expect(entry.group).toBe(selected.rivers[0].riverId || route.slug);
  });
  it('retains catalog order for explicit route scopes with duplicates and unknown slugs', async () => {
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockResolvedValue(null);
    vi.spyOn(rivers, 'getAllRiverScores').mockResolvedValue([]);
    const [a, b] = rivers.listRivers();
    const query = '?slugs=' + [b.slug, 'unknown-slug', a.slug, b.slug].join(',');
    for (const kind of ['catalog', 'explore', 'summary']) {
      const { payload } = await request('/api/mobile/' + kind + '.json' + query);
      expect(payload.rivers.map((row: { slug: string }) => row.slug)).toEqual([a.slug, b.slug]);
      expect(payload.scope.returnedRoutes).toBe(2);
      expect(payload.scope.totalRoutes).toBe(rivers.listRivers().length);
    }
  });
  it('reports a withheld bookmark separately from unknown slugs and returns no private access data', async () => {
    vi.spyOn(snapshots, 'getStoredRiverSummarySnapshot').mockResolvedValue(null);
    vi.spyOn(rivers, 'getAllRiverScores').mockResolvedValue([]);
    const slug = 'comal-river-hinman-island-last-public-exit';
    const retired = 'farmington-river-riverton-lake-mcdonough';
    const moved = 'blackfoot-river-k-ross-toole-johnsrud';
    const { payload } = await request('/api/mobile/summary.json?conditions=v1&slugs=' + [slug, retired, moved, 'unlisted-bookmark'].join(','));
    expect(payload.unlistedRoutes).toEqual(expect.arrayContaining([
      expect.objectContaining({ slug: retired, status: 'retired' }),
      expect.objectContaining({ slug: moved, status: 'moved', riverId: expect.any(String) }),
      { slug, status: 'review' }, { slug: 'unlisted-bookmark', status: 'unlisted' },
    ]));
    expect(payload.riverCount).toBe(0);
    expect((await request('/api/mobile/summary.json')).payload.unlistedRoutes).toBeUndefined();
  });

  it('returns no metadata for an empty saved-route selection', async () => {
    const { payload } = await request('/api/mobile/catalog.json?slugs=');
    expect(payload.rivers).toEqual([]);
    expect(payload.scope.kind).toBe('routes');
  });
});
