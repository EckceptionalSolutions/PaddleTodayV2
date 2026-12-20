import { callLabelForDecision, callStateForDecision } from '@paddletoday/api-contract';
import { isCurrentCallUnavailable } from '../lib/current-call-availability.js';

// Use the same launch decision as route cards. A high quality score can still carry a Skip.
export function mapDecision(route) {
  const unavailable = isCurrentCallUnavailable(route)
    || (route?.river ?? route)?.scoreEligibility === 'planning';
  const readiness = unavailable ? 'withheld' : route?.readiness?.status;
  const rating = route?.rating;
  const call = callStateForDecision(rating, readiness);
  return {
    label: callLabelForDecision(rating, readiness),
    rating: call === 'unavailable' ? null : call === 'skip' ? 'No-go' : call === 'watch' ? 'Fair' : rating,
  };
}

export function mapZoneRating(group) {
  const rating = mapDecision(group.representative).rating;
  // A shared score does not imply that every route in the zone has the same launch decision.
  return group.routes.every(route => mapDecision(route).rating === rating) ? rating : null;
}
