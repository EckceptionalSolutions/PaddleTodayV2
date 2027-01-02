import type { RiverAccessPoint, RiverDetailApiResult, RiverGeometryResponse, RiverRouteAccessPoint } from '@paddletoday/api-contract';
import { prepareRouteTrace } from '@paddletoday/geo';
import { routeAccessPoints, routeSelectionFacts } from '@paddletoday/api-contract';

export type OfflineSegmentGeometry = { lines: number[][][] };
export type OfflineTripSegment = {
  timeBasis?: 'access-miles';
  distanceMiles: number | null;
  estimatedPaddleMinutes: { min: number; max: number } | null;
  geometry: OfflineSegmentGeometry | null;
  missing: string[];
};

function geoPoint(point: RiverAccessPoint) {
  return typeof point.latitude === 'number' && Number.isFinite(point.latitude)
    && typeof point.longitude === 'number' && Number.isFinite(point.longitude)
    ? { latitude: point.latitude, longitude: point.longitude }
    : null;
}

export function selectedSegmentDistance(
  points: RiverRouteAccessPoint[] | undefined,
  putIn: RiverAccessPoint | undefined,
  takeOut: RiverAccessPoint | undefined,
  fullDistanceLabel: string | null | undefined,
): number | null {
  return routeSelectionFacts({ distanceLabel: fullDistanceLabel ?? undefined }, points ?? [], putIn?.id, takeOut?.id).distanceMiles;
}

export function buildOfflineTripSegment(args: {
  detail: RiverDetailApiResult;
  putIn: RiverAccessPoint;
  takeOut: RiverAccessPoint;
  geometryResponse?: RiverGeometryResponse | null;
}): OfflineTripSegment {
  const { detail, putIn, takeOut, geometryResponse } = args;
  const { connected, distanceMiles, minutes: estimatedPaddleMinutes } = routeSelectionFacts(
    detail.river, detail.river.accessPoints?.length ? detail.river.accessPoints : routeAccessPoints(detail.river), putIn.id, takeOut.id,
  );
  const missing: string[] = [];
  if (distanceMiles === null) missing.push('Selected segment distance');
  if (!estimatedPaddleMinutes) missing.push('Selected segment time estimate');

  const rawLines: readonly (readonly (readonly number[])[])[] | null = geometryResponse?.geometry?.type === 'LineString'
    ? [geometryResponse.geometry.coordinates] as unknown as readonly (readonly (readonly number[])[])[]
    : geometryResponse?.geometry?.type === 'MultiLineString'
      ? geometryResponse.geometry.coordinates as unknown as readonly (readonly (readonly number[])[])[]
      : null;
  const geometry = connected && rawLines ? clipOfflineSegmentGeometry(rawLines, putIn, takeOut, detail.river.slug) : null;
  if (!geometry) missing.push('Selected segment geometry');
  return { timeBasis: 'access-miles', distanceMiles, estimatedPaddleMinutes, geometry, missing };
}

export function clipOfflineSegmentGeometry(
  lines: readonly (readonly (readonly number[])[])[],
  putIn: RiverAccessPoint,
  takeOut: RiverAccessPoint,
  routeId: string,
): OfflineSegmentGeometry | null {
  const start = geoPoint(putIn), end = geoPoint(takeOut);
  if (!start || !end) return null;
  const snapped = prepareRouteTrace(lines, routeId)([start, end]);
  return snapped ? { lines: [snapped.coordinates] } : null;
}
