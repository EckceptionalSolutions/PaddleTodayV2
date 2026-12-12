import { normalizeSearchText, routeSelectionFacts, routeAccessPoints, type RiverAccessPoint, type RiverDetailApiResult, type RiverGeometryResponse, type TripRoute } from '@paddletoday/api-contract';
import { clipOfflineSegmentGeometry } from './offline-trip-segment';

export type TripPreviewPoint = { latitude: number; longitude: number; name: string; kind: 'putIn' | 'takeOut' };
type PreviewRiver = Pick<RiverDetailApiResult['river'], 'slug' | 'putIn' | 'takeOut' | 'accessPoints' | 'distanceLabel' | 'estimatedPaddleTime' | 'segmentEdges' | 'continuityStatus'>;
export function tripRoutePreview(route: TripRoute, detail: { river: PreviewRiver } | undefined, geometry?: RiverGeometryResponse) {
  if (!route.slug || route.slug !== detail?.river.slug) return null;
  const river = detail.river;
  const candidates = [...(river.accessPoints ?? []), river.putIn, river.takeOut].filter((p): p is RiverAccessPoint => !!p);
  const unique = [...new Map(candidates.map(p => [p.id || `${p.name}:${p.latitude}:${p.longitude}`, p])).values()];
  const resolve = (id: string, name: string) => {
    if (id) return unique.find(p => p.id === id);
    if (!name.trim()) return undefined;
    const matches = unique.filter(p => normalizeSearchText(p.name) === normalizeSearchText(name));
    return matches.length === 1 ? matches[0] : undefined;
  };
  const putIn = resolve(route.putInId, route.putInName), takeOut = resolve(route.takeOutId, route.takeOutName);
  const points: TripPreviewPoint[] = [];
  for (const [kind, point] of [['putIn', putIn], ['takeOut', takeOut]] as const) {
    if (point && typeof point.latitude === 'number' && Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90
      && typeof point.longitude === 'number' && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180) {
      points.push({ kind, name: point.name, latitude: point.latitude, longitude: point.longitude });
    }
  }
  const matchesDefault = (point: RiverAccessPoint | undefined, original: RiverAccessPoint | undefined) => !!point && !!original
    && (point.id && original.id ? point.id === original.id : point.name === original.name && point.latitude === original.latitude && point.longitude === original.longitude);
  const fullRoute = matchesDefault(putIn, river.putIn) && matchesDefault(takeOut, river.takeOut);
  const { connected, distanceMiles, minutes: estimatedMinutes } = routeSelectionFacts(
    river, routeAccessPoints(river), putIn?.id, takeOut?.id,
  );
  const rawLines = geometry?.routeId === route.slug ? geometry.geometry.type === 'LineString'
    ? [geometry.geometry.coordinates as number[][]] : geometry.geometry.coordinates as number[][][] : null;
  const clipped = rawLines && points.length === 2 && putIn && takeOut && connected
    ? clipOfflineSegmentGeometry(rawLines, putIn, takeOut, route.slug) : null;
  const lines = clipped?.lines.map(line => line.map(([longitude, latitude]) => ({ latitude: latitude!, longitude: longitude! }))) ?? [];
  return { points, lines, distanceMiles, estimatedMinutes, missingEndpoints: points.length < 2, fullRoute };
}
export function tripDurationLabel(minutes: { min: number; max: number }) {
  const format = (value: number) => value >= 60 ? `${Math.floor(value / 60)} hr${value % 60 ? ` ${value % 60} min` : ''}` : `${value} min`;
  return minutes.min === minutes.max ? format(minutes.min) : `${format(minutes.min)}–${format(minutes.max)}`;
}
