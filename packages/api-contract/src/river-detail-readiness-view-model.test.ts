import { describe, expect, it } from 'vitest';
import { createDecisionDisplay, currentDecision, decisionVisit } from './decision-activity';
import type { RiverDetailApiResult } from './index';
import {
  buildRiverReadinessViewModel,
  buildRiverWeatherViewModel,
} from './river-detail-readiness-view-model';

const now = Date.parse('2026-07-27T12:00:00.000Z');

function detailFixture(overrides: Partial<RiverDetailApiResult> = {}): RiverDetailApiResult {
  return {
    river: {
      slug: 'rum-river-test',
      name: 'Rum River',
      reach: 'Test reach',
      state: 'MN',
      region: 'Central Minnesota',
      latitude: 45,
      longitude: -93,
      distanceLabel: '8 miles',
      estimatedPaddleTime: '3 hours',
      routeType: 'recreational',
      gaugeSource: {
        provider: 'usgs',
        metric: 'discharge_cfs',
        unit: 'cfs',
        display: {
          provider: 'usgs',
          label: 'USGS',
          shortLabel: 'USGS',
          primaryMetricLabel: 'Flow',
          secondaryMetricLabel: null,
          interpretationLabel: null,
          supportsRecentSamples: true,
          supportsHydrograph: true,
        },
      },
      profile: {
        thresholdModel: 'two-sided',
        thresholdSourceStrength: 'official',
        difficulty: 'easy',
      },
      putIn: { name: 'Put-in', latitude: 45, longitude: -93 },
      takeOut: { name: 'Take-out', latitude: 45.1, longitude: -93.1 },
    },
    score: 80,
    rating: 'Good',
    gaugeBand: 'ideal',
    gaugeBandLabel: 'Ideal',
    explanation: 'Good conditions.',
    scoreBreakdown: {
      riverQuality: 80,
      windAdjustment: 0,
      temperatureAdjustment: 0,
      rainAdjustment: 0,
      comfortAdjustment: 0,
      rawTripScore: 80,
      finalScore: 80,
      capReasons: [],
      riverQualityExplanation: '',
      windExplanation: '',
      temperatureExplanation: '',
      rainExplanation: '',
      comfortExplanation: '',
    },
    confidence: { score: 90, label: 'High', level: 'high', reasons: [], warnings: [], rationale: [] },
    liveData: {
      overall: 'live',
      summary: 'All sources live.',
      gauge: { state: 'live', ageMinutes: 30, detail: 'Gauge live.' },
      weather: { state: 'live', ageMinutes: 20, detail: 'Weather live.' },
    },
    factors: [],
    checklist: [
      { status: 'go', label: 'Gauge window', detail: 'Gauge is in range.' },
      { status: 'go', label: 'Weather window', detail: 'Weather looks good.' },
    ],
    readiness: {
      status: 'ready',
      label: 'Ready',
      reason: 'All sources live.',
    },
    outlooks: [],
    gauge: {
      sourceId: 'test',
      observedAt: '2026-07-27T11:00:00.000Z',
      current: 500,
      unit: 'cfs',
      trend: 'steady',
      delta24h: 0,
      changePercent24h: 0,
      recentSamples: [],
      gaugeHeightNow: null,
      dischargeNow: 500,
      waterTempF: null,
      waterTempObservedAt: null,
      gaugeSource: 'USGS',
      waterTempSource: null,
    },
    weather: {
      observedAt: '2026-07-27T11:00:00.000Z',
      temperatureF: 72,
      windMph: 6,
      gustMph: 10,
      currentPrecipitationIn: 0,
      next12hPrecipProbabilityMax: 20,
      next12hPrecipitationIn: 0,
      next12hPrecipStartsInHours: null,
      next12hWindMphMax: 9,
      next12hStormRisk: false,
      weatherCode: 0,
      conditionLabel: 'Mostly sunny',
      todayHourly: [],
      tomorrow: null,
      weekend: null,
      recentRain24hIn: 0,
      recentRain72hIn: 0,
      precipitationProbabilityNow: 0,
      rainTimingLabel: 'None',
      weatherSource: 'Open-Meteo',
      rainfallSource: null,
      waterTempSource: null,
    },
    generatedAt: '2026-07-27T11:00:00.000Z',
    ...overrides,
  };
}

