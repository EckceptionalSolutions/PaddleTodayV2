import { isCurrentCallUnavailable, type CurrentCallEvidence, callLabelForDecision, callStateForDecision, type DecisionReadinessStatus, type ScoreRating } from '@paddletoday/api-contract';

type DecisionRoute = CurrentCallEvidence & {
  score: number; rating: ScoreRating; readiness?: { status: DecisionReadinessStatus };
  river?: { scoreEligibility?: string };
};

// Ranking only needs the public call. Avoid formatting labels for every candidate.
export function routeDecisionCall(route: DecisionRoute, now = Date.now()) {
  if (route.river?.scoreEligibility === 'planning' || isCurrentCallUnavailable(route, now)) return 'unavailable';
  return callStateForDecision(route.rating, route.readiness?.status ?? 'withheld');
}

export function routeDecisionPresentation(route: DecisionRoute, now = Date.now()) {
  const planning = route.river?.scoreEligibility === 'planning';
  const call = routeDecisionCall(route, now);
  const readiness = call === 'unavailable' ? 'withheld' : route.readiness?.status ?? 'withheld';
  const label = planning ? 'Planning only' : callLabelForDecision(route.rating, readiness);
  return {
    call, label, readiness,
    scoreLabel: call === 'unavailable' ? label : `Score ${route.score}`,
    score: call === 'unavailable' ? null : route.score,
    rating: call === 'unavailable' ? 'unavailable' : call === 'watch' ? 'Fair' : call === 'skip' ? 'No-go' : route.rating,
    markerLabel: call === 'unavailable' ? '—' : undefined,
    description: call === 'unavailable' ? label : `${label}, score ${route.score}`,
  };
}

// Maps and route previews share the same public-call gate.
export const mapDecision = routeDecisionPresentation;
export function routeGroupMarkerDetails(reach: string, routeCount: number, description: string) {
  return `${routeCount} ${routeCount === 1 ? 'route' : 'routes'}, ${routeCount > 1 ? 'including ' : ''}${reach}, ${description}`;
}
