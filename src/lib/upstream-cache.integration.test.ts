import { scoreRiverCondition } from './scoring';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchGaugeReading } from './gauges';
import { fetchWeatherSnapshot } from './weather';
import { getAllRiverScores, getRiverWeather, getUpstreamCacheLimits, listRivers, listScoredRivers } from './rivers';
import type { WeatherSnapshot } from './types';
import { forgetCache, getCacheStats, remember } from './server-cache';

vi.mock('./gauges', () => ({ fetchGaugeReading: vi.fn(async () => null) }));
vi.mock('./usgs', () => ({
  fetchStageHistory: async () => undefined, fetchStageSample: async () => null,
  fetchFlowHistory: async () => [], fetchUsgsWinterEvidence: async () => null,
}));
vi.mock('./weather', () => ({ fetchWeatherSnapshot: vi.fn(async () => null) }));

beforeEach(() => { forgetCache('', { prefix: true }); vi.clearAllMocks(); });

describe('catalog provider cache integration', () => {
  it('evaluates the entire snapshot after collection without renewing an expired freezing observation', async () => {
    const routes = listScoredRivers();
    const first = routes[0];
    const observedAt = '2026-12-29T16:15:00.000Z';
    const publication = new Date('2026-12-29T17:15:58.468Z');
    const weather = {
      observedAt, timeZone: 'America/Chicago', temperatureF: 30,
      stationTemperature: { time: observedAt, value: 30 }, lastObservedFreezeAt: observedAt,
      hourlyAir: { start: '2026-12-29T17:00:00.000Z', values: Array(48).fill(39) },
      todayHourly: [], next12hWindMphMax: 8, next12hPrecipProbabilityMax: 0, next12hStormRisk: false,
    } as WeatherSnapshot;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.stubEnv('WINTER_CONDITIONS_ROUTES', first.slug);
    try {
      vi.setSystemTime(new Date('2026-12-29T17:07:00.000Z'));
      const before = scoreRiverCondition({ river: first, gauge: null, weather });
      expect(before.winterValidUntil).toBe('2026-12-29T17:15:00.000Z');
      const load = vi.mocked(fetchWeatherSnapshot);
      const retry = vi.fn(async () => {
        vi.setSystemTime(publication);
        return null;
      });
      load.mockImplementation(async (_lat, _lon, _winter, _rain, defer) => {
        if (load.mock.calls.length === 1) return weather;
        if (load.mock.calls.length === 2) {
          defer?.(retry);
          return null;
        }
        vi.setSystemTime(new Date('2026-12-29T17:14:00.000Z'));
        return { ...weather, observedAt: '2026-12-29T14:15:00.000Z' };
      });
      const scores = await getAllRiverScores({ concurrency: 1, recoverWeather: true });
      expect(retry).toHaveBeenCalledOnce();
      expect(scores.at(-1)?.liveData.weather.state).toBe('stale');
      const expected = scoreRiverCondition({ river: first, gauge: null, weather, now: publication });
      expect(scores[0].winterValidUntil).toBe(expected.winterValidUntil);
      expect(Date.parse(scores[0].winterValidUntil!)).toBeGreaterThan(+publication);
      expect(scores[0].winter).toMatchObject({ code: 'possible-ice', exclude: true });
      expect(scores[0].winter?.reason).not.toContain('Freezing air observed');
      expect(scores[0].weather?.observedAt).toBe(observedAt);
      expect(scores[0].readiness.status).toBe('withheld');
      expect(scores.every(score => score.generatedAt === publication.toISOString())).toBe(true);
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
      vi.mocked(fetchWeatherSnapshot).mockResolvedValue(null);
    }
  });

  it('recovers all routes sharing a transient miss once, preserving order and the original gauge reads', async () => {
    const routes = listScoredRivers();
    const keys = routes.map(route => [route.latitude, route.longitude].join(','));
    const unique = new Set(keys).size;
    const shared = keys.find((key, i) => keys.indexOf(key) !== i)!;
    const late = vi.fn();
    let gaugeLoads = 0;
    const retry = vi.fn(async () => {
      gaugeLoads = vi.mocked(fetchGaugeReading).mock.calls.length;
      return {
        observedAt: new Date().toISOString(), temperatureF: 62, todayHourly: [],
        next12hWindMphMax: 8, next12hPrecipProbabilityMax: 0, next12hStormRisk: false,
      } as WeatherSnapshot;
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const load = vi.mocked(fetchWeatherSnapshot);
      load.mockImplementation(async (lat, lon, _winter, _rain, defer) => {
        if ([lat, lon].join(',') === shared) defer?.(retry);
        if (load.mock.calls.length === unique) {
          vi.setSystemTime(Date.now() + 90_000);
          defer?.(late);
        }
        return null;
      });
      const scores = await getAllRiverScores({ recoverWeather: true });
      expect(retry).toHaveBeenCalledOnce();
      expect(late).not.toHaveBeenCalled();
      expect(fetchGaugeReading).toHaveBeenCalledTimes(gaugeLoads);
      expect(scores.map(s => s.river.slug)).toEqual(routes.map(r => r.slug));
      expect(scores.filter(s => s.liveData.weather.state === 'live').map(s => s.river.slug))
        .toEqual(routes.filter((_, i) => keys[i] === shared).map(r => r.slug));
      expect(load).toHaveBeenCalledTimes(unique);
    } finally {
      vi.useRealTimers();
      vi.mocked(fetchWeatherSnapshot).mockResolvedValue(null);
    }
  });

  it('stops scheduling retries when the outage persists and keeps the missing-weather results', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const load = vi.mocked(fetchWeatherSnapshot);
      const retry = vi.fn(async () => { throw new Error('HTTP 502'); });
      load.mockImplementation(async (_lat, _lon, _winter, _rain, defer) => {
        if (load.mock.calls.length <= 20) defer?.(retry);
        if (load.mock.calls.length === 21) vi.setSystemTime(Date.now() + 90_000);
        return null;
      });
      const scores = await getAllRiverScores({ recoverWeather: true });
      expect(retry.mock.calls.length).toBeGreaterThanOrEqual(4);
      expect(retry.mock.calls.length).toBeLessThanOrEqual(7); // At most three others already in flight.
      expect(scores.every(score => score.liveData.weather.state === 'unavailable')).toBe(true);
    } finally {
      vi.useRealTimers();
      vi.mocked(fetchWeatherSnapshot).mockResolvedValue(null);
    }
  });

  it('reuses a full scored sweep and planning weather without cross-namespace eviction', async () => {
    const first = await getAllRiverScores();
    const gaugeLoads = vi.mocked(fetchGaugeReading).mock.calls.length;
    const weatherLoads = vi.mocked(fetchWeatherSnapshot).mock.calls.length;
    expect(first.length).toBeGreaterThan(1000);
    expect(gaugeLoads).toBeGreaterThan(0); expect(weatherLoads).toBeGreaterThan(0);
    await remember({ key: 'snapshot:isolated', namespace: 'snapshot', maxEntries: 96, ttlMs: 60000, load: async () => 'stored' });
    await getAllRiverScores();
    expect(fetchGaugeReading).toHaveBeenCalledTimes(gaugeLoads);
    expect(fetchWeatherSnapshot).toHaveBeenCalledTimes(weatherLoads);
    for (const route of listRivers().filter(route => route.scoreEligibility === 'planning')) await getRiverWeather(route.slug);
    const allWeatherLoads = vi.mocked(fetchWeatherSnapshot).mock.calls.length;
    await getAllRiverScores();
    expect(fetchGaugeReading).toHaveBeenCalledTimes(gaugeLoads);
    expect(fetchWeatherSnapshot).toHaveBeenCalledTimes(allWeatherLoads);
    const snapshotLoad = vi.fn(async () => 'unexpected');
    expect(await remember({ key: 'snapshot:isolated', namespace: 'snapshot', maxEntries: 96, ttlMs: 60000, load: snapshotLoad })).toBe('stored');
    expect(snapshotLoad).not.toHaveBeenCalled();
    expect(getCacheStats().namespaces.weather.entries).toBeLessThanOrEqual(getUpstreamCacheLimits().weather);
  });
});
