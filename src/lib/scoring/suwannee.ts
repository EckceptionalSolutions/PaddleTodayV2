import { GAUGE_STALE_MINUTES, suwanneeLeg, type FlowGuard, type StageSample } from '@paddletoday/api-contract';
import type { RiverScoreResult } from '../types';

export function suwanneeCheck(result: RiverScoreResult, observations: StageSample[] | undefined, now: number): FlowGuard | undefined {
  const leg = suwanneeLeg(result.river.slug);
  if (!leg) return;
  const lifetime = GAUGE_STALE_MINUTES.usgs * 60000;
  const primary = result.gauge;
  const samples: StageSample[] = [];
  const fresh = (time: string) => Date.parse(time) <= now && Date.parse(time) + lifetime > now;
  const valid = primary?.sourceId === 'usgs-02315500' && primary.unit === 'ft' &&
    Number.isFinite(primary.current) && fresh(primary.observedAt) && result.liveData.gauge.state === 'live';
  if (valid) samples.push({siteId:'02315500', observedAt:primary.observedAt, value:primary.current});
  let stop: string | undefined;
  let watch: string | undefined;
  for (const station of leg.stations) {
    const matches = observations?.filter(row => row.siteId === station.siteId);
    if (matches?.length !== 1) continue;
    const row = matches[0];
    if (!fresh(row.observedAt) || !Number.isFinite(row.value)) continue;
    samples.push({siteId:row.siteId, value:row.value, observedAt:row.observedAt});
    const elevation = Math.round((row.value + station.offset) * 100) / 100;
    const level = station.name + ' is at ' + elevation + ' ft NAVD88. ';
    // Ellaville campsites can flood before the official minor flood stage.
    if (elevation >= station.stop) stop ??= level + 'Flooding can block river access. Skip this trip.';
    else if (elevation >= station.action) watch ??= level + 'The river has reached the NWS action stage. Check local access and forecasts.';
  }
  const decision = (action: FlowGuard['action'], reason: string): FlowGuard => ({
    station: '02315500', observedAt: valid ? primary.observedAt : undefined, stages:samples,
    validUntil: new Date(Math.min(now, ...samples.map(s => Date.parse(s.observedAt))) + lifetime).toISOString(),
    action, reason,
  });
  if (stop) return decision('skip', stop);
  if (valid && primary.current > 62) return decision('skip', 'White Springs exceeds 62 ft. Florida DEP warns of dangerous water and possible camp or park closures.');
  if (!valid || samples.length !== leg.stations.length + 1) return decision('incomplete', 'Wait for current readings at White Springs and all required local gauges.');
  if (watch) return decision('review', watch);
  if (primary.current <= 52) return decision('review', 'White Springs is at or below 52 ft. Check for shallow sections, exposed rock and difficult landings.');
  if (primary.current > 58) return decision('review', 'White Springs is above 58 ft. Check for swift current, debris and flooded banks.');
  if (leg.overnightConflict) return decision('review', leg.warning);
  return decision('clear', 'White Springs is a regional check. Verify local current, camps and access before launch.');
}
