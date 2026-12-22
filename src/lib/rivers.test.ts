import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./server-cache', () => ({
  remember: async ({ load }: { load: () => Promise<unknown> }) => load(),
}));

vi.mock('./gauges', () => ({
  fetchGaugeReading: vi.fn(async () => null),
}));

// Stage, flow and winter inputs bypass the primary gauge provider.
vi.mock('./usgs', () => ({
  fetchStageHistory: vi.fn(async () => undefined),
  fetchStageSample: async () => null,
  fetchFlowHistory: async (siteId: string) => ({ siteId, samples: [] }),
  fetchUsgsWinterEvidence: async () => null,
}));

vi.mock('./weather', () => ({
  fetchWeatherSnapshot: vi.fn(async () => null),
}));

import { distanceMiles } from '@paddletoday/api-contract';
import { findNearestRouteOnAnotherRiver, getAllRiverScores, getRiverScore, listRiverGroups, listRivers, listScoredRivers } from './rivers';
import { fetchStageHistory } from './usgs';
import { fetchGaugeReading } from './gauges';
import type { GaugeReading } from './types';

beforeEach(() => {
  vi.mocked(fetchStageHistory).mockReset();
  vi.mocked(fetchGaugeReading).mockReset();
  vi.mocked(fetchGaugeReading).mockResolvedValue(null);
});

describe('findNearestRouteOnAnotherRiver', () => {
  it('includes a different river exactly at the cutoff and returns nothing below it', () => {
    const [origin, ...routes] = listRivers();
    const candidates = routes.filter(route => route.riverId !== origin.riverId)
      .map(route => ({
        route,
        distanceMiles: distanceMiles(origin.latitude, origin.longitude, route.latitude, route.longitude),
      }))
      .sort((a, b) => a.distanceMiles - b.distanceMiles);
    const closest = candidates[0];
    expect(findNearestRouteOnAnotherRiver(origin, closest.distanceMiles)).toEqual(closest);
    expect(findNearestRouteOnAnotherRiver(origin, closest.distanceMiles - 0.000001)).toBeNull();
  });
});

