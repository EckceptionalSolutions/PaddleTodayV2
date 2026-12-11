import {
  isCampingWeekendRoute, isCleanWeekendRoute, isLowerCommitmentWeekendRoute, isWithinWeekendDistanceLimit,
  type RankedWeekendRoute, type WeekendSummaryApiItem,
} from '@paddletoday/api-contract';

export function weekendShortlist(rivers: RankedWeekendRoute[], hasLocation: boolean, distanceLimit: number | null) {
  const clean: RankedWeekendRoute[] = [];
  const watches: RankedWeekendRoute[] = [];
  const alternatives: RankedWeekendRoute[] = [];
  const skipList: RankedWeekendRoute[] = [];
  let inRangeCount = 0;
  let skipCount = 0;
  let firstInRange: RankedWeekendRoute | undefined;
  for (const row of rivers) {
    if (hasLocation && !isWithinWeekendDistanceLimit(row.distanceMiles, distanceLimit)) {
      if (distanceLimit !== null && alternatives.length < 4 && isCleanWeekendRoute(row)) alternatives.push(row);
      continue;
    }
    firstInRange ??= row;
    inRangeCount++;
    if (isCleanWeekendRoute(row)) clean.push(row);
    else if (row.weekend.rating === 'Fair') watches.push(row);
    else if (row.weekend.rating === 'No-go') {
      skipCount++;
      if (skipList.length < 5) skipList.push(row);
    }
  }
  const topPicks = clean.slice(0, 5);
  const hasWeekendPlan = topPicks.length > 0;
  const expandedPicks = hasWeekendPlan ? [] : alternatives;
  const nearbyWatch = hasWeekendPlan ? [] : watches.slice(0, 5);
  const featured = topPicks[0] ?? nearbyWatch[0] ?? expandedPicks[0] ?? firstInRange ?? rivers[0];
  const primarySlugs = slugSet(topPicks);
  const lowerCommitment: RankedWeekendRoute[] = [];
  for (const row of clean) {
    if (!primarySlugs.has(row.river.slug) && isLowerCommitmentWeekendRoute(row)) lowerCommitment.push(row);
    if (lowerCommitment.length === 4) break;
  }
  for (const row of lowerCommitment) primarySlugs.add(row.river.slug);
  const campingPicks: RankedWeekendRoute[] = [];
  const campingFriendlyRoutes: RankedWeekendRoute[] = [];
  for (const row of clean) {
    if (!isCampingWeekendRoute(row)) continue;
    if (campingPicks.length < 4) campingPicks.push(row);
    if (campingFriendlyRoutes.length < 4 && !primarySlugs.has(row.river.slug)) campingFriendlyRoutes.push(row);
    if (campingPicks.length === 4 && campingFriendlyRoutes.length === 4) break;
  }
  const shownSlugs = slugSet([...topPicks, ...lowerCommitment, ...campingFriendlyRoutes, ...nearbyWatch]);
  const watchList: RankedWeekendRoute[] = [];
  for (const row of watches) {
    if (!shownSlugs.has(row.river.slug)) watchList.push(row);
    if (watchList.length === 5) break;
  }
  const allWeekendRoutes = uniqueWeekendRoutes([
    ...topPicks, ...lowerCommitment, ...nearbyWatch, ...expandedPicks, ...campingFriendlyRoutes, ...watchList, ...skipList,
  ]);
  return {
    inRangeCount, topPicks, expandedPicks, nearbyWatch, featured, hasWeekendPlan,
    lowerCommitment, campingFriendlyRoutes, campingPicks, watchList, skipList, allWeekendRoutes,
    paddleCount: clean.length, watchCount: watches.length, skipCount,
  };
}

function slugSet(rivers: WeekendSummaryApiItem[]) {
  return new Set(rivers.map((river) => river.river.slug));
}

export function uniqueWeekendRoutes(rivers: WeekendSummaryApiItem[]) {
  const seen = new Set<string>();
  return rivers.filter((river) => {
    if (seen.has(river.river.slug)) {
      return false;
    }
    seen.add(river.river.slug);
    return true;
  });
}
