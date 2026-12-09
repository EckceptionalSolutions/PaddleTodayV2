import { endpointSnappedRiverGeometry, stitchRiverLines, dedupeLine, isGeoPoint, type GeoPoint, type Coordinate } from '@paddletoday/geo';
import { routeAccessPoints } from '@paddletoday/api-contract';
import type { River } from './types';
import type { CanonicalGeometryFeature } from '../server/routes/geometry-cache';

const routeStitchTolerances = new Map([
  ['little-miami-river-rogers-ballpark-carl-rahe', 0.0075],
]);

export function gpxSourceLines(slug: string, feature: CanonicalGeometryFeature | null) {
  return stitchRiverLines(flattenGeometry(feature?.geometry), routeStitchTolerances.get(slug));
}

type GpxAccess = GeoPoint & { accessPointRole?: 'public-access' | 'navigation-waypoint' };

export function gpxSegment(lines: Coordinate[][], putIn: GpxAccess, takeOut: GpxAccess) {
  if (putIn.accessPointRole === 'navigation-waypoint' || takeOut.accessPointRole === 'navigation-waypoint') return null;
  return endpointSnappedRiverGeometry(lines, [putIn, takeOut]);
}

/** The build publishes only access pairs the GPX handler can turn into a track. */
export function availableGpxSegments(river: River, feature: CanonicalGeometryFeature | null) {
  const lines = gpxSourceLines(river.slug, feature);
  const segments: [string, string][] = [];
  if (!lines.length) return segments;
  const points = routeAccessPoints(river);
  for (const [index, putIn] of points.entries()) {
    if (!isGeoPoint(putIn)) continue;
    for (const takeOut of points.slice(index + 1)) {
      if (isGeoPoint(takeOut) && gpxSegment(lines, putIn, takeOut)) segments.push([putIn.id, takeOut.id]);
    }
  }
  return segments;
}

function flattenGeometry(geometry: { type?: string; coordinates?: unknown } | undefined): Coordinate[][] {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  if (geometry.type === 'LineString') {
    const line = dedupeLine(geometry.coordinates as number[][]);
    return line ? [line] : [];
  }
  if (geometry.type !== 'MultiLineString') return [];
  return (geometry.coordinates as number[][][])
    .map(dedupeLine)
    .filter((line): line is Coordinate[] => line !== null);
}