describe('getAllRiverScores', () => {
  it('preserves riverId so homepage grouping can collapse multi-route rivers', async () => {
    const scores = await getAllRiverScores();

    expect(scores.length).toBeGreaterThan(0);
    expect(scores.every((result) => typeof result.river.riverId === 'string' && result.river.riverId.length > 0)).toBe(
      true
    );

    const zumbroRoutes = scores.filter((result) => result.river.riverId === 'zumbro-river');
    expect(zumbroRoutes.length).toBeGreaterThan(1);
  });

  it('collects all three Jacks Fork stations and retains an upstream stop during a downstream outage', async () => {
    vi.mocked(fetchStageHistory).mockImplementation(async siteId => siteId === '07065200'
      ? [{ siteId, value: 4, observedAt: new Date().toISOString() }]
      : undefined);
    const score = await getRiverScore('jacks-fork-river-highway-17-chilton');
    expect(vi.mocked(fetchStageHistory).mock.calls.map(([id]) => id).sort())
      .toEqual(['07065200', '07065495', '07066000']);
    expect(score?.flowGuard?.action).toBe('skip');
    expect(score?.flowGuard?.reason).toContain('Buck Hollow');
  });

  it('provides estimated paddle time for every seeded route', () => {
    const rivers = listRivers();

    expect(rivers.length).toBeGreaterThan(0);
    expect(
      rivers.every(
        (river) =>
          typeof river.logistics?.estimatedPaddleTime === 'string' &&
          river.logistics.estimatedPaddleTime.trim().length > 0
      )
    ).toBe(true);
  });

  it('does not collapse unrelated same-name rivers into one route group', () => {
    const rivers = listRivers();
    const groups = listRiverGroups();

    const pineGroups = groups.filter((group) => group.name === 'Pine River');
    const bruleGroups = groups.filter((group) => group.name === 'Brule River');
    const vermilionGroups = groups.filter((group) => group.name === 'Vermilion River');
    const stCroixGroup = groups.find((group) => group.riverId === 'st-croix-river');

    expect(pineGroups.map((group) => group.riverId).sort()).toEqual([
      'pine-river-michigan',
      'pine-river-minnesota',
      'pine-river-wisconsin',
    ]);
    const expectedBruleGroups = ['brule-river-wisconsin-michigan'];
    if (rivers.some((river) => river.riverId === 'brule-river-minnesota')) {
      expectedBruleGroups.push('brule-river-minnesota');
    }
    expect(bruleGroups.map((group) => group.riverId).sort()).toEqual(expectedBruleGroups.sort());
    if (expectedBruleGroups.includes('brule-river-minnesota')) {
      expect(bruleGroups.find((group) => group.riverId === 'brule-river-minnesota')?.states).toEqual(['Minnesota']);
    }
    expect(bruleGroups.find((group) => group.riverId === 'brule-river-wisconsin-michigan')?.states).toEqual([
      'Wisconsin',
    ]);
    const expectedVermilionGroups = [
      'vermilion-river-illinois',
      'vermilion-river-ohio',
    ];
    if (rivers.some((river) => river.name === 'Vermilion River' && river.state === 'Minnesota')) {
      expectedVermilionGroups.push('vermilion-river-minnesota');
    }

    expect(vermilionGroups.map((group) => group.riverId).sort()).toEqual(expectedVermilionGroups.sort());
    const expectedStCroixRouteCount = rivers.filter((river) => river.riverId === 'st-croix-river').length;

    expect(stCroixGroup?.routeCount).toBe(expectedStCroixRouteCount);
    expect(stCroixGroup?.states).toEqual(['Minnesota', 'Wisconsin']);
  });

  it('publishes only routes with a qualifying direct gauge', () => {
    const published = listScoredRivers();

    expect(published.length).toBeGreaterThan(0);
    expect(published.every((river) => river.gaugeSource.kind === 'direct')).toBe(true);
    expect(published.some((river) => river.gaugeSource.siteId === '04021960')).toBe(false);
    expect(published.some((river) => river.gaugeSource.provider === 'mn_dnr' && river.gaugeSource.siteId === '280')).toBe(false);
    expect(published.some((river) => river.gaugeSource.provider === 'mn_dnr' && river.gaugeSource.siteId === '341')).toBe(false);
  });

  it('keeps proxy routes discoverable as planning routes without making them scored', () => {
    const publicRoutes = listRivers();
    const scoredRoutes = listScoredRivers();
    const wapsi = publicRoutes.filter((river) => /wapsipinicon/i.test(river.name));

    expect(wapsi).toHaveLength(8);
    expect(wapsi.filter((river) => river.scoreEligibility === 'scored')).toHaveLength(2);
    expect(wapsi.filter((river) => river.scoreEligibility === 'planning')).toHaveLength(6);
    expect(scoredRoutes.some((river) => /wapsipinicon/i.test(river.name) && river.scoreEligibility === 'planning')).toBe(false);
  });

  it('does not score a proxy route through the detail scorer', async () => {
    await expect(getRiverScore('wapsipinicon-river-newport-mills-oxford-mills')).resolves.toBeNull();
  });

  it('points MN DNR gauge detail links at the configured CSG site', () => {
    const dnrRivers = listRivers().filter((river) => river.gaugeSource.provider === 'mn_dnr');

    expect(dnrRivers.length).toBeGreaterThan(0);
    for (const river of dnrRivers) {
      const hydrographUrl = new URL(river.gaugeSource.hydrographUrl ?? '');
      const csgSiteId = hydrographUrl.searchParams.get('site');

      expect(csgSiteId, river.slug).toBeTruthy();
      expect(river.gaugeSource.detailUrl).toBe(`https://www.dnr.state.mn.us/waters/csg/site.html?id=${csgSiteId}`);
    }
  });

  it('tries a configured fallback gauge source when the primary provider is unavailable', async () => {
    const fallbackGauge: GaugeReading = {
      sourceId: 'usgs-05286000',
      observedAt: new Date().toISOString(),
      current: 1500,
      unit: 'cfs',
      trend: 'steady',
      delta24h: 0,
      changePercent24h: 0,
      recentSamples: [
        { observedAt: '2026-05-10T09:00:00Z', value: 1500 },
        { observedAt: '2026-05-10T11:00:00Z', value: 1500 },
      ],
      gaugeHeightNow: null,
      dischargeNow: 1500,
      waterTempF: null,
      waterTempObservedAt: null,
      gaugeSource: 'USGS Water Data',
      waterTempSource: null,
    };

    vi.mocked(fetchGaugeReading).mockResolvedValueOnce(null).mockResolvedValueOnce(fallbackGauge);

    const result = await getRiverScore('rum-river-martins-north-county-park');

    expect(result?.gauge).toBeNull();
    expect(result?.gaugeContext?.sourceId).toBe('usgs-05286000');
    expect(result?.readiness.status).toBe('withheld');
    expect(vi.mocked(fetchGaugeReading).mock.calls[0]?.[0].provider).toBe('mn_dnr');
    expect(vi.mocked(fetchGaugeReading).mock.calls[1]?.[0].provider).toBe('usgs');
  });
});
