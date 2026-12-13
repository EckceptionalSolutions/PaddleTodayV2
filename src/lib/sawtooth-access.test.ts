import { describe, expect, it, vi } from 'vitest';
import { sawtoothRestrictionNow, sawtoothWindowRestriction, applySawtoothWeekend } from '@paddletoday/api-contract';
import { scoreRiverCondition } from './scoring';
import { getRiverBySlug } from './rivers';
import { forgetCache } from './server-cache';
import * as blobStorage from './blob-storage';
import { getStoredRiverSummarySnapshot, getStoredRiverDetailSnapshot, getStoredWeekendSummarySnapshot } from './river-snapshots';
import { serializeDetailResult, serializeSummaryResult, serializeWeekendSummaryResult } from './api-contract';
import { currentCallBlocker } from './alert-policy';
import { eligibleWeekendRoutes } from './area-notification-evaluator';
import { sendAreaNotificationPush } from './area-notification-push';
import type { ForecastWindow, GaugeReading, WeatherSnapshot } from './types';

const stanley = 'salmon-river-stanley-sunbeam';
const torrey = 'salmon-river-sunbeam-torreys-hole';

function fixture(slug: string, date: string) {
  const river = getRiverBySlug(slug)!;
  const observedAt = date + 'T18:00:00Z';
  const now = new Date(observedAt);
  const gauge: GaugeReading = {
    sourceId: river.gaugeSource.id, current: 2200, observedAt, unit: 'cfs', trend: 'steady',
    delta24h: 0, changePercent24h: 0, recentSamples: [], gaugeHeightNow: null, dischargeNow: 2200,
    waterTempF: 72, waterTempObservedAt: observedAt, gaugeSource: 'USGS Water Data', waterTempSource: 'USGS Water Data',
  };
  const day = (n: number) => new Date(now.getTime() + n * 86400000).toISOString().slice(0, 10);
  const window = (label: string, n: number): ForecastWindow => ({
    label, startDate: day(n), endDate: day(n === 1 ? 1 : 3), precipProbabilityMax: 0,
    precipitationIn: 0, windMphMax: 5, stormRisk: false, weatherCode: 0, temperatureHighF: 78, temperatureLowF: 63,
  });
  const weather: WeatherSnapshot = {
    observedAt, temperatureF: 77, windMph: 3, gustMph: 5, currentPrecipitationIn: 0,
    next12hPrecipProbabilityMax: 0, next12hPrecipitationIn: 0, next12hPrecipStartsInHours: null,
    next12hWindMphMax: 6, next12hStormRisk: false, weatherCode: 0, conditionLabel: 'Clear',
    todayHourly: [], recentRain24hIn: 0, recentRain72hIn: 0, precipitationProbabilityNow: 0,
    rainTimingLabel: 'None', weatherSource: 'fixture', rainfallSource: 'fixture', waterTempSource: null,
    weekend: window('Weekend', 2), tomorrow: window('Tomorrow', 1),
  };
  return { river, gauge, weather, now, winterPolicy: false };
}

