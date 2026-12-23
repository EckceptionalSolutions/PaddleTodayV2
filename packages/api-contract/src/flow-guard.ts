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

// These trips need a separate discharge reading in addition to their local gauge.
const berkshires = new Set([
  'housatonic-river-fred-garner-decker',
  'housatonic-river-decker-woods-pond',
  'housatonic-river-woods-pond-lee-athletic',
  'housatonic-river-fred-garner-woods-pond',
  'housatonic-river-decker-lee-athletic',
  'housatonic-river-fred-garner-lee-athletic',
  'housatonic-river-brookside-covered-bridge',
  'housatonic-river-covered-bridge-rannapo',
  'housatonic-river-brookside-rannapo',
  'housatonic-river-division-covered-bridge',
  'housatonic-river-east-sheffield-covered-bridge',
  'housatonic-river-east-sheffield-rannapo',
]);

export const westFork = {
  route: 'west-fork-trinity-river-panther-island-handley-ederville',
  primary: '08048000', siteId: '08048543', maxCfs: 2000,
} as const;

const barrington = { siteId: '01197500', maxCfs: 1000 };
const archuleta = { siteId: '09355500', maxCfs: 2000 };

export function additionalDischarge(slug?: string) {
  if (slug === westFork.route) return westFork;
  if (slug === ponca.route) return ponca;
  if (slug === 'san-juan-river-navajo-dam-among-waters') return archuleta;
  if (slug && berkshires.has(slug)) return barrington;
}

export function exceedsDischarge(rule: { siteId: string; maxCfs: number }, value: number) {
  return rule.siteId === barrington.siteId ? value >= rule.maxCfs : value > rule.maxCfs;
}

export const mariscal = {
  slug: 'rio-grande-mariscal-canyon-talley-solis',
  siteId: 'TELT2',
  dayMinimum: 301,
  openBoatCaution: 1000,
  highWater: 2000,
} as const;

// The cache validator needs only the numeric limits, not the explanatory copy.
const kountzeLimit = { siteId: '08041500', stopFeet: 10 } as const;
const bastropLimit = { siteId: '08159200', stopFeet: 14 } as const;

export const kountze = {
  ...kountzeLimit,
  name: 'Kountze',
  url: 'https://www.nps.gov/thingstodo/paddle-village-creek.htm',
  label: 'National Park Service guidance',
  warning: 'Skip at 10 ft or higher at Kountze. Swift water can sweep boats into trees and debris.',
} as const;

export const bastrop = {
  name: 'Bastrop',
  ...bastropLimit,
  warning: 'Skip at 14 ft or higher at Bastrop. Water overtops low banks. Check releases, debris and access even at lower levels.',
  url: 'https://water.noaa.gov/gauges/BRTT2',
  label: 'NOAA river stages',
} as const;

function legacyStage(slug?: string) {
  if (slug === 'colorado-river-utley-bridge-fishermans-park') return bastropLimit;
  if (usesKountzeStage(slug)) return kountzeLimit;
}

export function stageLimits(slug?: string): readonly StageLimit[] {
  const rule = legacyStage(slug);
  return rule ? [rule] : reviewedLimits(slug);
}

export function stagePolicies(slug?: string): readonly StageRule[] {
  const rule = legacyStage(slug);
  return rule ? [rule === bastropLimit ? bastrop : kountze] : reviewedStages(slug);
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
  },
};

function flowLimits(slug?: string) {
  if (slug && Object.hasOwn(policies, slug)) return policies[slug as keyof typeof policies];
}

export function flowPolicy(slug?: string) {
  const policy = flowLimits(slug);
  if (policy) return {
    ...policy,
    hazard: 'Edge Falls Road, mile 3.6. Debris can trap paddlers. Scout early. Skip if safe passage or a legal, safe carry is uncertain.',
  };
}

export function needsFlowHistory(site: string) {
  return site === westFork.siteId || site === westFork.primary || Object.values(policies).some((rule) => rule.upstream === site || rule.primary === site);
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
  const extra = additionalDischarge(slug);
  if (extra) {
    const guard = item.flowGuard;
    if (guard?.station !== extra.siteId || !(Date.parse(guard.validUntil) > now)) return true;
    if (guard.action === 'skip' || guard.action === 'incomplete') return false;
    const time = Date.parse(guard.observedAt ?? '');
    if (guard.action !== 'clear' || !Number.isFinite(guard.cfs) || guard.cfs! < 0 || exceedsDischarge(extra, guard.cfs!) ||
      !(time <= now && time + GAUGE_STALE_MINUTES.usgs * 60000 > now)) return true;
    if (!stageLimits(slug).length) return false;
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
    if (guard?.station !== (extra ?? rule).siteId || !(Date.parse(guard.validUntil) > now)) return true;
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
  const policy = flowLimits(slug);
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
