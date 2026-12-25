import { expect, it } from 'vitest';
import { westFork, additionalDischarge, reviewedStages, stopsAtLimit, upperStopLabel, ponca, flowCheckExpired, suwanneeLeg, suwanneeStages, callStateForDecision, flowPolicy, isCurrentCallUnavailable } from '@paddletoday/api-contract';
import { listScoredRivers } from '../rivers';
import { gaugeBandVisualModel } from '../gauge-band-visual';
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
    flowEvidence: { primary: history('08167500', d), secondary: history('08167200', u) },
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
  input.flowEvidence.secondary.samples.at(-3)!.value = 300;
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
    const up = input.flowEvidence.secondary;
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
  const { primary, secondary: upstream } = input.flowEvidence;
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
  const { primary, secondary: upstream } = next.flowEvidence;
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
  const launchGauge = route.slug === 'san-juan-river-navajo-dam-among-waters'
    ? { ...gauge, sourceId: 'usgs-09355500' } : undefined;
  const flowEvidence = route.slug === westFork.route ? {
    primary: { siteId: westFork.primary, samples: stageEvidence.map(s => ({ ...s, value: flow })) },
    secondary: { siteId: westFork.siteId, samples: stageEvidence.map(s => ({ ...s, value: 400 })) },
  } : undefined;
  return { river: route, now, weather, gauge, stageEvidence, launchGauge, flowEvidence };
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

const launch = { ...args(1600).gauge, sourceId: 'usgs-07055660' };
const bounded = listScoredRivers().filter(r => r.profile.upperLimitSource);

it('applies each Buffalo limit at its own station', () => {
  const trips = listScoredRivers().filter(r => r.slug.startsWith('buffalo-river-'));
  expect(trips).toHaveLength(13);
  const limits: Record<string, number> = { '07055660': 1600, '07055680': 2000, '07056000': 8000 };
  for (const trip of trips) {
    expect(trip.gaugeSource).toMatchObject({ provider: 'usgs', metric: 'discharge_cfs', unit: 'cfs' });
    expect(trip.profile).toMatchObject({ upperLimitSource: 'nps-unsafe', tooHigh: limits[trip.gaugeSource.siteId] });
    expect(trip.evidenceNotes.some(note => note.sourceUrl === 'https://www.nps.gov/buff/planyourvisit/paddling.htm')).toBe(true);
  }
});

it.each([
  ['ouachita-river-dragover-west-east', '07356000', 'ft', 5, 2699],
  ['upper-colorado-pumphouse-radium', '09058000', 'cfs', 5800, 379],
  ['upper-colorado-pumphouse-state-bridge', '09058000', 'cfs', 5800, 379],
  ['upper-colorado-radium-rancho', '09058000', 'cfs', 5800, 379],
  ['blackberry-creek-jaycee-pond-river-road', '05551700', 'cfs', 600, 10906],
  ['fox-river-yorkville-whitewater-course', '05551580', 'cfs', 5000, 4680],
  ['pine-river-edgetts-lincoln', '04125460', 'cfs', 1700, 3223],
  ['allens-creek-corbett-glen', '04232050', 'cfs', 800, 11782],
  ['oriskany-creek-clinton', '01338000', 'cfs', 2500, 10867],
  ['brule-river-highway-139-fr-2150', '04060993', 'cfs', 2500, 2282],
  ['white-river-maple-ridge-highway-112', '04027500', 'cfs', 1200, 2315],
] as const)('keeps the reviewed station, units and source on %s', (slug, siteId, unit, tooHigh, id) => {
  const trip = bounded.find(r => r.slug === slug)!;
  expect(trip.gaugeSource).toMatchObject({ provider: 'usgs', siteId, unit, kind: 'direct' });
  expect(trip.profile).toMatchObject({ upperLimitSource: 'aw-runnable', tooHigh, thresholdModel: 'minimum-only' });
  expect(trip.evidenceNotes.some(note => note.sourceUrl ===
    'https://www.americanwhitewater.org/content/River/view/river-detail/' + id + '/main')).toBe(true);
});

