import type { RiverDetailApiResult, RiverSummaryApiItem, WeekendSummaryApiItem, RiverOutlook } from './index';
import { hasSawtoothAccessRules, sawtoothRestrictionNow, sawtoothWindowRestriction, sawtoothUnknownDates } from './sawtooth-access';

// https://kickapoovalley.wi.gov/Home, Dec 8, 2026, 3 pm Central. This is
// a reported obstruction, not a legal closure. Recheck before removing the
// hold. Never infer clearance from gauge levels or a new calendar year.
const rockton = 'kickapoo-river-rockton-la-farge';
const reportedAt = Date.parse('2026-12-08T21:00:00Z');
const blockage = 'Skip Rockton to La Farge. Kickapoo Valley Reserve reported a blockage between Bridge 19 and Landing 20 on December 8, 2026. Check the Reserve for clearance before planning this trip.';

export function hasRouteAccessRules(slug: string) {
  return slug === rockton || hasSawtoothAccessRules(slug);
}

export function routeWindowRestriction(slug: string, start?: string | null, end?: string | null): string | null {
  if (slug !== rockton) return sawtoothWindowRestriction(slug, start, end);
  if (start && end && start <= end && end < '2026-12-08' &&
    [start, end].every(day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) &&
      new Date(day).toISOString().slice(0, 10) === day)) return null;
  return blockage;
}

export function routeRestrictionNow(slug: string, time = Date.now()): string | null {
  if (slug !== rockton) return sawtoothRestrictionNow(slug, time);
  return Number.isFinite(time) && time < reportedAt ? null : blockage;
}

export function accessReasonCode(slug: string) {
  return slug === rockton ? 'reported_blockage' : 'seasonal_access';
}

export function routeAccessBlocker(slug: string, time: number) {
  return routeRestrictionNow(slug, time) ? accessReasonCode(slug) : null;
}

function accessFactor(slug: string) {
  return slug === rockton
    ? { id: 'reported-blockage', label: 'Reported blockage' }
    : { id: 'seasonal-access', label: 'Seasonal access' };
}

type Decision = Pick<RiverSummaryApiItem, 'rating' | 'readiness' | 'score' | 'scoreBreakdown' | 'explanation'>;
function skipTrip<T extends Decision>(item: T, reason: string): T {
  if (item.readiness?.reason === reason && item.readiness.status === 'skip' && item.score === 0 && item.rating === 'No-go') return item;
  const breakdown = item.scoreBreakdown;
  return {
    ...item, score: 0, rating: 'No-go', explanation: reason,
    readiness: { status: 'skip', label: 'Skip', reason },
    ...(breakdown ? { scoreBreakdown: { ...breakdown, finalScore: 0, capReasons: [reason, ...breakdown.capReasons] } } : {}),
  };
}

export function applyRouteAccessSummary<T extends RiverSummaryApiItem>(item: T, time: number): T {
  const reason = routeRestrictionNow(item.river?.slug, time);
  if (!reason) return item;
  const current = skipTrip(item, reason);
  if (current === item && item.summary.cardText === reason) return item;
  return { ...current, summary: { ...item.summary, cardText: reason, shortExplanation: reason, primaryFactor: accessFactor(item.river.slug).label } };
}

type Detail = Decision & Pick<RiverDetailApiResult, 'weather' | 'outlooks' | 'factors' | 'checklist'> & { river: { slug: string } };
export function applyRouteAccessDetail<T extends Detail>(item: T, time: number): T {
  const slug = item.river?.slug;
  if (!hasRouteAccessRules(slug)) return item;
  const reason = routeRestrictionNow(slug, time);
  const outlooks = item.outlooks.map((outlook): RiverOutlook => {
    const window = item.weather?.[outlook.id];
    const warning = (slug === rockton && reason) || routeWindowRestriction(slug, window?.startDate, window?.endDate);
    if (!warning || (warning === sawtoothUnknownDates && outlook.availability === 'withheld')
      || (outlook.availability === 'withheld' && outlook.explanation === warning)) return outlook;
    return { id: outlook.id, label: outlook.label, availability: 'withheld', score: null,
      rating: null, confidence: null, scoreRange: null, direction: 'uncertain', explanation: warning };
  });
  const result = outlooks.some((o, i) => o !== item.outlooks[i]) ? { ...item, outlooks } : item;
  if (!reason) return result;
  const current = skipTrip(result, reason);
  const { id, label } = accessFactor(slug);
  if (current === result && item.factors[0]?.id === id && item.factors[0].detail === reason) return result;
  return {
    ...current,
    factors: [{ id, label, value: 'Skip this trip', detail: reason, impact: 'negative' },
      ...item.factors.filter(factor => factor.id !== id)],
    checklist: [{ status: 'skip', label, detail: reason },
      ...item.checklist.filter(check => check.label !== label)],
  };
}

export function applyRouteAccessWeekend(item: WeekendSummaryApiItem, time: number): WeekendSummaryApiItem | null {
  const slug = item.river?.slug;
  if (!hasRouteAccessRules(slug)) return item;
  if (slug === rockton && routeRestrictionNow(slug, time)) return null;
  if (routeWindowRestriction(slug, item.weekend.forecastStartDate, item.weekend.forecastEndDate)) return null;
  if (routeRestrictionNow(slug, time) && item.current.rating !== 'No-go') {
    return { ...item, current: { ...item.current, score: 0, rating: 'No-go' } };
  }
  return item;
}
