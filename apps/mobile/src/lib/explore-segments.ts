import {
  formatRouteSegmentLabel, matchRouteSegment, routeSegmentSummary,
  type RoutePlanningRiver, type RouteSegment, type RouteSegmentSummary, type SegmentFilterSelection,
} from '@paddletoday/api-contract';

// Query metadata is immutable. Refreshed access points get a new object and cache entry.
const summaries = new WeakMap<RoutePlanningRiver, RouteSegmentSummary | null>();

function summaryFor(river: RoutePlanningRiver) {
  let summary = summaries.get(river);
  if (summary === undefined) {
    summary = routeSegmentSummary(river);
    summaries.set(river, summary);
  }
  return summary;
}

export function exploreSegmentMatch(river: RoutePlanningRiver, filters: SegmentFilterSelection) {
  return matchRouteSegment(river, filters, route => summaryFor(route)?.segments ?? []);
}

export function exploreSegmentLabel(river: RoutePlanningRiver, selected: RouteSegment | null) {
  return formatRouteSegmentLabel(selected ? null : summaryFor(river), selected);
}