it.each(bounded.map(r => [r.slug, r] as const))('checks upper and lower limits without upgrading %s', (_, trip) => {
  const high = trip.profile.tooHigh!;
  const unit = trip.gaugeSource.unit;
  const step = unit === 'ft' ? 0.01 : 1;
  const check = (value: number) => run({
    river: trip, weather, now, launchGauge: launch,
    stageEvidence: reviewedStages(trip.slug).flatMap(rule =>
      stageHistoryInput(trip, rule.stopFeet - 1).stageEvidence),
    gauge: { ...args(value).gauge, unit, sourceId: trip.gaugeSource.id,
      dischargeNow: unit === 'cfs' ? value : null, gaugeHeightNow: unit === 'ft' ? value : null },
  });
  expect(check(trip.profile.tooLow! - step).gaugeBand).toBe('too-low');
  const inclusive = stopsAtLimit(trip.profile.upperLimitSource);
  if (inclusive) expect(check(high).readiness.status).toBe('skip');
  for (const value of inclusive ? [high - step] : [high - step, high]) {
    const result = check(value);
    expect(result.gaugeBand).toBe('minimum-met');
    expect(result.score).toBeLessThanOrEqual(74);
    expect(result.readiness.status).not.toBe('ready');
  }
  const result = check(high + step);
  expect(result.gaugeBand).toBe('too-high');
  expect(result.readiness.status).toBe('skip');
  expect(result.rating).toBe('No-go');
  expect(result.score).toBeLessThanOrEqual(49);
  expect(result.outlooks.every(o => o.score == null)).toBe(true);
  const visual = gaugeBandVisualModel(serializeDetailResult(result))!;
  expect(visual.highLabel).toBe(upperStopLabel(trip.profile.upperLimitSource) + high.toLocaleString('en-US') + ' ' + unit);
  expect(visual.currentPercent).toBeGreaterThan(visual.usableStart + visual.usableWidth);
});

