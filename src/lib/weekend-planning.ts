import { coverageCenter, routeAccessSpan } from '@paddletoday/geo';
import {
  DEFAULT_WEEKEND_DISTANCE_LIMIT,
  formatTravelDuration,
  selectWeekendRoutes,
  uniqueWeekendRoutes,
  type WeekendFilter,
  rankWeekendRoutes as rankSharedWeekendRoutes,
  type RankedWeekendRoute,
  type WeekendSummaryApiItem,
} from '@paddletoday/api-contract';

export {
  DEFAULT_WEEKEND_DISTANCE_LIMIT,
  parseWeekendDistanceLimit,
  WEEKEND_DISTANCE_OPTIONS,
} from '@paddletoday/api-contract';

export type { RankedWeekendRoute, WeekendFilter } from '@paddletoday/api-contract';

export interface WeekendLocation {
  latitude: number;
  longitude: number;
  label: string;
  source?: string;
}

export interface WeekendPlan {
  rankedRoutes: RankedWeekendRoute[];
  inRangeRoutes: RankedWeekendRoute[];
  outOfRangeRoutes: RankedWeekendRoute[];
  topPicks: RankedWeekendRoute[];
  lowerCommitment: RankedWeekendRoute[];
  expandedPicks: RankedWeekendRoute[];
  dayTrips: RankedWeekendRoute[];
  campingRoutes: RankedWeekendRoute[];
  campingSectionRoutes: RankedWeekendRoute[];
  rechecks: RankedWeekendRoute[];
  featured: RankedWeekendRoute | null;
  hasWeekendPlan: boolean;
  mapRoutes: RankedWeekendRoute[];
}

export interface WeekendRouteMapPoint {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  score: number;
  rating: WeekendSummaryApiItem['weekend']['rating'];
  confidence: WeekendSummaryApiItem['weekend']['confidence'];
  reach: string;
  distanceLabel: string;
  span: Array<{ latitude: number; longitude: number }>;
}

export function formatWeekendTravelTime(minutes: number) {
  const duration = formatTravelDuration(minutes);
  return duration === null ? 'Distance unavailable' : `Est. ${duration} drive`;
}

export function rankWeekendRoutes(
  rivers: WeekendSummaryApiItem[],
  location: WeekendLocation | null,
): RankedWeekendRoute[] {
  return rankSharedWeekendRoutes(rivers, location, formatWeekendTravelTime);
}

export function buildWeekendPlan(
  rivers: WeekendSummaryApiItem[],
  {
    location = null,
    distanceLimit = DEFAULT_WEEKEND_DISTANCE_LIMIT,
    filter = 'all',
  }: {
    location?: WeekendLocation | null;
    distanceLimit?: number | null;
    filter?: WeekendFilter;
  } = {},
): WeekendPlan {
  const rankedRoutes = rankWeekendRoutes(rivers, location);
  const {
    inRangeRoutes, outOfRangeRoutes, topPicks, expandedPicks, lowerCommitment,
    camping, watches, hasWeekendPlan, featured,
  } = selectWeekendRoutes(rankedRoutes, Boolean(location), distanceLimit);
  const dayTrips = uniqueWeekendRoutes([...topPicks, ...lowerCommitment, ...expandedPicks]);
  const campingRoutes = camping.slice(0, 8);
  const dayTripSlugs = new Set(dayTrips.map(row => row.river.slug));
  const campingSectionRoutes = campingRoutes.filter((river) => !dayTripSlugs.has(river.river.slug));
  const rechecks = watches.slice(0, 10);

  const mapRoutes = uniqueWeekendRoutes(
    filter === 'day-trips'
      ? dayTrips
      : filter === 'camping'
        ? campingRoutes
        : filter === 'rechecks'
          ? rechecks
          : [...dayTrips, ...campingRoutes, ...rechecks],
  );

  return {
    rankedRoutes,
    inRangeRoutes,
    outOfRangeRoutes,
    topPicks,
    lowerCommitment,
    expandedPicks,
    dayTrips,
    campingRoutes,
    campingSectionRoutes,
    rechecks,
    featured: featured ?? null,
    hasWeekendPlan,
    mapRoutes,
  };
}

export function weekendFilterLabel(filter: WeekendFilter) {
  if (filter === 'day-trips') return 'day-trip';
  if (filter === 'camping') return 'camping-friendly';
  if (filter === 'rechecks') return 'recheck';
  return 'weekend';
}

export function weekendRouteMapPoints(
  rivers: WeekendSummaryApiItem[],
): WeekendRouteMapPoint[] {
  return rivers
    .map((river) => {
      const span = weekendRouteSpan(river);
      const center = coverageCenter([span]) ?? river.river;

      if (!Number.isFinite(center.latitude) || !Number.isFinite(center.longitude)) {
        return null;
      }

      return {
        id: river.river.slug,
        label: river.river.name,
        latitude: center.latitude,
        longitude: center.longitude,
        score: river.weekend.score,
        rating: river.weekend.rating,
        confidence: river.weekend.confidence,
        reach: river.river.reach,
        distanceLabel: river.river.distanceLabel,
        span,
      };
    })
    .filter((point): point is WeekendRouteMapPoint => point !== null);
}

export function weekendRouteSpan(river: WeekendSummaryApiItem) {
  return routeAccessSpan(river.river);
}
