import { expect, it } from 'vitest';
import { suwanneeLeg, suwanneeStages, callStateForDecision, flowPolicy, isCurrentCallUnavailable } from '@paddletoday/api-contract';
import { rivers } from '../../data/rivers';
import { scoreRiverCondition } from '../scoring';
import { embedConditions } from '../route-embed';
import {
  serializeSummaryResult,
  serializeDetailResult,
  serializeWeekendSummaryResult,
} from '../api-contract';
import type { GaugeReading, WeatherSnapshot } from '../types';

const river = rivers.find((r) => r.slug === 'guadalupe-river-fm3351-state-park')!;
const now = new Date('2026-05-10T17:00:00Z');
const observedAt = now.toISOString();
const weather: WeatherSnapshot = {
  observedAt,
  temperatureF: 75,
  windMph: 5,
  gustMph: 7,
  currentPrecipitationIn: 0,
  next12hPrecipProbabilityMax: 5,
  next12hPrecipitationIn: 0,
  next12hPrecipStartsInHours: null,
  next12hWindMphMax: 7,
  next12hGustMphMax: 9,
  next12hStormRisk: false,
  weatherCode: 1,
  conditionLabel: 'Mostly sunny',
  todayHourly: [],
  tomorrow: null,
  weekend: null,
  recentRain24hIn: 0,
  recentRain72hIn: 0,
  precipitationProbabilityNow: 0,
  weatherSource: 'NWS',
  rainfallSource: 'NOAA MRMS QPE',
  rainTimingLabel: 'None',
  waterTempSource: null,
};

function args(d = 650, u = 400) {
  const gauge: GaugeReading = {
    sourceId: river.gaugeSource.id,
    observedAt,
    current: d,
    unit: 'cfs',
    trend: 'steady',
    delta24h: 0,
    changePercent24h: 0,
    recentSamples: [],
    gaugeHeightNow: null,
    dischargeNow: d,
    waterTempF: 70,
    waterTempObservedAt: observedAt,
    gaugeSource: 'USGS Water Data',
    waterTempSource: 'USGS Water Data',
  };
  const history = (siteId: string, value: number) => ({
    siteId,
    samples: Array.from({ length: 193 }, (_, i) => ({
      observedAt: new Date(+now - (192 - i) * 900000).toISOString(),
      value,
    })),
  });
  return {
    river,
    now,
    gauge,
    weather,
    flowEvidence: { primary: history('08167500', d), upstream: history('08167200', u) },
  };
}
const run = scoreRiverCondition;

it('opts in a single reach and leaves the primary curve unchanged', () => {
  expect(rivers.filter((r) => flowPolicy(r.slug))).toEqual([river]);
  expect(river.gaugeSource.siteId).toBe('08167500');
  for (const d of [99, 100, 101, 199, 200, 201, 299, 300, 301, 650, 1199, 1200, 1201, 4999, 5000, 5001]) {
    const input = args(d);
    const before = run({ ...input, river: { ...river, slug: 'control' } });
    const result = run(input);
    expect(result.gaugeBand).toBe(before.gaugeBand);
    expect(result.score).toBeLessThanOrEqual(before.score);
    if (d < 200) expect(result.readiness.status).toBe('skip');
    else {
      expect(result.score).toBe(before.score);
      expect(callStateForDecision(result.rating, result.readiness.status)).toBe(
        callStateForDecision(before.rating, before.readiness.status),
      );
    }
  }
});

it('only tightens calls on high or rising upstream water and respects other restrictions', () => {
  for (const [u, action] of [
    [1199, 'clear'],
    [1200, 'clear'],
    [1201, 'review'],
    [4999, 'review'],
    [5000, 'skip'],
    [5001, 'skip'],
  ] as const) {
    const r = run(args(650, u));
    expect(r.flowGuard?.action).toBe(action);
    expect(r.gauge?.current).toBe(650);
    if (action !== 'clear') {
      expect(r.score).toBeLessThanOrEqual(action === 'skip' ? 49 : 74);
      expect(serializeWeekendSummaryResult(r)).toBeNull();
      expect(serializeSummaryResult(r).summary.cardText).toContain(r.flowGuard!.reason);
    }
  }
  const input = args();
  input.flowEvidence.upstream.samples.at(-3)!.value = 300;
  expect(run(input).flowGuard?.action).toBe('review');
  expect(run({ ...input, gauge: null }).readiness.status).toBe('withheld');
  expect(run({ ...input, weather: { ...weather, next12hStormRisk: true } }).rating).toBe('No-go');
  expect(run({ ...input, winterPolicy: true, independentIce: observedAt }).winter?.code).toBe('possible-ice');
});

