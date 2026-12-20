import { describe, expect, it } from 'vitest';
import { packMobileConditions, unpackMobileConditions } from '@paddletoday/api-contract';
import { compactMobileBoardCondition } from './mobile-discovery';
import { scoreRiverCondition } from './scoring';
import { serializeSnapshotRow, serializeDetailResult, serializePlanningRoute, serializeSummaryResult, serializeRiverGroupResult, serializeWeekendSummaryResult } from './api-contract';
import type { GaugeReading, River, WeatherSnapshot } from './types';

it('includes machine-readable forecast dates in weekend summaries', () => {
  const result = scoreRiverCondition({ river: baseRiver, gauge, weather, now: new Date('2026-05-10T12:00:00Z') });
  expect(serializeWeekendSummaryResult(result)?.weekend).toMatchObject({
    forecastStartDate: '2026-05-16', forecastEndDate: '2026-05-17',
  });
});

it('matches independent projections at publication time without mutating inputs', () => {
  const now = new Date('2026-05-10T12:00:00Z');
  const generatedAt = '2026-05-11T12:00:00.000Z';
  for (const slug of [baseRiver.slug, 'kickapoo-river-rockton-la-farge']) {
    for (const forecast of [weather, null]) {
      const input = scoreRiverCondition({ river: { ...baseRiver, slug }, gauge, weather: forecast, now });
      const original = JSON.stringify(input);
      const expected = { ...input, generatedAt };
      const row = serializeSnapshotRow(input, generatedAt);
      expect(row.summary).toStrictEqual(serializeSummaryResult(expected));
      expect(row.weekend).toStrictEqual(serializeWeekendSummaryResult(expected));
      expect(row.detail).toStrictEqual(serializeDetailResult(expected));
      if (row.weekend) expect(row.weekend.river).toBe(row.summary.river);
      expect(JSON.stringify(input)).toBe(original);
    }
  }
});

const baseRiver: River = {
  id: 'api-test-river',
  slug: 'api-test-river',
  name: 'API Test River',
  reach: 'Put-in to Take-out',
  state: 'Minnesota',
  region: 'Test Region',
  summary: 'Heavy summary text that should not go over the wire to the summary endpoint.',
  statusText: 'Status text',
  latitude: 44.9,
  longitude: -93.2,
  gaugeSource: {
    id: 'usgs-api',
    provider: 'usgs',
    siteId: '123456',
    metric: 'discharge_cfs',
    unit: 'cfs',
    kind: 'direct',
    siteName: 'API Test Gauge',
  },
  profile: {
    thresholdModel: 'two-sided',
    idealMin: 300,
    idealMax: 700,
    tooLow: 220,
    tooHigh: 900,
    thresholdSource: {
      label: 'Threshold source',
      url: 'https://example.com/threshold',
    },
    thresholdSourceStrength: 'official',
    rainfallSensitivity: 'medium',
    seasonMonths: [4, 5, 6, 7, 8, 9],
    seasonNotes: 'Core season.',
    difficulty: 'moderate',
    difficultyNotes: 'Some maneuvering required.',
    confidenceNotes: 'Direct gauge and official range.',
  },
  putIn: {
    name: 'North Landing',
    latitude: 44.91,
    longitude: -93.21,
  },
  takeOut: {
    name: 'South Landing',
    latitude: 44.88,
    longitude: -93.19,
  },
  accessPoints: [
    {
      id: 'north-landing',
      name: 'North Landing',
      latitude: 44.91,
      longitude: -93.21,
      mileFromStart: 0,
      segmentKind: 'creek',
      note: 'Primary launch.',
    },
    {
      id: 'middle-landing',
      name: 'Middle Landing',
      latitude: 44.9,
      longitude: -93.2,
      mileFromStart: 3,
      segmentKind: 'creek',
      note: 'Short route access.',
    },
    {
      id: 'south-landing',
      name: 'South Landing',
      latitude: 44.88,
      longitude: -93.19,
      mileFromStart: 6,
      segmentKind: 'creek',
      note: 'Primary take-out.',
    },
  ],
  logistics: {
    distanceLabel: '6 miles',
    estimatedPaddleTime: 'About 2 hr to 3 hr',
    shuttle: 'Simple car shuttle',
    permits: 'None noted',
    camping: 'No camping',
    summary: 'Day trip.',
    accessCaveats: ['Parking can fill on weekends.'],
    watchFor: ['Wood after storms.'],
  },
  evidenceNotes: [
    {
      label: 'Ideal gauge',
      value: '300 to 700 cfs',
      note: 'Detailed evidence note.',
      sourceUrl: 'https://example.com/evidence',
    },
  ],
  sourceLinks: [
    {
      label: 'Long-form source',
      url: 'https://example.com/source',
    },
  ],
};

