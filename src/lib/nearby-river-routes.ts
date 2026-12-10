import type { River } from './types';

const earthRadiusMiles = 3958.8;
export const nearbyRouteRadiusMiles = 75;
// A latitude difference alone gives a lower bound on great-circle distance.
const latitudeRange = nearbyRouteRadiusMiles * 180 / (Math.PI * earthRadiusMiles);

const distanceMiles = (left: River, right: River) => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latDelta = toRadians(right.latitude - left.latitude);
  const lonDelta = toRadians(right.longitude - left.longitude);
  const leftLat = toRadians(left.latitude);
  const rightLat = toRadians(right.latitude);
  const haversine =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(leftLat) * Math.cos(rightLat) * Math.sin(lonDelta / 2) ** 2;

  return 2 * earthRadiusMiles * Math.asin(Math.sqrt(haversine));
};

export function nearbyRiverRoutes(river: River, routes: River[]) {
  return routes.filter(candidate => candidate.slug !== river.slug && candidate.riverId !== river.riverId
      && Math.abs(candidate.latitude - river.latitude) <= latitudeRange)
    .map(route => ({ route, distance: distanceMiles(river, route) }))
    .filter(candidate => candidate.distance <= nearbyRouteRadiusMiles)
    .sort((left, right) => left.distance - right.distance)
    .slice(0, 4)
    .map(({ route, distance }) => ({ ...route, distance }));
}
