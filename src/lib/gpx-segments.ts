import { prepareRouteTrace, isGeoPoint, type GeoPoint } from '@paddletoday/geo';
import { routeAccessPoints, routeSelectionFacts } from '@paddletoday/api-contract';
import { acceptsRouteGeometry, isAccessIllustration } from './route-geometry-review-holds.js';
import type { River } from './types';
import type { CanonicalGeometryFeature } from '../server/routes/geometry-cache';

export function prepareGpxTrace(slug: string, feature: CanonicalGeometryFeature | null) {
  if (isAccessIllustration(feature)) return prepareRouteTrace([], slug);
  const { type, coordinates } = acceptsRouteGeometry(slug, feature) ? (feature?.geometry ?? {}) : {};
  const parts = !Array.isArray(coordinates) ? [] : type === 'LineString' ? [coordinates]
    : type === 'MultiLineString' ? coordinates.filter(Array.isArray) : [];
  return prepareRouteTrace(parts, slug);
}

type GpxAccess = GeoPoint & { accessPointRole?: 'public-access' | 'navigation-waypoint' };

export function gpxSegment(trace: ReturnType<typeof prepareRouteTrace>, putIn: GpxAccess, takeOut: GpxAccess) {
  if (putIn.accessPointRole === 'navigation-waypoint' || takeOut.accessPointRole === 'navigation-waypoint') return null;
  return trace([putIn, takeOut]);
}

export function allowsUnverifiedTrace(river: River) {
  return river.continuityStatus === 'condition-family' && !river.segmentEdges?.length;
}

/** The build publishes only access pairs the GPX handler can turn into a track. */
export function availableGpxSegments(river: River, feature: CanonicalGeometryFeature | null) {
  const trace = prepareGpxTrace(river.slug, feature);
  const segments: [string, string][] = [];
  const points = routeAccessPoints(river);
  const traceOnly = allowsUnverifiedTrace(river);
  for (const [index, putIn] of points.entries()) {
    if (!isGeoPoint(putIn)) continue;
    for (const takeOut of points.slice(index + 1)) {
      if (!isGeoPoint(takeOut)) continue;
      if (!traceOnly && !routeSelectionFacts(river, points, putIn.id, takeOut.id).connected) continue;
      if (gpxSegment(trace, putIn, takeOut)) segments.push([putIn.id, takeOut.id]);
    }
  }
  return segments;
}
