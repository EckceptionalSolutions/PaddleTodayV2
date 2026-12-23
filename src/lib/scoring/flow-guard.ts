import { checkStageHistory } from './stage-history';
import { suwanneeCheck } from './suwannee';
import { westFork, additionalDischarge, exceedsDischarge, type StageSample, mariscal, flowPolicy, GAUGE_STALE_MINUTES, type FlowGuard } from '@paddletoday/api-contract';
import type { GaugeReading, GaugeSample, RiverScoreResult } from '../types';
import { ratingForScore } from '../winter-rating';
import { recentRiseWarning } from './gauge';
import { buildOfflineOutlooks } from './outlooks';

type History = { siteId: string; samples: GaugeSample[] };
export type FlowEvidence = { primary: History; secondary: History };

const hour = 3600000;
const freshness = GAUGE_STALE_MINUTES.usgs * 60000;

// Reconstruct from observations on every refresh, including after a restart.
// A history gap cannot count as evidence that a flood has passed.
function windowFor(input: History | undefined, station: string, now: number) {
  if (input?.siteId !== station) return;
  const last = input.samples.at(-1);
  if (!last) return;
  const time = Date.parse(last.observedAt);
  if (!(time <= now && time + freshness > now) || !(last.value >= 0 && Number.isFinite(last.value))) return;
  const samples = [];
  let previous = time;
  let complete = true;
  for (let i = input.samples.length - 1; i >= 0; i--) {
    const sample = input.samples[i];
    const t = Date.parse(sample.observedAt);
    if (
      !Number.isFinite(t) ||
      (samples.length && t >= previous) ||
      !Number.isFinite(sample.value) ||
      sample.value < 0 ||
      sample.iceAffected
    ) {
      if (time - previous < 24 * hour) complete = false;
      break;
    }
    if (previous - t > hour && time - previous < 24 * hour) complete = false;
    samples.push({ ...sample, t });
    previous = t;
    if (time - t >= 7 * 24 * hour) break;
  }
  return { last, time, samples, complete: complete && time - previous >= 24 * hour };
}

function evaluate(
  result: RiverScoreResult,
  data: FlowEvidence | undefined,
  now: number,
): FlowGuard | undefined {
  const { river, gauge } = result;
  if (river.slug === mariscal.slug) {
    if (!gauge || gauge.sourceId !== 'nwps-TELT2' || result.liveData.gauge.state !== 'live') return;
    const cfs = gauge.current;
    const low = cfs < mariscal.dayMinimum;
    const high = cfs > mariscal.highWater;
    const reason = low
      ? 'Skip the day trip. NPS describes a Mariscal day float above 300 cfs at Johnson Ranch.'
      : high
        ? 'Skip above 2,000 cfs at Johnson Ranch. Check NPS high-water permit restrictions.'
        : (cfs > mariscal.openBoatCaution ? 'Open boats need extra caution above 1,000 cfs. ' : '') +
          river.profile.requiredAccessCheck;
    return {
      station: mariscal.siteId, cfs, observedAt: gauge.observedAt,
      validUntil: new Date(Date.parse(gauge.observedAt) + GAUGE_STALE_MINUTES.nwps * 60000).toISOString(),
      action: low || high ? 'skip' : 'review', reason,
    };
  }
  const rule = flowPolicy(river.slug);
  if (!rule) return;
  const up = windowFor(data?.secondary, rule.upstream, now);
  const down = windowFor(data?.primary, rule.primary, now);
  const primary =
    gauge &&
    river.gaugeSource.siteId === rule.primary &&
    gauge.sourceId === river.gaugeSource.id &&
    gauge.unit === 'cfs' &&
    result.liveData.gauge.state === 'live'
      ? gauge
      : null;
  const validUntil = new Date(Math.min(up?.time ?? now, down?.time ?? now) + freshness).toISOString();
  const decision = (action: FlowGuard['action'], reason: string): FlowGuard => ({
    station: rule.upstream,
    observedAt: up?.last.observedAt,
    cfs: up?.last.value,
    validUntil,
    action,
    reason,
  });
  if (up && up.last.value >= rule.flood) {
    return decision(
      'skip',
      'Upstream flow at FM 474 is at least ' +
        rule.flood +
        ' cfs. Floodwater may reach this trip before the downstream gauge rises.',
    );
  }
  if (primary && primary.current < rule.minimum) {
    return decision(
      'skip',
      'Spring Branch is below the ' +
        rule.minimum +
        ' cfs recreational minimum. Expect exposed rock and limited exits.',
    );
  }
  if (
    !up?.complete ||
    !down?.complete ||
    !primary ||
    up.time > down.time + hour ||
    down.time > up.time + hour ||
    down.time !== Date.parse(primary.observedAt) ||
    down.last.value !== primary.current
  ) {
    return decision(
      'incomplete',
      'Wait for current, aligned flow readings and a full day of history at FM 474 and Spring Branch.',
    );
  }
  const rising = (series: typeof up) =>
    recentRiseWarning(river, {
      ...primary,
      current: series.last.value,
      observedAt: series.last.observedAt,
      recentLow: undefined,
      recentSamples: series.samples,
    });
  const floodAt = (series: typeof up) => series.samples.find((s) => s.value >= rule.flood)?.t;
  const lastUp = floodAt(up);
  const lastDown = floodAt(down);
  if (lastUp || lastDown) {
    // Don't clear in the trough between stations, or on a second upstream pulse.
    const pending = lastUp && (!lastDown || lastDown < lastUp);
    const stableHours = pending ? 24 : 3;
    const settled = (series: typeof up) =>
      !rising(series) &&
      series.samples.every((s) => series.time - s.t > stableHours * hour || s.value <= rule.reviewAbove);
    if (!settled(up) || !settled(down)) {
      return decision(
        'skip',
        'Recent flood. Wait for the downstream crest to pass and both stations to stabilize. Check for closures and new debris.',
      );
    }
  }
  if (up.last.value > rule.reviewAbove || rising(up)) {
    return decision(
      'review',
      up.last.value > rule.reviewAbove
        ? 'FM 474 upstream exceeds ' + rule.reviewAbove + ' cfs. Check local conditions before committing.'
        : 'Flow is rising rapidly upstream at FM 474. Check for storms and changing levels.',
    );
  }
  return decision('clear', 'No additional flow restriction. Check the crossing and local conditions.');
}

