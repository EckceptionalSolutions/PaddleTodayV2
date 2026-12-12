import type { RiverDetailApiResult, RiverSummaryApiItem, WeekendSummaryApiItem, RiverOutlook } from './index';

// Signed order, prohibitions 8–11 and Exhibit D. Ordinary recreational trips
// only. Check the order again if superseded or extended beyond 2031.
export const sawtoothOrderUrl = 'https://www.fs.usda.gov/r04/sawtooth/alerts/boating-swimming-and-salmon-river-corridor-use-prohibitions';
export function sawtoothPermitNote(slug: string) {
  if (!affected.has(slug)) return null;
  const prefix = slug === 'yankee-fork-pole-flat-salmon' ? 'If entering the main Salmon, verify confluence access. ' : '';
  return prefix + 'On the Sawtooth main Salmon, use designated sites and carry a Salmon River Self-Registration Permit per float group. Check spawning restrictions August 15–September 22 under Sawtooth order 0414-04-164.';
}

const affected = new Set([
  'salmon-river-stanley-sunbeam', 'salmon-river-sunbeam-torreys-hole',
  'salmon-river-stanley-rough-creek', 'salmon-river-rough-creek-yankee-fork',
  'yankee-fork-pole-flat-salmon',
]);
export function hasSawtoothAccessRules(slug: string) {
  return affected.has(slug);
}

let localCalendar: Intl.DateTimeFormat | undefined;
function riverDate(time: number) {
  localCalendar ??= new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Boise', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const parts = localCalendar.formatToParts(time);
  return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)!.value).join('-');
}

const unknownDates = 'Check trip dates against Sawtooth order 0414-04-164 before planning this reach.';
const order = ' See Sawtooth order 0414-04-164.';
function validDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

// A multi-day call covers the whole trip window. One restricted day is enough
// to withhold the combined forecast. Do not describe a boundary as a blanket
// closure of the tributary or of the entire quiet zone.
export function sawtoothWindowRestriction(slug: string, start?: string | null, end?: string | null): string | null {
  if (!affected.has(slug)) return null;
  if (!validDate(start) || !validDate(end) || start > end) return unknownDates;
  for (let year = 2026; year <= 2031; year++) {
    if (end < year + '-08-15' || start > year + '-09-22') continue;
    if (slug === 'yankee-fork-pole-flat-salmon') {
      return 'Verify the confluence take-out. Salmon River spawning restrictions affect access near the Yankee Fork from August 15 through September 22.' + order;
    }
    if (end >= year + '-09-03') {
      return 'The Upper Salmon corridor is closed to recreational boating September 3–22 for spawning salmon.' + order;
    }
    if (slug === 'salmon-river-sunbeam-torreys-hole') {
      if (end >= year + '-08-29') {
        return 'This trip crosses the closure downstream of Snyder Springs from August 29 through September 2. A separate mandatory portage starts at Lower O’Brien Campground.' + order;
      }
      return 'Verify access before planning this trip. Quiet-zone rules apply August 15–28 and the closure downstream starts at the Torrey’s Hole landing.' + order;
    }
    if (slug === 'salmon-river-stanley-rough-creek') {
      return 'Confirm designated landing access. Seasonal restrictions start at Stanley and Mormon Bend on August 15.' + order;
    }
    return 'Mormon Bend to the Yankee Fork confluence is closed to recreational boating August 15 through September 2 for spawning salmon.' + order;
  }
  return null;
}

export function sawtoothRestrictionNow(slug: string, time = Date.now()): string | null {
  if (!affected.has(slug)) return null;
  if (!Number.isFinite(time)) return unknownDates;
  const day = riverDate(time);
  return sawtoothWindowRestriction(slug, day, day);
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

export function applySawtoothSummary<T extends RiverSummaryApiItem>(item: T, time: number): T {
  const reason = sawtoothRestrictionNow(item.river?.slug, time);
  if (!reason) return item;
  const current = skipTrip(item, reason);
  if (current === item && item.summary.cardText === reason) return item;
  return { ...current, summary: { ...item.summary, cardText: reason, shortExplanation: reason, primaryFactor: 'Seasonal access' } };
}

type Detail = Decision & Pick<RiverDetailApiResult, 'weather' | 'outlooks' | 'factors' | 'checklist'> & { river: { slug: string } };
export function applySawtoothDetail<T extends Detail>(item: T, time: number): T {
  const slug = item.river?.slug;
  if (!affected.has(slug)) return item;
  const outlooks = item.outlooks.map((outlook): RiverOutlook => {
    const window = item.weather?.[outlook.id];
    const reason = sawtoothWindowRestriction(slug, window?.startDate, window?.endDate);
    if (!reason || (reason === unknownDates && outlook.availability === 'withheld')
      || (outlook.availability === 'withheld' && outlook.explanation === reason)) return outlook;
    return { id: outlook.id, label: outlook.label, availability: 'withheld', score: null,
      rating: null, confidence: null, scoreRange: null, direction: 'uncertain', explanation: reason };
  });
  const result = outlooks.some((o, i) => o !== item.outlooks[i]) ? { ...item, outlooks } : item;
  const reason = sawtoothRestrictionNow(slug, time);
  if (!reason) return result;
  const current = skipTrip(result, reason);
  if (current === result && item.factors[0]?.id === 'seasonal-access') return result;
  return {
    ...current,
    factors: [{ id: 'seasonal-access', label: 'Seasonal access', value: 'Skip this trip', detail: reason, impact: 'negative' },
      ...item.factors.filter(factor => factor.id !== 'seasonal-access')],
    checklist: [{ status: 'skip', label: 'Seasonal access', detail: reason },
      ...item.checklist.filter(check => check.label !== 'Seasonal access')],
  };
}

export function applySawtoothWeekend(item: WeekendSummaryApiItem, time: number): WeekendSummaryApiItem | null {
  const slug = item.river?.slug;
  if (!affected.has(slug)) return item;
  if (sawtoothWindowRestriction(slug, item.weekend.forecastStartDate, item.weekend.forecastEndDate)) return null;
  if (sawtoothRestrictionNow(slug, time) && item.current.rating !== 'No-go') {
    return { ...item, current: { ...item.current, score: 0, rating: 'No-go' } };
  }
  return item;
}
