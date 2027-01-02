import { routeOutlineNotice } from './route-outline';
import { accessCoordinate } from '@paddletoday/geo';
import { distanceMiles, isRouteLanding, type RiverSummaryApiItem, type RouteSegment } from '@paddletoday/api-contract';
import type { RoutePlotPoint } from '../components/route-plot-map-model';
import { coverageAnchorForRoute, coverageCenter, groupRoutesByConditionScore } from './river-coverage';
import { riverGroupKeyForRoute, routeGroupMetaForRoute } from './route-groups';
import { mapDecision, routeGroupMarkerDetails } from './map-decision';

export interface ExploreRiver extends RiverSummaryApiItem {
  distanceMiles: number | null;
  travelLabel: string | null;
  selectedSegment: RouteSegment | null;
  timeNote?: string;
}

export interface ExploreMapPoint extends RoutePlotPoint {
  routeSlug: string;
  routeSlugs: string[];
}

type MapCoordinate = { latitude: number; longitude: number };
type SummaryAccessPoint = NonNullable<RiverSummaryApiItem['river']['accessPoints']>[number];

export function buildExploreMapPoints(
  results: ExploreRiver[],
  routeCounts: ReadonlyMap<string, number>,
  allMatchingRoutes: ExploreRiver[] = results,
  individualRoutes = false
) {
  if (individualRoutes) {
    const seen = new Set<string>();
    let individual = results;
    if (results !== allMatchingRoutes) {
      // A limited list can contain a whole-river representative or a single selected reach.
      const groups = new Set(results.filter(route => !route.selectedSegment).map(riverGroupKeyForRoute));
      const segments = new Set(results.filter(route => route.selectedSegment).map(route => route.river.slug));
      individual = allMatchingRoutes.filter(route => groups.has(riverGroupKeyForRoute(route)) || segments.has(route.river.slug));
    }
    const points: ExploreMapPoint[] = [];
    for (const route of individual) {
      if (seen.has(route.river.slug)) continue;
      seen.add(route.river.slug);
      const shape = routeMapShape(route);
      // Each shape belongs to a single immutable route metadata object and
      // segment. Keep only its latest badge, independent of distance or sort.
      const previous = shape.marker;
      if (previous && previous.score === route.score && previous.rating === route.rating &&
          previous.readiness === route.readiness?.status) {
        points.push(previous.point);
        continue;
      }
      const { span } = shape;
      if (shape.center === undefined) shape.center = coverageAnchorForRoute(route, span);
      const center = shape.center;
      if (!center) continue;
      const decision = mapDecision(route);
      const point: ExploreMapPoint = {
        id: `route:${route.river.slug}`,
        routeSlug: route.river.slug,
        routeSlugs: [route.river.slug],
        label: route.river.name,
        latitude: center.latitude,
        longitude: center.longitude,
        score: decision.score,
        rating: decision.rating,
        markerLabel: decision.markerLabel,
        markerAccessibilityLabel: `${route.river.reach}, ${decision.description}`,
        routeCount: 1,
        spanSegments: span && span.length >= 2 ? [span] : [],
        meta: [route.river.reach, decision.description].filter(Boolean).join(' - '),
      };
      shape.marker = { score: route.score, rating: route.rating, readiness: route.readiness?.status, point };
      points.push(point);
    }
    return points;
  }
  const routesByRiver = new Map<string, ExploreRiver[]>();
  const routesBySlug = new Map<string, ExploreRiver>();
  for (const route of allMatchingRoutes) {
    const key = riverGroupKeyForRoute(route);
    const group = routesByRiver.get(key);
    if (group) group.push(route);
    else routesByRiver.set(key, [route]);
    routesBySlug.set(route.river.slug, route);
  }
  return dedupeExploreRoutes(results).flatMap((river) => {
    const routeCount = routeGroupMetaForRoute(river, routeCounts).routeCount;
    const riverKey = riverGroupKeyForRoute(river);
    const matchingRiverRoutes = river.selectedSegment
      ? [routesBySlug.get(river.river.slug)].filter((route): route is ExploreRiver => Boolean(route))
      : routesByRiver.get(riverKey) ?? [];
    const matchingRouteCount = matchingRiverRoutes.length;

    return groupRoutesByConditionScore(matchingRiverRoutes).flatMap((group) => {
      const representative = group.representative;
      const decision = mapDecision(representative);
      const center = coverageCenter(group.routes);
      if (!representative || !center || group.score === null) return [];
      const spanSegments = group.routes
        .map(routeSpanCoordinatesForRiver)
        .filter((span): span is MapCoordinate[] => Boolean(span && span.length >= 2));

      return [{
        id: river.selectedSegment ? `segment:${representative.river.slug}` : `score-group:${group.key}`,
        routeSlug: representative.river.slug,
        routeSlugs: group.routes.map((route) => route.river.slug),
        label: representative.river.name,
        latitude: center.latitude,
        longitude: center.longitude,
        score: decision.score,
        rating: decision.rating,
        markerLabel: decision.markerLabel,
        markerAccessibilityLabel: `${group.regions.join(', ') || 'condition zone'}, ${routeGroupMarkerDetails(representative.river.reach, group.routes.length, decision.description)}`,
        routeCount,
        spanSegments,
        meta: [
          accessPointCountLabel(representative),
          `${group.routes.length} ${group.routes.length === 1 ? 'route' : 'routes'} in this zone`,
          matchingRouteCount > group.routes.length ? `${matchingRouteCount} routes on this river` : null,
          routeCount !== matchingRouteCount ? `${routeCount} total routes` : null,
          representative.travelLabel ? `${representative.travelLabel} drive` : null,
        ]
          .filter(Boolean)
          .join(' - '),
      }];
    });
  });
}

