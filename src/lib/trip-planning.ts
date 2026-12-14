import { tripLandingChoices, type RoutePlanningRiver, newTripPlan, validTripDate, validTripTime, validTimeZone, type TripPlan, type RiverDetailApiResult } from '@paddletoday/api-contract';
import { routePageHref } from '../data/route-page-consolidations';

/** Route links carry IDs, never a second copy of route metadata. */
export function planFromRouteLink(params: URLSearchParams): TripPlan | null {
  const slug = params.get('route') || '';
  if (!/^[a-z0-9-]{1,180}$/.test(slug)) return null;
  const plan = newTripPlan({ slug, name: (params.get('name') || '').slice(0, 200) });
  const starts = params.getAll('putin'), ends = params.getAll('takeout');
  if (starts.length > 1 || ends.length > 1 || [...starts, ...ends].some(id => !id.trim() || id.length > 180)) return null;
  plan.route.putInId = starts[0] ?? '';
  plan.route.takeOutId = ends[0] ?? '';
  const date = params.get('date') || '';
  if (validTripDate(date, false)) plan.date = date;
  for (const key of ['launch', 'expected'] as const) {
    const time = params.get(key) || '';
    if (plan.date && validTripTime(time)) plan[key] = time;
  }
  const zone = params.get('timeZone');
  if (zone && validTimeZone(zone)) plan.timeZone = zone;
  return plan;
}

export function routeAccessPoints(river: RoutePlanningRiver) {
  return tripLandingChoices(river);
}

/** Preserve saved selections and edits; missing IDs must be reviewed, not silently replaced. */
export function hydrateTripRoute(plan: TripPlan, river: RiverDetailApiResult['river']): TripPlan {
  const points = routeAccessPoints(river);
  // Defaults belong only to a new route with no access selection. Never pair a
  // saved end or a custom meeting name with the other end of the full route.
  const { putInId, takeOutId, putInName, takeOutName } = plan.route;
  const useDefaults = !putInId && !takeOutId && !putInName && !takeOutName;
  const putIn = useDefaults ? river.putIn : points.find(p => putInId && p.id === putInId);
  const takeOut = useDefaults ? river.takeOut : points.find(p => takeOutId && p.id === takeOutId);
  return {
    ...plan,
    title: !plan.title || plan.title === 'New paddle' || plan.title === plan.route.name ? river.name : plan.title,
    route: { ...plan.route, name: river.name,
      putInId: plan.route.putInId || putIn?.id || '', takeOutId: plan.route.takeOutId || takeOut?.id || '',
      putInName: putIn?.name || plan.route.putInName, takeOutName: takeOut?.name || plan.route.takeOutName },
  };
}

export function tripRouteUrl(route: TripPlan['route']) {
  // Empty IDs distinguish a trip with custom meeting points from an ordinary
  // route visit. Never put the private names in the URL.
  const params = new URLSearchParams({ putin: route.putInId, takeout: route.takeOutId });
  return routePageHref(route.slug, params);
}