function dischargeCheck(rule: NonNullable<ReturnType<typeof additionalDischarge>>, gauge: GaugeReading | null | undefined, now: number): FlowGuard {
  const station = rule.siteId;
  const name = station === '01197500' ? 'Great Barrington' : station === '09355500' ? 'Archuleta' : 'Ponca';
  const time = Date.parse(gauge?.observedAt ?? '');
  if (!gauge || gauge.sourceId !== 'usgs-' + station || gauge.unit !== 'cfs' ||
      !Number.isFinite(gauge.current) || gauge.current < 0 || !(time <= now && time + freshness > now)) {
    return {
      station, action: 'incomplete', validUntil: new Date(now + freshness).toISOString(),
      reason: 'Wait for current flow at ' + name + '.',
    };
  }
  const high = exceedsDischarge(rule, gauge.current);
  const warning = name === 'Great Barrington'
    ? 'Skip this trip. The Housatonic Valley Association urges extreme caution at 1,000 cfs or more at Great Barrington.'
    : name === 'Archuleta'
      ? 'Skip this trip. Above 2,000 cfs at Archuleta, hazards below Navajo Dam become especially dangerous.'
      : 'Skip this trip. The National Park Service considers flows above 1,600 cfs at Ponca unsafe.';
  return {
    station, observedAt: gauge.observedAt, cfs: gauge.current, validUntil: new Date(time + freshness).toISOString(),
    action: high ? 'skip' : 'clear',
    reason: high ? warning : name + ' is within its high-water limit. Recheck both gauges before launching.',
  };
}

