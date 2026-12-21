export interface FlowGuard {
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
  const policy = flowPolicy(item.river?.slug ?? item.slug);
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
