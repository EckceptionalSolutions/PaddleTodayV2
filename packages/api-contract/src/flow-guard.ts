import { suwanneeLeg, type StageSample } from './suwannee';

export const GAUGE_STALE_MINUTES = { usgs: 180, mn_dnr: 360 } as const;

export interface FlowGuard {
  stages?: StageSample[];
  station: string;
  observedAt?: string;
  cfs?: number;
  validUntil: string;
  action: 'clear' | 'review' | 'skip' | 'incomplete';
  reason: string;
}

// Explicit reach opt-in. Two trips sharing a primary gauge can have different hazards.
const policies = {
  'guadalupe-river-fm3351-state-park': {
    primary: '08167500',
    timeZone: 'America/Chicago',
    upstream: '08167200',
    minimum: 200,
    reviewAbove: 1200,
    flood: 5000,
    hazard:
      'Edge Falls Road, mile 3.6. Debris can trap paddlers. Scout early. Skip if safe passage or a legal, safe carry is uncertain.',
  },
};

export function flowPolicy(slug?: string) {
  if (slug && Object.hasOwn(policies, slug)) return policies[slug as keyof typeof policies];
}

export function needsFlowHistory(site: string) {
  return Object.values(policies).some((rule) => rule.upstream === site || rule.primary === site);
}

type Timed = { river?: { slug?: string }; slug?: string; flowGuard?: FlowGuard; winterValidUntil?: string };

export function assessmentDeadline(item: Timed) {
  return Math.min(
    item.winterValidUntil === undefined ? Infinity : Date.parse(item.winterValidUntil),
    item.flowGuard ? Date.parse(item.flowGuard.validUntil) : Infinity,
  );
}

export function flowCheckExpired(item: Timed, now: number) {
  const slug = item.river?.slug ?? item.slug;
  const leg = suwanneeLeg(slug);
  if (leg) {
    const guard = item.flowGuard;
    if (!guard || guard.station !== '02315500' || !(Date.parse(guard.validUntil) > now)) return true;
    if (guard.action === 'skip' || guard.action === 'incomplete') return false;
    if (!['clear','review'].includes(guard.action) || !Array.isArray(guard.stages)) return true;
    return ['02315500', ...leg.stations.map(s => s.siteId)].some(id =>
      guard.stages!.filter(s => s.siteId === id && Number.isFinite(s.value) && Date.parse(s.observedAt) <= now &&
        Date.parse(s.observedAt) + GAUGE_STALE_MINUTES.usgs * 60000 > now).length !== 1);
  }
  const policy = flowPolicy(slug);
  if (!policy) return false;
  const check = item.flowGuard;
  if (!check || check.station !== policy.upstream || !(Date.parse(check.validUntil) > now)) return true;
  if (check.action === 'skip' || check.action === 'incomplete') return false;
  return (
    !['clear', 'review'].includes(check.action) ||
    !Number.isFinite(check.cfs) ||
    check.cfs! < 0 ||
    !(Date.parse(check.observedAt ?? '') <= now)
  );
}
