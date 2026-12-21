import { GAUGE_STALE_MINUTES, stagePolicy, type FlowGuard, type StageSample } from '@paddletoday/api-contract';
import type { RiverScoreResult } from '../types';

const hour = 3600000;
const lifetime = GAUGE_STALE_MINUTES.usgs * 60000;
const recovery = 3 * hour;

// USGS 00065 is a gage height in feet. Never convert a discharge threshold to a stage.
export function checkStageHistory(
  result: RiverScoreResult, history: StageSample[] | undefined, now: number,
): FlowGuard | undefined {
  const rule = stagePolicy(result.river.slug);
  if (!rule) return;
  const { siteId, stopFeet, name } = rule;
  const gauge = result.gauge;
  const latest = history?.at(-1);
  const end = Date.parse(latest?.observedAt ?? '');
  const valid = (s: StageSample) => s.siteId === siteId && Number.isFinite(s.value) && s.value >= 0;
  const current = latest && valid(latest) && end <= now && end + lifetime > now;
  const flowTime = Date.parse(gauge?.observedAt ?? '');
  const decision = (action: FlowGuard['action'], reason: string): FlowGuard => ({
    action, reason, station: siteId,
    observedAt: current ? latest.observedAt : undefined,
    stages: current ? [latest] : [],
    validUntil: new Date(Math.min(current ? end : now, Number.isFinite(flowTime) ? flowTime : now) + lifetime).toISOString(),
  });
  const missing = () => decision('incomplete', 'Wait for current flow and three hours of reliable water levels at ' + name + '.');
  if (!current || !history) return missing();
  if (latest.value >= stopFeet) {
    return decision('skip', name + ' is at ' + latest.value.toFixed(2) + ' ft. ' + rule.warning);
  }
  if (result.river.gaugeSource.siteId !== siteId || gauge?.sourceId !== 'usgs-' + siteId ||
      gauge.unit !== 'cfs' || result.liveData.gauge.state !== 'live' ||
      !(flowTime <= now && flowTime + lifetime > now && Math.abs(end - flowTime) <= hour)) return missing();

  // Require three hours below the stop after a crest. Sparse data cannot release the hold.
  let previous = end;
  for (let i = history.length - 2; i >= 0; i--) {
    const sample = history[i];
    const t = Date.parse(sample.observedAt);
    if (!valid(sample) || !(t < previous && previous - t <= hour)) return missing();
    if (sample.value >= stopFeet) {
      return decision('skip', 'Recent high water at ' + name + '. Wait for three hours below ' + stopFeet + ' ft and check for new debris and closures.');
    }
    if (end - t >= recovery) {
      return decision('clear', name + ' is below ' + stopFeet + ' ft. Check local current, debris and access before launch.');
    }
    previous = t;
  }
  return missing();
}
