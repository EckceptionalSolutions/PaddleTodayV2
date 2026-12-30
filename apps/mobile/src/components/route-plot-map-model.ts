import { type AppColors, lightColors } from '../theme/tokens';

export interface RouteSpanCoordinate {
  latitude: number;
  longitude: number;
}

export interface RoutePlotPoint {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  score?: number | null;
  rating?: string | null;
  meta?: string | null;
  markerLabel?: string | null;
  /** Endpoint pins identify a landing, independent of the route rating. */
  pin?: { backgroundColor: string; color: string };
  markerAccessibilityLabel?: string | null;
  routeCount?: number | null;
  spanCoordinates?: RouteSpanCoordinate[] | null;
  spanSegments?: RouteSpanCoordinate[][] | null;
}

export type MapBounds = { minLat: number; maxLat: number; minLon: number; maxLon: number };

export function isFinitePoint(point: RoutePlotPoint) {
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude);
}

export function isFiniteCoordinate(point: RouteSpanCoordinate) {
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude);
}

export function finiteSpanCoordinates(coordinates: RouteSpanCoordinate[] | null | undefined) {
  return coordinates?.filter(isFiniteCoordinate) ?? [];
}

export function routeSpanSegments(
  point: RoutePlotPoint,
  canonicalSpans?: ReadonlyMap<string, RouteSpanCoordinate[]>,
): RouteSpanCoordinate[][] {
  const canonicalSpan = finiteSpanCoordinates(canonicalSpans?.get(point.id));
  if (canonicalSpan.length >= 2) return [canonicalSpan];

  const segments = point.spanSegments?.map(finiteSpanCoordinates).filter((segment) => segment.length >= 2) ?? [];
  if (segments.length > 0) return segments;

  const span = finiteSpanCoordinates(point.spanCoordinates);
  if (span.length >= 2) return [span];
  return [[{ latitude: point.latitude, longitude: point.longitude }]];
}

export function markerTextForPoint(point: RoutePlotPoint) {
  return point.markerLabel ?? (typeof point.score === 'number' ? String(point.score) : '');
}

export function markerDescriptionForPoint(point: RoutePlotPoint, selected: boolean) {
  let conditions = point.markerAccessibilityLabel
    ?? [typeof point.score === 'number' ? `Score ${point.score}` : '', point.rating, point.meta].filter(Boolean).join(', ');
  if (conditions.startsWith(`${point.label}, `)) conditions = conditions.slice(point.label.length + 2);
  return [selected ? 'Selected' : '', conditions].filter(Boolean).join(', ');
}

export function markerAccessibilityLabelForPoint(point: RoutePlotPoint, selected: boolean) {
  return [point.label, markerDescriptionForPoint(point, selected)].filter(Boolean).join(', ');
}

export function nativeMarkerLabelsForPoint(point: RoutePlotPoint, selected: boolean, platform: string, preview = false) {
  if (preview) {
    const accessibilityLabel = markerAccessibilityLabelForPoint(point, selected);
    return platform === 'android'
      ? { identifier: `explore-preview:${point.id}`, accessibilityLabel }
      : { accessibilityLabel };
  }
  // The Android bridge binds accessibilityLabel to the SDK's native title and
  // renders the short visual title and description with wrapping native views.
  return { title: point.label, description: markerDescriptionForPoint(point, selected), accessibilityLabel: markerAccessibilityLabelForPoint(point, selected) };
}

// Keep unpadded geometry separate so location changes are constant time.
export function routeExtents(
  visiblePoints: RoutePlotPoint[],
  backgroundSpans: RouteSpanCoordinate[][],
  canonicalSpans?: ReadonlyMap<string, RouteSpanCoordinate[]>,
): MapBounds | null {
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  function include({ latitude, longitude }: RouteSpanCoordinate) {
    minLat = Math.min(minLat, latitude);
    maxLat = Math.max(maxLat, latitude);
    minLon = Math.min(minLon, longitude);
    maxLon = Math.max(maxLon, longitude);
  }
  for (const span of backgroundSpans) for (const coordinate of span) include(coordinate);
  for (const point of visiblePoints) {
    if (!point.spanSegments?.length && !point.spanCoordinates?.length && !canonicalSpans?.has(point.id)) {
      include(point);
      continue;
    }
    for (const segment of routeSpanSegments(point, canonicalSpans)) {
      for (const coordinate of segment) include(coordinate);
    }
  }
  return minLat === Infinity ? null : { minLat, maxLat, minLon, maxLon };
}