const weather: WeatherSnapshot = {
  observedAt: '2026-05-10T11:15:00Z',
  temperatureF: 67,
  windMph: 8,
  gustMph: 11,
  currentPrecipitationIn: 0,
  next12hPrecipProbabilityMax: 12,
  next12hPrecipitationIn: 0.01,
  next12hPrecipStartsInHours: null,
  next12hWindMphMax: 10,
  next12hStormRisk: false,
  weatherCode: 1,
  conditionLabel: 'Mostly sunny',
  todayHourly: [],
  tomorrow: {
    label: 'Tomorrow',
    startDate: '2026-05-11',
    endDate: '2026-05-11',
    precipProbabilityMax: 20,
    precipitationIn: 0.05,
    windMphMax: 11,
    stormRisk: false,
    weatherCode: 1,
    temperatureHighF: 70,
    temperatureLowF: 51,
  },
  weekend: {
    label: 'Weekend (May 16-May 17)',
    startDate: '2026-05-16',
    endDate: '2026-05-17',
    precipProbabilityMax: 28,
    precipitationIn: 0.08,
    windMphMax: 12,
    stormRisk: false,
    weatherCode: 2,
    temperatureHighF: 72,
    temperatureLowF: 49,
  },
  recentRain24hIn: 0.05,
  recentRain72hIn: 0.2,
  precipitationProbabilityNow: 5,
  rainTimingLabel: 'None',
  weatherSource: 'NWS forecast + station observation',
  rainfallSource: 'NOAA MRMS QPE',
  waterTempSource: null,
};

const gauge: GaugeReading = {
  sourceId: 'usgs-api',
  observedAt: '2026-05-10T11:00:00Z',
  current: 520,
  unit: 'cfs',
  trend: 'steady',
  delta24h: 15,
  changePercent24h: 3,
  recentSamples: [
    {
      observedAt: '2026-05-10T09:00:00Z',
      value: 500,
    },
    {
      observedAt: '2026-05-10T11:00:00Z',
      value: 520,
    },
  ],
  gaugeHeightNow: 4.22,
  dischargeNow: 520,
  waterTempF: 68,
  waterTempObservedAt: '2026-05-10T11:00:00Z',
  gaugeSource: 'USGS Water Data',
  waterTempSource: 'USGS Water Data',
};

