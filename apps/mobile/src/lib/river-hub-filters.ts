import { riverHubDistanceBand, type RiverDetailApiResult } from '@paddletoday/api-contract';

const distanceBands = {
  all: null,
  'under-5': 'short',
  '5-10': 'medium',
  '10-plus': 'long',
} as const satisfies Record<string, ReturnType<typeof riverHubDistanceBand>>;

export type HubDistanceFilter = keyof typeof distanceBands;
export type HubDifficultyFilter = 'all' | 'easy' | 'moderate' | 'hard';

export interface RiverHubFilters {
  distance: HubDistanceFilter;
  difficulty: HubDifficultyFilter;
  region: string | null;
}

export function filterRiverHubRoutes(
  routes: RiverDetailApiResult[],
  filters: RiverHubFilters
) {
  return routes.filter((route) => {
    if (filters.difficulty !== 'all' && route.river.profile.difficulty !== filters.difficulty) {
      return false;
    }

    if (filters.region && route.river.region !== filters.region) {
      return false;
    }

    const band = distanceBands[filters.distance];
    return !band || riverHubDistanceBand(routeDistanceMiles(route)) === band;
  });
}

export function routeDistanceMiles(route: RiverDetailApiResult) {
  const match = route.river.distanceLabel.match(/(\d+(?:\.\d+)?)/);
  if (!match) {
    return null;
  }

  const distance = Number(match[1]);
  return Number.isFinite(distance) ? distance : null;
}

export function activeRiverHubFilterCount(filters: RiverHubFilters) {
  return Number(filters.distance !== 'all')
    + Number(filters.difficulty !== 'all')
    + Number(Boolean(filters.region));
}
