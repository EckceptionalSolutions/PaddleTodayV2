import { firstPaddleMatch } from '../lib/first-paddle';
import { tripBudget } from '../lib/trip-budget';
import { exploreSegmentMatch } from '../lib/explore-segments';
import {
  createRouteSearch, routeSearchText,
  callStateForDecision,
  type RouteSegment,
  type RiverSummaryApiItem,
} from '@paddletoday/api-contract';
import {
  campingMatches,
  defaultFilters,
  difficultyMatches,
  isExploreFilters,
  paddleTimeMatches,
  routeTypeMatches,
  statusMatches,
  type ExploreFilters,
} from '../components/explore-filter-sheet';
import { distanceMiles, distancePenalty, estimateTravelMinutes, formatTravelTime } from '../lib/location';
import type { ExploreRiver } from '../lib/explore-map-model';
import { isRecord } from '../lib/storage';

interface ExplorePreferences {
  filters: ExploreFilters;
  viewMode?: 'list' | 'map';
}

const confidenceRank = {
  High: 3,
  Medium: 2,
  Low: 1,
};

export function applyExploreFilters(
  rivers: RiverSummaryApiItem[],
  filters: ExploreFilters,
  location: { latitude: number; longitude: number } | null,
  indexedMatches?: ReadonlySet<string>,
): ExploreRiver[] {
  const results: ExploreRiver[] = [];
  visitExploreMatches(rivers, filters, location, (river, miles, selectedSegment, timeNote) => {
    results.push({
      ...river, distanceMiles: miles, selectedSegment, timeNote,
      travelLabel: miles === null ? null : formatTravelTime(estimateTravelMinutes(miles)),
    });
  }, indexedMatches);
  return results.sort((left, right) => compareExploreRivers(left, right, filters.sort));
}

// The filter sheet and empty-state recovery need only a count.
export function visitExploreMatches(
  rivers: RiverSummaryApiItem[],
  filters: ExploreFilters,
  location: { latitude: number; longitude: number } | null,
  onMatch?: (river: RiverSummaryApiItem, miles: number | null, segment: RouteSegment | null, timeNote?: string) => void,
  indexedMatches?: ReadonlySet<string>,
) {
  const query = filters.query && createRouteSearch(filters.query);
  const distanceLimit = !location || filters.distance === 'any' ? null : Number(filters.distance);
  const segmentFilters = {
    paddleLength: filters.paddleLength === 'any' ? '' : filters.paddleLength,
    paddleTime: filters.paddleTime === 'any' || filters.paddleTime === 'full-day' ? '' : filters.paddleTime,
  } as const;

  let count = 0;
  for (const river of rivers) {
    if (filters.state && river.river.state !== filters.state) continue;
    if (!difficultyMatches(river.river.difficulty, filters.difficulty)) continue;
    if (!routeTypeMatches(river.river.routeType, filters.routeType)) continue;
    if (!statusMatches(river.rating, river.readiness.status, filters.status)) continue;
    if (filters.rating !== 'any' && river.rating !== filters.rating) continue;
    if (!campingMatches(river.river.logistics?.campingClassification, filters.camping)) continue;
    if (filters.paddleTime === 'full-day'
      && !paddleTimeMatches(river.river.estimatedPaddleTime, filters.paddleTime, river.river.logistics?.campingClassification)) continue;
    if (query && !indexedMatches?.has(river.river.slug) && !query.matches(searchBlob(river), river.river.state, river.river.reach)) continue;

    const miles = location && (onMatch || distanceLimit !== null || filters.maxDriveMinutes || filters.maxTotalMinutes)
      ? distanceMiles(location.latitude, location.longitude, river.river.latitude, river.river.longitude)
      : null;
    if (distanceLimit !== null && (miles === null || miles > distanceLimit)) continue;
    const { matches, selectedSegment } = exploreSegmentMatch(river.river, segmentFilters);
    if (filters.paddleTime !== 'full-day' && !matches) continue;
    if (filters.firstPaddle && (selectedSegment || !firstPaddleMatch(river))) continue;
    const budget = tripBudget(filters, miles === null ? null : estimateTravelMinutes(miles), river.river.estimatedPaddleTime, selectedSegment);
    if (!budget.matches) continue;
    count++;
    onMatch?.(river, miles, selectedSegment, budget.note);
  }
  return count;
}

export function segmentEndpointLabel(segment: RouteSegment | null) {
  return segment ? `${segment.putIn.name} → ${segment.takeOut.name}` : '';
}

function compareExploreRivers(left: ExploreRiver, right: ExploreRiver, sort: ExploreFilters['sort']) {
  if (sort === 'nearest') {
    return nullableNumber(left.distanceMiles) - nullableNumber(right.distanceMiles) || compareBest(left, right);
  }

  if (sort === 'confidence') {
    return (
      (confidenceRank[right.confidence.label] ?? 0) - (confidenceRank[left.confidence.label] ?? 0) ||
      compareBest(left, right)
    );
  }

  if (sort === 'score') {
    return right.score - left.score || compareBest(left, right);
  }

  if (sort === 'name') {
    return `${left.river.name} ${left.river.reach}`.localeCompare(`${right.river.name} ${right.river.reach}`);
  }

  return compareBest(left, right);
}

function compareBest(left: ExploreRiver, right: ExploreRiver) {
  const leftRank = recommendationRank(left);
  const rightRank = recommendationRank(right);
  if (leftRank !== rightRank) {
    return rightRank - leftRank;
  }

  return (
    right.score - left.score ||
    (confidenceRank[right.confidence.label] ?? 0) - (confidenceRank[left.confidence.label] ?? 0) ||
    `${left.river.name} ${left.river.reach}`.localeCompare(`${right.river.name} ${right.river.reach}`)
  );
}

function recommendationRank(river: ExploreRiver) {
  const call = callStateForDecision(river.rating, river.readiness.status);
  const callBonus = call === 'paddle' ? 600 : call === 'watch' ? 400 : call === 'unavailable' ? 200 : 0;
  const confidenceBonus = (confidenceRank[river.confidence.label] ?? 0) * 4;
  const travelPenalty = river.distanceMiles === null ? 0 : distancePenalty(estimateTravelMinutes(river.distanceMiles));
  const statusPenalty = river.liveData.overall === 'offline' ? 12 : river.liveData.overall === 'degraded' ? 4 : 0;
  return callBonus + river.score + confidenceBonus - travelPenalty - statusPenalty;
}

const searchTextByRoute = new WeakMap<RiverSummaryApiItem, string>();
function searchBlob(river: RiverSummaryApiItem) {
  const existing = searchTextByRoute.get(river);
  if (existing !== undefined) return existing;
  const text = routeSearchText([
    river.river.name,
    river.river.reach,
    river.river.state,
    river.river.region,
    river.river.putIn?.name,
    river.river.takeOut?.name,
    ...(river.river.accessPoints ?? []).map(point => point.name),
    river.rating,
    river.gaugeBandLabel,
    river.summary.primaryFactor,
    river.summary.secondaryFactor,
  ]
    .join(' '));
  searchTextByRoute.set(river, text);
  return text;
}

function nullableNumber(value: number | null) {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}


export function normalizeExploreFilters(filters: ExploreFilters): ExploreFilters {
  return {
    ...defaultFilters,
    ...filters,
    status: filters.status ?? 'any',
    camping: filters.camping ?? 'any',
  };
}

export function isExplorePreferences(value: unknown): value is ExplorePreferences {
  return (
    isRecord(value) &&
    isExploreFilters(value.filters)
  );
}
