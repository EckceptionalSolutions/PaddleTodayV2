import { routeHazardLabels, type RiverDetailApiResult, type RiverSummaryApiItem } from '@paddletoday/api-contract';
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

function localTime(value?: string | null) {
  const time = Date.parse(value ?? '');
  return Number.isFinite(time) ? new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Time unavailable';
}

export function comparisonDecision(route: ComparableRoute, isStale: boolean) {
  const decision = routeDecisionPresentation(route);
  const stored = isStale || route.liveData?.overall === 'offline';
  const profile = route.river.safetyProfile;
  const hazards = profile?.hazards.map(key => routeHazardLabels[key]).filter(Boolean).join(' · ');
  const planning = route.river.scoreEligibility === 'planning';
  return {
    ...decision, stored,
    label: stored ? 'Update needed' : decision.label,
    reason: stored ? 'Refresh conditions before relying on this route.'
      : planning ? 'This route has no current score. Check local conditions.'
      : route.readiness?.reason?.trim() || (decision.call !== 'unavailable' && route.explanation?.trim()) || 'Check the route for current conditions.',
    hazards: hazards || (profile?.reviewStatus === 'reviewed' ? 'None listed' : 'Review needed'),
  };
}

export function routeComparisonFacts(route: ComparableRoute, location: StoredLocation | null, isStale: boolean, offline = 'Not checked') {
  const decision = comparisonDecision(route, isStale);
  const gauge = route.gaugeContext ?? ('gauge' in route ? route.gauge : null);
  const reading = gauge ? formatGaugeValue(gauge.current, gauge.unit)
    : 'summary' in route ? route.summary?.gaugeNow || 'No reading' : 'No reading';
  const gaugeValue = route.gaugeContext ? reading + ' (context only)' : reading;
  const shuttle = route.river.logistics && 'shuttle' in route.river.logistics ? route.river.logistics.shuttle : null;
  const difficulty = 'difficulty' in route.river ? route.river.difficulty : route.river.profile?.difficulty;
  const drive = location && hasValidLocationCoordinates(location) && hasValidLocationCoordinates(route.river)
    ? formatTravelTime(estimateTravelMinutes(distanceMiles(location.latitude, location.longitude, route.river.latitude, route.river.longitude)))
    : 'No drive estimate';
  const fact = (id: string, group: ComparisonFactGroup, label: string, value: string, comparableValue = value): RouteComparisonFact => ({
    id, group, label, value, comparableValue: normalizeComparisonValue(comparableValue),
  });
  return [
    fact('call', 'Conditions', isStale ? 'Stored call' : 'Current call', decision.label),
    fact('reason', 'Conditions', 'Why this call?', decision.reason),
    fact('hazards', 'Conditions', 'Hazards', decision.hazards),
    fact('gauge', 'Conditions', 'Gauge', decision.stored ? 'Stored · ' + gaugeValue : gaugeValue),
    fact('observed', 'Conditions', 'Gauge observed', localTime(gauge?.observedAt)),
    fact('weather', 'Conditions', 'Weather observed', localTime('weather' in route ? route.weather?.observedAt : null)),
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
