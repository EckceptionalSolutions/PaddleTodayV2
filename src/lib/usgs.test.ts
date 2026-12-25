import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nevadaColoradoBlackCanyonRoutes } from '../data/routes/nevada-colorado-black-canyon';
import { fetchGaugeReadingWithFallback } from './rivers';
import { scoreRiverCondition } from './scoring';
import { forgetCache } from './server-cache';
import type { RiverGaugeSource } from './types';
import { fetchStageHistory, fetchFlowHistory, fetchUsgsGaugeReading, fetchUsgsWinterEvidence, prepareSnapshotGauges } from './usgs';

const now = new Date('2026-11-30T15:00:00Z');
const site = 'USGS-05331000';
const discharge: RiverGaugeSource = { id: 'test-flow', provider: 'usgs', siteId: '05331000', metric: 'discharge_cfs', unit: 'cfs', kind: 'proxy', siteName: 'Test gauge' };
const stage: RiverGaugeSource = { ...discharge, id: 'test-stage', metric: 'gage_height_ft', unit: 'ft' };

function point(code: string, hoursAgo: number, value: unknown, props: Record<string, unknown> = {}) {
  return { properties: { monitoring_location_id: site, statistic_id: '00011', parameter_code: code,
    time: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString(), value,
    time_series_id: code, unit_of_measure: code === '00060' ? 'ft^3/s' : code === '00065' ? 'ft' : 'degC', ...props } };
}

function page(features: unknown[], next?: string) {
  return new Response(JSON.stringify({ features, links: next ? [{ rel: 'next', href: next }] : [] }),
    { headers: { 'content-type': 'application/geo+json' } });
}

