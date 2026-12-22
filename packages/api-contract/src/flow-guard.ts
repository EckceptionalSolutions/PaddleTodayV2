import { reviewedLimits, reviewedStages, stageSites, stageStop, type StageLimit, type StageRule } from './upper-stages';
export { floodSource, reviewedStages, stageStop, type StageRule } from './upper-stages';
import { suwanneeLeg, type StageSample } from './suwannee';

export const GAUGE_STALE_MINUTES = { usgs: 180, mn_dnr: 360, nwps: 180 } as const;

export interface FlowGuard {
  stages?: StageSample[];
  station: string;
  observedAt?: string;
  cfs?: number;
  validUntil: string;
  action: 'clear' | 'review' | 'skip' | 'incomplete';
  reason: string;
}

// This itinerary starts at Ponca and passes Pruitt, its primary station.
export const ponca = { siteId: '07055660', maxCfs: 1600, route: 'buffalo-river-ponca-hasty' } as const;

export const mariscal = {
  slug: 'rio-grande-mariscal-canyon-talley-solis',
  siteId: 'TELT2',
  dayMinimum: 301,
  openBoatCaution: 1000,
  highWater: 2000,
} as const;

export const kountze = {
  siteId: '08041500',
  name: 'Kountze',
  url: 'https://www.nps.gov/thingstodo/paddle-village-creek.htm',
  label: 'National Park Service guidance',
  stopFeet: 10,
  warning: 'Skip at 10 ft or higher at Kountze. Swift water can sweep boats into trees and debris.',
} as const;

export const bastrop = {
  name: 'Bastrop',
  siteId: '08159200',
  stopFeet: 14,
  warning: 'Skip at 14 ft or higher at Bastrop. Water overtops low banks. Check releases, debris and access even at lower levels.',
  url: 'https://water.noaa.gov/gauges/BRTT2',
  label: 'NOAA river stages',
} as const;

function legacyStage(slug?: string) {
  if (slug === 'colorado-river-utley-bridge-fishermans-park') return bastrop;
  if (usesKountzeStage(slug)) return kountze;
}

export function stageLimits(slug?: string): readonly StageLimit[] {
  const rule = legacyStage(slug);
  return rule ? [rule] : reviewedLimits(slug);
}

export function stagePolicies(slug?: string): readonly StageRule[] {
  const rule = legacyStage(slug);
  return rule ? [rule] : reviewedStages(slug);
}

export function stagePolicy(slug?: string): StageRule | undefined {
  return stagePolicies(slug)[0];
}

export function needsStageHistory(siteId: string) {
  return siteId === kountze.siteId || siteId === bastrop.siteId || stageSites.has(siteId);
}

const villageTrips = new Set([
  'village-creek-fm418-sh327',
  'village-creek-sh327-baby-galvez',
  'village-creek-fm418-baby-galvez',
  'village-creek-baby-galvez-us-96',
  'village-creek-sh327-us-96',
  'village-creek-us-96-state-park',
  'village-creek-baby-galvez-state-park',
  'village-creek-fm418-state-park',
]);

export function usesKountzeStage(slug?: string) {
  return !!slug && villageTrips.has(slug);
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
  if (slug === ponca.route) {
    const guard = item.flowGuard;
    if (guard?.station !== ponca.siteId || !(Date.parse(guard.validUntil) > now)) return true;
    if (guard.action === 'skip' || guard.action === 'incomplete') return false;
    const time = Date.parse(guard.observedAt ?? '');
    return guard.action !== 'clear' || !Number.isFinite(guard.cfs) || guard.cfs! < 0 || guard.cfs! > ponca.maxCfs ||
      !(time <= now && time + GAUGE_STALE_MINUTES.usgs * 60000 > now);
  }
  if (slug === mariscal.slug) {
    const guard = item.flowGuard;
    if (guard?.station !== mariscal.siteId || !(Date.parse(guard.validUntil) > now)) return true;
    const time = Date.parse(guard.observedAt ?? '');
    return !(time <= now && time + GAUGE_STALE_MINUTES.nwps * 60000 > now) ||
      !Number.isFinite(guard.cfs) || guard.cfs! < 0 ||
      guard.action !== (guard.cfs! < mariscal.dayMinimum || guard.cfs! > mariscal.highWater ? 'skip' : 'review');
  }
  const rules = stageLimits(slug);
  const rule = rules[0];
  if (rule) {
    const guard = item.flowGuard;
    if (guard?.station !== rule.siteId || !(Date.parse(guard.validUntil) > now)) return true;
    if (guard.action === 'skip') return false;
    if (guard.action !== 'clear' || guard.stages?.length !== rules.length) return true;
    return rules.some(limit => {
      const stage = guard.stages?.find(sample => sample.siteId === limit.siteId);
      const time = Date.parse(stage?.observedAt ?? '');
      return !stage || !Number.isFinite(stage.value) || stage.value < 0 || stageStop(limit, stage.value) ||
        !(time <= now && time + GAUGE_STALE_MINUTES.usgs * 60000 > now);
    });
  }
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

export function stopsAtLimit(source?: string) {
  return source === 'guide-at' || source === 'flood-stage';
}

export function upperStopLabel(source?: string) {
  if (source === 'flood-stage') return 'Skip at or above flood stage of ';
  return stopsAtLimit(source) ? 'Skip at or above ' : 'Skip above ';
}