it('fails closed on station mismatch, stale data, skew, gaps, future, duplicates and invalid observations', () => {
  for (const fault of [
    'missing',
    'station',
    'skew',
    'stale',
    'gap',
    'future',
    'duplicate',
    'invalid',
    'primary',
  ]) {
    const input = args();
    const up = input.flowEvidence.upstream;
    if (fault === 'missing') up.samples = [];
    if (fault === 'station') up.siteId = '08167500';
    if (fault === 'skew') up.samples.splice(-5);
    if (fault === 'stale') up.samples.splice(-13);
    if (fault === 'gap') up.samples.splice(-12, 5);
    if (fault === 'future') up.samples.at(-1)!.observedAt = new Date(+now + 1).toISOString();
    if (fault === 'duplicate') up.samples.push(up.samples.at(-1)!);
    if (fault === 'invalid') up.samples.at(-1)!.value = NaN;
    if (fault === 'primary') input.gauge.current++;
    expect(run(input).readiness.status, fault).toBe('withheld');
  }
  expect(run({ ...args(6000), flowEvidence: undefined }).readiness.status).toBe('skip');
});

it('reconstructs a propagating flood and requires downstream recovery, including repeat pulses', () => {
  const input = args();
  const { primary, upstream } = input.flowEvidence;
  upstream.samples.at(-36)!.value = 5260;
  expect(run(input).readiness.status).toBe('skip');
  primary.samples.at(-5)!.value = 5060;
  expect(run(input).readiness.status).toBe('skip');
  primary.samples.at(-5)!.value = 650;
  primary.samples.at(-20)!.value = 5060;
  expect(run(input).flowGuard?.action).toBe('clear');
  upstream.samples.at(-17)!.value = 90900;
  expect(run(input).readiness.status).toBe('skip');
  const tail = args(1660, 1100);
  tail.flowEvidence.primary.samples.at(-110)!.value = 7500;
  expect(run(tail).readiness.status).toBe('skip');
});

it('withdraws cached positives and carries the same call through the embed and summary', () => {
  const result = run(args());
  const summary = serializeSummaryResult(result),
    detail = serializeDetailResult(result);
  expect(callStateForDecision(result.rating, result.readiness.status)).toBe('paddle');
  expect(summary.flowGuard).toEqual(detail.flowGuard);
  expect(isCurrentCallUnavailable(summary, +now)).toBe(false);
  expect(isCurrentCallUnavailable({ ...summary, flowGuard: undefined }, +now)).toBe(true);
  const view = (row: typeof detail) => embedConditions(row, 'fresh', { now: +now }).score;
  expect(view(detail).value).toBe(result.score);
  expect(view({ ...detail, flowGuard: { ...detail.flowGuard!, validUntil: observedAt } }).value).toBeNull();
  expect(view(serializeDetailResult(run(args(650, 5000)))).tone).toBe('skip');
});

// First paired quarter-hours over the upstream limit. Historical values, synthetic
// calm weather and preceding controls. Exercise the gap before the downstream spike.
it.each([
  ['2024-07-24T00:15:00-05:00', 5260, 463, 38],
  ['2025-07-04T15:15:00-05:00', 7940, 18.6, 30],
  ['2026-06-15T06:00:00-05:00', 6260, 113, 30],
  ['2026-07-15T11:30:00-05:00', 6780, 1530, 8],
])('holds through the observed crest gap starting %s', (time, u, d, quarters) => {
  const input = args(d, u);
  expect(run(input).flowGuard?.reason).toContain('FM 474');
  const next = args(650, 400);
  const { primary, upstream } = next.flowEvidence;
  const end = Date.parse(time) + (quarters - 1) * 900000;
  for (const history of [primary, upstream]) {
    history.samples.forEach((sample, i) => {
      sample.observedAt = new Date(end - (192 - i) * 900000).toISOString();
    });
  }
  upstream.samples.at(-quarters)!.value = u;
  next.gauge.observedAt = new Date(end).toISOString();
  next.gauge.waterTempObservedAt = next.gauge.observedAt;
  const result = run({
    ...next,
    weather: { ...weather, observedAt: next.gauge.observedAt },
    now: new Date(end),
  });
  expect(result.flowGuard?.reason).toContain('Recent flood');
  expect(result.readiness.status).toBe('skip');
});

const corridor = rivers.filter(r => suwanneeLeg(r.slug));
function stageInput(route: typeof river, value = 55) {
  const input = args();
  const gauge = { ...input.gauge, sourceId: 'usgs-02315500', current: value, unit: 'ft' as const,
    gaugeHeightNow: value, dischargeNow: null };
  const stageEvidence = suwanneeLeg(route.slug)!.stations.map(s => ({
    siteId: s.siteId, value: s.action - s.offset - 1, observedAt,
  }));
  return { river: route, now, weather, gauge, stageEvidence };
}

