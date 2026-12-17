import type { RoutePlotPoint, RouteSpanCoordinate } from '../components/route-plot-map';
import { projectOfflineOutline } from '../lib/offline-route-outline';

export function projectAccessPreview(points: RoutePlotPoint[], span?: RouteSpanCoordinate[]) {
  const start = points.find(point => point.id === 'put-in');
  const end = points.find(point => point.id === 'take-out');
  if (!start || !end) return null;
  // Never invent a straight crossing while a verified outline is pending or unavailable.
  const lines = span && span.length >= 2 ? [span.map(p => [p.longitude, p.latitude])] : [];
  const outline = projectOfflineOutline(lines, start, end, 300, 138);
  const [a, b] = outline.markers;
  // The two labels would overlap on loop trips. Keep the map action and landing cards.
  return Math.hypot(a.x - b.x, a.y - b.y) < 26 ? null : outline;
}
