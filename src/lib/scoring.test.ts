import { describe, expect, it } from 'vitest';
import { assessmentExpired, expireDetailAssessment, expireSummaryAssessment } from '@paddletoday/api-contract';
import { serializeSnapshotRow } from './api-contract';
import { scoreRiverCondition } from './scoring';
import { conditionZoneIdForRiver } from './condition-zones';
import { isReviewedWaterStation } from './winter-rating';
import { reviewedWaterStations } from '../data/winter-evidence';
import type { GaugeReading, River, WeatherSnapshot } from './types';
import { rivers } from '../data/rivers';
import { scoringCalibrationCases } from '../data/scoring-calibrations';

const baseRiver: River = {
  id: 'test-river',
  slug: 'test-river',
  name: 'Test River',
  reach: 'Demo reach',
  state: 'Minnesota',
  region: 'Test Region',
  summary: 'Summary',
  statusText: 'Status',
  latitude: 44.9,
  longitude: -93.1,
  gaugeSource: {
    id: 'usgs-1',
    provider: 'usgs',
    siteId: '1',
    metric: 'discharge_cfs',
    unit: 'cfs',
    kind: 'direct',
    siteName: 'Test gauge',
  },
  profile: {
    thresholdModel: 'two-sided',
    idealMin: 300,
    idealMax: 700,
    tooLow: 220,
    tooHigh: 900,
    thresholdSource: {
      label: 'Threshold source',
      url: 'https://example.com',
    },
    thresholdSourceStrength: 'community',
    rainfallSensitivity: 'medium',
    seasonMonths: [4, 5, 6, 7, 8, 9],
    seasonNotes: 'Best in warmer months.',
    difficulty: 'easy',
    difficultyNotes: 'Manageable.',
    confidenceNotes: 'Community range.',
  },
  evidenceNotes: [],
  sourceLinks: [],
};

const weather: WeatherSnapshot = {
  observedAt: new Date().toISOString(),
  temperatureF: 68,
  windMph: 7,
  gustMph: 10,
  currentPrecipitationIn: 0,
  next12hPrecipProbabilityMax: 10,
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
    precipProbabilityMax: 15,
    precipitationIn: 0.02,
    windMphMax: 10,
    stormRisk: false,
    weatherCode: 1,
    temperatureHighF: 71,
    temperatureLowF: 52,
  },
  weekend: {
    label: 'Weekend (May 16-May 17)',
    startDate: '2026-05-16',
    endDate: '2026-05-17',
    precipProbabilityMax: 25,
    precipitationIn: 0.08,
    windMphMax: 12,
    stormRisk: false,
    weatherCode: 1,
    temperatureHighF: 72,
    temperatureLowF: 50,
  },
  recentRain24hIn: 0.05,
  recentRain72hIn: 0.2,
  precipitationProbabilityNow: 8,
  rainTimingLabel: 'None',
  weatherSource: 'NWS forecast + station observation',
  rainfallSource: 'NOAA MRMS QPE',
  waterTempSource: null,
};

function makeGauge(current: number, trend: GaugeReading['trend'], delta24h: number): GaugeReading {
  return {
    sourceId: 'usgs-1',
    observedAt: new Date().toISOString(),
    current,
    unit: 'cfs',
    trend,
    delta24h,
    changePercent24h: 5,
    recentSamples: [],
    gaugeHeightNow: null,
    dischargeNow: current,
    waterTempF: 68,
    waterTempObservedAt: '2026-05-10T11:00:00Z',
    gaugeSource: 'USGS Water Data',
    waterTempSource: 'USGS Water Data',
  };
}

function makeRiverGauge(
  river: River,
  current: number,
  trend: GaugeReading['trend'],
  delta24h: number,
  date = '2026-05-10',
): GaugeReading {
  return {
    sourceId: river.gaugeSource.id,
    observedAt: date + 'T11:00:00Z',
    current,
    unit: river.gaugeSource.unit,
    trend,
    delta24h,
    changePercent24h: 5,
    recentSamples: [],
    gaugeHeightNow: river.gaugeSource.unit === 'ft' ? current : null,
    dischargeNow: river.gaugeSource.unit === 'cfs' ? current : null,
    waterTempF: 68,
    waterTempObservedAt: date + 'T11:00:00Z',
    gaugeSource: 'USGS Water Data',
    waterTempSource: 'USGS Water Data',
  };
}