describe('decision activity', () => {
  it('requires a matching scored live decision with usable timestamps', () => {
    const result = detailFixture();
    const payload = { result, generatedAt: result.generatedAt, requestId: 'test' };
    const slug = result.river.slug;
    expect(currentDecision(payload, slug, now)).toBe(true);
    expect(currentDecision(payload, 'other', now)).toBe(false);
    expect(currentDecision({ ...payload, snapshotStatus: 'stale' }, slug, now)).toBe(false);
    for (const status of ['verify', 'skip', 'withheld'] as const) {
      expect(currentDecision({ ...payload, result: { ...result, readiness: { ...result.readiness, status } } }, slug, now)).toBe(status !== 'withheld');
    }
    for (const changes of [
      { generatedAt: 'invalid' }, { generatedAt: new Date(now + 360000).toISOString() },
      { generatedAt: new Date(now - 7200001).toISOString() },
      { winterValidUntil: new Date(now).toISOString() }, { score: NaN }, { score: -1 },
      { liveData: { ...result.liveData, overall: 'degraded' as const } },
      { river: { ...result.river, scoreEligibility: 'planning' as const } },
      { gauge: { ...result.gauge!, observedAt: new Date(now - 21600001).toISOString() } },
    ]) expect(currentDecision({ ...payload, result: { ...result, ...changes } }, slug, now)).toBe(false);
  });

  it('allows a later visit on a mounted route without counting overnight background refreshes', () => {
    const display = createDecisionDisplay();
    const tomorrow = now + 86_400_000;
    expect(display(true, false, now)).toBe(false);
    expect(display(false, true, now)).toBe(true);
    expect(display(true, true, now)).toBe(false);
    expect(display(false, true, tomorrow)).toBe(false);
    expect(display(true, false, tomorrow)).toBe(false);
    expect(display(false, true, tomorrow)).toBe(true);
    expect(display(true, true, tomorrow)).toBe(false);
    expect(display(true, true, tomorrow + 86_400_000)).toBe(true);
  });

  it('keeps one display and one return when a pre-midnight callback arrives late', () => {
    const display = createDecisionDisplay();
    const midnight = Date.parse('2026-07-28T00:00:00Z');
    let stored = decisionVisit(null, midnight - 60_000).day;
    const times = [midnight + 60_000, midnight - 60_000, midnight + 120_000];
    // Writes can complete out of display order across separate mounts or tabs.
    const visits = times.map(time => {
      const visit = decisionVisit(stored, time);
      if (visit.changed) stored = visit.day;
      return [visit.changed, visit.returning];
    });
    expect(visits).toEqual([[true, true], [false, false], [false, false]]);
    expect(times.map(time => display(true, true, time))).toEqual([true, false, false]);
    expect(createDecisionDisplay()(true, true, midnight + 180_000)).toBe(true);
    expect(decisionVisit(stored, midnight + 180_000)).toEqual({ day: stored, changed: false, returning: false });
  });

  it('protects a pending eligible display from an older request', () => {
    const display = createDecisionDisplay();
    expect(display(true, false, now)).toBe(false);
    expect(display(true, true, now - 86_400_000)).toBe(false);
    expect(display(false, true, now)).toBe(true);
    expect(display(false, true, now + 86_400_000)).toBe(false);
  });

  it('ignores invalid clocks without erasing the visit history or pending request', () => {
    const display = createDecisionDisplay();
    const { day } = decisionVisit(null, now);
    expect(display(true, false, now)).toBe(false);
    for (const invalid of [NaN, Infinity, -Infinity, -1, 0, Number.MAX_SAFE_INTEGER]) {
      expect(display(true, true, invalid)).toBe(false);
      expect(decisionVisit(day, invalid)).toEqual({ day, changed: false, returning: false });
      expect(decisionVisit(null, invalid)).toMatchObject({ changed: false, returning: false });
    }
    expect(display(false, true, now)).toBe(true);
  });

  it('retains recent future days but repairs distant or corrupt markers without crediting a return', () => {
    const { day } = decisionVisit(null, now);
    const future = String(Number(day) + 28);
    expect(decisionVisit(future, now)).toEqual({ day: future, changed: false, returning: false });
    for (const corrupt of [String(Number(day) + 29), '99999999999999999999', 'Infinity', '-1']) {
      const repaired = decisionVisit(corrupt, now);
      expect(repaired).toEqual({ day, changed: true, returning: false });
      expect(decisionVisit(repaired.day, now + 86_400_000).returning).toBe(true);
    }
    const display = createDecisionDisplay();
    expect(display(true, true, now + 29 * 86_400_000)).toBe(true);
    expect(display(false, true, now)).toBe(false);
    expect(display(true, true, now)).toBe(true);
  });

  it('requires a prior UTC day within the inclusive window and never sends a date', () => {
    const { day } = decisionVisit(null, now);
    expect(decisionVisit(day, now)).toMatchObject({ changed: false, returning: false });
    for (const delta of [-1, 0, 1, 28, 29]) {
      expect(decisionVisit(day, now + delta * 86400000).returning).toBe(delta === 1 || delta === 28);
    }
    for (const invalid of [null, '', 'unknown', '1.5', '0' + String(Number(day) - 1)]) {
      expect(decisionVisit(invalid, now)).toEqual({ changed: true, returning: false, day });
    }
  });
});