describe('USGS scoring observations', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    forgetCache(discharge.siteId);
    vi.stubEnv('USGS_API_KEY', '');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('keeps the Hoover Dam stage as context on all six routes using a single site read', async () => {
    const siteId = '09421500';
    const stage = point('00065', 0, 42.87, { monitoring_location_id: 'USGS-' + siteId });
    const fetch = vi.fn().mockResolvedValueOnce(page([stage]));
    vi.stubGlobal('fetch', fetch);
    forgetCache(siteId);
    try {
      for (const river of nevadaColoradoBlackCanyonRoutes) {
        const gauge = await fetchGaugeReadingWithFallback(river);
        const result = scoreRiverCondition({ river, gauge, weather: null, now });
        expect(result.gaugeContext).toMatchObject({ siteId, current: 42.87, unit: 'ft', reason: 'incompatible' });
        expect(result.gauge).toBeNull();
        expect(result.readiness.status).toBe('withheld');
        expect(result.readiness.reason).toContain('Hoover Dam');
        expect(result.liveData.gauge.detail).toContain('42.87 ft recorded at 2026-11-30 15:00 UTC');
        expect(result.outlooks.every(o => o.availability === 'withheld')).toBe(true);
      }
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      forgetCache(siteId);
    }
  });
  it.each(['08041500', '08159200', '07066000', '05385000', '05407468', '08076700', '08076000'])('keeps independent stage time at %s and rejects conflicts', async (siteId) => {
    const sample = (code: string, age: number, value: number, props = {}) =>
      point(code, age, value, { monitoring_location_id: 'USGS-' + siteId, ...props });
    const rows = [sample('00060', 0, 1500), sample('00065', 0.25, 10), sample('00065', 0.5, 9.9)];
    const fetch = vi.fn().mockResolvedValueOnce(page(rows))
      .mockResolvedValueOnce(page([...rows, sample('00065', 0.25, 5)]))
      .mockResolvedValueOnce(page([...rows, sample('00065', 0.25, 5, { time_series_id: 'another' })]));
    vi.stubGlobal('fetch', fetch);
    forgetCache(siteId);
    const [flow, levels] = await Promise.all([fetchUsgsGaugeReading({ ...discharge, siteId }), fetchStageHistory(siteId)]);
    expect(flow?.current).toBe(1500);
    expect(levels?.at(-1)).toEqual({ siteId, value: 10, observedAt: new Date(+now - 900000).toISOString() });
    expect(fetch).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 2; i++) {
      forgetCache(siteId);
      expect(await fetchStageHistory(siteId)).toBeUndefined();
    }
    forgetCache(siteId);
  });

  it.each(['08048000', '08048543'])('preserves West Fork estimates and rejects conflicting series at %s', async (siteId) => {
    const flow = (props = {}) => point('00060', 0, 600, { monitoring_location_id: 'USGS-' + siteId, ...props });
    const fetch = vi.fn().mockResolvedValueOnce(page([flow({ qualifier: ['ESTIMATED'] })]))
      .mockResolvedValueOnce(page([flow(), flow({ time_series_id: 'second' })]));
    vi.stubGlobal('fetch', fetch);
    forgetCache(siteId);
    expect((await fetchFlowHistory(siteId)).samples[0]).toMatchObject({ value: 600, estimated: true });
    forgetCache(siteId);
    expect((await fetchFlowHistory(siteId)).samples).toEqual([]);
    forgetCache(siteId);
  });

  it('shares dense flow evidence with the chart and fails closed on conflicting observations', async () => {
    const siteId = '08167200';
    const sample = (ago: number, value: number, props = {}) =>
      point('00060', ago, value, { monitoring_location_id: 'USGS-' + siteId, ...props });
    const observations = Array.from({ length: 100 }, (_, i) => sample(i / 4, i === 13 ? 6000 : 400));
    const fetch = vi.fn().mockResolvedValueOnce(page([...observations, sample(0, 999, { unit_of_measure: 'ft' }),
      point('00060', 0, 999), sample(0, 400)])).mockResolvedValueOnce(page([...observations, sample(0, 500)]));
    vi.stubGlobal('fetch', fetch);
    forgetCache(siteId);
    const [flow, series] = await Promise.all([fetchUsgsGaugeReading({ ...discharge, siteId }), fetchFlowHistory(siteId)]);
    expect(flow?.current).toBe(400);
    expect(series.samples).toHaveLength(100);
    expect(series.samples.at(-14)?.value).toBe(6000);
    expect(fetch).toHaveBeenCalledTimes(1);
    forgetCache(siteId);
    expect((await fetchFlowHistory(siteId)).samples).toEqual([]);
    forgetCache(siteId);
  });

  it('retains an intraday trough before thinning a flat 24-hour series for the chart', async () => {
    const observations = Array.from({ length: 145 }, (_, i) => point('00060', i / 6, i === 16 ? 675 : 4210));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(page(observations)));
    const flow = await fetchUsgsGaugeReading(discharge);
    expect(flow?.trend).toBe('steady');
    expect(flow?.recentSamples).toHaveLength(56);
    expect(flow?.recentLow?.value).toBe(675);
  });

  it('preserves flagged ice and independent temperature when discharge is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(page([
      point('00060', 0, null, { qualifier: 'ICE' }), point('00010', 1, '4'),
      point('00010', 0, ''), point('00010', 0, '-999999'),
    ])));
    const [flow, winter] = await Promise.all([fetchUsgsGaugeReading(discharge), fetchUsgsWinterEvidence(discharge)]);
    expect(flow).toBeNull();
    expect(winter).toMatchObject({ water: { waterTempF: 39.2 }, iceObservedAt: now.toISOString() });
  });

  it.each([['00060', discharge], ['00065', stage]] as const)(
    'retains the latest ice timestamp separately from a newer %s number', async (code, source) => {
      const other = code === '00060' ? '00065' : '00060';
      const direct = { ...source, kind: 'direct' as const };
      const fetch = vi.fn()
        .mockResolvedValueOnce(page([
          point(code, 0, 7), point(code, 24, 7), point(code, 2, null, { qualifier: 'eqp, Ice' }),
          point(other, 0.5, 4, { qualifier: 'ICE' }), point('00010', 0, 21),
          point(code, -0.5, null, { qualifier: 'Ice' }),
        ], '?cursor=second'))
        .mockResolvedValueOnce(page([
          point(code, 1, 6, { qualifier: 'Ice' }), point(code, 6, null, { qualifier: 'Ice' }),
          point(code, 0.25, 7, { qualifier: 'Ice', monitoring_location_id: 'USGS-00000000' }),
        ]));
      vi.stubGlobal('fetch', fetch);
      const [reading, winter] = await Promise.all([fetchUsgsGaugeReading(direct), fetchUsgsWinterEvidence(direct)]);
      const iceObservedAt = new Date(+now - 3_600_000).toISOString();
      expect(winter).toMatchObject({ iceObservedAt, water: { waterTempF: 69.8 } });
      expect(reading).toMatchObject({ iceObservedAt, current: 7, observedAt: now.toISOString(), delta24h: 0 });
      expect(reading?.recentSamples.at(-1)?.iceAffected).toBeUndefined();
      expect((await fetchUsgsGaugeReading(source))?.iceObservedAt).toBeUndefined();
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );

  it('preserves an ice qualifier without a number and never transfers it to another metric', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(page([
      point('00065', 0, 7), point('00060', 0, 75), point('00065', 3, null, { qualifier: 'Ice' }),
      point('00010', 1, 23, { qualifier: 'Ice' }),
    ])));
    expect((await fetchUsgsWinterEvidence(stage)).iceObservedAt).toBe(new Date(+now - 3 * 3_600_000).toISOString());
    expect((await fetchUsgsWinterEvidence(discharge)).iceObservedAt).toBeUndefined();
  });

  it('reads all pages, shares a site across metrics, and keeps matching sensor history and units', async () => {
    vi.stubEnv('USGS_API_KEY', 'test-key');
    vi.stubEnv('USGS_SCORING_WORK', 'scheduled');
    const fetch = vi.fn()
      .mockImplementationOnce(async () => page([
        point('00060', 12, '174'), point('00060', 24, '100'),
        point('00060', 25, 80), point('00060', 24, '900', { time_series_id: 'other' }),
        point('00065', 24, '4.5'), point('00010', 0.5, '10'), point('00065', 0, 5),
      ], '?cursor=next&api_key=discard-me'))
      .mockImplementationOnce(async () => page([
        point('00060', 0, '200'), point('00060', 24, '100'), point('00060', -1, '9999'),
        point('00060', 0, '9999', { unit_of_measure: 'm3/s' }),
        point('00060', 0, '9999', { monitoring_location_id: 'USGS-00000000' }),
        point('00065', 0.1, '9999', { statistic_id: '00003' }),
      ]));
    vi.stubGlobal('fetch', fetch);

    const [flow, height] = await Promise.all([fetchUsgsGaugeReading(discharge), fetchUsgsGaugeReading(stage)]);
    expect(fetch).toHaveBeenCalledTimes(2);
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe('/ogcapi/v1/collections/continuous/items');
    expect(url.searchParams.get('monitoring_location_id')).toBe(site);
    expect(url.searchParams.get('datetime')).toBe('2026-11-23T15:00:00.000Z/2026-11-30T15:00:00.000Z');
    expect(url.searchParams.get('parameter_code')).toBe('00065,00060,00010');
    expect(new URL(fetch.mock.calls[1][0]).searchParams.has('api_key')).toBe(false);
    expect(fetch.mock.calls[1][1].headers['X-Api-Key']).toBe('test-key');
    expect(flow).toMatchObject({ sourceId: 'test-flow', current: 200, delta24h: 100, trend: 'rising',
      gaugeHeightNow: 5, dischargeNow: 200, waterTempF: 50 });
    expect(flow?.recentSamples.map(s => s.value)).toEqual([80, 100, 174, 200]);
    expect(height).toMatchObject({ sourceId: 'test-stage', current: 5, delta24h: 0.5, trend: 'rising' });
  });

  it('batches concurrent sites without mixing observations between locations', async () => {
    const otherSite = '05333500';
    forgetCache(otherSite);
    const fetch = vi.fn(async () => page([
      point('00060', 0, '100'),
      point('00060', 0, '300', { monitoring_location_id: `USGS-${otherSite}` }),
    ]));
    vi.stubGlobal('fetch', fetch);
    const [first, second] = await Promise.all([
      fetchUsgsGaugeReading(discharge),
      fetchUsgsGaugeReading({ ...discharge, id: 'other', siteId: otherSite }),
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(first?.current).toBe(100);
    expect(second?.current).toBe(300);
  });

  it('checks the quota once before snapshot fan-out and respects Retry-After', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 429, headers: { 'retry-after': '1200' } }));
    vi.stubGlobal('fetch', fetch);
    await expect(prepareSnapshotGauges([discharge, { ...discharge, siteId: '05333500' }])).rejects.toThrow('Retry-After: 1200');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('defers an optional continuation at the reserve while scheduled scoring still completes', async () => {
    vi.stubEnv('USGS_API_KEY', 'reserve-integration');
    vi.stubEnv('USGS_SCORING_WORK', '');
    const firstPage = page([point('00060', 0, '200')], '?cursor=next');
    firstPage.headers.set('X-RateLimit-Remaining', '250');
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { headers: { 'X-RateLimit-Remaining': '251' } }))
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(page([point('00060', 0, '300')]));
    vi.stubGlobal('fetch', fetch);
    await expect(prepareSnapshotGauges([discharge])).rejects.toThrow('250-request snapshot reserve');
    expect(fetch).toHaveBeenCalledTimes(2);
    vi.stubEnv('USGS_SCORING_WORK', 'scheduled');
    await prepareSnapshotGauges([discharge]);
    expect((await fetchUsgsGaugeReading(discharge))?.current).toBe(300);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('waits once on the first scheduled station when the cooldown fits in the slot', async () => {
    vi.stubEnv('USGS_SCORING_WORK', 'scheduled');
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '1' } }))
      .mockResolvedValueOnce(page([point('00060', 0, '301')]));
    vi.stubGlobal('fetch', fetch);
    await prepareSnapshotGauges([discharge]);
    expect((await fetchUsgsGaugeReading(discharge))?.current).toBe(301);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('resumes a limited later batch without refetching the successful station', async () => {
    vi.stubEnv('USGS_SCORING_WORK', 'scheduled');
    const other = { ...discharge, siteId: '01255999' };
    const fetch = vi.fn().mockResolvedValueOnce(page([point('00060', 0, '301')]))
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '1' } }))
      .mockResolvedValueOnce(page([point('00060', 0, '120', { monitoring_location_id: 'USGS-01255999' })]));
    vi.stubGlobal('fetch', fetch);
    await prepareSnapshotGauges([discharge, other]);
    expect((await fetchUsgsGaugeReading(discharge))?.current).toBe(301);
    expect((await fetchUsgsGaugeReading(other))?.current).toBe(120);
    expect(fetch.mock.calls.map(call => new URL(call[0]).searchParams.get('monitoring_location_id'))).toEqual([site, 'USGS-01255999', 'USGS-01255999']);
  });

  it('fills complete snapshot batches and serves route scoring from the same site cache', async () => {
    const sources = [discharge, ...['12345671', '12345672', '12345673'].map(siteId => ({ ...discharge, siteId }))];
    const batches: string[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const ids = new URL(input).searchParams.get('monitoring_location_id')!.split(',');
      batches.push(ids);
      return page(ids.map(id => point('00060', 0, '200', { monitoring_location_id: id })));
    }));
    await prepareSnapshotGauges([...sources, stage]);
    for (const source of sources) expect((await fetchUsgsGaugeReading(source))?.current).toBe(200);
    expect(batches.map(batch => batch.length)).toEqual([1, 3]);
  });

  it('retains the seven-day range while capping the chart to 56 points', async () => {
    const series = Array.from({ length: 673 }, (_, i) => point('00060', i / 4, i + 25));
    vi.stubGlobal('fetch', vi.fn(async () => page(series)));
    const reading = await fetchUsgsGaugeReading(discharge);
    expect(reading?.recentSamples).toHaveLength(56);
    expect(reading?.recentSamples.at(0)?.value).toBe(697);
    expect(reading?.recentSamples.at(-1)?.value).toBe(25);
    expect(reading).toMatchObject({ delta24h: -96, trend: 'falling' });
  });

  it('does not invent a 24-hour change or substitute a different metric for a missing sensor', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => page([
      point('00065', 0, '-0.2'), point('00065', 30, 3), point('00065', 24, 20, { time_series_id: 'old' }),
      point('00060', 0, '-999999'), point('00060', 0, ' '), point('00060', 0, null),
      point('00010', 1, 'NaN'), point('00010', 0, -999999),
    ])));
    expect(await fetchUsgsGaugeReading(stage)).toMatchObject({ current: -0.2, delta24h: null,
      trend: 'unknown', dischargeNow: null, waterTempF: null });
    expect(await fetchUsgsGaugeReading(discharge)).toBeNull();
  });

  it.each([3, 1, -1, null, '2', 2.5])('rejects a page declaring %j observations for two returned features', async numberReturned => {
    const fetch = vi.fn(async () => Response.json({
      numberReturned, features: [point('00060', 0, 200), point('00065', 0, 4)],
    }));
    vi.stubGlobal('fetch', fetch);
    const readings = await Promise.allSettled([fetchUsgsGaugeReading(discharge), fetchUsgsWinterEvidence(discharge)]);
    expect(readings.map(result => result.status)).toEqual(['rejected', 'rejected']);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('retries the whole page before accepting flow and cold water together', async () => {
    const flow = point('00060', 0, 200);
    const fetch = vi.fn()
      .mockImplementationOnce(async () => Response.json({ numberReturned: 2, features: [flow] }))
      .mockImplementationOnce(async () => Response.json({ numberReturned: 2, features: [flow, point('00010', 1, 5)] }));
    vi.stubGlobal('fetch', fetch);
    const [gauge, evidence] = await Promise.all([fetchUsgsGaugeReading(discharge), fetchUsgsWinterEvidence(discharge)]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(gauge).toMatchObject({ current: 200, waterTempF: 41 });
    expect(evidence.water?.waterTempF).toBe(41);
  });

  it('discards a partial continuation without caching earlier pages or mixing in their temperatures', async () => {
    const fetch = vi.fn()
      .mockImplementationOnce(async () => Response.json({ numberReturned: 1, features: [point('00010', 1, 23)],
        links: [{ rel: 'next', href: '?page=2' }] }))
      .mockImplementationOnce(async () => Response.json({ numberReturned: 2, features: [point('00060', 0, 200)] }))
      .mockImplementationOnce(async () => Response.json({ numberReturned: 2, features: [
        point('00060', 0, 190), point('00010', 0, null, { qualifier: ['DISCONTINUED'] }),
      ] }));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchUsgsGaugeReading(discharge)).rejects.toThrow('observation count');
    expect(await fetchUsgsGaugeReading(discharge)).toMatchObject({ current: 190, waterTempF: null });
    expect((await fetchUsgsWinterEvidence(discharge)).water).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('allows empty complete pages and counts all raw features before filtering', async () => {
    const fetch = vi.fn()
      .mockImplementationOnce(async () => Response.json({ numberReturned: 0, features: [], links: [{ rel: 'next', href: '?page=2' }] }))
      .mockImplementationOnce(async () => Response.json({ numberReturned: 2, features: [
        point('00060', 0, 190), point('00010', 0, 14, { unit_of_measure: 'degF' }),
      ] }));
    vi.stubGlobal('fetch', fetch);
    expect(await fetchUsgsGaugeReading(discharge)).toMatchObject({ current: 190, waterTempF: null });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('rejects a foreign pagination link without sending the API key to it', async () => {
    const fetch = vi.fn(async () => page([], 'https://example.com/next'));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchUsgsGaugeReading(discharge)).rejects.toThrow('Unexpected USGS scoring pagination URL');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('fails instead of scoring a partially paginated hydrograph', async () => {
    let n = 0;
    const fetch = vi.fn(async () => page([point('00060', 0, '101')], `?cursor=${++n}`));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchUsgsGaugeReading(discharge)).rejects.toThrow('page limit');
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
