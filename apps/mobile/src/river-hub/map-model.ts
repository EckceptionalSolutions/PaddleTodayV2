import { routeOutlineNotice } from '../lib/route-outline';
import { accessCoordinate } from '@paddletoday/geo';
import { isRouteLanding, type RiverDetailApiResult } from '@paddletoday/api-contract';
import type { RoutePlotPoint } from '../components/route-plot-map';
import { mapDecision, routeGroupMarkerDetails } from '../lib/map-decision';
import { conditionScoreKey, coverageAnchorForRoute, groupRoutesByConditionScore } from '../lib/river-coverage';

export type MapCoordinate = { latitude: number; longitude: number };
type HubAccessPoint = NonNullable<RiverDetailApiResult['river']['accessPoints']>[number];

export function routeMapPoints(routes: RiverDetailApiResult[], zoomLevel = 5): RoutePlotPoint[] {
  routes = routes.filter((route) => route.river.scoreEligibility !== 'planning');
  if (zoomLevel >= 8.5) {
    return routes.map((route) => {
      const decision = mapDecision(route);
      const span = routeSpanCoordinates(route);
      const markerCoordinate = coverageAnchorForRoute(route, span) ?? mapMarkerCoordinate(route, span);
      return {
        id: route.river.slug,
        label: route.river.reach,
        latitude: markerCoordinate.latitude,
        longitude: markerCoordinate.longitude,
        score: decision.score,
        rating: decision.rating,
        markerLabel: decision.markerLabel,
        markerAccessibilityLabel: `${route.river.reach}, ${decision.description}`,
        routeCount: 1,
        spanSegments: span ? [span] : [],
        meta: [route.river.reach, decision.description].filter(Boolean).join(' - '),
      };
    });
  }

  return groupRoutesByConditionScore(routes).map((group) => {
    const route = group.representative;
    const decision = mapDecision(route);
    const spanSegments = group.routes
      .map(routeSpanCoordinates)
      .filter((span): span is MapCoordinate[] => Boolean(span && span.length >= 2));
    const markerCoordinate = coverageAnchorForRoute(route, routeSpanCoordinates(route)) ?? mapMarkerCoordinate(route, routeSpanCoordinates(route));
    return {
      id: route.river.slug,
      label: group.regions.join(', ') || route.river.reach,
      latitude: markerCoordinate.latitude,
      longitude: markerCoordinate.longitude,
      score: decision.score,
      rating: decision.rating,
      markerLabel: decision.markerLabel,
      markerAccessibilityLabel: routeGroupMarkerDetails(route.river.reach, group.routes.length, decision.description),
      routeCount: group.routes.length,
      spanSegments,
      meta: [
        `${group.routes.length} ${group.routes.length === 1 ? 'route' : 'routes'}`,
        accessPointCountLabel(route),
        decision.description,
      ]
        .filter(Boolean)
        .join(' - '),
    };
  });
}

export function mapPointIdForRoute(
  route: RiverDetailApiResult | null,
  routes: RiverDetailApiResult[]
) {
  if (!route) return null;
  const direct = routes.find((candidate) => candidate.river.slug === route.river.slug);
  if (direct) return direct.river.slug;
  const group = groupRoutesByConditionScore(routes).find((candidate) => (
    candidate.key === conditionScoreKey(route)
  ));
  return group?.representative.river.slug ?? route.river.slug;
}

function mapMarkerCoordinate(route: RiverDetailApiResult, spanCoordinates: MapCoordinate[] | null): MapCoordinate {
  if (spanCoordinates && spanCoordinates.length >= 2) {
    const start = spanCoordinates[0];
    const end = spanCoordinates[spanCoordinates.length - 1];
    return {
      latitude: (start.latitude + end.latitude) / 2,
      longitude: (start.longitude + end.longitude) / 2,
    };
  }

  return {
    latitude: route.river.latitude,
    longitude: route.river.longitude,
  };
}

export function routeSpanCoordinates(route: RiverDetailApiResult): MapCoordinate[] | null {
  if (routeOutlineNotice(route.river.slug)) return null;
  const accessPoints = route.river.accessPoints
    ?.map((point) => ({ point, coordinate: accessCoordinate(point) }))
    .filter(hasMappedAccessCoordinate)
    .sort((left, right) => left.point.mileFromStart - right.point.mileFromStart);

  if (accessPoints && accessPoints.length >= 2) {
    return accessPoints.map((entry) => entry.coordinate);
  }

  const endpoints = [accessCoordinate(route.river.putIn), accessCoordinate(route.river.takeOut)].filter(isMapCoordinate);
  if (endpoints.length >= 2) {
    return endpoints;
  }

  return null;
}

function accessPointCountLabel(route: RiverDetailApiResult) {
  const accessPointCount = route.river.accessPoints?.filter((point) => isRouteLanding(point) && accessCoordinate(point)).length ?? 0;
  if (accessPointCount > 2) {
    return `${accessPointCount} access points`;
  }

  return null;
}

function isMapCoordinate(coordinate: MapCoordinate | null): coordinate is MapCoordinate {
  return coordinate !== null;
}

function hasMappedAccessCoordinate(
  entry: { point: HubAccessPoint; coordinate: MapCoordinate | null }
): entry is { point: HubAccessPoint; coordinate: MapCoordinate } {
  return entry.coordinate !== null;
}
