import { isRouteLanding, routeSelectionFacts, type RiverAccessPoint, type RiverRouteAccessPoint, type RoutePlanningRiver } from '@paddletoday/api-contract';

export function landingCoordinates(start: RiverAccessPoint, end: RiverAccessPoint) {
  return [start.latitude, start.longitude, end.latitude, end.longitude].join(',');
}

export function takeOutWarning(name?: string, uncertain = false) {
  if (name && /\b(conditional|private|permission required)\b/i.test(name)) {
    return 'Confirm take-out permission before planning or driving to ' + name + '.';
  }
  return uncertain ? 'Access uncertain. Verify both landings before planning or driving.' : null;
}

type DraftLandings = { startName?: string | string[]; endName?: string | string[]; coordinates?: string | string[] };

// Legacy whole routes may have named endpoints but no measured access chain.
// Equal miles never establish direction for a selectable subsegment.
export function linkedLandings(river: RoutePlanningRiver, points: RiverRouteAccessPoint[],
  from: string | string[] | undefined, to: string | string[] | undefined, saved?: DraftLandings) {
  if (!from || !to || from === to || typeof from !== 'string' || typeof to !== 'string') return null;
  const starts = points.filter(p => p.id === from);
  const ends = points.filter(p => p.id === to);
  if (starts.length !== 1 || ends.length !== 1) return null;
  const start = starts[0], end = ends[0];
  if (!isRouteLanding(start) || !isRouteLanding(end)) return null;
  if ((saved?.startName && saved.startName !== start.name) || (saved?.endName && saved.endName !== end.name)
    || (saved?.coordinates && saved.coordinates !== landingCoordinates(start, end))) return null;
  if (!routeSelectionFacts(river, points, from, to).connected) return null;
  if (start.mileFromStart < end.mileFromStart) return { start, end };
  const matches = (published: RoutePlanningRiver['putIn'], point: RiverRouteAccessPoint) =>
    published && isRouteLanding(published) && (!published.id || published.id === point.id)
    && Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && published.latitude === point.latitude && published.longitude === point.longitude;
  if (points.length !== 2 || start !== points[0] || end !== points[1]
    || start.mileFromStart !== 0 || end.mileFromStart !== 0
    || !matches(river.putIn, start) || !matches(river.takeOut, end)
    || (start.latitude === end.latitude && start.longitude === end.longitude)) return null;
  return { start, end };
}
