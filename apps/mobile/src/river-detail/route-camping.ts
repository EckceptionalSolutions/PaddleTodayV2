import type { CampingClassification, RiverRouteLogistics } from '@paddletoday/api-contract';

// A nearby base camp does not establish that camping is allowed on the route.
const labels: Record<CampingClassification, string> = {
  none: 'No camping listed',
  unknown: 'Check locally',
  nearby_basecamp: 'Check nearby sites',
  endpoint_campground: 'Check endpoint sites',
  on_route_campsite: 'Check on-route sites',
  sandbar_or_gravel_bar: 'Check sandbar rules',
  overnight_capable: 'Check overnight options',
};

export function routeCampingLabel(logistics?: RiverRouteLogistics | null) {
  return labels[logistics?.campingClassification ?? 'unknown'] ?? labels.unknown;
}