// Use the full USGS series: the chart omits short crests. An estimated
// reading can trigger a stop, but cannot clear the three-hour recovery.
function westForkCheck(result: RiverScoreResult, data: FlowEvidence | undefined, now: number): FlowGuard {
  const primary = data?.primary.siteId === westFork.primary ? data.primary.samples : [];
  const beach = data?.secondary.siteId === westFork.siteId ? data.secondary.samples : [];
  const last = beach.at(-1);
  const end = Date.parse(result.gauge?.observedAt ?? '');
  const other = Date.parse(last?.observedAt ?? '');
  const fresh = (t: number) => t <= now && t + freshness > now;
  const validUntil = new Date(Math.min(fresh(end) ? end : now, fresh(other) ? other : now) + freshness).toISOString();
  const decision = (action: FlowGuard['action'], reason: string): FlowGuard => ({
    station: westFork.siteId, action, reason, validUntil,
    ...(last && fresh(other) && !last.iceAffected && Number.isFinite(last.value) && last.value >= 0
      ? { observedAt: last.observedAt, cfs: last.value } : {}),
  });
  const recoveryStart = Math.min(fresh(end) ? end : now, fresh(other) ? other : now) - 3 * hour;
  const high = (samples: GaugeSample[]) => samples.some(sample => {
    const t = Date.parse(sample.observedAt);
    return t <= now && t >= recoveryStart &&
      Number.isFinite(sample.value) && sample.value > westFork.maxCfs;
  });
  const location = high(primary) ? 'Fort Worth' : high(beach) ? 'Beach Street' : undefined;
  if (location) return decision('skip', location + ' exceeded 2,000 cfs. Wait for three hours at or below the limit at both gauges.');
  const complete = (samples: GaugeSample[], time: number) => {
    let previous = Infinity;
    for (let i = samples.length - 1; i >= 0; i--) {
      const s = samples[i];
      const t = Date.parse(s.observedAt);
      if (!(t < previous) || (i < samples.length - 1 && previous - t > hour) ||
          !Number.isFinite(s.value) || s.value < 0 || s.iceAffected || s.estimated) return false;
      if (time - t >= 3 * hour) return true;
      previous = t;
    }
    return false;
  };
  if (!fresh(end) || !fresh(other) || Math.abs(end - other) > hour ||
      result.gauge?.sourceId !== 'usgs-' + westFork.primary || result.gauge.unit !== 'cfs' ||
      primary.at(-1)?.observedAt !== result.gauge.observedAt || primary.at(-1)?.value !== result.gauge.current ||
      !complete(primary, end) || !complete(beach, other)) {
    return decision('incomplete', 'Wait for current flow and three hours of readings at Fort Worth and Beach Street.');
  }
  return decision('clear', 'Both gauges are at or below 2,000 cfs. Verify each portage and exit.');
}

function waterChecks(result: RiverScoreResult, data: FlowEvidence | undefined, stages: StageSample[] | undefined, now: number, gauge?: GaugeReading | null) {
  const rule = additionalDischarge(result.river.slug);
  const stage = checkStageHistory(result, stages, now);
  if (!rule) return stage;
  const flow = rule === westFork ? westForkCheck(result, data, now) : dischargeCheck(rule, gauge, now);
  if (!stage) return flow;
  // A known stop at either station takes precedence over missing evidence.
  const decision = stage.action === 'skip' || flow.action === 'clear' ? stage : flow;
  return {
    ...flow, stages: stage.stages, action: decision.action, reason: decision.reason,
    validUntil: new Date(Math.min(Date.parse(stage.validUntil), Date.parse(flow.validUntil))).toISOString(),
  };
}

export function applyFlowGuard(
  result: RiverScoreResult,
  data: FlowEvidence | undefined,
  now: number,
  stages?: StageSample[],
  launchGauge?: GaugeReading | null,
): RiverScoreResult {
  const flowGuard = waterChecks(result, data, stages, now, launchGauge)
    ?? suwanneeCheck(result, stages, now) ?? evaluate(result, data, now);
  if (!flowGuard) return result;
  const { action, reason } = flowGuard;
  if (action === 'clear') return { ...result, flowGuard };
  const skip = action === 'skip';
  const score = Math.min(result.score, skip ? 49 : 74);
  const locked =
    result.readiness.status === 'skip' ||
    result.readiness.status === 'withheld' ||
    (!skip && result.rating === 'No-go');
  const label = 'River flow check';
  return {
    ...result,
    flowGuard,
    score,
    rating: ratingForScore(score),
    readiness: locked
      ? result.readiness
      : skip
        ? { status: 'skip', label: 'Skip', reason }
        : action === 'incomplete'
          ? { status: 'withheld', label: 'Withheld', reason }
          : { status: 'verify', label: 'Verify', reviewRequired: true, reason },
    explanation: locked ? result.readiness.reason + ' ' + reason : reason,
    scoreBreakdown: {
      ...result.scoreBreakdown,
      finalScore: score,
      capReasons: [reason, ...result.scoreBreakdown.capReasons],
    },
    factors: [
      {
        id: 'flow-guard',
        label,
        value: skip ? 'Skip' : 'Check conditions',
        detail: reason,
        impact: 'negative',
      },
      ...result.factors,
    ],
    checklist: [{ label, detail: reason, status: skip ? 'skip' : 'watch' }, ...result.checklist],
    outlooks: buildOfflineOutlooks(reason),
  };
}
