import { createHash } from 'node:crypto';

export const criteria = ['accuracy', 'access', 'safety', 'scoring', 'sources', 'product'];
const confirmations = {
  boarding: 'Commercial boarding point',
  pickup: 'Park pickup and shuttle restrictions',
  limits: 'Operator flow and closure limits',
  season: 'Operating season',
};
const outpostChecks = {
  ...confirmations,
  pickup: 'Exact shuttle endpoints and access restrictions',
  overnight: 'Legal overnight stops and reservations',
};
function requiredFor(r) {
  if (r.slug === 'guadalupe-river-fm3351-state-park') return confirmations;
  // Include legacy rows before the next inventory refresh.
  if (r.facts?.suwannee || (r.slug?.startsWith('suwannee-river-') && r.source === 'https://www.suwanneeoutpost.com/overnight-trips')) return outpostChecks;
  return {};
}
const matches = ['Exact', 'Customer fit', 'Near', 'Partial', 'Unverified', 'Mismatch'];
const ratings = ['Pass', 'Review', 'Fail'];
const recent = (stamp, days) => {
  const elapsed = Date.now() - Date.parse(stamp);
  return elapsed >= 0 && elapsed < days * 86400000;
};

// A changing reading is expected. A different trip, source, gauge or model needs a new review.
export function fingerprint(r) {
  return createHash('sha256')
    .update(
      JSON.stringify([
        r.slug,
        r.river,
        r.reach,
        r.station,
        r.kind,
        r.source,
        r.sources,
        r.service,
        r.catalogHash,
        r.preview,
        r.page,
      ]),
    )
    .digest('hex');
}

export function recordReview(route, input) {
  const required = (value, max = 1800) => {
    if (typeof value !== 'string' || !value.trim() || value.length > max)
      throw Error('Supply a concise finding for every category and an action.');
    return value.trim();
  };
  if (!matches.includes(input.match) || !route.catalogHash)
    throw Error('Refresh the trip and choose a match.');
  const result = {
    match: input.match,
    reviewer: required(input.reviewer, 90),
    next: required(input.next),
    checked: new Date().toISOString(),
    fingerprint: fingerprint(route),
  };
  const partner = requiredFor(route);
  for (const key of ['itinerary', ...criteria, ...Object.keys(partner)]) {
    const item = input[key];
    if (key !== 'itinerary' && !ratings.includes(item?.rating)) throw Error('Choose a rating for ' + key);
    if (!Array.isArray(item?.links) || !item.links.length || item.links.length > 10)
      throw Error('Cite evidence for ' + key);
    const links = item.links.map((value) => {
      const url = new URL(required(value, 1200));
      if (url.protocol !== 'https:' || url.username || url.password) throw Error('Cite a public HTTPS link.');
      return url.href;
    });
    const fit = key === 'itinerary' && input.match === 'Customer fit';
    if (
      (fit || (partner[key] && item.rating === 'Pass')) &&
      !links.some((link) => route.source && new URL(link).origin === new URL(route.source).origin)
    ) {
      throw Error('Cite the operator to confirm ' + (fit ? 'customer fit' : partner[key]));
    }
    result[key] = {
      note: required(item.note),
      links,
      ...(key === 'itinerary' ? {} : { rating: item.rating }),
    };
  }
  return result;
}

export function qualification(r, review) {
  const c = r.check;
  const checks = [
    [
      c?.live &&
        c.station === r.station &&
        recent(c.checked, 1) &&
        recent(c.generated, 1) &&
        recent(c.observed, 1),
      'Refresh the published card and gauge',
    ],
    [c?.mobile && c.desktop && c.routeLink && c.gaugeLink, 'Verify both layouts and card links'],
  ];
  const issues = checks.filter(([ok]) => !ok).map(([, reason]) => reason);
  const partner = requiredFor(r);
  const pilot = Object.keys(partner).length > 0;
  if (pilot && (!c?.flowVerified || !(Date.parse(c.flowGuard?.validUntil) > Date.now())))
    issues.push(partner === outpostChecks
      ? 'Verify current river stages and access warnings on the published card'
      : 'Verify both gauges and the crossing warning on the published card');
  let routeQuality = 'Pending';
  let state = 'Pending';
  if (!review) issues.push('Complete the route qualification');
  else if (review.fingerprint !== fingerprint(r) || !recent(review.checked, 30)) {
    state = 'Expired';
    issues.push('Recheck changed or expired route evidence');
  } else {
    const open = criteria.filter((k) => review[k].rating !== 'Pass');
    if (open.length) issues.push('Resolve ' + open.join(', '));
    routeQuality = open.some((k) => review[k].rating === 'Fail')
      ? 'Blocked'
      : issues.length
        ? 'Review'
        : 'Pass';
    const publicRoute = review.match === 'Customer fit';
    if (!publicRoute && review.match !== 'Exact') issues.push('Itinerary match · ' + review.match);
    for (const [key, name] of Object.entries(partner)) {
      // Only unresolved commercial details may be omitted from a public-route introduction.
      if (publicRoute && key in confirmations && review[key]?.rating === 'Review') continue;
      if (review[key]?.rating !== 'Pass') issues.push('Operator confirmation needed · ' + name);
    }
    state =
      review.match === 'Mismatch' || open.some((k) => review[k].rating === 'Fail')
        ? 'Blocked'
        : issues.length
          ? 'Review'
          : 'Qualified';
  }
  return {
    state,
    issues,
    review,
    ...(pilot ? { partner, routeQuality: state === 'Expired' ? state : routeQuality } : {}),
  };
}