it('limits Suwannee changes to the audited trips and preserves access flags on the public API', () => {
  expect(corridor).toHaveLength(15);
  expect(corridor.filter(r => suwanneeLeg(r.slug)?.overnightConflict)).toHaveLength(4);
  for (const r of corridor) {
    const leg = suwanneeLeg(r.slug)!;
    const result = run(stageInput(r));
    expect(result.flowGuard?.action).toBe(leg.overnightConflict ? 'review' : 'clear');
    if (leg.overnightConflict) expect(result.score).toBeLessThanOrEqual(74);
    const detail = serializeDetailResult(result);
    const summary = serializeSummaryResult(result);
    expect(summary.flowGuard).toEqual(detail.flowGuard);
    expect(!!detail.river.putIn?.noVehicleAccess).toBe(leg.fromCamp);
    expect(!!detail.river.takeOut?.noVehicleAccess).toBe(leg.toCamp);
    expect(isCurrentCallUnavailable({ ...summary, flowGuard: undefined }, +now)).toBe(true);
    expect(embedConditions(detail, 'fresh', { now: +now }).score.value).toBe(result.score);
    expect(isCurrentCallUnavailable(summary, +now + 3 * 3600000)).toBe(true);
    for (const value of [52, 58.01, 62, 62.01]) {
      expect(run(stageInput(r, value)).flowGuard?.action).toBe(value > 62 ? 'skip' : 'review');
    }
  }
});

it.each(Object.values(suwanneeStages))('uses station-specific USGS zeros and requires fresh $name data', s => {
  const route = corridor.find(r => r.slug === 'suwannee-river-state-park-adams-tract')!;
  const input = stageInput(route);
  const row = input.stageEvidence.find(sample => sample.siteId === s.siteId)!;
  row.value = s.action - s.offset;
  expect(run(input).flowGuard?.action).toBe('review');
  row.value = s.stop - s.offset;
  expect(run(input).flowGuard?.action).toBe('skip');
  row.observedAt = new Date(+now - 3 * 3600000).toISOString();
  expect(run(input).flowGuard?.action).toBe('incomplete');
  expect(isCurrentCallUnavailable(serializeSummaryResult(run(input)), +now)).toBe(true);
  input.gauge.current = 63;
  expect(run(input).flowGuard?.action).toBe('skip');
});

const village = rivers.filter(r => r.gaugeSource.siteId === '08041500');
function stageHistoryInput(route = village[0], height = 4, flow = 400) {
  const gauge = { ...args(flow).gauge, sourceId: route.gaugeSource.id, gaugeHeightNow: height };
  const stageEvidence = Array.from({ length: 13 }, (_, i) => ({
    siteId: route.gaugeSource.siteId, value: height, observedAt: new Date(+now - (12 - i) * 900000).toISOString(),
  }));
  return { river: route, now, weather, gauge, stageEvidence };
}

it('stops every Village Creek trip at the NPS swift-current threshold, including flood stages', () => {
  expect(village).toHaveLength(8);
  for (const route of village) {
    for (const feet of [10, 10.01, 12, 17, 21, 22.5]) {
      const result = run(stageHistoryInput(route, feet, feet === 22.5 ? 28000 : 1500));
      expect(result.flowGuard?.action).toBe('skip');
      expect(result.readiness.status).toBe('skip');
      expect(result.score).toBeLessThanOrEqual(49);
      expect(serializeWeekendSummaryResult(result)).toBeNull();
      const summary = serializeSummaryResult(result);
      const detail = serializeDetailResult(result);
      expect(summary.summary.cardText).toContain('Kountze');
      expect(summary.flowGuard).toEqual(detail.flowGuard);
      expect(embedConditions(detail, 'fresh', { now: +now }).score.tone).toBe('skip');
    }
    for (const cfs of [185, 199, 200, 400, 1200]) {
      const input = stageHistoryInput(route, 9.99, cfs);
      const result = run(input);
      const control = run({ ...input, river: { ...route, slug: 'control' } });
      expect(result.flowGuard?.action).toBe('clear');
      expect(result.score).toBe(control.score);
      expect(result.readiness.status).toBe(control.readiness.status);
      const summary = serializeSummaryResult(result);
      expect(isCurrentCallUnavailable({ ...summary, flowGuard: undefined }, +now)).toBe(true);
      expect(isCurrentCallUnavailable(summary, +now + 3 * 3600000)).toBe(true);
    }
  }
});