describe('launch safety boundaries', () => {
  const now = new Date('2026-05-10T12:00:00Z');
  const current = { ...weather, observedAt: now.toISOString() };

  it('requires the Yosemite morning stage check even with favorable live discharge', () => {
    const river = rivers.find(r => r.slug === 'merced-river-stoneman-sentinel')!;
    const score = (flow: number) => scoreRiverCondition({
      river, gauge: { ...makeRiverGauge(river, flow, 'steady', 0), gaugeHeightNow: 3 },
      weather: current, now, winterPolicy: false,
    });
    const goodFlow = score(550);
    expect(goodFlow.gaugeBand).toBe('ideal');
    expect(goodFlow.readiness).toMatchObject({ status: 'verify', reviewRequired: true });
    expect(goodFlow.readiness.reason).toContain('8 a.m. Pacific');
    expect(goodFlow.checklist).toContainEqual(expect.objectContaining({
      label: 'Skill and access', status: 'watch', detail: expect.stringContaining('below 7 feet'),
    }));
    expect(goodFlow.score).toBeLessThanOrEqual(74);
    for (const outlook of goodFlow.outlooks) {
      if (outlook.score != null) expect(outlook.score).toBeLessThanOrEqual(74);
    }
    expect(score(1300).readiness.status).toBe('skip');
  });

  it.each([
    ['north-santiam-river-buell-miller-greens', 1400, 'Greens Bridge'],
    ['john-day-river-service-creek-twickenham', 3000, 'permit'],
    ['east-fork-lewis-river-la-center-paradise-point', 1200, 'tide'],
    ['umpqua-river-umpqua-landing-osprey', 2000, 'cyanobacteria'],
  ] as const)('keeps access verification separate from flow on %s', (slug, flow, check) => {
    const river = rivers.find(r => r.slug === slug)!;
    const input = { river, weather: current, now, winterPolicy: false };
    const favorable = scoreRiverCondition({ ...input, gauge: makeRiverGauge(river, flow, 'steady', 0) });
    expect(favorable.gaugeBand).toBe('ideal');
    expect(favorable.readiness).toMatchObject({ status: 'verify', reviewRequired: true });
    expect(favorable.readiness.reason).toContain(check);
    expect(favorable.score).toBeLessThanOrEqual(74);
    for (const outlook of favorable.outlooks) {
      if (outlook.score != null) expect(outlook.score).toBeLessThanOrEqual(74);
    }
    expect(scoreRiverCondition({ ...input, gauge: null }).readiness.status).toBe('withheld');
    const flood = makeRiverGauge(river, 10000, 'steady', 0);
    expect(scoreRiverCondition({ ...input, gauge: flood }).readiness.status).toBe('skip');
  });

  it('only credits observed trend evidence and gives no advantage to missing weather', () => {
    const gauge = makeRiverGauge(baseRiver, 480, 'steady', 0);
    const input = { river: baseRiver, weather: current, now, winterPolicy: false };
    const missing = scoreRiverCondition({ ...input, gauge: null });
    expect(missing.confidence.reasons).not.toContain('Recent gauge trend is available.');
    expect(missing.readiness.status).toBe('withheld');
    const known = scoreRiverCondition({ ...input, gauge });
    const unknown = scoreRiverCondition({ ...input, gauge: { ...gauge, trend: 'unknown' } });
    expect(known.confidence.score).toBe(unknown.confidence.score + 5);
    expect(scoreRiverCondition({ ...input, gauge: { ...gauge, delta24h: null } }).confidence.score).toBe(unknown.confidence.score);
    const absent = scoreRiverCondition({ ...input, gauge, weather: null });
    const stale = scoreRiverCondition({ ...input, gauge, weather: { ...current, observedAt: '2026-05-10T08:00:00Z' } });
    expect(absent.confidence.score).toBe(stale.confidence.score);
  });

  it('takes the larger overlapping rainfall loss once on the Edisto', () => {
    const river = rivers.find(r => r.slug === 'edisto-river-messervy-good-hope')!;
    const at = (recentRain24hIn: number, recentRain72hIn = 2) => scoreRiverCondition({
      river, gauge: makeRiverGauge(river, 4, 'steady', 0), now, winterPolicy: false,
      weather: { ...current, temperatureF: 62, recentRain24hIn, recentRain72hIn },
    }).score;
    expect(at(0.2)).toBe(at(0.19));
    expect(at(0.5)).toBe(at(0.2));
    expect(at(1)).toBeLessThan(at(0.5));
    expect(at(1)).toBe(at(1, 1));
  });

  it('tapers the Prairie one-cfs transition while preserving the published bands', () => {
    const river = rivers.find(r => r.slug === 'prairie-river-county-ccc-prairie-forks')!;
    const at = (flow: number) => scoreRiverCondition({
      river, gauge: makeRiverGauge(river, flow, 'steady', 0), now, weather: current, winterPolicy: false,
    });
    expect(at(59).readiness.status).toBe('skip');
    expect(at(61)).toMatchObject({ gaugeBand: 'ideal', readiness: { status: 'verify' } });
    expect(at(70).readiness.status).toBe('ready');
    for (let flow = 60; flow <= 70; flow++) {
      const gain = at(flow).score - at(flow - 1).score;
      expect(gain).toBeGreaterThanOrEqual(0);
      expect(gain).toBeLessThanOrEqual(8);
    }
  });

  it.each([
    ['badger-mill-creek-old-county-pb-highway-69', 4.74, 4.75, 4.84],
    ['prairie-river-county-c-stanges', 401, 400, 391],
  ] as const)('tapers narrow stage or upper transitions on %s', (slug, limit, preferred, interior) => {
    const river = rivers.find(r => r.slug === slug)!;
    const at = (flow: number) => scoreRiverCondition({
      river, gauge: makeRiverGauge(river, flow, 'steady', 0), now, weather: current, winterPolicy: false,
    });
    expect(at(preferred).score - at(limit).score).toBeLessThanOrEqual(8);
    expect(at(preferred).readiness.status).toBe('verify');
    expect(at(interior).score).toBeGreaterThan(at(preferred).score);
    expect(at(interior).checklist[0].status).toBe('go');
  });

  it.each(['quaboag-river-lucy-stone-route-67', 'quaboag-river-west-warren-route-67'])(
    'blocks flood flow on %s without changing the minimum below it', slug => {
      const river = rivers.find(candidate => candidate.slug === slug)!;
      function at(flow: number, trend: GaugeReading['trend'] = 'steady', delta = 0) {
        return scoreRiverCondition({
          river, gauge: makeRiverGauge(river, flow, trend, delta), weather: current, now, winterPolicy: false,
        });
      }
      expect(at(1839).gaugeBand).toBe('minimum-met');
      expect(at(1839).readiness.status).toBe('verify');
      for (const result of [at(1840), at(1841), at(1840, 'rising', 340), at(1840, 'falling', -340)]) {
        expect(result.gaugeBand).toBe('too-high');
        expect(result.rating).toBe('No-go');
        expect(result.readiness.status).toBe('skip');
        expect(result.readiness.reason).toMatch(/flood flow/i);
        expect(result.outlooks.every(o => o.availability === 'withheld' && o.score == null)).toBe(true);
      }
    }
  );

  function wind(overrides: Partial<WeatherSnapshot>) {
    return scoreRiverCondition({
      river: baseRiver, gauge: makeRiverGauge(baseRiver, 480, 'steady', 0),
      weather: { ...current, ...overrides }, now, winterPolicy: false,
    });
  }
  const gustHour = (time: string) => ({
    time, windGustMph: 38, windMph: 6, isDaytime: true, temperatureF: 72,
    label: 'Hour', precipProbability: 0, precipitationIn: 0, weatherCode: 1, conditionLabel: 'Sunny',
  });

  it.each([
    { windMph: 26, next12hWindMphMax: 6, gustMph: null },
    { next12hWindMphMax: 20 },
    { gustMph: 30 },
    { next12hGustMphMax: 30 },
    { todayHourly: [gustHour('2026-05-10T15:00:00Z')] },
    { next12hWindMphMax: null, windMph: null, gustMph: 30 },
  ])('uses the most severe observed or forecast wind %j', override => {
    const result = wind(override);
    expect(result.readiness.status).toBe('skip');
    expect(result.score).toBeLessThanOrEqual(74);
    expect(result.scoreBreakdown.windAdjustment).toBeLessThan(0);
    expect(result.explanation).toMatch(/skip today because of strong wind/i);
    expect(result.weather).toMatchObject({ ...current, ...override });
  });

  it('flags a fast rise without extrapolating it or applying a second numeric penalty', () => {
    const gauge = makeRiverGauge(baseRiver, 500, 'steady', 0);
    const run = (samples: GaugeReading['recentSamples']) => scoreRiverCondition({
      river: baseRiver, gauge: { ...gauge, recentSamples: samples }, weather: current, now, winterPolicy: false,
    });
    const control = run([]);
    const rise = run([{ observedAt: '2026-05-10T08:00:00Z', value: 275 }]);
    expect(rise.score).toBe(control.score);
    expect(rise.readiness).toMatchObject({ status: 'verify', reviewRequired: true });
    expect(rise.readiness.reason).toMatch(/275 to 500 cfs in 3h/);
    expect(rise.factors.find(f => f.id === 'trend')?.detail).toContain('24h');
    expect(rise.outlooks[0].explanation).not.toMatch(/steady enough/);
    expect(run([
      { observedAt: '2026-05-10T07:59:00Z', value: 150 },
      { observedAt: '2026-05-10T09:00:00Z', value: 150, iceAffected: true },
      { observedAt: '2026-05-10T11:01:00Z', value: 150 },
    ]).readiness.status).toBe('ready');
  });

  it('uses local range for a small stream and avoids percent changes on arbitrary stage datums', () => {
    const small = { ...baseRiver, profile: { ...baseRiver.profile, tooLow: 5, idealMin: 5, idealMax: 50, tooHigh: 80 } };
    const recentSamples = [{ observedAt: '2026-05-10T09:00:00Z', value: 15 }];
    const gauge = { ...makeRiverGauge(small, 27, 'steady', 0), recentSamples };
    const result = scoreRiverCondition({ river: small, gauge, weather: current, now, winterPolicy: false });
    expect(result.readiness.reviewRequired).toBe(true);
    const stage = { ...small, gaugeSource: { ...small.gaugeSource, unit: 'ft' as const, metric: 'gage_height_ft' as const } };
    const level = { ...makeRiverGauge(stage, 7, 'steady', 0), recentSamples: [{ ...recentSamples[0], value: 5 }] };
    expect(scoreRiverCondition({ river: stage, gauge: level, weather: current, now }).readiness.reviewRequired).toBeUndefined();
  });

  it.each([false, true])('keeps a cold station distinct from unknown reach water with winter=%s', winterPolicy => {
    const river = rivers.find(r => r.slug === 'little-pee-dee-carmichaels-huggins')!;
    const gauge = makeRiverGauge(river, 5.5, 'steady', 0);
    const run = (waterTempF: number | null) => scoreRiverCondition({
      river, gauge: { ...gauge, waterTempF }, now, winterPolicy,
      weather: { ...current, timeZone: 'America/New_York', hourlyAir: { start: now.toISOString(), values: Array(24).fill(75) } },
    });
    const cold = run(50);
    expect(cold.readiness).toMatchObject({ status: 'verify', reviewRequired: true });
    expect(cold.readiness.reason).toMatch(/station.*unverified/i);
    expect(cold.score).toBeLessThanOrEqual(74);
    expect(cold.winterTrip?.representative).not.toBe(true);
    expect(run(60).readiness.reviewRequired).toBeUndefined();
    const unknown = run(null);
    expect(unknown.readiness.status).not.toBe('skip');
    expect(unknown.scoreBreakdown.temperatureExplanation).toMatch(/water temperature.*unknown/i);
  });

  it('caps Skip without losing river quality or carrying a clearing storm into tomorrow', () => {
    const result = wind({ next12hStormRisk: true, next12hPrecipStartsInHours: 5, next12hPrecipProbabilityMax: 70 });
    expect(result.readiness.status).toBe('skip');
    expect(result.rating).toBe('No-go');
    expect(result.score).toBe(49);
    expect(result.scoreBreakdown.finalScore).toBe(result.score);
    expect(result.riverQuality).toEqual(wind({}).riverQuality);
    expect(result.outlooks[0].direction).toBe('improving');
    expect(result.outlooks[0].score).toBeGreaterThan(74);
  });

  it.each([{ stormRisk: true, weatherCode: null }, { windMphMax: 20 }, { gustMphMax: 30 }])(
    'keeps a hazardous forecast out of positive tiers %j', hazard => {
      const result = wind({ tomorrow: { ...weather.tomorrow!, ...hazard }, weekend: { ...weather.weekend!, ...hazard } });
      expect(result.readiness.status).toBe('ready');
      for (const outlook of result.outlooks) {
        expect(outlook.rating).toBe('No-go');
        expect(outlook.direction).toBe('worsening');
        expect(outlook.scoreRange?.max).toBeLessThanOrEqual(49);
        expect(outlook.explanation).toContain('Skip this window');
        expect(outlook.scoreRange?.limited).toBe(true);
        expect(outlook.explanation).toContain('scoring limit');
        expect(outlook.scoreRange!.max - outlook.scoreRange!.min).toBeGreaterThanOrEqual(outlook.id === 'weekend' ? 20 : 12);
      }
    }
  );

  it.each([{ temperatureHighF: null }, { windMphMax: NaN }, { precipProbabilityMax: null }])(
    'withholds a dated but incomplete forecast %j', gap => {
      const result = wind({ tomorrow: { ...weather.tomorrow!, ...gap } });
      expect(result.outlooks[0]).toMatchObject({ availability: 'withheld', score: null, direction: 'uncertain' });
    }
  );

  it.each([{ temperatureF: 108 }, { next12hTemperatureHighF: 100 }])('requests a local heat review for %j', heat => {
    const result = wind(heat);
    expect(result.readiness).toMatchObject({ status: 'verify', reviewRequired: true });
    expect(result.readiness.reason).toContain('heat');
    expect(result.score).toBeLessThanOrEqual(74);
    expect(wind({ temperatureF: 99 }).readiness.reviewRequired).toBeUndefined();
  });

  it.each([{ temperatureF: null }, { temperatureF: NaN }, { next12hPrecipProbabilityMax: null },
    { next12hPrecipProbabilityMax: 110 }])('withholds a call missing safety data %j', gap => {
    const result = wind(gap);
    expect(result.readiness.status).toBe('withheld');
    expect(result.score).toBeLessThanOrEqual(74);
    expect(wind({ ...gap, next12hStormRisk: true }).readiness.status).toBe('skip');
  });

  it('handles malformed hourly data and respects genuine zero rain and calm readings', () => {
    const result = wind({ todayHourly: null as unknown as WeatherSnapshot['todayHourly'], gustMph: null,
      windMph: 0, next12hWindMphMax: 0, next12hPrecipProbabilityMax: 0 });
    expect(result.weather?.todayHourly).toEqual([]);
    expect(result.readiness.status).toBe('ready');
  });

  it('distinguishes missing wind from calm and ignores expired or out-of-window gusts', () => {
    const missing = wind({ windMph: null, next12hWindMphMax: null, gustMph: null });
    expect(missing.readiness.status).toBe('withheld');
    expect(missing.scoreBreakdown.windExplanation).toContain('unavailable');
    expect(missing.score).toBeLessThanOrEqual(74);
    const calm = wind({ windMph: 0, next12hWindMphMax: null, gustMph: null,
      todayHourly: [gustHour('2026-05-10T11:00:00Z'), gustHour('2026-05-11T00:00:00Z')] });
    expect(calm.readiness.status).toBe('ready');
    expect(calm.score).toBeGreaterThan(74);
  });
});

