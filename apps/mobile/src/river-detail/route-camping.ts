import type { CampingClassification, RiverRouteLogistics } from '@paddletoday/api-contract';

// A nearby base camp does not establish that camping is allowed on the route.
const labels: Record<CampingClassification, string> = {
  none: 'None listed',
  unknown: 'Check locally',
  nearby_basecamp: 'Check nearby sites',
  endpoint_campground: 'Check endpoint sites',
  on_route_campsite: 'Check on-route sites',
  sandbar_or_gravel_bar: 'Check sandbar rules',
  overnight_capable: 'Check overnight options',
};

export function routeCampingLabel(logistics?: RiverRouteLogistics | null) {
  const classification = logistics?.campingClassification ?? 'unknown';
  // A restriction may apply only to a launch or campground. Keep its scope in the full Access note.
  if ((classification === 'none' || classification === 'unknown') &&
    /\b(?:prohibits?|prohibited|not (?:permitted|allowed)|forbidden|do not camp|no camping allowed)\b/i.test(logistics?.camping ?? '')) {
    return 'Check restrictions';
  }
  return labels[classification] ?? labels.unknown;
}