describe('river detail readiness view model', () => {
  it('builds one go-state model for live data, weather, and mapped access', () => {
    const model = buildRiverReadinessViewModel(detailFixture(), { now });

    expect(model).toMatchObject({
      verdict: 'go',
      verdictLabel: 'Paddle today',
      summary: 'Conditions look good right now.',
      note: 'All sources live.',
      accessLabel: 'Mapped put-in and take-out',
      weather: {
        state: 'calm',
        label: 'Calm weather',
        summaryValue: '20% rain • 9 mph wind',
        compactValue: '72°F / 9 mph / 20%',
      },
      effectiveLiveData: {
        overall: 'live',
      },
    });
  });

  it('uses skip before watch and surfaces the first actionable warning', () => {
    const model = buildRiverReadinessViewModel(detailFixture({
      checklist: [
        { status: 'watch', label: 'Trend check', detail: 'Trend needs review.' },
        { status: 'skip', label: 'Weather window', detail: 'Storm risk.' },
      ],
    }), { now });

    expect(model.verdict).toBe('skip');
    expect(model.summary).toBe('Today does not look like a clean go.');
    expect(model.note).toBe('Trend needs review.');
  });

  it('downgrades old live reads consistently without overriding offline state', () => {
    const stale = buildRiverReadinessViewModel(detailFixture({
      generatedAt: '2026-07-27T02:00:00.000Z',
      gauge: {
        ...detailFixture().gauge!,
        observedAt: '2026-07-27T03:00:00.000Z',
      },
    }), { now });

    expect(stale.verdict).toBe('watch');
    expect(stale.effectiveLiveData).toMatchObject({
      overall: 'degraded',
      gauge: { state: 'stale' },
      weather: { state: 'stale' },
    });
    expect(stale.effectiveLiveData.summary).toContain('Gauge read is 9h old');

    const offline = buildRiverReadinessViewModel(detailFixture({
      liveData: {
        ...detailFixture().liveData,
        overall: 'offline',
      },
    }), { now });
    expect(offline.verdict).toBe('skip');
    expect(offline.effectiveLiveData.overall).toBe('offline');
  });

  it('does not preserve an affirmative stored readiness call after data goes stale', () => {
    const stale = buildRiverReadinessViewModel(detailFixture({
      generatedAt: '2026-07-27T02:00:00.000Z',
      gauge: {
        ...detailFixture().gauge!,
        observedAt: '2026-07-27T03:00:00.000Z',
      },
      readiness: {
        status: 'ready',
        label: 'Ready',
        reason: 'Stored when telemetry was current.',
      },
    }), { now });

    expect(stale.verdict).toBe('watch');
    expect(stale.verdictLabel).toBe('Watch closely');
    expect(stale.summary).toContain('second look');
  });

  it('shows stronger observations, forecast gusts and missing wind in the weather summary', () => {
    const weather = detailFixture().weather!;
    expect(buildRiverWeatherViewModel({ ...weather, windMph: 26 })).toMatchObject({ state: 'wind', windMph: 26 });
    expect(buildRiverWeatherViewModel({ ...weather, next12hGustMphMax: 38 })).toMatchObject({
      state: 'wind', summaryValue: expect.stringContaining('gusts to 38 mph'),
    });
    expect(buildRiverWeatherViewModel({ ...weather, windMph: null, next12hWindMphMax: null }).label).toBe('Wind unavailable');
  });

  it('applies weather-risk priority and stable unavailable fallbacks', () => {
    expect(buildRiverWeatherViewModel({
      ...detailFixture().weather!,
      temperatureF: 35,
      next12hPrecipProbabilityMax: 80,
      next12hWindMphMax: 25,
      next12hStormRisk: true,
    }).state).toBe('storm');
    expect(buildRiverWeatherViewModel({
      ...detailFixture().weather!,
      temperatureF: 35,
      next12hPrecipProbabilityMax: 80,
      next12hWindMphMax: 25,
      next12hStormRisk: false,
    }).state).toBe('cold');
    expect(buildRiverWeatherViewModel(null)).toMatchObject({
      label: 'Weather unavailable',
      compactValue: 'Unknown',
      conditionLabel: 'No forecast',
    });
  });
});
