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