export function boundsWithLocation(extents: MapBounds | null, userLocation?: RouteSpanCoordinate | null): MapBounds {
  const user = userLocation && isFiniteCoordinate(userLocation) ? userLocation : null;
  if (!extents && !user) return { minLat: 43, maxLat: 47, minLon: -95, maxLon: -88 };
  const minLat = Math.min(extents?.minLat ?? Infinity, user?.latitude ?? Infinity);
  const maxLat = Math.max(extents?.maxLat ?? -Infinity, user?.latitude ?? -Infinity);
  const minLon = Math.min(extents?.minLon ?? Infinity, user?.longitude ?? Infinity);
  const maxLon = Math.max(extents?.maxLon ?? -Infinity, user?.longitude ?? -Infinity);
  const latPad = Math.max((maxLat - minLat) * 0.18, 0.08);
  const lonPad = Math.max((maxLon - minLon) * 0.18, 0.08);
  return { minLat: minLat - latPad, maxLat: maxLat + latPad, minLon: minLon - lonPad, maxLon: maxLon + lonPad };
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function projectPoint(latitude: number, longitude: number, bounds: MapBounds) {
  const lonSpan = Math.max(bounds.maxLon - bounds.minLon, 0.01);
  const latSpan = Math.max(bounds.maxLat - bounds.minLat, 0.01);
  return {
    left: `${clamp(((longitude - bounds.minLon) / lonSpan) * 100, 5, 95)}%` as const,
    top: `${clamp((1 - (latitude - bounds.minLat) / latSpan) * 100, 5, 95)}%` as const,
  };
}

export function projectPointNumber(latitude: number, longitude: number, bounds: MapBounds) {
  const lonSpan = Math.max(bounds.maxLon - bounds.minLon, 0.01);
  const latSpan = Math.max(bounds.maxLat - bounds.minLat, 0.01);
  return {
    left: clamp(((longitude - bounds.minLon) / lonSpan) * 100, 5, 95),
    top: clamp((1 - (latitude - bounds.minLat) / latSpan) * 100, 5, 95),
  };
}

export function shouldShowScoreMarkers(latitudeDelta: number, pointCount: number) {
  if (pointCount <= 24) return true;
  if (pointCount <= 80) return latitudeDelta <= 1.5;
  return latitudeDelta <= 0.85;
}

export function shouldShowProjectedScoreMarkers(bounds: MapBounds, pointCount: number) {
  return shouldShowScoreMarkers(Math.max(bounds.maxLat - bounds.minLat, 0.12), pointCount);
}

export function toneForRating(rating: string | null | undefined, colors: AppColors = lightColors) {
  if (rating === 'stale' || rating === 'unavailable') return { backgroundColor: colors.textMuted };
  if (rating === 'Strong' || rating === 'Good') return { backgroundColor: colors.strong };
  if (rating === 'Fair') return { backgroundColor: colors.fair };
  return { backgroundColor: colors.noGo };
}

export function legendItemsForPoints(points: RoutePlotPoint[], colors: AppColors = lightColors) {
  const ratings = new Set(points.map((point) => point.rating));
  return [
    ratings.has('Strong') || ratings.has('Good')
      ? { color: colors.strong, label: 'Paddle' }
      : null,
    ratings.has('Fair')
      ? { color: colors.fair, label: 'Watch' }
      : null,
    [...ratings].some((rating) => rating && rating !== 'Strong' && rating !== 'Good' && rating !== 'Fair' && rating !== 'stale' && rating !== 'unavailable')
      ? { color: colors.noGo, label: 'Skip' }
      : null,
    ratings.has('stale') ? { color: colors.textMuted, label: 'Saved forecast' } : null,
    ratings.has('unavailable') ? { color: colors.textMuted, label: 'No call' } : null,
  ].filter((item): item is { color: string; label: string } => item !== null);
}
