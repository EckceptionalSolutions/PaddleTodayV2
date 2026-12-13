import { routeRestrictionNow, routeWindowRestriction, sawtoothPermitNote } from '@paddletoday/api-contract';
import { describe, expect, it, vi } from 'vitest';
import { getRiverBySlug } from './rivers';
import { scoreRiverCondition } from './scoring';
import { currentCallBlocker } from './alert-policy';
import { sendAreaNotificationPush } from './area-notification-push';
import { eligibleWeekendRoutes } from './area-notification-evaluator';
import { serializeDetailResult, serializeSummaryResult, serializeWeekendSummaryResult } from './api-contract';
import type { ForecastWindow, GaugeReading, WeatherSnapshot } from './types';

const blocked = 'kickapoo-river-rockton-la-farge';
const upstream = 'kickapoo-river-ontario-rockton';
const reason = 'Bridge 19 and Landing 20';

function fixture(slug: string, date: string) {
  const river = getRiverBySlug(slug)!;
  const observedAt = date + 'T18:00:00Z';
  const now = new Date(observedAt);
  const gauge: GaugeReading = {
    sourceId: river.gaugeSource.id, current: 80, observedAt, unit: 'cfs', trend: 'steady',
    delta24h: 0, changePercent24h: 0, recentSamples: [], gaugeHeightNow: null, dischargeNow: 80,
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

describe('Kickapoo Valley Reserve blockage reported December 8, 2026', () => {
  it('preserves historical dates and never assumes clearance for future or unknown dates', () => {
    expect(routeRestrictionNow(blocked, Date.parse('2026-12-08T20:59:59Z'))).toBeNull();
    expect(routeRestrictionNow(blocked, Date.parse('2026-12-08T21:00:00Z'))).toContain(reason);
    expect(routeWindowRestriction(blocked, '2026-12-06', '2026-12-07')).toBeNull();
    expect(routeWindowRestriction(blocked, '2026-12-07', '2026-12-08')).toContain(reason);
    expect(routeWindowRestriction(blocked)).toContain(reason);
    expect(routeWindowRestriction(blocked, '2026-02-31', '2026-02-31')).toContain(reason);
    expect(routeWindowRestriction(upstream)).toBeNull();
    expect(sawtoothPermitNote(blocked)).toBeNull();
    const river = getRiverBySlug(blocked)!;
    expect(river.logistics?.summary).toContain(reason);
    expect(river.summary).toContain(reason);
    expect(river.sourceLinks.some(link => link.url === 'https://kickapoovalley.wi.gov/Home')).toBe(true);
  });

  it.each(['2026-12-12', '2027-05-14'])('withholds current and future calls on %s pending clearance', date => {
    const args = fixture(blocked, date);
    for (const winterPolicy of [false, true]) {
      for (const gauge of [args.gauge, null, { ...args.gauge, observedAt: '2026-12-06T12:00:00Z' }]) {
        const scored = scoreRiverCondition({ ...args, gauge, winterPolicy });
        expect(scored).toMatchObject({ score: 0, rating: 'No-go', readiness: { status: 'skip' } });
        expect(scored.explanation).toContain(reason);
        expect(scored.factors[0].detail).toEqual(scored.explanation);
        expect(scored.checklist[0].detail).toEqual(scored.explanation);
        const card = serializeSummaryResult(scored);
        expect(card.summary.cardText).toContain(reason);
        expect(card.summary.primaryFactor).toBe('Reported blockage');
        expect(card.scoreBreakdown?.finalScore).toBe(0);
        expect(currentCallBlocker(card, 'good', args.now)).toBe('reported_blockage');
        expect(scored.outlooks.map(o => o.availability)).toEqual(['withheld', 'withheld']);
        expect(serializeWeekendSummaryResult(scored)).toBeNull();
      }
    }
  });

  it('limits the hold to the affected reach and rejects old positive snapshots', () => {
    const args = fixture(upstream, '2027-05-13');
    const open = scoreRiverCondition(args);
    expect(open.readiness.status).toBe('ready');
    expect(currentCallBlocker(open, 'good', args.now)).toBeNull();
    const prior = { ...open, river: getRiverBySlug(blocked)! };
    expect(currentCallBlocker(prior, 'good', args.now)).toBe('reported_blockage');
    const weekend = serializeWeekendSummaryResult(open)!;
    const old = { ...weekend, river: { ...weekend.river, slug: blocked } };
    const { latitude, longitude } = open.river;
    const area = { latitude, longitude, maxTravelMinutes: 90 };
    expect(eligibleWeekendRoutes([old, weekend], area).map(item => item.river.slug)).toEqual([upstream]);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(args.now);
      expect(serializeSummaryResult(prior).readiness.status).toBe('skip');
      expect(serializeWeekendSummaryResult(prior)).toBeNull();
      const detail = serializeDetailResult(prior);
      expect(detail.readiness.reason).toContain(reason);
      expect(detail.outlooks.every(o => o.availability === 'withheld')).toBe(true);
      expect(prior.readiness.status).toBe('ready');
    } finally { vi.useRealTimers(); }
  });

  it.each(['nearby_today', 'weekend_outlook'] as const)('stops a cached %s before sending', async notificationType => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2027-05-14T18:00Z'));
      await expect(sendAreaNotificationPush({
        subscription: { id: 'sample' } as Parameters<typeof sendAreaNotificationPush>[0]['subscription'],
        routeSlugs: [blocked], notificationType, title: '', body: '', windowKey: '2027-05', expiration: Math.floor(Date.now() / 1000) + 300,
        forecasts: new Map([[blocked, { forecastStartDate: '2026-12-05', forecastEndDate: '2026-12-06' } as
          import('@paddletoday/api-contract').WeekendSummaryApiItem['weekend']]]),
      })).rejects.toThrow('reported_blockage');
      expect(fetch).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
  });
});
