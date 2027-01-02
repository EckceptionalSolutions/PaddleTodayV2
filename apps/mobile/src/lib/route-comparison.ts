import { boardReason } from './board-reason';
import { notesOnly, type OfflineReview } from './offline-trip-review';
import { routeRestrictionNow, routeHazardLabels, type RiverDetailApiResult, type RiverSummaryApiItem } from '@paddletoday/api-contract';
import { distanceMiles, estimateTravelMinutes, formatTravelTime, hasValidLocationCoordinates, type StoredLocation } from './location';
import { formatGaugeValue } from './format';
import { routeDecisionPresentation } from './map-decision';

export type ComparableRoute = RiverDetailApiResult | RiverSummaryApiItem;

export const ROUTE_COMPARISON_LIMIT = 3;
export type ComparisonFactGroup = 'Conditions' | 'Trip effort' | 'Access';
export interface RouteComparisonFact {
  id: string;
  group: ComparisonFactGroup;
  label: string;
  value: string;
  comparableValue: string;
}
function normalizeComparisonValue(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}
export function toggleRouteComparison(selected: string[], slug: string, available: string[]) {
  const valid = [...new Set(selected)].filter(id => available.includes(id));
  if (valid.includes(slug)) return valid.filter(id => id !== slug);
  if (!available.includes(slug) || valid.length >= ROUTE_COMPARISON_LIMIT) return valid;
  return [...valid, slug];
}

// The full reach stays in the route list. In the scrolling key, use just
// one end of each reach only when that end distinguishes every selection.
export function comparisonKeyNames(rivers: readonly { name: string; reach: string }[]) {
  const names = rivers.map(river => river.name);
  const unique = (values: string[]) => new Set(values.map(normalizeComparisonValue)).size === rivers.length;
  if (unique(names)) return names;
  const reaches = rivers.map(river => river.reach);
  const ends = reaches.map(reach => reach.split(/\s+to\s+/i));
  if (ends.every(pair => pair.length === 2)) {
    for (const side of [0, 1]) {
      const labels = ends.map(pair => pair[side]);
      if (unique(labels)) return labels;
    }
  }
  return reaches.map((reach, index) => names.indexOf(names[index]) === names.lastIndexOf(names[index]) ? names[index] : reach);
}

function localTime(value?: string | null) {
  const time = Date.parse(value ?? '');
  return Number.isFinite(time) ? new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Time unavailable';
}

export function comparisonDownloads(records: readonly { target: { routeSlug: string }; review?: OfflineReview }[]) {
  const totals = new Map<string, { saved: number; review: number; notes: number }>();
  for (const { target: { routeSlug }, review } of records) {
    const counts = totals.get(routeSlug) ?? { saved: 0, review: 0, notes: 0 };
    if (notesOnly(review)) counts.notes++;
    else if (review) counts.review++;
    else counts.saved++;
    totals.set(routeSlug, counts);
  }
  const labels = new Map<string, string>();
  for (const [slug, { saved, review, notes }] of totals) {
    labels.set(slug, [
      saved && (saved === 1 ? '1 trip saved' : saved + ' trips saved'),
      review && (review === 1 ? '1 needs review' : review + ' need review'),
      notes && (notes === 1 ? '1 notes-only trip' : notes + ' notes-only trips'),
    ].filter(Boolean).join(' · '));
  }
  return labels;
}

export function comparisonDecision(route: ComparableRoute, isStale: boolean, now = Date.now()) {
  const stored = isStale || route.liveData?.overall === 'offline';
  // Local access rules have their own dates. Re-evaluate them without restoring
  // a stored call, its score, or a restriction that has since expired.
  const access = routeRestrictionNow(route.river.slug, now);
  const decision = routeDecisionPresentation(access
    ? { score: 0, rating: 'No-go', readiness: { status: 'skip' } }
    : stored ? { score: 0, rating: 'No-go', readiness: { status: 'withheld' } } : route);
  const profile = route.river.safetyProfile;
  const hazards = profile?.hazards.map(key => routeHazardLabels[key]).filter(Boolean).join(' · ');
  const planning = route.river.scoreEligibility === 'planning';
  const label = access ? decision.label : planning ? 'Planning only' : stored ? 'Update needed' : decision.label;
  return {
    ...decision, stored, label,
    ...(stored ? { score: null, scoreLabel: 'Current score unavailable', description: label } : {}),
    reason: access || (planning ? 'No live score. Verify water, access and hazards locally.'
      : stored ? 'Refresh conditions before relying on this route.'
      : boardReason(route, route.readiness?.reason?.trim() || (decision.call !== 'unavailable' && route.explanation?.trim()) || 'Check the route for current conditions.')),
    hazards: hazards || (profile?.reviewStatus === 'reviewed' ? 'None listed' : 'Review needed'),
  };
}