describe('Sawtooth order 0414-04-164', () => {
  it('uses Boise calendar days through 2031 and distinguishes boundary access from full closures', () => {
    const at = (time: string, slug = stanley) => sawtoothRestrictionNow(slug, Date.parse(time + 'Z'));
    expect(at('2025-09-04T12:00')).toBeNull();
    expect(at('2026-08-15T05:59')).toBeNull();
    expect(at('2026-08-15T06:00')).toContain('Mormon Bend');
    expect(at('2026-08-28T22:00', torrey)).toContain('Quiet-zone');
    expect(at('2026-08-29T06:00', torrey)).toContain('Snyder Springs');
    expect(at('2031-09-23T05:59')).toContain('September 3');
    expect(at('2031-09-23T06:00')).toBeNull();
    expect(at('2032-09-04T12:00')).toBeNull();
    expect(at('2027-09-04T18:00', 'yankee-fork-pole-flat-salmon')).toContain('Verify the confluence');
    expect(at('2027-09-04T18:00', 'yankee-fork-custer-pole-flat')).toBeNull();
    expect(sawtoothWindowRestriction(stanley, '2026-08-32', '2026-09-02')).toContain('dates');
    expect(sawtoothWindowRestriction(stanley, '2026-10-01', '2026-09-23')).toContain('dates');
    expect(sawtoothWindowRestriction('other')).toBeNull();
  });

  it.each([stanley, torrey])('keeps a skip and its reason ahead of favorable or missing readings on %s', slug => {
    const args = fixture(slug, '2027-09-03');
    expect(args.river.logistics?.permits).toContain('Self-Registration');
    expect(args.river.sourceLinks.some(link => link.url.includes('boating-swimming'))).toBe(true);
    for (const winterPolicy of [true, false]) {
      for (const gauge of [args.gauge, null, { ...args.gauge, observedAt: '2027-08-31T18:00:00Z' }]) {
        const result = scoreRiverCondition({ ...args, gauge, winterPolicy });
        expect(result).toMatchObject({ score: 0, rating: 'No-go', readiness: { status: 'skip' } });
        expect(result.factors[0].detail).toContain('0414-04-164');
        expect(result.checklist[0].detail).toEqual(result.explanation);
        const card = serializeSummaryResult(result);
        expect(card.summary.cardText).toEqual(result.explanation);
        expect(card.scoreBreakdown?.finalScore).toBe(0);
        expect(currentCallBlocker(card, 'good', args.now)).toBe('seasonal_access');
        if (gauge === args.gauge) expect(result.gauge?.current).toBe(2200);
      }
    }
  });

  it.each([stanley, torrey])('requires an unrestricted dated forecast even when today is good on %s', slug => {
    const before = fixture(slug, '2027-08-12');
    const result = scoreRiverCondition(before);
    expect(result.rating).toBe('Good');
    expect(serializeWeekendSummaryResult(result)).toBeNull();
    expect(serializeWeekendSummaryResult(scoreRiverCondition({ ...before, weather: { ...before.weather, weekend: null } }))).toBeNull();
    const september = scoreRiverCondition(fixture(slug, '2027-09-02'));
    expect(september.outlooks.find(o => o.id === 'tomorrow')).toMatchObject({ availability: 'withheld', rating: null });
    expect(serializeWeekendSummaryResult(september)).toBeNull();
    const open = fixture(slug, '2027-09-23');
    const card = serializeWeekendSummaryResult(scoreRiverCondition(open))!;
    const { latitude, longitude } = open.river;
    const area = { latitude, longitude, maxTravelMinutes: 90 };
    expect(eligibleWeekendRoutes([card], area)).toHaveLength(1);
    const old = { ...card, weekend: { ...card.weekend, forecastStartDate: '2027-08-14', forecastEndDate: '2027-08-15' } };
    expect(eligibleWeekendRoutes([old], area)).toHaveLength(0);
    expect(applySawtoothWeekend(old, before.now.getTime())).toBeNull();
  });

  it('rechecks a cached generation at Boise midnight and drops an old weekend row without degrading the board', async () => {
    const generatedAt = '2027-08-15T05:59:00Z';
    const now = new Date(generatedAt);
    const args = fixture(stanley, '2027-08-14');
    const score = scoreRiverCondition({ ...args, now, gauge: { ...args.gauge, observedAt: generatedAt },
      weather: { ...args.weather, observedAt: generatedAt } });
    const card = serializeSummaryResult(score);
    const result = serializeDetailResult(score);
    const weekend = serializeWeekendSummaryResult(scoreRiverCondition(fixture(stanley, '2027-09-23')))!;
    const oldWeekend = { ...weekend, generatedAt, weekend: { ...weekend.weekend,
      forecastStartDate: '2027-08-14', forecastEndDate: '2027-08-15' } };
    const createStorage = blobStorage.createJsonStorage;
    const storage = vi.spyOn(blobStorage, 'createJsonStorage').mockImplementation(options => ({
      ...createStorage(options),
      async readJson<T>(name: string) {
        if (name.endsWith('/weekend-summary.json')) return { generatedAt, rivers: [oldWeekend], withheldCount: 2 } as T;
        if (name.endsWith('/summary.json')) return { generatedAt, rivers: [card] } as T;
        return { generatedAt, result } as T;
      },
    }));
    vi.useFakeTimers();
    forgetCache('snapshot:', { prefix: true });
    try {
      vi.setSystemTime(now);
      expect((await getStoredRiverSummarySnapshot())?.rivers[0].rating).toBe('Good');
      expect((await getStoredRiverDetailSnapshot(stanley))?.result.rating).toBe('Good');
      expect(await getStoredWeekendSummarySnapshot()).toMatchObject({ riverCount: 0, withheldCount: 3, snapshotStatus: 'fresh' });
      vi.setSystemTime(now.getTime() + 60000);
      expect((await getStoredRiverSummarySnapshot())?.rivers[0].summary.cardText).toContain('Mormon Bend');
      expect((await getStoredRiverDetailSnapshot(stanley))?.result.readiness.status).toBe('skip');
      expect(result.rating).toBe('Good');
      expect(card.rating).toBe('Good');
    } finally {
      storage.mockRestore();
      vi.useRealTimers();
      forgetCache('snapshot:', { prefix: true });
    }
  });

  it('stops a weekend push with no dated evidence before provider handoff', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    try {
      await expect(sendAreaNotificationPush({
        subscription: { id: 'test' } as Parameters<typeof sendAreaNotificationPush>[0]['subscription'],
        routeSlugs: [stanley], notificationType: 'weekend_outlook', title: '', body: '', windowKey: '2027-09', expiration: 1_830_000_000,
      })).rejects.toThrow('seasonal_access');
      expect(fetch).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});
