import { distanceMiles } from '@paddletoday/api-contract';
import type { RoutePlotPoint } from '../components/route-plot-map-model';

export function nearestMapPoints(points: RoutePlotPoint[], location: { latitude: number; longitude: number }) {
  const limit = 12;
  const nearest: { point: RoutePlotPoint; miles: number }[] = [];
  for (const point of points) {
    const miles = distanceMiles(location.latitude, location.longitude, point.latitude, point.longitude);
    // Rare antipodal rounding can produce NaN. Preserve the existing stable sort in that case.
    if (!Number.isFinite(miles)) return points.map(item => ({
      point: item, miles: distanceMiles(location.latitude, location.longitude, item.latitude, item.longitude),
    })).sort((a, b) => a.miles - b.miles).slice(0, limit).map(item => item.point);
    if (nearest.length === limit && miles >= nearest[limit - 1].miles) continue;
    let index = nearest.length;
    while (index > 0 && miles < nearest[index - 1].miles) index--;
    nearest.splice(index, 0, { point, miles });
    if (nearest.length > limit) nearest.pop();
  }
  return nearest.map(item => item.point);
}