describe('api-contract serializers', () => {
  it('keeps source observations separate from generation, temperature samples and forecast periods', () => {
    const scored = scoreRiverCondition({ river: baseRiver, gauge, weather, now: new Date('2026-05-10T12:00:00Z') });
    const weatherObservedAt = '2026-05-10T06:15:00-05:00';
    const summary = serializeSummaryResult({ ...scored, gauge: { ...gauge, waterTempObservedAt: scored.generatedAt },
      weather: { ...weather, observedAt: weatherObservedAt } });
    expect(summary).toMatchObject({ gaugeObservedAt: gauge.observedAt, weatherObservedAt });

    const forecastOnly = serializeSummaryResult({ ...scored, gauge: null, weather: { ...weather, weatherSource: 'NWS forecast' } });
    expect(forecastOnly.gaugeObservedAt).toBeUndefined();
    expect(forecastOnly.weatherObservedAt).toBeUndefined();
    const malformed = serializeSummaryResult({ ...scored, gauge: { ...gauge, observedAt: 'invalid' },
      weather: { ...weather, observedAt: '2026-05-10T11:15:00' } });
    expect(malformed.gaugeObservedAt).toBeUndefined();
    expect(malformed.weatherObservedAt).toBeUndefined();
  });

  it('packs shared no-gauge guidance while retaining mandatory checks and their reasons', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const rows = Array.from({ length: 26 }, (_, i) => {
      const river = { ...baseRiver, slug: 'reach-' + i, name: 'River ' + i };
      const result = scoreRiverCondition({
        river, now, gauge: i === 0 ? gauge : null, weather: { ...weather, temperatureF: 108 }, winterPolicy: false,
      });
      return compactMobileBoardCondition(serializeSummaryResult(result));
    });
    expect(rows[1].summary.cardText).toBe(rows[2].summary.cardText);
    const payload = JSON.parse(JSON.stringify(packMobileConditions(rows)));
    unpackMobileConditions(payload);
    expect(payload.rivers[0].readiness).toMatchObject({ status: 'verify', reviewRequired: true });
    expect(payload.rivers[0].summary.shortExplanation).toContain('heat');
    expect(payload.rivers[1].readiness.status).toBe('withheld');
  });

  it('keeps summary payload homepage-focused while including score breakdown', () => {
    const scored = scoreRiverCondition({
      river: baseRiver,
      gauge,
      weather,
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const summary = serializeSummaryResult(scored);

    expect(summary.river.slug).toBe(baseRiver.slug);
    expect(summary.river.estimatedPaddleTime).toBe('About 2 hr to 3 hr');
    expect(summary.river.logistics?.campingClassification).toBe('none');
    expect(summary.river.difficulty).toBe('moderate');
    expect(summary.river.routeType).toBe('recreational');
    expect(summary.river.putIn?.name).toBe('North Landing');
    expect(summary.river.takeOut?.name).toBe('South Landing');
    expect(summary.sources).toEqual([
      { label: 'USGS', tone: 'usgs' },
      { label: 'Official', tone: 'official' },
    ]);
    expect(summary.summary.cardText).toContain('Within preferred range');
    expect(summary.summary.shortExplanation).toBe('Perfect level • Stable over 24h • mostly sunny');
    expect(summary.summary.rawSignalLine).toBe('Gauge: 520 cfs • Wind: 8 mph • Temp: 67°F');
    expect(summary.summary.gaugeNow).toBe('520 cfs');
    expect(summary.scoreBreakdown?.finalScore).toBe(scored.score);
    expect(summary.scoreBreakdown?.riverQuality).toBeGreaterThan(0);
    expect(summary.liveData.gaugeDetail).toContain('Latest gauge reading');
    expect(summary.liveData.weatherDetail).toContain('Latest weather reading');
    expect('factors' in summary).toBe(false);
    expect('weather' in summary).toBe(false);
    expect('profile' in summary.river).toBe(false);
    expect('sourceLinks' in summary.river).toBe(false);
  });

  it('surfaces reviewed whitewater routes in the API contract', () => {
    const scored = scoreRiverCondition({
      river: {
        ...baseRiver,
        routeType: 'whitewater',
      },
      gauge,
      weather,
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const summary = serializeSummaryResult(scored);
    const detail = serializeDetailResult(scored);

    expect(summary.river.routeType).toBe('whitewater');
    expect(detail.river.routeType).toBe('whitewater');
  });

  it('serializes route safety profiles without requiring every route to have one', () => {
    const scored = scoreRiverCondition({
      river: {
        ...baseRiver,
        safetyProfile: {
          riskLevel: 'caution',
          hazards: ['strainers', 'access_uncertain'],
          safetyNotes: ['Scout access and watch for fresh wood after storms.'],
          reviewStatus: 'reviewed',
        },
      },
      gauge,
      weather,
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const summary = serializeSummaryResult(scored);
    const detail = serializeDetailResult(scored);

    expect(summary.river.safetyProfile).toBeUndefined();
    expect(detail.river.safetyProfile?.hazards).toEqual(['strainers', 'access_uncertain']);

    const unreviewed = serializeDetailResult(
      scoreRiverCondition({
        river: baseRiver,
        gauge,
        weather,
        now: new Date('2026-05-10T12:00:00Z'),
      }),
    );

    expect(unreviewed.river.safetyProfile).toBeUndefined();
  });

  it('strips non-live editorial fields from the detail payload while keeping route logistics', () => {
    const scored = scoreRiverCondition({
      river: baseRiver,
      gauge,
      weather,
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const detail = serializeDetailResult(scored);

    expect(detail.river.estimatedPaddleTime).toBe('About 2 hr to 3 hr');
    expect(detail.river.gaugeSource.provider).toBe('usgs');
    expect(detail.river.gaugeSource.metric).toBe('discharge_cfs');
    expect(detail.river.gaugeSource.detailUrl).toBeUndefined();
    expect(detail.river.profile.idealMin).toBe(300);
    expect(detail.river.profile.tooHigh).toBe(900);
    expect(detail.gauge?.recentSamples).toHaveLength(2);
    expect(detail.scoreBreakdown.riverQuality).toBeGreaterThan(0);
    expect(detail.checklist.length).toBeGreaterThan(0);
    expect(detail.outlooks.length).toBe(2);
    expect('summary' in detail.river).toBe(false);
    expect('statusText' in detail.river).toBe(false);
    expect('sourceLinks' in detail.river).toBe(false);
    expect('evidenceNotes' in detail.river).toBe(false);
    expect(detail.river.logistics?.shuttle).toBe('Simple car shuttle');
    expect(detail.river.logistics?.campingClassification).toBe('none');
    expect(detail.river.accessPoints?.[1]?.note).toBe('Short route access.');
  });

  it('badges American Whitewater threshold evidence separately from the live USGS gauge', () => {
    const scored = scoreRiverCondition({
      river: {
        ...baseRiver,
        state: 'Wisconsin',
        profile: {
          ...baseRiver.profile,
          thresholdSource: {
            label: 'American Whitewater sample gauge info',
            url: 'https://www.americanwhitewater.org/content/River/show-gauge-info/?reachid=999',
            provider: 'american_whitewater',
          },
          thresholdSourceStrength: 'community',
        },
      },
      gauge,
      weather,
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const summary = serializeSummaryResult(scored);

    expect(summary.sources).toEqual([
      { label: 'USGS', tone: 'usgs' },
      { label: 'AW', tone: 'american_whitewater' },
    ]);
  });

  it('serializes proxy routes as planning routes without a score decision', () => {
    const planning = serializePlanningRoute({
      ...baseRiver,
      scoreEligibility: 'planning',
      scoreEligibilityReason: 'proxy_gauge',
      gaugeSource: { ...baseRiver.gaugeSource, kind: 'proxy' },
    });

    expect(planning.river.scoreEligibility).toBe('planning');
    expect(planning.river.scoreEligibilityReason).toBe('proxy_gauge');
    expect(planning.gaugeBandLabel).toBe('Not scored');
    expect(planning.explanation).toContain('do not issue a daily score');
    expect(planning.readiness.reason).toContain('proxy gauge');
    expect(planning.confidence.reasons).toEqual(['Proxy gauge route']);
  });

  it('does not invent a proxy-gauge explanation for same-river planning trips', () => {
    const planning = serializePlanningRoute({ ...baseRiver, scoreEligibility: 'planning' });
    expect(planning.river.scoreEligibility).toBe('planning');
    expect(planning.readiness.status).toBe('withheld');
    expect(planning.gaugeBandLabel).toBe('Not scored');
    expect(planning.readiness.reason).not.toMatch(/proxy/i);
    expect(planning.explanation).not.toMatch(/proxy/i);
    expect(planning.confidence.reasons).toEqual(['Planning-only route']);
    expect(planning.liveData.gauge.detail).toContain('linked station');
    expect(planning.gauge).toBeNull();
  });

  it('serializes every planning route with an independent unavailable weather value', () => {
    const result = serializeRiverGroupResult({
      riverId: 'rum-river',
      routes: [],
      planningRoutes: [
        { ...baseRiver, slug: 'rum-planning-a', scoreEligibility: 'planning' },
        { ...baseRiver, slug: 'rum-planning-b', scoreEligibility: 'planning' },
      ],
    });

    expect(result.routes).toHaveLength(2);
    expect(result.routes.every((route) => route.liveData.overall === 'offline')).toBe(true);
    expect(result.routes.every((route) => route.weather === null)).toBe(true);
  });
});
