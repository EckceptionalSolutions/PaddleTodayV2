import {
  selectWeekendRoutes, uniqueWeekendRoutes, type RankedWeekendRoute,
} from '@paddletoday/api-contract';

export function weekendShortlist(rivers: RankedWeekendRoute[], hasLocation: boolean, distanceLimit: number | null) {
  const {
    inRangeRoutes, topPicks, expandedPicks, hasWeekendPlan, featured,
    lowerCommitment, camping, watches, skips, paddleCount,
  } = selectWeekendRoutes(rivers, hasLocation, distanceLimit);
  const nearbyWatch = hasWeekendPlan ? [] : watches.slice(0, 5);
  const primarySlugs = new Set([...topPicks, ...lowerCommitment].map(row => row.river.slug));
  const campingPicks = camping.slice(0, 4);
  const campingFriendlyRoutes = camping.filter(row => !primarySlugs.has(row.river.slug)).slice(0, 4);
  const shownSlugs = new Set([...primarySlugs, ...campingFriendlyRoutes.map(row => row.river.slug), ...nearbyWatch.map(row => row.river.slug)]);
  const watchList = watches.filter(row => !shownSlugs.has(row.river.slug)).slice(0, 5);
  const skipList = skips.slice(0, 5);
  const allWeekendRoutes = uniqueWeekendRoutes([
    ...topPicks, ...lowerCommitment, ...nearbyWatch, ...expandedPicks, ...campingFriendlyRoutes, ...watchList, ...skipList,
  ]);
  return {
    inRangeCount: inRangeRoutes.length, topPicks, expandedPicks, nearbyWatch, featured, hasWeekendPlan,
    lowerCommitment, campingFriendlyRoutes, campingPicks, watchList, skipList, allWeekendRoutes,
    paddleCount, watchCount: watches.length, skipCount: skips.length,
  };
}