describe('scoreRiverCondition', () => {
  it('scores an in-range river as good or strong', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(480, 'steady', 15),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.score).toBeGreaterThanOrEqual(75);
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label === 'Low' || result.confidence.label === 'Medium').toBe(true);
    expect(result.liveData.overall).toBe('live');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.checklist.some((item) => item.label === 'Gauge window')).toBe(true);
    expect(result.outlooks[0]?.availability).toBe('available');
  });

  it('withholds a forecast without a start date while retaining current conditions', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: { ...makeGauge(480, 'steady', 15), observedAt: '2026-05-10T11:00:00Z' },
      weather: { ...weather, observedAt: '2026-05-10T11:15:00Z', tomorrow: { ...weather.tomorrow!, startDate: null } },
      now: new Date('2026-05-10T12:00:00Z'),
    });
    expect(result.liveData.overall).toBe('live');
    expect(result.outlooks.find((outlook) => outlook.id === 'tomorrow')).toMatchObject({
      availability: 'withheld', score: null, explanation: expect.stringContaining('forecast coverage'),
    });
  });

  it('only reaches 100 when gauge and weather are both excellent', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'steady', 0),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
        temperatureF: 72,
        windMph: 4,
        gustMph: 7,
        next12hWindMphMax: 7,
        next12hPrecipProbabilityMax: 0,
        next12hPrecipitationIn: 0,
        next12hStormRisk: false,
        weatherCode: 0,
      },
      now,
    });

    expect(result.score).toBe(100);
    expect(result.rating).toBe('Strong');
  });

  it('pushes a too-low river toward no-go', () => {
    const now = new Date('2026-10-10T12:00:00Z');
    const stormyWeather: WeatherSnapshot = {
      ...weather,
      observedAt: '2026-10-10T11:00:00Z',
      next12hPrecipProbabilityMax: 85,
      next12hPrecipitationIn: 0.45,
      next12hStormRisk: true,
      next12hWindMphMax: 24,
    };

    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(160, 'falling', -90),
        observedAt: '2026-10-10T11:05:00Z',
      },
      weather: stormyWeather,
      now,
    });

    expect(result.score).toBeLessThan(45);
    expect(result.rating).toBe('No-go');
    expect(result.gaugeBand).toBe('too-low');
  });

  it('pulls an ideal-gauge river down when cold rain and wind make the day unattractive', () => {
    const now = new Date('2026-04-01T12:00:00Z');
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'steady', 0),
        observedAt: '2026-04-01T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-04-01T11:15:00Z',
        temperatureF: 31,
        windMph: 7,
        gustMph: 19,
        next12hWindMphMax: 14,
        next12hPrecipProbabilityMax: 72,
        next12hPrecipitationIn: 0.14,
        next12hStormRisk: false,
      },
      now,
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.score).toBeLessThan(75);
  expect(result.rating).toBe('Fair');
    expect(result.factors.find((factor) => factor.id === 'weather')?.detail).toContain('near freezing');
  });

  it('treats cool shoulder-season air as a comfort tradeoff, not a major blocker', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'steady', 0),
        observedAt: '2026-04-25T11:00:00Z',
        waterTempF: 59,
      },
      weather: {
        ...weather,
        observedAt: '2026-04-25T11:15:00Z',
        temperatureF: 56,
      },
      now: new Date('2026-04-25T12:00:00Z'),
    });

    expect(result.scoreBreakdown.temperatureAdjustment).toBe(-1);
    expect(result.scoreBreakdown.temperatureExplanation).toContain('cool but still workable');
  });

  it('does not penalize low-odds rain merely because it is possible later today', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'steady', 0),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
        next12hPrecipProbabilityMax: 19,
        next12hPrecipitationIn: 0,
        next12hPrecipStartsInHours: 6,
        rainTimingLabel: 'Later today',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.scoreBreakdown.rainAdjustment).toBe(0);
    expect(result.scoreBreakdown.rainExplanation).toContain('not treated as a major trip limiter');
  });

  it.each([
    [null, 2.5, '2.5 in the last 72h', '24h'],
    [null, 1.5, '1.5 in the last 72h', '24h'],
    [0.6, null, '0.6 in the last 24h', '72h'],
  ] as const)('uses only measured rain totals (%s, %s) in the explanation', (recentRain24hIn, recentRain72hIn, measured, missing) => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: { ...makeGauge(500, 'steady', 0), observedAt: '2026-05-10T11:00:00Z' },
      weather: { ...weather, observedAt: '2026-05-10T11:15:00Z', recentRain24hIn, recentRain72hIn },
      now: new Date('2026-05-10T12:00:00Z'),
    });
    expect(result.scoreBreakdown.rainAdjustment).toBeLessThan(0);
    expect(result.scoreBreakdown.rainExplanation).toContain(measured);
    expect(result.scoreBreakdown.rainExplanation).not.toContain(missing);
  });

  it('reports the numerical effect of an imminent-rain score cap', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'steady', 0),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
        temperatureF: 72,
        windMph: 4,
        gustMph: 7,
        next12hWindMphMax: 7,
        next12hPrecipProbabilityMax: 70,
        next12hPrecipitationIn: 0.2,
        next12hPrecipStartsInHours: 2,
        rainTimingLabel: 'Imminent',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const breakdown = result.scoreBreakdown;
    const displayedTotal =
      breakdown.riverQuality +
      breakdown.windAdjustment +
      breakdown.temperatureAdjustment +
      breakdown.rainAdjustment +
      breakdown.comfortAdjustment +
      (breakdown.finalScore - breakdown.rawTripScore);

    expect(breakdown.rawTripScore).toBeGreaterThan(65);
    expect(breakdown.finalScore).toBe(65);
    expect(breakdown.finalScore - breakdown.rawTripScore).toBeLessThan(0);
    expect(displayedTotal).toBe(breakdown.finalScore);
    expect(breakdown.capReasons).toContain("Heavy rain or storms likely soon limit today's score to 65 or lower.");
  });

  it('does not cap the score for low-probability rain merely because it starts soon', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'steady', 0),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
        temperatureF: 72,
        windMph: 4,
        gustMph: 7,
        next12hWindMphMax: 7,
        next12hPrecipProbabilityMax: 26,
        next12hPrecipitationIn: 0.02,
        next12hPrecipStartsInHours: 1,
        next12hStormRisk: false,
        rainTimingLabel: 'Imminent',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.score).toBe(result.scoreBreakdown.rawTripScore);
    expect(result.score).toBeGreaterThan(65);
    expect(result.scoreBreakdown.capReasons).not.toContain(
      "Heavy rain or storms likely soon limit today's score to 65 or lower."
    );
  });

  it('does not show a score limit reason when the score was already below that limit', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(230, 'steady', 0),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
        temperatureF: 72,
        windMph: 4,
        gustMph: 7,
        next12hWindMphMax: 7,
        next12hPrecipProbabilityMax: 80,
        next12hPrecipitationIn: 0.35,
        next12hPrecipStartsInHours: 1,
        next12hStormRisk: false,
        rainTimingLabel: 'Imminent',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.scoreBreakdown.rawTripScore).toBeLessThanOrEqual(65);
    expect(result.score).toBe(result.scoreBreakdown.rawTripScore);
    expect(result.scoreBreakdown.capReasons).not.toContain(
      "Heavy rain or storms likely soon limit today's score to 65 or lower."
    );
  });

  it('marks stale gauge data as degraded and lowers confidence', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(480, 'steady', 15),
        observedAt: '2026-05-10T05:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:30:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.liveData.overall).toBe('degraded');
    expect(result.liveData.gauge.state).toBe('stale');
    expect(result.confidence.label).toBe('Low');
    expect(result.score).toBeLessThanOrEqual(49);
    expect(result.rating).toBe('No-go');
    expect(result.outlooks.every((outlook) => outlook.availability === 'withheld')).toBe(true);
    expect(result.scoreBreakdown.capReasons).toContain(
      "Stale gauge data limits today's score to 49 until a current river reading is available."
    );
    expect(result.factors.some((factor) => factor.id === 'live-data' && factor.impact === 'warning')).toBe(true);
    expect(result.explanation).toContain('cautious estimate');
  });

  it('uses a longer freshness window for MN DNR hourly river-level gauges', () => {
    const dnrRiver: River = {
      ...baseRiver,
      gaugeSource: {
        ...baseRiver.gaugeSource,
        id: 'mn-dnr-1',
        provider: 'mn_dnr',
      },
    };

    const result = scoreRiverCondition({
      river: dnrRiver,
      gauge: {
        ...makeGauge(480, 'unknown', 0),
        sourceId: 'mn-dnr-1',
        delta24h: null,
        changePercent24h: null,
        observedAt: '2026-05-10T07:00:00Z',
        gaugeSource: 'MN DNR River Levels',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:30:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.liveData.gauge.state).toBe('live');
    expect(result.liveData.overall).toBe('live');
  });

  it('uses MN DNR interpretation as a modest river-quality input when available', () => {
    const dnrRiver: River = {
      ...baseRiver,
      gaugeSource: {
        ...baseRiver.gaugeSource,
        id: 'mn-dnr-1',
        provider: 'mn_dnr',
      },
    };
    const now = new Date('2026-05-10T12:00:00Z');
    const baseGauge = {
      ...makeGauge(500, 'steady', 0),
      sourceId: 'mn-dnr-1',
      observedAt: '2026-05-10T11:00:00Z',
      gaugeSource: 'MN DNR River Levels',
    };

    const withoutInterpretation = scoreRiverCondition({
      river: dnrRiver,
      gauge: baseGauge,
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    const withMediumInterpretation = scoreRiverCondition({
      river: dnrRiver,
      gauge: {
        ...baseGauge,
        gaugeInterpretation: 'Medium',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(withMediumInterpretation.riverQuality).toBe(withoutInterpretation.riverQuality + 4);
    expect(withMediumInterpretation.factors.find((factor) => factor.id === 'dnr-interpretation')).toMatchObject({
      value: 'Medium',
      impact: 'positive',
    });
  });

  it('penalizes a DNR Scrapable interpretation without changing the route band model', () => {
    const dnrRiver: River = {
      ...baseRiver,
      gaugeSource: {
        ...baseRiver.gaugeSource,
        id: 'mn-dnr-1',
        provider: 'mn_dnr',
      },
    };

    const result = scoreRiverCondition({
      river: dnrRiver,
      gauge: {
        ...makeGauge(500, 'steady', 0),
        sourceId: 'mn-dnr-1',
        observedAt: '2026-05-10T11:00:00Z',
        gaugeSource: 'MN DNR River Levels',
        gaugeInterpretation: 'Scrapable',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.factors.find((factor) => factor.id === 'dnr-interpretation')).toMatchObject({
      value: 'Scrapable',
      impact: 'negative',
    });
    expect(result.scoreBreakdown.riverQualityExplanation).toContain('extra low-water penalty');
    expect(result.rating).toBe('No-go');
    expect(result.score).toBeLessThanOrEqual(49);
  });

  it('prevents missing weather and cold water from producing an affirmative rating', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const gauge = {
      ...makeGauge(500, 'steady', 0),
      observedAt: '2026-05-10T11:00:00Z',
      waterTempF: 40,
    };

    const missingWeather = scoreRiverCondition({ river: baseRiver, gauge, weather: null, now });
    expect(missingWeather.score).toBeLessThanOrEqual(74);
    expect(missingWeather.rating).toBe('Fair');
    expect(missingWeather.readiness.status).toBe('withheld');
    expect(missingWeather.scoreBreakdown.capReasons).toContain(
      "Weather data is unavailable, so today's score is limited to 74 or lower."
    );

    const coldWater = scoreRiverCondition({
      river: baseRiver,
      gauge,
      weather: { ...weather, observedAt: '2026-05-10T11:15:00Z' },
      now,
    });
    expect(coldWater.score).toBeLessThanOrEqual(74);
    expect(coldWater.rating).toBe('Fair');
    expect(coldWater.scoreBreakdown.temperatureExplanation).toContain('unverified');
    expect(coldWater.readiness.reviewRequired).toBe(true);
  });

  it("recomputes tomorrow from forecast conditions instead of carrying today's weather score", () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const gauge = { ...makeGauge(500, 'steady', 0), observedAt: '2026-05-10T11:00:00Z' };
    const clearToday = { ...weather, observedAt: '2026-05-10T11:15:00Z' };
    const stormyToday = {
      ...clearToday,
      next12hStormRisk: true,
      next12hPrecipProbabilityMax: 100,
      next12hPrecipitationIn: 1,
      next12hPrecipStartsInHours: 1,
      rainTimingLabel: 'Imminent' as const,
    };

    const clearResult = scoreRiverCondition({ river: baseRiver, gauge, weather: clearToday, now });
    const stormyResult = scoreRiverCondition({ river: baseRiver, gauge, weather: stormyToday, now });
    const clearTomorrow = clearResult.outlooks.find((outlook) => outlook.id === 'tomorrow');
    const stormyTomorrow = stormyResult.outlooks.find((outlook) => outlook.id === 'tomorrow');

    expect(clearResult.score).not.toBe(stormyResult.score);
    expect(clearTomorrow?.score).toBe(stormyTomorrow?.score);
    expect(clearTomorrow?.rating).toBe(stormyTomorrow?.rating);
  });

  it('keeps an unknown gauge trend uncertain in both forecast horizons', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: { ...makeGauge(500, 'unknown', 0), observedAt: '2026-05-10T11:00:00Z' },
      weather: { ...weather, observedAt: '2026-05-10T11:15:00Z' },
      now,
    });
    for (const outlook of result.outlooks) {
      expect(outlook.availability).toBe('available');
      expect(outlook.direction).toBe('uncertain');
      expect(outlook.explanation).toContain('Not enough recent gauge history');
      expect(outlook.explanation).not.toMatch(/Gauge is (falling|steady|still rising)/);
    }
  });

  it('marks missing gauge data as offline instead of treating it as a normal low-confidence score', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: null,
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:45:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.liveData.overall).toBe('offline');
    expect(result.liveData.gauge.state).toBe('unavailable');
    expect(result.confidence.label).toBe('Low');
    expect(result.explanation).toContain('manual check');
    expect(result.outlooks.every((outlook) => outlook.availability === 'withheld')).toBe(true);
  });

  it('scores the middle of the ideal band higher than the edge of the ideal band', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const centered = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'steady', 8),
        observedAt: '2026-05-10T11:40:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:45:00Z',
      },
      now,
    });

    const edge = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(305, 'steady', 8),
        observedAt: '2026-05-10T11:40:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:45:00Z',
      },
      now,
    });

    expect(centered.gaugeBand).toBe('ideal');
    expect(edge.gaugeBand).toBe('ideal');
    expect(centered.score).toBeGreaterThan(edge.score);
  });

  it('treats high-shoulder water as meaningfully worse than ideal water before the hard high threshold', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const ideal = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'steady', 8),
        observedAt: '2026-05-10T11:40:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:45:00Z',
      },
      now,
    });

    const highShoulder = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(820, 'rising', 90),
        observedAt: '2026-05-10T11:40:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:45:00Z',
      },
      now,
    });

    expect(highShoulder.gaugeBand).toBe('high-shoulder');
    expect(highShoulder.score).toBeLessThan(ideal.score);
  expect(highShoulder.rating === 'Fair' || highShoulder.rating === 'No-go').toBe(true);
  });

  it('keeps gauge quality continuous across normal and collapsed threshold boundaries', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const scoreAt = (river: River, current: number) => scoreRiverCondition({
      river,
      gauge: { ...makeGauge(current, 'steady', 0), observedAt: '2026-05-10T11:40:00Z' },
      weather: { ...weather, observedAt: '2026-05-10T11:45:00Z' },
      now,
    }).riverQuality;
    const collapsed: River = {
      ...baseRiver,
      profile: { ...baseRiver.profile, tooLow: 300, tooHigh: 700 },
    };
    const epsilon = 0.001;

    for (const [river, boundary] of [
      [baseRiver, 220],
      [baseRiver, 300],
      [baseRiver, 700],
      [baseRiver, 900],
      [collapsed, 300],
      [collapsed, 700],
    ] as const) {
      expect(Math.abs(scoreAt(river, boundary - epsilon) - scoreAt(river, boundary))).toBeLessThanOrEqual(1);
      expect(Math.abs(scoreAt(river, boundary + epsilon) - scoreAt(river, boundary))).toBeLessThanOrEqual(1);
    }
  });

  it('penalizes a rapid rise more than a mild rise at the same gauge position', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const scoreRising = (delta24h: number, changePercent24h: number) => scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(500, 'rising', delta24h),
        changePercent24h,
        observedAt: '2026-05-10T11:40:00Z',
      },
      weather: { ...weather, observedAt: '2026-05-10T11:45:00Z' },
      now,
    });

    const mild = scoreRising(35, 8);
    const rapid = scoreRising(200, 40);
    expect(rapid.riverQuality).toBeLessThan(mild.riverQuality);
    expect(rapid.factors.find((factor) => factor.id === 'trend')?.detail).toContain('rapid change');
    expect(rapid.outlooks.find((outlook) => outlook.id === 'tomorrow')?.score)
      .toBeLessThan(mild.outlooks.find((outlook) => outlook.id === 'tomorrow')?.score ?? Infinity);
  });

  it('exposes threshold evidence quality as an explainable factor', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(480, 'steady', 15),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(thresholdFactor?.value).toBe('Community numeric guidance');
    expect(thresholdFactor?.impact).toBe('warning');
    expect(thresholdFactor?.detail).toContain('community trip reports');
  });

  it('gives stronger confidence to official thresholds than community thresholds', () => {
    const officialRiver: River = {
      ...baseRiver,
      profile: {
        ...baseRiver.profile,
        thresholdSourceStrength: 'official',
      },
    };

    const communityResult = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(480, 'steady', 15),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const officialResult = scoreRiverCondition({
      river: officialRiver,
      gauge: {
        ...makeGauge(480, 'steady', 15),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(officialResult.confidence.score).toBeGreaterThan(communityResult.confidence.score);
    expect(officialResult.confidence.reasons).toContain(
      'Range comes from an official source.'
    );
  });

  it('applies a difficulty penalty to hard technical rivers even when flow is in range', () => {
    const hardRiver: River = {
      ...baseRiver,
      profile: {
        ...baseRiver.profile,
        difficulty: 'hard',
        difficultyNotes: 'Technical creek run.',
      },
    };

    const easyResult = scoreRiverCondition({
      river: baseRiver,
      gauge: {
        ...makeGauge(480, 'steady', 15),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const hardResult = scoreRiverCondition({
      river: hardRiver,
      gauge: {
        ...makeGauge(480, 'steady', 15),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const difficultyFactor = hardResult.factors.find((factor) => factor.id === 'difficulty');
    expect(hardResult.score).toBeLessThan(easyResult.score);
    expect(difficultyFactor?.impact).toBe('warning');
    expect(hardResult.explanation).toContain('needs more margin');
  });

  it('treats minimum-only guidance as workable but capped below a full two-sided strong-day call', () => {
    const minimumOnlyRiver: River = {
      ...baseRiver,
      profile: {
        ...baseRiver.profile,
        thresholdModel: 'minimum-only',
        idealMin: undefined,
        idealMax: undefined,
        tooLow: 200,
        tooHigh: undefined,
        thresholdSourceStrength: 'community',
      },
    };

    const result = scoreRiverCondition({
      river: minimumOnlyRiver,
      gauge: {
        ...makeGauge(320, 'steady', 12),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.gaugeBand).toBe('minimum-met');
    expect(result.score).toBeLessThanOrEqual(74);
    expect(result.rating).toBe('Fair');
    expect(result.readiness.status).toBe('verify');
    expect(result.confidence.label).toBe('Medium');
    expect(result.explanation).toContain('minimum level');
  });

  it('drops minimum-only rivers below minimum into no-go territory', () => {
    const minimumOnlyRiver: River = {
      ...baseRiver,
      profile: {
        ...baseRiver.profile,
        thresholdModel: 'minimum-only',
        idealMin: undefined,
        idealMax: undefined,
        tooLow: 200,
        tooHigh: undefined,
      },
    };

    const result = scoreRiverCondition({
      river: minimumOnlyRiver,
      gauge: {
        ...makeGauge(140, 'falling', -25),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.gaugeBand).toBe('too-low');
    expect(result.rating).toBe('No-go');
    expect(result.readiness.status).toBe('skip');
  });

  it('withholds weekend outlooks for minimum-only rivers even when today is scoreable', () => {
    const minimumOnlyRiver: River = {
      ...baseRiver,
      profile: {
        ...baseRiver.profile,
        thresholdModel: 'minimum-only',
        idealMin: undefined,
        idealMax: undefined,
        tooLow: 200,
        tooHigh: undefined,
      },
    };

    const result = scoreRiverCondition({
      river: minimumOnlyRiver,
      gauge: {
        ...makeGauge(320, 'steady', 12),
        observedAt: '2026-05-10T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    const weekend = result.outlooks.find((outlook) => outlook.id === 'weekend');
    expect(weekend?.availability).toBe('withheld');
    expect(weekend?.explanation).toContain('low-water mark');
  });

  it('withholds unreviewed proxy readings even at a matching station', () => {
    const river: River = {
      ...baseRiver,
      fallbackGaugeSources: [{ ...baseRiver.gaugeSource, id: 'proxy-fallback', kind: 'proxy' }],
    };
    const result = scoreRiverCondition({
      river,
      gauge: { ...makeGauge(500, 'steady', 0), sourceId: 'proxy-fallback', observedAt: '2026-05-10T11:00:00Z' },
      weather: { ...weather, observedAt: '2026-05-10T11:15:00Z' },
      now: new Date('2026-05-10T12:00:00Z'),
    });

    expect(result.confidence.reasons).not.toContain('Direct gauge available.');
    expect(result.gaugeContext?.reason).toBe('incompatible');
    expect(result.readiness.status).toBe('withheld');
  });

  it('returns directional outlook ranges instead of false point precision', () => {
    const result = scoreRiverCondition({
      river: baseRiver,
      gauge: { ...makeGauge(500, 'steady', 0), observedAt: '2026-05-10T11:00:00Z' },
      weather: { ...weather, observedAt: '2026-05-10T11:15:00Z' },
      now: new Date('2026-05-10T12:00:00Z'),
    });
    const tomorrow = result.outlooks.find((outlook) => outlook.id === 'tomorrow');

    expect(tomorrow).toMatchObject({ availability: 'available', direction: expect.any(String) });
    expect(tomorrow?.scoreRange?.min).toBeLessThan(tomorrow?.score ?? 0);
    expect(tomorrow?.scoreRange?.max).toBeGreaterThanOrEqual(tomorrow?.score ?? 0);
    expect(tomorrow?.scoreRange?.max).toBeLessThanOrEqual(100);
  });
});

describe('seed river calibration', () => {
const cannon = rivers.find((river) => river.slug === 'cannon-river-welch');
const straight = rivers.find((river) => river.slug === 'straight-river-faribault');
const wolfRiver = rivers.find((river) => river.slug === 'wolf-river-lily-hollister');
const redCedarRiver = rivers.find((river) => river.slug === 'red-cedar-river-menomonie-dunnville');
const stCroixFox70 = rivers.find((river) => river.slug === 'st-croix-river-fox-highway-70');
const rumRiver = rivers.find((river) => river.slug === 'rum-river-martins-north-county-park');
const saukRiver = rivers.find((river) => river.slug === 'sauk-river-frogtown-miller-landing');
const snakeRiver = rivers.find((river) => river.slug === 'snake-river-county-road-3-mora');
const northForkCrow = rivers.find((river) => river.slug === 'north-fork-crow-river-riverside-dayton');
const minnehahaCreek = rivers.find((river) => river.slug === 'minnehaha-creek-grays-bay-longfellow-lagoon');
const cloquetRiver = rivers.find((river) => river.slug === 'cloquet-river-indian-lake-bear-lake-road');
const zumbro = rivers.find((river) => river.slug === 'zumbro-river-falls');
const blackHawk = rivers.find((river) => river.slug === 'black-hawk-creek-hudson-waterloo');
  const riceCreek = rivers.find((river) => river.slug === 'rice-creek-peltier-to-long-lake');
  const kettle = rivers.find((river) => river.slug === 'kettle-river-lower-kettle-5-to-6');
  const upperIowa = rivers.find((river) => river.slug === 'upper-iowa-river-cattle-creek-malanaphy');
  const sugarRiver = rivers.find((river) => river.slug === 'sugar-river-belleville-county-x');
  const sugarRiverCountyEe = rivers.find((river) => river.slug === 'sugar-river-county-road-x-county-road-ee');
  const blackHawkDownstream = rivers.find((river) => river.slug === 'black-hawk-creek-ranchero-hope-martin');
  const barkRiver = rivers.find((river) => river.slug === 'bark-river-highway-164-to-merton-millpond');
  const kickapoo = rivers.find((river) => river.slug === 'kickapoo-river-ontario-rockton');
  const upperIowaDecorah = rivers.find((river) => river.slug === 'upper-iowa-river-trout-run-lower-dam');
  const now = new Date('2026-05-10T12:00:00Z');

  it('keeps Cannon near 310 cfs inside the ideal band', () => {
    expect(cannon).toBeDefined();

    const result = scoreRiverCondition({
      river: cannon as River,
      gauge: makeRiverGauge(cannon as River, 310, 'steady', 5),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
  });

  it('treats Straight around 1,500 cfs as a high-shoulder day instead of ideal', () => {
    expect(straight).toBeDefined();

    const result = scoreRiverCondition({
      river: straight as River,
      gauge: makeRiverGauge(straight as River, 1500, 'rising', 125),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('high-shoulder');
    expect(result.score).toBeLessThan(80);
  });

  it('keeps Zumbro at 5.5 ft in the low shoulder rather than too low', () => {
    expect(zumbro).toBeDefined();

    const result = scoreRiverCondition({
      river: zumbro as River,
      gauge: makeRiverGauge(zumbro as River, 5.5, 'steady', 0),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('low-shoulder');
  expect(result.rating === 'Fair' || result.rating === 'No-go').toBe(true);
  });

  it('keeps Black Hawk Creek inside the official DNR range with high confidence but technical caution', () => {
    expect(blackHawk).toBeDefined();

    const result = scoreRiverCondition({
      river: blackHawk as River,
      gauge: makeRiverGauge(blackHawk as River, 300, 'steady', 0),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    const difficultyFactor = result.factors.find((factor) => factor.id === 'difficulty');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.confidence.label === 'Medium' || result.confidence.label === 'High').toBe(true);
    expect(thresholdFactor?.value).toBe('Official numeric guidance');
    expect(difficultyFactor?.impact).toBe('warning');
  });

  it('treats Rice Creek inside the RCWD band as an official same-day call', () => {
    expect(riceCreek).toBeDefined();

    const result = scoreRiverCondition({
      river: riceCreek as River,
      gauge: makeRiverGauge(riceCreek as River, 7.1, 'steady', 0),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.confidence.label === 'Medium' || result.confidence.label === 'High').toBe(true);
    expect(thresholdFactor?.value).toBe('Official numeric guidance');
  });

  it('keeps Rice Creek out of the 90s on a cold rainy day even when the gauge is ideal', () => {
    expect(riceCreek).toBeDefined();

    const result = scoreRiverCondition({
      river: riceCreek as River,
      gauge: makeRiverGauge(riceCreek as River, 7.27, 'steady', -0.02, '2026-04-01'),
      weather: {
        ...weather,
        observedAt: '2026-04-01T11:15:00Z',
        temperatureF: 31,
        windMph: 7,
        gustMph: 19,
        next12hWindMphMax: 14.4,
        next12hPrecipProbabilityMax: 73,
        next12hPrecipitationIn: 0.144,
        next12hStormRisk: false,
      },
      now: new Date('2026-04-01T12:00:00Z'),
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.score).toBeLessThan(90);
  expect(result.rating).toBe('Fair');
    expect(result.checklist.find((item) => item.label === 'Weather window')?.status).toBe('watch');
  });

  it('does not suggest an alternate launch on Rice Creek during dangerous gusts', () => {
    expect(riceCreek).toBeDefined();

    const result = scoreRiverCondition({
      river: riceCreek as River,
      gauge: {
        ...makeRiverGauge(riceCreek as River, 6.47, 'steady', 0.02),
        observedAt: '2026-07-21T11:00:00Z',
        waterTempObservedAt: '2026-07-21T11:00:00Z',
      },
      weather: {
        ...weather,
        observedAt: '2026-07-21T11:00:00Z',
        temperatureF: 90,
        windMph: 15,
        gustMph: 31,
        next12hWindMphMax: 15,
        next12hPrecipProbabilityMax: 20,
        next12hPrecipitationIn: 0.08,
        recentRain24hIn: 0.5,
        recentRain72hIn: 0.7,
      },
      now: new Date('2026-07-21T12:00:00Z'),
    });

    expect(result.score).toBe(49);
    expect(result.rating).toBe('No-go');
    expect(result.readiness.status).toBe('skip');
    expect(result.explanation).toContain('Skip today');
    expect(result.explanation).not.toMatch(/paddleable today|Baldwin Lake/);
  });

  it('treats the lower Kettle inside the AW band as an in-play mixed-source call', () => {
    expect(kettle).toBeDefined();

    const result = scoreRiverCondition({
      river: kettle as River,
      gauge: makeRiverGauge(kettle as River, 8.1, 'steady', 0.2),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(thresholdFactor?.value).toBe('Mixed-source numeric guidance');
  });

  it('treats the consolidated Upper Iowa family route around 290 cfs as an ideal-band call', () => {
    expect(upperIowa).toBeDefined();

    const result = scoreRiverCondition({
      river: upperIowa as River,
      gauge: makeRiverGauge(upperIowa as River, 290, 'steady', 20),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label).toBe('Medium');
  });

  it('treats Wolf River around 500 cfs as the intended ideal-window call', () => {
    expect(wolfRiver).toBeDefined();

    const result = scoreRiverCondition({
      river: wolfRiver as River,
      gauge: makeRiverGauge(wolfRiver as River, 500, 'steady', 20, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label).not.toBe('Low');
  });

  it('treats Red Cedar near 6.7 ft as the intended same-route sweet spot without overstating the source quality', () => {
    expect(redCedarRiver).toBeDefined();

    const result = scoreRiverCondition({
      river: redCedarRiver as River,
      gauge: makeRiverGauge(redCedarRiver as River, 6.7, 'steady', 0.08, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label === 'Low' || result.confidence.label === 'Medium').toBe(true);
    expect(thresholdFactor?.value).toBe('Community numeric guidance');
  });

  it('treats St. Croix Fox to Highway 70 above 1000 cfs as minimum-met rather than a fully calibrated sweet spot', () => {
    expect(stCroixFox70).toBeDefined();

    const result = scoreRiverCondition({
      river: stCroixFox70 as River,
      gauge: makeRiverGauge(stCroixFox70 as River, 1100, 'steady', 30, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    expect(result.gaugeBand).toBe('minimum-met');
    expect(result.rating).toBe('Fair');
    expect(result.score).toBeLessThanOrEqual(74);
  });

  it('keeps Taylors Falls to Osceola paddleable when the river is comfortably above its official floor', () => {
    const calibrationCase = scoringCalibrationCases.find(
      (item) => item.id === '2026-04-25-st-croix-interstate-osceola'
    );
    const river = rivers.find((item) => item.slug === calibrationCase?.routeSlug);
    expect(calibrationCase).toBeDefined();
    expect(river).toBeDefined();

    const result = scoreRiverCondition({
      river: river as River,
      gauge: calibrationCase?.gauge ?? null,
      weather: calibrationCase?.weather ?? null,
      now: new Date(calibrationCase?.now ?? '2026-04-25T17:23:00Z'),
    });

    expect(result.gaugeBand).toBe(calibrationCase?.expected.gaugeBand);
    expect(result.score).toBeGreaterThanOrEqual(calibrationCase?.expected.scoreMin ?? 0);
    expect(result.score).toBeLessThanOrEqual(calibrationCase?.expected.scoreMax ?? 100);
    expect(result.rating).toBe(calibrationCase?.expected.rating);
  });

  it('treats Rum River inside the official DNR medium band as a high-confidence in-range call', () => {
    expect(rumRiver).toBeDefined();

    const result = scoreRiverCondition({
      river: rumRiver as River,
      gauge: makeRiverGauge(rumRiver as River, 1400, 'steady', 80, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label === 'Medium' || result.confidence.label === 'High').toBe(true);
    expect(thresholdFactor?.value).toBe('Official numeric guidance');
  });

  it('treats Sauk River inside the DNR medium band as the intended easy-day window', () => {
    expect(saukRiver).toBeDefined();

    const result = scoreRiverCondition({
      river: saukRiver as River,
      gauge: makeRiverGauge(saukRiver as River, 15.9, 'steady', 0.2, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label === 'Medium' || result.confidence.label === 'High').toBe(true);
  });

  it('treats Snake River in the DNR medium band as a supported same-day call with storm sensitivity', () => {
    expect(snakeRiver).toBeDefined();

    const result = scoreRiverCondition({
      river: snakeRiver as River,
      gauge: makeRiverGauge(snakeRiver as River, 4, 'steady', 0.3, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label === 'Medium' || result.confidence.label === 'High').toBe(true);
    expect(thresholdFactor?.value).toBe('Official numeric guidance');
  });

  it('treats North Fork Crow inside the DNR medium band as a supported long-day call', () => {
    expect(northForkCrow).toBeDefined();

    const result = scoreRiverCondition({
      river: northForkCrow as River,
      gauge: makeRiverGauge(northForkCrow as River, 1020, 'steady', 35, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label === 'Medium' || result.confidence.label === 'High').toBe(true);
    expect(thresholdFactor?.value).toBe('Official numeric guidance');
  });

  it('treats Minnehaha Creek inside the official MCWD band as an official in-range call', () => {
    expect(minnehahaCreek).toBeDefined();

    const result = scoreRiverCondition({
      river: minnehahaCreek as River,
      gauge: makeRiverGauge(minnehahaCreek as River, 110, 'steady', 8, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label === 'Medium' || result.confidence.label === 'High').toBe(true);
    expect(thresholdFactor?.value).toBe('Official numeric guidance');
  });

  it('treats Cloquet River inside the current Brimson DNR stage band as ideal', () => {
    expect(cloquetRiver).toBeDefined();

    const result = scoreRiverCondition({
      river: cloquetRiver as River,
      gauge: makeRiverGauge(cloquetRiver as River, 1488, 'steady', 0.1, '2026-06-10'),
      weather: {
        ...weather,
        observedAt: '2026-06-10T11:15:00Z',
      },
      now: new Date('2026-06-10T12:00:00Z'),
    });

    const thresholdFactor = result.factors.find((factor) => factor.id === 'threshold-quality');
    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating === 'Good' || result.rating === 'Strong').toBe(true);
    expect(result.confidence.label === 'Medium' || result.confidence.label === 'High').toBe(true);
    expect(thresholdFactor?.value).toBe('Official numeric guidance');
  });

  it('treats Sugar River Belleville inside the corridor ladder as an ideal easy-day candidate', () => {
    expect(sugarRiver).toBeDefined();

    const result = scoreRiverCondition({
      river: sugarRiver as River,
      gauge: makeRiverGauge(sugarRiver as River, 95, 'steady', 4),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.rating).toBe('Strong');
  });

  it('treats the lower Sugar River segment above 60 cfs as another minimum-met day rather than a calibrated sweet spot', () => {
    expect(sugarRiverCountyEe).toBeDefined();

    const result = scoreRiverCondition({
      river: sugarRiverCountyEe as River,
      gauge: makeRiverGauge(sugarRiverCountyEe as River, 95, 'steady', 4),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('minimum-met');
    expect(result.score).toBeLessThanOrEqual(74);
    expect(result.rating).toBe('Fair');
  });

  it('keeps the downstream Black Hawk reach inside the official DNR range with a high-confidence but conservative call', () => {
    expect(blackHawkDownstream).toBeDefined();

    const result = scoreRiverCondition({
      river: blackHawkDownstream as River,
      gauge: makeRiverGauge(blackHawkDownstream as River, 240, 'steady', 0),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.confidence.label).toBe('High');
    expect(result.checklist.some((item) => item.label === 'Skill and access')).toBe(true);
  });

  it('treats Bark River IV above 55 cfs as minimum-met rather than a fully calibrated sweet-spot call', () => {
    expect(barkRiver).toBeDefined();

    const result = scoreRiverCondition({
      river: barkRiver as River,
      gauge: makeRiverGauge(barkRiver as River, 88, 'steady', 6),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('minimum-met');
    expect(result.outlooks.find((outlook) => outlook.id === 'weekend')?.availability).toBe('withheld');
    expect(result.score).toBeLessThanOrEqual(74);
    expect(result.rating).toBe('Fair');
  });

  it('treats Kickapoo in the 70 to 100 cfs sweet spot as ideal while keeping the route guarded', () => {
    expect(kickapoo).toBeDefined();

    const result = scoreRiverCondition({
      river: kickapoo as River,
      gauge: makeRiverGauge(kickapoo as River, 82, 'steady', 6),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('ideal');
    expect(result.checklist.some((item) => item.label === 'Skill and access')).toBe(true);
  });

  it('treats the Decorah Upper Iowa reach above 150 cfs as in play without claiming a calibrated sweet spot', () => {
    expect(upperIowaDecorah).toBeDefined();

    const result = scoreRiverCondition({
      river: upperIowaDecorah as River,
      gauge: makeRiverGauge(upperIowaDecorah as River, 240, 'steady', 10),
      weather: {
        ...weather,
        observedAt: '2026-05-10T11:15:00Z',
      },
      now,
    });

    expect(result.gaugeBand).toBe('minimum-met');
    expect(result.rating).toBe('Fair');
    expect(result.score).toBeLessThanOrEqual(74);
    expect(result.outlooks.find((outlook) => outlook.id === 'weekend')?.availability).toBe('withheld');
  });
});

describe('winter policy through route scoring', () => {
  const now = new Date('2026-06-10T16:00:00Z');
  const forecast: WeatherSnapshot = { ...weather, timeZone: 'America/Chicago', observedAt: now.toISOString(),
    hourlyAir: { start: now.toISOString(), values: Array(168).fill(70) } };
  const station = { ...makeGauge(500, 'steady', 0), observedAt: now.toISOString(), waterTempF: null, waterTempObservedAt: null };
  const input = { river: baseRiver, gauge: station, now, weather: forecast, winterPolicy: true };
  const measured = { waterTempF: 48, waterTempObservedAt: now.toISOString(), waterTempSource: 'Test station' };
  it('caps the score and readiness when flow is ideal, including without flow or weather', () => {
    const result = scoreRiverCondition({ ...input, independentWater: measured });
    expect(result).toMatchObject({ rating: 'Fair', readiness: { status: 'verify' }, winter: { code: 'water', allowColdWaterTrip: true }, scoreBreakdown: { finalScore: result.score } });
    const widths = result.outlooks.map(o => {
      expect(o.scoreRange?.limited).toBe(true);
      expect(o.scoreRange!.max).toBeLessThanOrEqual(74);
      return o.scoreRange!.max - o.scoreRange!.min;
    });
    expect(widths[0]).toBeGreaterThan(0);
    expect(widths[1]).toBeGreaterThan(widths[0]);
    expect(result.explanation).toContain('48°F');
    const missing = scoreRiverCondition({ ...input, gauge: null, weather: null, independentWater: measured });
    expect(missing).toMatchObject({ readiness: { status: 'withheld' }, winter: { code: 'water', exclude: true } });
    expect(scoreRiverCondition({ ...input, independentIce: now.toISOString() }).winter?.code).toBe('possible-ice');
    expect(scoreRiverCondition({ ...input, winterPolicy: false, independentWater: measured }).winter).toBeUndefined();
  });
  const rice = rivers.find(river => river.slug === 'rice-creek-peltier-to-long-lake')!;
  const river = { ...baseRiver, slug: rice.slug, gaugeSource: rice.gaugeSource };
  const gauge = { ...station, ...measured, sourceId: rice.gaugeSource.id, unit: rice.gaugeSource.unit };
  const sample = (waterTempF: number, minutes = 0) => ({
    ...measured, waterTempF, waterTempObservedAt: new Date(+now - minutes * 60000).toISOString(),
  });

  it('retains the latest valid ice observation across cache formats and expires it at the actual deadline', () => {
    const at = (ms: number) => new Date(+now - 86_400_000 + ms).toISOString();
    const latest = at(60_000);
    const observed = { ...gauge, ...sample(70), iceObservedAt: latest };
    for (const independentIce of [at(0), 'invalid', new Date(+now + 1).toISOString(), '2026-06-10T00:00:00+08:00']) {
      const result = scoreRiverCondition({ ...input, river, gauge: observed, independentIce });
      expect(result.winter).toMatchObject({ code: 'possible-ice', exclude: true });
      expect(result.winterValidUntil).toBe(new Date(+now + 60_000).toISOString());
    }
    const offset = '2026-06-09T11:01:00-05:00';
    const result = scoreRiverCondition({ ...input, river, gauge: { ...observed, iceObservedAt: at(0) }, independentIce: offset });
    expect(result.winterValidUntil).toBe(new Date(+now + 60_000).toISOString());
    const recovered = scoreRiverCondition({ ...input, river, gauge: { ...observed, iceObservedAt: at(-1) }, independentIce: at(-2) });
    expect(recovered.winter?.code).not.toBe('possible-ice');
  });

  it('keeps the ice warning when the newer flow cannot be used for this profile', () => {
    const iceObservedAt = new Date(+now - 3_600_000).toISOString();
    const result = scoreRiverCondition({ ...input, river, gauge: { ...gauge, current: NaN, iceObservedAt },
      independentIce: new Date(+now - 26 * 3_600_000).toISOString() });
    expect(result.gauge).toBeNull();
    expect(result.winterTrip?.iceObservedAt).toBe(iceObservedAt);
    expect(result.winter).toMatchObject({ code: 'possible-ice', exclude: true });
  });

  it('uses an unverified thermometer only for caution and retains fresh conflicting cold evidence', () => {
    const route = rivers.find(r => r.slug === 'fox-river-landing-road-riverside-berlin')!;
    const flow = { ...makeRiverGauge(route, 952, 'steady', 0), observedAt: now.toISOString() };
    expect(conditionZoneIdForRiver(route)).toContain('usgs-04073500:unverified');
    for (const [cached, separate] of [[sample(38, 15), sample(70)], [sample(70), sample(38, 15)]]) {
      const result = scoreRiverCondition({ ...input, river: route, gauge: { ...flow, ...cached }, independentWater: separate });
      expect(result.gauge?.current).toBe(952);
      expect(result.winterTrip).toMatchObject({ waterUnverified: true, waterUnavailable: true, water: { waterTempF: 38 } });
      expect(result.winter).toMatchObject({ code: 'water', exclude: true });
      expect(result.winter?.reason).toMatch(/unverified.*38°F/i);
      expect(result.winter?.allowColdWaterTrip).toBeUndefined();
    }
    const warm = { ...input, river: route, gauge: { ...flow, ...sample(38, 1500) }, independentWater: sample(70) };
    const recentFreeze = { ...warm, weather: { ...forecast, lastObservedFreezeAt: new Date(+now - 3600000).toISOString() } };
    const result = scoreRiverCondition(recentFreeze);
    expect(result.winterTrip?.water?.waterTempF).toBe(70);
    expect(result.winter).toMatchObject({ code: 'possible-ice', exclude: true });
    expect(result.winter?.reason).toMatch(/unverified/i);
    expect(result.outlooks.every(item => item.availability !== 'available')).toBe(true);
    expect(scoreRiverCondition({ ...warm, winterPolicy: false }).winter).toBeUndefined();
  });

  it.each([['mn_dnr', 360], ['usgs', 180], ['nwps', 180]] as const)(
    'expires a %s gauge that crosses its %i-minute limit between scoring and publication', (provider, minutes) => {
      const route = { ...baseRiver, gaugeSource: { ...baseRiver.gaugeSource, provider } };
      const observedAt = new Date(+now - (minutes - 1) * 60_000).toISOString();
      const scored = scoreRiverCondition({ ...input, river: route, gauge: { ...station, observedAt } });
      expect(scored.liveData.gauge.state).toBe('live');
      const published = +now + 120_000;
      const row = serializeSnapshotRow(scored, new Date(published).toISOString());
      expect(assessmentExpired(row.summary, +now + 59_999)).toBe(false);
      expect(assessmentExpired(row.summary, +now + 60_000)).toBe(true);
      expect(assessmentExpired(row.summary, published)).toBe(true);
      expect(assessmentExpired(row.detail, published)).toBe(true);
      expect(row.weekend?.winterValidUntil).toBe(row.summary.winterValidUntil);
      expect(expireSummaryAssessment(row.summary, published)).toMatchObject({
        readiness: { status: 'withheld' }, liveData: { gaugeState: 'stale', weatherState: 'live' },
      });
      const detail = expireDetailAssessment(row.detail, published);
      expect(detail.liveData.gauge.state).toBe('stale');
      expect(detail.outlooks.every(item => item.availability !== 'available')).toBe(true);
    });

  it.each([['weather', 180], ['water', 1440], ['water', 10080]] as const)(
    'does not renew %s evidence at the exact %i-minute deadline', (kind, minutes) => {
      const reading = { ...gauge, observedAt: new Date(+now - 2).toISOString(),
        ...sample(70, kind === 'water' ? minutes : 1) };
      // Hold the other observation just before the cutoff so neither is in the future.
      const observedAt = new Date(+now - (kind === 'weather' ? minutes * 60_000 : 2)).toISOString();
      const args = { ...input, river, gauge: reading, weather: { ...forecast, observedAt } };
      const score = (ms: number) => scoreRiverCondition({ ...args, now: new Date(+now + ms) });
      expect(score(-1).winterValidUntil).toBe(now.toISOString());
      expect(score(0).winterValidUntil).toBe(now.toISOString());
      const later = score(1);
      if (minutes === 1440) expect(later.winterTrip?.waterUnavailable).toBe(true);
      if (kind === 'weather') expect(later.liveData.weather.state).toBe('stale');
      expect(Date.parse(later.winterValidUntil!)).toBeGreaterThan(+now);
    });

  it('keeps recent observations across the hour and expires only active winter evidence', () => {
    const at = (minutes: number) => new Date(+now + minutes * 60_000).toISOString();
    const evaluate = (value: number, time = at(-55)) => scoreRiverCondition({ ...input,
      independentWater: sample(70), weather: { ...forecast, stationTemperature: { value, time } } });
    expect(evaluate(32)).toMatchObject({ winter: { code: 'air' }, winterValidUntil: at(5) });
    expect(evaluate(32, at(-60)).winterValidUntil).toBe(at(0));
    expect(evaluate(32, at(-61)).winter).toBeUndefined();
    expect(evaluate(33).winterValidUntil).toBe(at(120));
    const history = { ...forecast, lastObservedFreezeAt: at(-48 * 60 + 9) };
    expect(scoreRiverCondition({ ...input, weather: history })).toMatchObject({
      winter: { code: 'possible-ice' }, winterValidUntil: at(9) });
    expect(scoreRiverCondition({ ...input, weather: history, independentWater: sample(70) }).winterValidUntil).toBe(at(120));
    expect(scoreRiverCondition({ ...input, independentIce: at(-24 * 60 + 7) }).winterValidUntil).toBe(at(7));
  });

  it('requires the reviewed direct instrument and the exact itinerary', () => {
    for (const [slug, stationId] of Object.entries(reviewedWaterStations)) {
      const route = rivers.find(r => r.slug === slug)!;
      expect(isReviewedWaterStation(route, stationId), slug).toBe(true);
      expect(isReviewedWaterStation({ ...route, gaugeSource: { ...route.gaugeSource, kind: 'proxy' } }, stationId)).toBe(false);
      expect(isReviewedWaterStation({ ...route, gaugeSource: { ...route.gaugeSource, siteId: 'other' } }, stationId)).toBe(false);
    }
    expect(isReviewedWaterStation({ ...rice, slug: 'another-itinerary' }, rice.gaugeSource.id)).toBe(false);
  });

  it('authorizes the reviewed Badger Mill series without accepting other IDs or metrics', () => {
    const route = rivers.find(r => r.slug === 'badger-mill-creek-old-county-pb-highway-69')!;
    const id = 'usgs-05435943-stage';
    expect(isReviewedWaterStation(route, id)).toBe(true);
    expect(isReviewedWaterStation(route, 'usgs-05435943')).toBe(false);
    expect(isReviewedWaterStation({ ...route, gaugeSource: {
      ...route.gaugeSource, siteId: '05435943-stage',
    } }, id)).toBe(false);
    expect(isReviewedWaterStation({ ...route, gaugeSource: {
      ...route.gaugeSource, unit: 'cfs', metric: 'discharge_cfs',
    } }, id)).toBe(false);
    expect(isReviewedWaterStation({ ...route, gaugeSource: {
      ...route.gaugeSource, id: id + '-other',
    } }, id + '-other')).toBe(false);
  });

  it.each([
    ['russell-creek-milltown-russell-creek-road', 'usgs-03307000'],
    ['russell-creek-hatcher-todd-ford-russell-creek-road', 'usgs-03307000'],
    ['skagit-river-goodell-howard-miller', 'usgs-12181000'],
    ['eagle-river-lower-edwards-eagle', 'usgs-394220106431500'],
    ['west-fork-trinity-river-river-legacy-trammell-crow', 'usgs-08049500'],
    ['lower-salmon-lucile-hammer-creek', 'usgs-13317000'],
  ])('uses only the reviewed primary water series on %s', (slug, sourceId) => {
    const route = rivers.find(r => r.slug === slug)!;
    expect(isReviewedWaterStation(route, sourceId)).toBe(true);
    expect(isReviewedWaterStation(route, sourceId + '-stage')).toBe(false);
    const observed = { ...gauge, ...sample(44), sourceId, unit: route.gaugeSource.unit };
    const scored = scoreRiverCondition({ ...input, river: route, gauge: observed });
    expect(scored.winter).toMatchObject({ code: 'water', exclude: true, allowColdWaterTrip: true });
    const ice = scoreRiverCondition({ ...input, river: route, gauge: observed, independentIce: now.toISOString() });
    expect(ice.winter?.code).toBe('possible-ice');
    expect(ice.winter?.allowColdWaterTrip).toBeUndefined();
  });

  it.each(['russell-creek-hatcher-todd-ford-milltown', 'russell-creek-russell-creek-road-green-river-russell-creek-vpa',
    'little-pee-dee-carmichaels-huggins', 'green-river-tailwater-greensburg-city-ramp',
    'loyalhanna-creek-tailwater-saltsburg-rivers-edge', 'muskegon-river-croton-dam-thornapple',
  ])('keeps unconfirmed water out of %s', slug => {
    const route = rivers.find(r => r.slug === slug)!;
    expect(isReviewedWaterStation(route, route.gaugeSource.id)).toBe(false);
  });

  it.each(['sugar-river-belleville-county-x', 'sugar-river-highway-x-attica',
    'pigeon-river-hemlock-crossing-sheldon-landing', 'kansas-river-topeka-water-plant-seward',
  ])('keeps a distant or barrier-separated station off the temperature list for %s', slug => {
    const route = rivers.find(r => r.slug === slug)!;
    expect(isReviewedWaterStation(route, route.gaugeSource.id)).toBe(false);
  });

  it.each([null, sample(70, -1), sample(70, 1441), sample(42, 1441), sample(48, 10081), sample(NaN)])(
    'withholds suggestions when the usual thermometer has no current reading (%j)', reading => {
      const flow = { ...station, sourceId: gauge.sourceId, unit: gauge.unit, ...reading };
      const lost = scoreRiverCondition({ ...input, river, gauge: flow });
      expect(lost.gauge?.current).toBe(flow.current);
      expect(lost.winterTrip?.waterUnavailable).toBe(true);
      expect(lost.winter).toMatchObject({ exclude: true, cap: 74 });
      expect(lost.winter?.allowColdWaterTrip).toBeUndefined();
      expect(lost.explanation).toMatch(/water temperature/i);
      expect(lost.readiness.status).toBe('withheld');
      expect(lost.outlooks.every(o => o.availability === 'withheld')).toBe(true);
      const recovered = scoreRiverCondition({ ...input, river, gauge: flow, independentWater: sample(48) });
      expect(recovered.winterTrip?.waterUnavailable).toBeUndefined();
      expect(recovered.winter?.allowColdWaterTrip).toBe(true);
      expect(recovered.readiness.status).toBe('verify');
    });

  it('distinguishes a thermometer gap from a future forecast, another gauge or a flow hazard', () => {
    const fresh = scoreRiverCondition({ ...input, river, gauge: { ...gauge, ...sample(69) } });
    expect(fresh.winterTrip?.waterUnavailable).toBeUndefined();
    expect(fresh.winter).toBeUndefined();
    const boundary = scoreRiverCondition({ ...input, river, gauge: { ...gauge, ...sample(50, 1440) } });
    expect(boundary.winterTrip?.waterUnavailable).toBeUndefined();
    expect(boundary.winter?.code).toBe('stale-water');
    const lost = { ...gauge, waterTempF: null, waterTempObservedAt: null };
    const ice = scoreRiverCondition({ ...input, river, gauge: lost, independentIce: now.toISOString() });
    expect(ice.winter?.code).toBe('possible-ice');
    expect(ice.winter?.reason).toMatch(/water temperature/i);
    expect(scoreRiverCondition({ ...input, river, gauge: { ...lost, current: 0 } }).readiness.status).toBe('skip');
    expect(scoreRiverCondition({ ...input, river, gauge: lost, winterPolicy: false }).winterTrip).toBeUndefined();
    expect(scoreRiverCondition(input).winterTrip?.waterUnavailable).toBeUndefined();
    const alternate = { ...river, fallbackGaugeSources: [{ ...river.gaugeSource, id: 'other', kind: 'proxy' as const }] };
    const fallback = scoreRiverCondition({ ...input, river: alternate, gauge: { ...gauge, sourceId: 'other', ...sample(75) } });
    expect(fallback.winterTrip?.waterUnavailable).toBe(true);
    expect(fallback.winter?.exclude).toBe(true);
  });

  it('uses the same freshest reviewed sample for points, cap and saved trip evidence', () => {
    const cold = sample(38);
    const result = scoreRiverCondition({ ...input, river, gauge: { ...gauge, ...sample(70, 20) }, independentWater: cold });
    expect(result.scoreBreakdown.temperatureAdjustment).toBe(-4);
    expect(result.winterTrip?.water).toEqual(cold);
    expect(result.winter?.reason).toContain('38°F');
    expect(result.winter?.allowColdWaterTrip).toBeUndefined();
    expect(result.gauge?.waterTempF).toBe(70); // preserve the original gauge payload
    const warm = scoreRiverCondition({ ...input, river, gauge: { ...gauge, ...sample(38, 10) }, independentWater: sample(70) });
    expect(warm.scoreBreakdown.temperatureAdjustment).toBe(0);
    expect(warm.winter).toBeUndefined();
    expect(warm.scoreBreakdown.capReasons.join(' ')).not.toContain('below 45');
  });

  it('does not let an older, invalid, future or conflicting sample hide severe cold', () => {
    for (const independentWater of [sample(75, 1), sample(75, -1), sample(75), sample(125), sample(NaN)]) {
      const result = scoreRiverCondition({ ...input, river, gauge: { ...gauge, ...sample(38) }, independentWater });
      expect(result.winterTrip?.water?.waterTempF).toBe(38);
      expect(result.winter?.reason).toContain('Severe');
      expect(result.scoreBreakdown.temperatureAdjustment).toBe(-4);
    }
  });

  it('distinguishes a station precaution from a verified trip temperature', () => {
    const result = scoreRiverCondition({ ...input, gauge: { ...station, ...sample(38) } });
    expect(result.winterTrip?.representative).toBe(false);
    expect(result.winter).toBeUndefined();
    expect(result.scoreBreakdown.temperatureExplanation).toContain('unverified');
    expect(result.scoreBreakdown.capReasons.join(' ')).toContain('precaution');
    expect(result.scoreBreakdown.temperatureAdjustment).toBe(-4);
    const stale = scoreRiverCondition({ ...input, gauge: { ...station, ...sample(38, 1441) } });
    expect(stale.scoreBreakdown.temperatureAdjustment).toBe(0);
  });

  it('uses final winter caps on both sides when comparing tomorrow', () => {
    const result = scoreRiverCondition({ ...input, independentWater: measured });
    expect(result.score).toBe(74);
    expect(result.outlooks[0]).toMatchObject({ score: 74, direction: 'stable' });
    const hot = scoreRiverCondition({ ...input, weather: {
      ...forecast, hourlyAir: { start: now.toISOString(), values: [70, 105, ...Array(162).fill(70)] },
    } });
    expect(hot.readiness).toMatchObject({ status: 'verify', reviewRequired: true });
    expect(hot.outlooks[0].direction).toBe('improving');
  });

  it('keeps a later water observation dated and caps both ends of the forecast range', () => {
    const result = scoreRiverCondition({ ...input, independentWater: measured });
    const tomorrow = result.outlooks.find(o => o.id === 'tomorrow');
    expect(tomorrow).toMatchObject({ availability: 'available', winter: { code: 'stale-water' } });
    expect(tomorrow?.scoreRange?.max).toBeLessThanOrEqual(74);
    expect(tomorrow?.explanation).toContain('2026-06-10');
  });
});