it('checks both Ponca and Pruitt on the through trip and rejects stale or mismatched launch evidence', () => {
  const trip = bounded.find(r => r.slug === ponca.route)!;
  const check = (launchGauge?: GaugeReading, primary = 500) => run({
    river: trip, weather, now, launchGauge, gauge: { ...args(primary).gauge, sourceId: trip.gaugeSource.id },
  });
  const clear = check(launch);
  expect(clear.flowGuard?.action).toBe('clear');
  expect(check(launch, 2001).readiness.status).toBe('skip');
  expect(check({ ...launch, current: 1599, dischargeNow: 1599 }).flowGuard?.action).toBe('clear');
  expect(flowCheckExpired(clear, +now)).toBe(false);
  expect(flowCheckExpired(clear, +now + 3 * 3600000)).toBe(true);
  expect(flowCheckExpired({ river: trip }, +now)).toBe(true);
  const high = check({ ...launch, current: 1601, dischargeNow: 1601 });
  expect(high.readiness.status).toBe('skip');
  expect(high.rating).toBe('No-go');
  expect(high.flowGuard?.reason).toContain('Ponca');
  expect(serializeSummaryResult(high).summary.cardText).toContain('Ponca');
  expect(check(undefined, 2001).readiness.status).toBe('skip');
  for (const patch of [null, { unit: 'ft' as const }, { sourceId: trip.gaugeSource.id }, { current: NaN },
    { observedAt: new Date(+now - 3 * 3600000).toISOString() }, { observedAt: new Date(+now + 1).toISOString() }]) {
    const missing = check(patch ? { ...launch, ...patch } : undefined);
    expect(missing.flowGuard?.action).toBe('incomplete');
    expect(missing.readiness.status).toBe('withheld');
  }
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

const withStages = listScoredRivers().filter(trip => reviewedStages(trip.slug).length);
it('keeps separate flood, guide and stage stops tied to reviewed routes', () => {
  // Retain the Riverbank flood rule for audit, but exclude the withdrawn launch from public scoring.
  expect(listScoredRivers().some(r => r.slug === 'schroon-river-starbuckville-riverbank')).toBe(false);
  expect(bounded.filter(r => r.profile.upperLimitSource === 'flood-stage')).toHaveLength(25);
  expect(bounded.filter(r => r.profile.upperLimitSource?.startsWith('guide-'))).toHaveLength(48);
  expect(bounded.filter(r => r.profile.upperLimitSource === 'aw-runnable')).toHaveLength(28);
  expect(withStages).toHaveLength(146);
  expect(withStages.filter(r => r.profile.upperLimitSource)).toHaveLength(14);
  expect(bounded.find(r => r.slug === 'rock-river-centerway-afton')?.profile).toMatchObject({
    tooLow: 1200, tooHigh: 1800, upperLimitSource: 'guide-above',
  });
  expect(stopsAtLimit('guide-at')).toBe(true);
  expect(stopsAtLimit('flood-stage')).toBe(true);
  expect(stopsAtLimit('guide-above')).toBe(false);
});

it.each(withStages.map(r => [r.slug, r] as const))('requires each stage for %s', (slug, route) => {
  const rules = reviewedStages(slug);
  expect(route.gaugeSource).toMatchObject({ siteId: rules[0].siteId, unit: 'cfs', kind: 'direct' });
  if (route.profile.tooHigh != null) expect(route.profile.tooHigh).toBeGreaterThan(route.profile.tooLow!);
  const input = stageHistoryInput(route, rules[0].stopFeet - .01, route.profile.tooLow! + 1);
  const samples = rules.flatMap(rule => input.stageEvidence.map(sample => ({
    ...sample, value: rule.stopFeet - .01, siteId: rule.siteId,
  })));
  const clear = run({ ...input, stageEvidence: samples });
  expect(clear.flowGuard?.action).toBe('clear');
  expect(clear.score).toBeLessThanOrEqual(74);
  expect(flowCheckExpired(clear, +now)).toBe(false);
  expect(flowCheckExpired(clear, +now + 10800000)).toBe(true);
  for (const rule of rules) {
    expect(route.evidenceNotes.some(note => note.sourceUrl === rule.url)).toBe(true);
    const missing = run({ ...input, stageEvidence: samples.filter(s => s.siteId !== rule.siteId) });
    expect(missing.flowGuard?.action).toBe('incomplete');
    expect(flowCheckExpired({ slug, flowGuard: { ...clear.flowGuard!, stages:
      clear.flowGuard!.stages!.filter(s => s.siteId !== rule.siteId) } }, +now)).toBe(true);
    const crest = { siteId: rule.siteId, observedAt, value: rule.stopFeet + (rule.aboveOnly ? .01 : 0) };
    if (rule.aboveOnly) {
      const at = run({ ...input, stageEvidence: samples.map(s => ({ ...s, value: rule.stopFeet })) });
      expect(at.flowGuard?.action).toBe('clear');
      expect(flowCheckExpired(at, +now)).toBe(false);
    }
    if (rule.flood) {
      expect(rule.flood.feet).toBeGreaterThan(rule.stopFeet);
      expect(route.evidenceNotes.some(n => n.sourceUrl === rule.flood!.url)).toBe(true);
      expect(run({ ...input, stageEvidence: [{ ...crest, value: rule.flood.feet }] }).flowGuard?.action).toBe('skip');
    }
    expect(flowCheckExpired({ slug, flowGuard: { ...clear.flowGuard!, stages: [crest] } }, +now)).toBe(true);
    const high = run({ ...input, stageEvidence: [crest] });
    expect(high.flowGuard?.action).toBe('skip');
    expect(high.flowGuard?.reason).toContain(rule.name);
    expect(high.readiness.status).toBe('skip');
    expect(high.rating).toBe('No-go');
    expect(high.outlooks.every(o => o.score == null)).toBe(true);
    const recent = samples.map(s => s.siteId === rule.siteId && Date.parse(s.observedAt) === +now - 900000
      ? { ...s, value: rule.stopFeet + .1 } : s);
    expect(run({ ...input, stageEvidence: recent }).flowGuard?.action).toBe('skip');
  }
});

it('includes both upstream closures on the Highway 17 through trip', () => {
  expect(reviewedStages('jacks-fork-river-highway-17-chilton').map(rule => [rule.siteId, rule.stopFeet]))
    .toEqual([['07066000', 6.4], ['07065495', 5.4], ['07065200', 4]]);
});

it('checks discharge and stage independently and preserves the original flood source', () => {
  const trip = withStages.find(r => r.slug === 'guadalupe-river-fm766-sh72')!;
  expect(trip.profile).toMatchObject({ tooLow: 200, tooHigh: 2000, upperLimitSource: 'guide-at' });
  expect(run(stageHistoryInput(trip, 10, 1999)).flowGuard?.action).toBe('clear');
  expect(run(stageHistoryInput(trip, 10, 2000)).readiness.status).toBe('skip');
  expect(run(stageHistoryInput(trip, 24, 1000)).readiness.status).toBe('skip');
  expect(run({ ...stageHistoryInput(trip, 10, 2000), stageEvidence: undefined }).readiness.status).toBe('skip');
  const middle = bounded.find(r => r.slug === 'youghiogheny-river-middle-ramcat-ohiopyle')!;
  expect(middle.profile).toMatchObject({ tooLow: 1.8, tooHigh: 3.5, upperLimitSource: 'guide-above' });
  expect(middle.evidenceNotes.some(n => n.sourceUrl === 'https://water.noaa.gov/gauges/CNFP1')).toBe(true);
});

it('excludes the above-Greer trips and the downstream-only Hatchet trip from upstream rules', () => {
  expect(reviewedStages('eleven-point-river-thomasville-cane-bluff')).toHaveLength(0);
  expect(reviewedStages('eleven-point-river-cane-bluff-greer-crossing')).toHaveLength(0);
  expect(reviewedStages('eleven-point-river-whitten-riverton')[0]).toMatchObject({ stopFeet: 4, flood: { feet: 10 } });
  expect(bounded.some(r => r.slug === 'hatchet-creek-highway-231-kings-bridge')).toBe(false);
});

it.each([
  ['cannon-river-faribault-dundas', '05354500', '14 ft', 'cfs'],
  ['maury-river-glen-maury-locher', '02024000', '5,000 cfs', 'ft'],
  ['south-fork-holston-route58-alvarado', '03473000', '3,000 cfs', 'ft'],
  ['staunton-river-long-island-brookneal', '02062500', '10,000 cfs', 'ft'],
])('keeps the supplemental limit manual for %s', (slug, site, limit, unit) => {
  const route = listScoredRivers().find(r => r.slug === slug)!;
  expect(route.gaugeSource.unit).toBe(unit);
  expect(route.statusText).toMatch(/manual/i);
  expect(route.evidenceNotes.some(n => n.sourceUrl && n.value?.includes(site) && n.value.includes(limit))).toBe(true);
  expect(route.profile.tooHigh == null || route.profile.upperLimitSource === 'flood-stage').toBe(true);
});

it('uses Great Barrington as a separate high-water check for the Berkshire trips', () => {
  const trips = listScoredRivers().filter(r => additionalDischarge(r.slug)?.siteId === '01197500');
  expect(trips).toHaveLength(12);
  for (const trip of trips) {
    expect(['01197145', '01198125']).toContain(trip.gaugeSource.siteId);
    expect(trip.profile.tooHigh).toBeUndefined();
    const input = { river: trip, weather, now, gauge: { ...args(350).gauge, sourceId: trip.gaugeSource.id } };
    const check = (current: number) => run({ ...input, launchGauge: {
      ...input.gauge, sourceId: 'usgs-01197500', current, dischargeNow: current,
    } });
    const clear = check(999);
    expect(clear.flowGuard?.action).toBe('clear');
    expect(flowCheckExpired(clear, +now)).toBe(false);
    expect(flowCheckExpired({ ...clear, flowGuard: { ...clear.flowGuard!, cfs: 1000 } }, +now)).toBe(true);
    expect(flowCheckExpired({ river: trip }, +now)).toBe(true);
    expect(check(1000).readiness.status).toBe('skip');
    expect(check(1001).flowGuard?.reason).toContain('Great Barrington');
    expect(run(input).flowGuard?.action).toBe('incomplete');
    expect(run({ ...input, launchGauge: input.gauge }).flowGuard?.action).toBe('incomplete');
  }
});

it('checks Archuleta discharge and Farmington flood stage on the entire San Juan trip', () => {
  const trip = withStages.find(r => r.slug === 'san-juan-river-navajo-dam-among-waters')!;
  const input = stageHistoryInput(trip, 4);
  const check = (current: number) => run({ ...input, launchGauge: { ...input.launchGauge!, current, dischargeNow: current } });
  expect(check(2000).flowGuard?.action).toBe('clear');
  expect(check(2001).flowGuard?.action).toBe('skip');
  expect(run({ ...input, launchGauge: undefined }).flowGuard?.action).toBe('incomplete');
  expect(run({ ...stageHistoryInput(trip, 8.5), launchGauge: undefined }).flowGuard?.action).toBe('skip');
  expect(run({ ...input, launchGauge: { ...input.launchGauge!, current: 2001 }, stageEvidence: [] }).flowGuard?.action).toBe('skip');
  expect(additionalDischarge('san-juan-river-blanco-among-waters')).toBeUndefined();
});

it('keeps restrictions on the reviewed legs and uses the current Crawfordsville stage', () => {
  expect(reviewedStages('milwaukee-river-lime-kiln-village-park')[0]).toMatchObject({ stopFeet: 7.5, aboveOnly: true });
  expect(reviewedStages('milwaukee-river-waubedonia-veterans')[0].stopFeet).toBe(11);
  expect(reviewedStages('sugar-creek-deers-mill-cox-ford')[0]).toMatchObject({ stopFeet: 5, siteId: '03339500' });
  expect(reviewedStages('james-river-hl-kerr-ralph-cox')[0].stopFeet).toBe(7);
  expect(reviewedStages('james-river-shelvin-rock-hooten-town')).toHaveLength(0);
});

it('uses Beach Street on the Panther Island trip even when Fort Worth stays low', () => {
  const trip = withStages.find(r => r.slug === westFork.route)!;
  const input = () => stageHistoryInput(trip, 2, 806);
  const sample = input();
  const beach = sample.flowEvidence!.secondary;
  expect(beach.siteId).toBe('08048543');
  beach.samples.at(-1)!.value = 2000;
  const good = run(sample);
  expect(good.flowGuard).toMatchObject({ action: 'clear', station: beach.siteId, cfs: 2000 });
  expect(flowCheckExpired(good, +now)).toBe(false);
  expect(flowCheckExpired({ ...good, flowGuard: { ...good.flowGuard!, cfs: 2001 } }, +now)).toBe(true);
  beach.samples.at(-1)!.value = 2920;
  const high = run(sample);
  expect(high.readiness.status).toBe('skip');
  expect(high.flowGuard?.reason).toContain('Beach Street');
  expect(run({ ...sample, stageEvidence: [] }).flowGuard?.action).toBe('skip');
  beach.samples.at(-1)!.value = 100;
  beach.samples[3].value = 2001;
  expect(run(sample).flowGuard?.action).toBe('skip');
  beach.samples[3].value = 100;
  sample.flowEvidence!.primary.samples[6].value = 2001;
  expect(run(sample).flowGuard?.reason).toContain('Fort Worth');
  expect(run(stageHistoryInput(trip, 2, 2001)).readiness.status).toBe('skip');
  const absent = input();
  absent.flowEvidence!.secondary.samples = [];
  expect(run(absent).flowGuard?.action).toBe('incomplete');
  expect(run({ ...absent, stageEvidence: [{ siteId: westFork.primary, observedAt, value: 8 }] }).flowGuard?.action).toBe('skip');
  const gap = input();
  gap.flowEvidence!.secondary.samples.splice(2, 6);
  expect(run(gap).flowGuard?.action).toBe('incomplete');
  const estimate = input();
  Object.assign(estimate.flowEvidence!.secondary.samples.at(-1)!, { estimated: true });
  expect(run(estimate).flowGuard?.action).toBe('incomplete');
  const wrong = input();
  wrong.flowEvidence!.secondary.siteId = '08049300';
  expect(run(wrong).flowGuard?.action).toBe('incomplete');
});

it('checks the two Greens Bayou flood levels at their own gauges', () => {
  const slug = 'greens-bayou-brock-adventure-thomas-bell-foster';
  expect(reviewedStages(slug).map(s => [s.siteId, s.stopFeet])).toEqual([['08076000', 55], ['08076700', 27]]);
  const route = withStages.find(r => r.slug === slug)!;
  const input = stageHistoryInput(route, 54.53, 6370);
  const result = run({ ...input, stageEvidence: [...input.stageEvidence,
    { siteId: '08076700', observedAt, value: 29.83 }] });
  expect(result.readiness.status).toBe('skip');
  expect(result.flowGuard?.reason).toContain('Ley Road');
});

it('screens the FM 580 route below 500 cfs and preserves the 2,000 cfs stop', () => {
  const trip = bounded.find(r => r.slug === 'colorado-river-fm580-colorado-bend')!;
  expect(trip.profile).toMatchObject({ tooLow: 500, tooHigh: 2000, upperLimitSource: 'guide-at' });
  expect(run(stageHistoryInput(trip, 1, 499)).readiness.status).toBe('skip');
  expect(run(stageHistoryInput(trip, 1, 500)).gaugeBand).toBe('minimum-met');
  expect(run(stageHistoryInput(trip, 1, 2000)).readiness.status).toBe('skip');
});