// Keep the starting pin fixed while paging, otherwise every step can reorder
// the neighbors and bounce between the same two routes.
export function nearbyRouteSlugs(points: ExploreMapPoint[], anchorSlug: string | null) {
  const anchor = anchorSlug && points.find(point => point.routeSlug === anchorSlug);
  if (!anchor || points.length < 2) return [];
  const neighbors = points.filter(point => point !== anchor).map(point => ({
    slug: point.routeSlug,
    miles: distanceMiles(anchor.latitude, anchor.longitude, point.latitude, point.longitude),
  }));
  neighbors.sort((a, b) => a.miles - b.miles || a.slug.localeCompare(b.slug));
  return [anchor.routeSlug, ...neighbors.map(point => point.slug)];
}

export function dedupeExploreRoutes(results: ExploreRiver[]) {
  const seen = new Set<string>();
  return results.filter((river) => {
    const key = river.selectedSegment
      ? `segment:${river.river.slug}`
      : `river:${riverGroupKeyForRoute(river)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function routeSpanCoordinatesForRiver(river: RiverSummaryApiItem): MapCoordinate[] | null {
  return routeMapShape(river).span;
}

interface RouteShape {
  span: MapCoordinate[] | null;
  center?: MapCoordinate | null;
  marker?: {
    score: ExploreRiver['score'];
    rating: ExploreRiver['rating'];
    readiness: ExploreRiver['readiness']['status'] | undefined;
    point: ExploreMapPoint;
  };
}

interface CachedShapes {
  full?: RouteShape;
  segment?: { selection: RouteSegment; shape: RouteShape };
}

// Conditions change independently of catalog metadata. Replacing the metadata
// object also replaces the cached shape, including after an access correction.
const shapesByMetadata = new WeakMap<RiverSummaryApiItem['river'], CachedShapes>();

function sameAccessPoint(a: RouteSegment['putIn'], b: RouteSegment['putIn']) {
  return a.latitude === b.latitude && a.longitude === b.longitude && a.mileFromStart === b.mileFromStart;
}

function routeMapShape(route: RiverSummaryApiItem): RouteShape {
  let entry = shapesByMetadata.get(route.river);
  if (!entry) {
    entry = {};
    shapesByMetadata.set(route.river, entry);
  }
  const selection = (route as Partial<ExploreRiver>).selectedSegment;
  if (!selection) return entry.full ??= { span: buildRouteSpan(route, null) };
  const previous = entry.segment;
  if (previous && sameAccessPoint(previous.selection.putIn, selection.putIn) && sameAccessPoint(previous.selection.takeOut, selection.takeOut)) {
    return previous.shape;
  }
  const shape = { span: buildRouteSpan(route, selection) };
  entry.segment = { selection, shape };
  return shape;
}

function buildRouteSpan(river: RiverSummaryApiItem, selectedSegment: RouteSegment | null): MapCoordinate[] | null {
  if (routeOutlineNotice(river.river.slug)) return null;
  if (selectedSegment) {
    const segmentStart = Math.min(selectedSegment.putIn.mileFromStart, selectedSegment.takeOut.mileFromStart);
    const segmentEnd = Math.max(selectedSegment.putIn.mileFromStart, selectedSegment.takeOut.mileFromStart);
    const segmentChain = [
      selectedSegment.putIn,
      ...(river.river.accessPoints ?? []).filter((point) => (
        point.mileFromStart > segmentStart && point.mileFromStart < segmentEnd
      )),
      selectedSegment.takeOut,
    ]
      .map(accessCoordinate)
      .filter(isMapCoordinate);

    if (segmentChain.length >= 2) {
      return segmentChain;
    }
  }

  const accessPoints = river.river.accessPoints
    ?.map((point) => ({ point, coordinate: accessCoordinate(point) }))
    .filter(hasMappedAccessCoordinate)
    .sort((left, right) => left.point.mileFromStart - right.point.mileFromStart);

  if (accessPoints && accessPoints.length > 0) {
    const routeChain = [
      accessCoordinate(river.river.putIn),
      ...accessPoints.map((entry) => entry.coordinate),
      accessCoordinate(river.river.takeOut),
    ].filter(isMapCoordinate);
    if (routeChain.length >= 2) {
      return routeChain;
    }
  }

  const endpoints = [accessCoordinate(river.river.putIn), accessCoordinate(river.river.takeOut)].filter(isMapCoordinate);
  if (endpoints.length >= 2) {
    return endpoints;
  }

  return null;
}

function accessPointCountLabel(river: RiverSummaryApiItem) {
  const accessPointCount = river.river.accessPoints?.filter((point) => isRouteLanding(point) && accessCoordinate(point)).length ?? 0;
  if (accessPointCount > 2) {
    return `${accessPointCount} access points`;
  }

  return null;
}

function isMapCoordinate(coordinate: MapCoordinate | null): coordinate is MapCoordinate {
  return coordinate !== null;
}

function hasMappedAccessCoordinate(
  entry: { point: SummaryAccessPoint; coordinate: MapCoordinate | null }
): entry is { point: SummaryAccessPoint; coordinate: MapCoordinate } {
  return entry.coordinate !== null;
}
