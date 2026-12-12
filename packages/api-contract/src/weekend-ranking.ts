import { publishedMiles } from './route-planning';
import { hasCampingSupport } from './camping';
import { distanceMiles, distancePenalty, estimateTravelMinutes } from './location';
import type { WeekendSummaryApiItem } from './index';

export interface RankedWeekendRoute extends WeekendSummaryApiItem {
  distanceMiles: number | null;
  travelMinutes: number | null;
  travelLabel: string | null;
  weekendRank: number;
}

const weekendConfidenceRank = {
  High: 3,
  Medium: 2,
  Low: 1,
} as const;

export function rankWeekendRoutes(
  rivers: WeekendSummaryApiItem[],
  location: { latitude: number; longitude: number } | null,
  formatTravelTime: (minutes: number) => string,
): RankedWeekendRoute[] {
  return rivers
    .map((river) => {
      const miles = location
        ? distanceMiles(
            location.latitude,
            location.longitude,
            river.river.latitude,
            river.river.longitude,
          )
        : null;
      const travelMinutes = miles === null ? null : estimateTravelMinutes(miles);
      const confidenceBonus = (weekendConfidenceRank[river.weekend.confidence] ?? 0) * 3;
      const travelPenalty = travelMinutes === null ? 0 : distancePenalty(travelMinutes);

      return {
        ...river,
        distanceMiles: miles,
        travelMinutes,
        travelLabel: travelMinutes === null ? null : formatTravelTime(travelMinutes),
        weekendRank: river.weekend.score + confidenceBonus - travelPenalty,
      };
    })
    .sort((left, right) => {
      if (left.weekendRank !== right.weekendRank) {
        return right.weekendRank - left.weekendRank;
      }

      if (
        left.travelMinutes !== null
        && right.travelMinutes !== null
        && left.travelMinutes !== right.travelMinutes
      ) {
        return left.travelMinutes - right.travelMinutes;
      }

      return right.weekend.score - left.weekend.score;
    });
}

export function isCleanWeekendRoute(river: WeekendSummaryApiItem) {
  return river.weekend.rating === 'Strong' || river.weekend.rating === 'Good';
}

export function isCampingWeekendRoute(river: WeekendSummaryApiItem) {
  return (
    isCleanWeekendRoute(river)
    && hasCampingSupport(river.river.logistics?.campingClassification)
  );
}

export function isLowerCommitmentWeekendRoute(river: RankedWeekendRoute) {
  if (!isCleanWeekendRoute(river)) {
    return false;
  }

  const routeDistance = publishedMiles(river.river.distanceLabel);
  return (
    river.river.difficulty === 'easy'
    || (routeDistance !== null && routeDistance <= 8)
    || (river.travelMinutes !== null && river.travelMinutes <= 120)
  );
}
