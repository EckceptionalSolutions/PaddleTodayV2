import type { WeekendSummaryApiItem } from './index';
import { isWithinWeekendDistanceLimit } from './weekend-distance';
import {
  isCampingWeekendRoute, isCleanWeekendRoute, isLowerCommitmentWeekendRoute, type RankedWeekendRoute,
} from './weekend-ranking';

export type WeekendFilter = 'all' | 'day-trips' | 'camping' | 'rechecks';

// Input is already ranked. Preserve that order for every category, including
// ties. Each screen controls how many camping, watch and skip cards to show.
export function selectWeekendRoutes(rivers: RankedWeekendRoute[], hasLocation: boolean, distanceLimit: number | null) {
  const limited = hasLocation && distanceLimit !== null;
  const inRangeRoutes: RankedWeekendRoute[] = limited ? [] : rivers;
  const outOfRangeRoutes: RankedWeekendRoute[] = [];
  const topPicks: RankedWeekendRoute[] = [];
  const watches: RankedWeekendRoute[] = [];
  const skips: RankedWeekendRoute[] = [];
  const camping: RankedWeekendRoute[] = [];
  const lowerCommitment: RankedWeekendRoute[] = [];
  let paddleCount = 0;
  const primarySlugs = new Set<string>();
  for (const row of rivers) {
    if (limited && !isWithinWeekendDistanceLimit(row.distanceMiles, distanceLimit)) {
      outOfRangeRoutes.push(row);
      continue;
    }
    if (limited) inRangeRoutes.push(row);
    if (isCleanWeekendRoute(row)) {
      paddleCount++;
      if (topPicks.length < 5) {
        topPicks.push(row);
        primarySlugs.add(row.river.slug);
      } else if (lowerCommitment.length < 4 && !primarySlugs.has(row.river.slug) && isLowerCommitmentWeekendRoute(row)) {
        lowerCommitment.push(row);
      }
      if (isCampingWeekendRoute(row)) camping.push(row);
    } else if (row.weekend.rating === 'Fair') watches.push(row);
    else if (row.weekend.rating === 'No-go') skips.push(row);
  }
  const expandedPicks: RankedWeekendRoute[] = [];
  if (!topPicks.length) {
    for (const row of outOfRangeRoutes) {
      if (isCleanWeekendRoute(row)) expandedPicks.push(row);
      if (expandedPicks.length === 4) break;
    }
  }
  const featured = topPicks[0] ?? watches[0] ?? expandedPicks[0] ?? inRangeRoutes[0] ?? rivers[0];
  return {
    inRangeRoutes, outOfRangeRoutes, topPicks, expandedPicks, lowerCommitment, featured,
    hasWeekendPlan: topPicks.length > 0, paddleCount, watches, skips, camping,
  };
}

export function uniqueWeekendRoutes<T extends WeekendSummaryApiItem>(rivers: T[]) {
  const seen = new Set<string>();
  return rivers.filter((river) => {
    if (seen.has(river.river.slug)) {
      return false;
    }
    seen.add(river.river.slug);
    return true;
  });
}