export function routeComparisonFacts(route: ComparableRoute, location: StoredLocation | null, isStale: boolean, offline = 'Not checked') {
  const decision = comparisonDecision(route, isStale);
  const gauge = route.gaugeContext ?? ('gauge' in route ? route.gauge : null);
  const gaugeTime = gauge ? gauge.observedAt : 'gaugeObservedAt' in route ? route.gaugeObservedAt : null;
  const weatherTime = 'weather' in route && route.weather
    ? route.weather.weatherSource === 'NWS forecast' ? null : route.weather.observedAt
    : route.weatherObservedAt;
  const summaryValue = 'summary' in route ? route.summary?.gaugeNow : route.summaryGaugeNow;
  const reading = gauge ? formatGaugeValue(gauge.current, gauge.unit)
    : summaryValue || (gaugeTime ? 'Reading omitted here · Open route for details' : 'No reading');
  const gaugeValue = route.gaugeContext ? reading + ' (context only)'
    : reading === 'No reading' && route.gaugeBandLabel ? 'No reading supplied · ' + route.gaugeBandLabel : reading;
  const shuttle = route.river.logistics && 'shuttle' in route.river.logistics ? route.river.logistics.shuttle : null;
  const difficulty = 'difficulty' in route.river ? route.river.difficulty : route.river.profile?.difficulty;
  const drive = location && hasValidLocationCoordinates(location) && hasValidLocationCoordinates(route.river)
    ? formatTravelTime(estimateTravelMinutes(distanceMiles(location.latitude, location.longitude, route.river.latitude, route.river.longitude)))
    : 'No drive estimate';
  const fact = (id: string, group: ComparisonFactGroup, label: string, value: string, comparableValue = value): RouteComparisonFact => ({
    id, group, label, value, comparableValue: normalizeComparisonValue(comparableValue),
  });
  return [
    fact('call', 'Conditions', decision.stored ? 'Stored call' : 'Current call', decision.label),
    fact('reason', 'Conditions', 'Why this call?', decision.reason),
    fact('hazards', 'Conditions', 'Hazards', decision.hazards),
    fact('gauge', 'Conditions', 'Gauge', decision.stored ? 'Stored · ' + gaugeValue : gaugeValue),
    fact('observed', 'Conditions', 'Gauge observed', localTime(gaugeTime)),
    fact('weather', 'Conditions', 'Weather observed', localTime(weatherTime)),
    fact('captured', 'Conditions', 'Conditions captured', localTime(route.generatedAt)),
    fact('score', 'Conditions', 'Score', decision.stored || decision.score === null ? 'Current score unavailable' : String(decision.score)),
    fact('confidence', 'Conditions', 'Confidence', decision.stored || decision.call === 'unavailable' ? 'Current confidence unavailable' : route.confidence.label),
    fact('paddle-time', 'Trip effort', 'Paddle time', route.river.estimatedPaddleTime || 'Not listed'),
    fact('distance', 'Trip effort', 'Distance', route.river.distanceLabel || 'Not listed'),
    fact('difficulty', 'Trip effort', 'Difficulty', difficulty ? difficulty[0].toUpperCase() + difficulty.slice(1) : 'Not listed'),
    fact('drive', 'Trip effort', 'Approx. drive', drive),
    fact('offline', 'Access', 'Offline trip', offline),
    fact('shuttle', 'Access', 'Shuttle', shuttle || 'Check route details'),
    fact('put-in', 'Access', 'Put-in', route.river.putIn?.name || 'Not listed'),
    fact('take-out', 'Access', 'Take-out', route.river.takeOut?.name || 'Not listed'),
  ];
}
