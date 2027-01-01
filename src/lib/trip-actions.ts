import type { River } from './types';
import { tripGpxPath } from '@paddletoday/api-contract/gpx-downloads';
import { routeLandings } from '@paddletoday/api-contract';
import { routePageHref } from '../data/route-page-consolidations';

type Point = { noVehicleAccess?: boolean; latitude?: number; longitude?: number } | undefined;
export function accessCoordinates(point: Point): string | undefined {
  return point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && Math.abs(point.latitude!) <= 90 && Math.abs(point.longitude!) <= 180
    ? `${point.latitude},${point.longitude}` : undefined;
}
export function accessMapHref(point: Point) {
  const coordinates = accessCoordinates(point);
  return coordinates ? `https://www.google.com/maps?q=${coordinates}` : undefined;
}
export function accessDirectionsHref(point: Point) {
  if (point?.noVehicleAccess) return;
  const coordinates = accessCoordinates(point);
  return coordinates ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coordinates)}&travelmode=driving` : undefined;
}
export function shuttleDirections(putIn: Point, takeOut: Point) {
  const start = accessCoordinates(putIn), end = accessCoordinates(takeOut);
  return start && end && !putIn?.noVehicleAccess && !takeOut?.noVehicleAccess ? {
    google: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(start)}&destination=${encodeURIComponent(end)}`,
    apple: `https://maps.apple.com/?saddr=${encodeURIComponent(start)}&daddr=${encodeURIComponent(end)}&dirflg=d`,
  } : {};
}
export function riverTripDetailsHref(route: Pick<River, 'slug'>) {
  return routePageHref(route.slug);
}
export function tripExportDetailsHref(slug: string, params: URLSearchParams) {
  return routePageHref(slug, params);
}
export function tripActionLinks(route: River) {
  const points = routeLandings(route);
  const match = (point: River['putIn'], last = false) => {
    const explicit = points.find(p => point?.id && p.id === point.id);
    if (explicit) return explicit;
    const candidates = points.filter(p => p.name === point?.name && p.latitude === point?.latitude && p.longitude === point?.longitude);
    // Prefer published IDs over fallback points synthesized by routeAccessPoints.
    const published = candidates.filter(p => route.accessPoints?.some(source => source.id === p.id));
    return (published.length ? published : candidates).at(last ? -1 : 0);
  };
  const putIn = match(route.putIn), takeOut = match(route.takeOut, true);
  const params = new URLSearchParams({ putin: putIn?.id || '', takeout: takeOut?.id || '' });
  const planParams = new URLSearchParams({ route: route.slug, name: route.name, ...Object.fromEntries(params) });
  const validAccess = Boolean(accessCoordinates(route.putIn) && accessCoordinates(route.takeOut) && putIn && takeOut && points.indexOf(takeOut) > points.indexOf(putIn));
  return {
    putInId: putIn?.id, takeOutId: takeOut?.id,
    details: riverTripDetailsHref(route), plan: `/trips/?${planParams}`,
    gpx: validAccess && putIn && takeOut ? tripGpxPath(route.slug, putIn.id, takeOut.id) : undefined,
    calendar: validAccess ? `/api/rivers/${encodeURIComponent(route.slug)}/trip.ics?${params}` : undefined,
  };
}
