export const routeGeometryReviewHolds = new Map([
  ['grass-river-pyrites-canton', 'This itinerary is withdrawn. The DEC launch is downstream of impassable falls in Canton. Do not use the old route line or take-out directions.'],
  ['cahaba-river-old-overton-highway-280', 'The route line and GPX download are unavailable while we correct the map. The old line went past the Highway 280 take-out toward the dam. The take-out marker shows the manager’s access location; identify the landing upstream of the dam before launch.'],
]);

export function isRouteGeometryHeld(routeId) {
  return routeGeometryReviewHolds.has(routeId);
}

// Older deployments and offline caches can still contain the withdrawn line for these routes.
const replacedRouteLines = new Set(['allagash-river-churchill-dam-umsaskis', 'saco-river-route-160-brownfield']);

export function acceptsRouteGeometry(routeId, feature) {
  return !isRouteGeometryHeld(routeId) && (!replacedRouteLines.has(routeId) || Boolean(feature?.properties?.fullRouteReviewedOn));
}
