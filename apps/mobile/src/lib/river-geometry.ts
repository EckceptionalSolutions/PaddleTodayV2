import type { RiverGeometryResponse } from '@paddletoday/api-contract';
import {
  endpointSnappedRiverGeometry,
  routeStitchTolerance,
  stitchRiverLines,
} from '@paddletoday/geo';
import type { RouteSpanCoordinate } from '../components/route-plot-map';

export function endpointSnappedRouteCoordinates(
  geometry: RiverGeometryResponse | null | undefined,
  routePoints: RouteSpanCoordinate[] | null | undefined,
): RouteSpanCoordinate[] | null {
  if (!geometry || !routePoints || routePoints.length < 2) return null;

  const { type, coordinates } = geometry.geometry;
  const parts = type === 'LineString' ? [coordinates as number[][]] : coordinates as number[][][];
  // Snapping normalizes each line. A lone line needs no chain matching or fingerprints.
  const lines = parts.length <= 1 ? parts : stitchRiverLines(parts, routeStitchTolerance(geometry.routeId));
  const best = endpointSnappedRiverGeometry(lines, routePoints);
  return best?.coordinates.map(([longitude, latitude]) => ({ latitude, longitude })) ?? null;
}
