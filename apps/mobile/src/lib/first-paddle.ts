import { boundedPaddleTimeHours, isRouteLanding, type RiverAccessPoint, type RiverSummaryApiItem } from '@paddletoday/api-contract';
import { routeDecisionCall } from './map-decision';
import type { ExploreFilters } from '../components/explore-filter-sheet';

export const firstPaddleFilters = {
  firstPaddle: true, difficulty: 'easy', routeType: 'non-whitewater', paddleTime: 'up-to-3',
  status: 'clean', rating: 'any',
} as const satisfies Partial<ExploreFilters>;

export function keepsFirstPaddle(filters: ExploreFilters) {
  return (Object.keys(firstPaddleFilters) as Array<keyof typeof firstPaddleFilters>)
    .every(key => filters[key] === firstPaddleFilters[key]);
}

function namedLanding(point?: RiverAccessPoint) {
  return point && isRouteLanding(point) && !point.noVehicleAccess && point.name.trim()
    && !/\b(conditional|private|permission|closed|restricted)\b/i.test(point.name + ' ' + (point.note ?? ''))
    && Number.isFinite(point.latitude) && Number.isFinite(point.longitude);
}

// A conservative discovery filter only. Never change the underlying call or
// apply the full route's rating to a shorter, separately selected segment.
export function firstPaddleShape(row: RiverSummaryApiItem) {
  const { river } = row;
  const safety = river.safetyProfile;
  const duration = boundedPaddleTimeHours(river.estimatedPaddleTime);
  return river.difficulty === 'easy' && river.routeType === 'recreational'
    && river.scoreEligibility !== 'planning' && !!duration && duration.max > 0 && duration.max <= 3
    && !row.readiness.reviewRequired && safety?.reviewStatus === 'reviewed' && safety.riskLevel !== 'advanced'
    && !safety.hazards.some(hazard => ['access_uncertain', 'dam', 'low_head_dam', 'mandatory_takeout', 'whitewater',
      'waterfall', 'portage', 'dam_release'].includes(hazard))
    && !!namedLanding(river.putIn) && !!namedLanding(river.takeOut)
    && (river.putIn?.latitude !== river.takeOut?.latitude || river.putIn?.longitude !== river.takeOut?.longitude);
}

export function firstPaddleReview(row: RiverSummaryApiItem) {
  const call = routeDecisionCall(row);
  return (call === 'watch' || call === 'skip') && firstPaddleShape(row);
}

export function firstPaddleMatch(row: RiverSummaryApiItem) {
  return firstPaddleShape(row) && !row.winter && row.readiness.status === 'ready'
    && row.liveData.overall === 'live' && ['High', 'Medium'].includes(row.confidence.label)
    && routeDecisionCall(row) === 'paddle';
}
