import { callStateForDecision, type RiverDetailApiResult } from '@paddletoday/api-contract';
import { routeDecisionCall } from '../lib/map-decision';
import { routeDistanceMiles } from '../lib/river-hub-filters';

export const SORT_MODES = ['Best', 'Shortest', 'Easiest', 'Confidence'] as const;

export type SortMode = (typeof SORT_MODES)[number];

export function riverHubChoiceLine(_routeCount: number, areaCount: number) {
  const areaLabel = `${areaCount} ${areaCount === 1 ? 'paddle area' : 'paddle areas'}`;
  return `Choose a route across ${areaLabel}.`;
}

export function routeStatusSummary(routes: RiverDetailApiResult[]) {
  return routes.reduce(
    (summary, route) => {
      if (route.river.scoreEligibility === 'planning') {
        summary.planning += 1;
        return summary;
      }
      const call = routeDecisionCall(route);
      if (call === 'paddle') {
        summary.paddleable += 1;
      } else if (call === 'watch') {
        summary.watch += 1;
      } else if (call === 'unavailable') {
        summary.unavailable += 1;
      } else {
        summary.skip += 1;
      }
      return summary;
    },
    { paddleable: 0, watch: 0, unavailable: 0, skip: 0, planning: 0 }
  );
}

export function hubStatusLine(summary: ReturnType<typeof routeStatusSummary>) {
  const counts = [
    summary.paddleable && `${summary.paddleable} paddle`,
    summary.watch && `${summary.watch} watch`,
    summary.skip && `${summary.skip} skip`,
    summary.unavailable && `${summary.unavailable} no call`,
    summary.planning && `${summary.planning} planning only`,
  ].filter(Boolean);
  return `Today · ${counts.join(' · ')}`;
}

export function compareBestRoute(left: RiverDetailApiResult, right: RiverDetailApiResult) {
  const planningDifference = Number(left.river.scoreEligibility === 'planning') - Number(right.river.scoreEligibility === 'planning');
  if (planningDifference) return planningDifference;
  const callDifference = decisionCallRank(right) - decisionCallRank(left);
  if (callDifference !== 0) return callDifference;
  return right.score - left.score || right.confidence.score - left.confidence.score || comparableDistance(left) - comparableDistance(right);
}

function decisionCallRank(route: RiverDetailApiResult) {
  const call = callStateForDecision(route.rating, route.readiness.status);
  if (call === 'paddle') return 3;
  if (call === 'watch') return 2;
  if (call === 'unavailable') return 1;
  return 0;
}

export function sortedRoutes(routes: RiverDetailApiResult[], sortMode: SortMode) {
  const sorted = [...routes];
  if (sortMode === 'Shortest') {
    return sorted.sort((left, right) => comparableDistance(left) - comparableDistance(right) || compareBestRoute(left, right));
  }

  if (sortMode === 'Easiest') {
    return sorted.sort((left, right) => difficultyRank(left) - difficultyRank(right) || compareBestRoute(left, right));
  }

  if (sortMode === 'Confidence') {
    return sorted.sort((left, right) => right.confidence.score - left.confidence.score || compareBestRoute(left, right));
  }

  return sorted.sort(compareBestRoute);
}

function comparableDistance(route: RiverDetailApiResult) {
  return routeDistanceMiles(route) ?? Number.POSITIVE_INFINITY;
}

function difficultyRank(route: RiverDetailApiResult) {
  if (route.river.profile.difficulty === 'easy') return 0;
  if (route.river.profile.difficulty === 'moderate') return 1;
  return 2;
}

export function sortIcon(sortMode: SortMode) {
  if (sortMode === 'Shortest') return 'map-marker-distance';
  if (sortMode === 'Easiest') return 'waves';
  if (sortMode === 'Confidence') return 'shield-check-outline';
  return 'star-outline';
}

function corridorKey(route: RiverDetailApiResult) {
  return route.river.continuityStatus === 'condition-family'
    ? route.river.conditionZoneId || route.river.slug
    : route.river.corridorId || route.river.conditionZoneId || route.river.riverId || route.river.slug;
}

export function groupedReachCountForRoute(route: RiverDetailApiResult, routes: RiverDetailApiResult[]) {
  const key = corridorKey(route);
  return routes.filter((candidate) => corridorKey(candidate) === key).length;
}