it('requires a continuous three-hour recovery and current evidence from the same site', () => {
  const input = stageHistoryInput();
  const series = input.stageEvidence;
  series[1].value = 10;
  expect(run(input).flowGuard?.action).toBe('skip');
  series[1].value = 4;
  expect(run(input).flowGuard?.action).toBe('clear');
  for (const stageEvidence of [undefined, [], series.slice(1), [...series.slice(0, 2), ...series.slice(6)],
    [...series, series.at(-1)!], ...[
      { observedAt: new Date(+now + 1).toISOString() }, { siteId: 'other' }, { value: NaN }, { value: -1 },
    ].map(patch => [...series.slice(0, -1), { ...series.at(-1)!, ...patch }]),
    series.map(s => ({ ...s, observedAt: new Date(Date.parse(s.observedAt) - 3 * 3600000).toISOString() })),
  ]) {
    const result = run({ ...input, stageEvidence });
    expect(result.flowGuard?.action).toBe('incomplete');
    expect(isCurrentCallUnavailable(serializeSummaryResult(result), +now)).toBe(true);
  }
  expect(run({ ...input, stageEvidence: [{ ...series[0], observedAt, value: 17 }] }).flowGuard?.action).toBe('skip');
});

it('scores only Mariscal day trips on current Johnson Ranch water, retaining the permit and road check', () => {
  const trip = rivers.find(r => r.slug === 'rio-grande-mariscal-canyon-talley-solis')!;
  const sample = (flow: number) => ({ ...args(flow).gauge, sourceId: 'nwps-TELT2' });
  for (const flow of [0, 300, 301, 650, 1000, 1001, 2000, 2001]) {
    const result = run({ river: trip, gauge: sample(flow), now, weather });
    const skip = flow <= 300 || flow > 2000;
    expect(result.flowGuard?.action).toBe(skip ? 'skip' : 'review');
    expect(result.score).toBeLessThanOrEqual(skip ? 49 : 74);
    if (!skip) expect(result.flowGuard?.reason).toContain('4WD');
    if (flow === 1001) expect(result.flowGuard?.reason).toContain('Open boats');
    const summary = serializeSummaryResult(result);
    expect(summary.gaugeProvider).toBe('nwps');
    expect(isCurrentCallUnavailable(summary, +now)).toBe(false);
    expect(isCurrentCallUnavailable({ ...summary, flowGuard: undefined }, +now)).toBe(true);
    expect(isCurrentCallUnavailable(summary, +now + 180 * 60000)).toBe(true);
  }
  for (const gauge of [null, { ...sample(650), sourceId: 'usgs-08375300' },
    { ...sample(650), observedAt: new Date(+now - 4 * 3600000).toISOString() }]) {
    const result = run({ river: trip, now, weather, gauge });
    expect(isCurrentCallUnavailable(serializeSummaryResult(result), +now)).toBe(true);
  }
});

it('checks Wilbarger discharge and independent Bastrop stage, leaving adjacent trips alone', () => {
  const trip = rivers.find(r => r.slug === 'colorado-river-utley-bridge-fishermans-park')!;
  for (const flow of [199, 200, 500, 1750, 3000, 5000, 5001]) {
    const result = run(stageHistoryInput(trip, 4, flow));
    const skip = flow < 200 || flow > 5000;
    expect(result.readiness.status).toBe(skip ? 'skip' : 'verify');
    expect(result.score).toBeLessThanOrEqual(skip ? 49 : 74);
    expect(result.flowGuard?.station).toBe('08159200');
    const summary = serializeSummaryResult(result);
    expect(isCurrentCallUnavailable(summary, +now)).toBe(false);
    expect(isCurrentCallUnavailable({ ...summary, flowGuard: undefined }, +now)).toBe(true);
    expect(isCurrentCallUnavailable(summary, +now + 180 * 60000)).toBe(true);
  }
  for (const height of [14, 14.1, 23]) {
    const result = run(stageHistoryInput(trip, height, 1750));
    expect(result.flowGuard?.reason).toContain('Bastrop');
    expect(result.readiness.status).toBe('skip');
    expect(result.score).toBeLessThanOrEqual(49);
    expect(embedConditions(serializeDetailResult(result), 'fresh', { now: +now }).score.tone).toBe('skip');
  }
  const input = stageHistoryInput(trip, 13.99, 1750);
  expect(run(input).flowGuard?.action).toBe('clear');
  input.stageEvidence[2].value = 14;
  expect(run(input).flowGuard?.action).toBe('skip');
  for (const stageEvidence of [undefined, stageHistoryInput().stageEvidence, input.stageEvidence.slice(4)]) {
    const result = run({ ...input, stageEvidence });
    expect(isCurrentCallUnavailable(serializeSummaryResult(result), +now)).toBe(true);
  }
  for (const other of rivers.filter(r => r.gaugeSource.siteId === '08159200' && r !== trip)) {
    expect(run(stageHistoryInput(other, 15, 1750)).flowGuard).toBeUndefined();
  }
});
