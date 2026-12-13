// Aggregate outcomes carry no route, date, identity, location or link fields.
// A browser direction link is counted separately from a native map handoff.
const shared = [
  'decision_dated', 'decision_viewed', 'decision_recheck', 'decision_recheck_failed',
  'decision_return_28d', 'route_save_added', 'route_save_removed', 'route_save_restored',
  'route_save_failed', 'trip_prepared', 'trip_prepare_failed',
  'trip_share_cancelled', 'trip_share_handoff', 'trip_share_unavailable',
] as const;

export const mobileDecisionEvents = [
  ...shared, 'trip_share_failed', 'decision_wait', 'decision_abandoned', 'trip_guest_draft_saved',
  'directions_opened', 'directions_failed', 'shared_itinerary_rendered',
  'shared_itinerary_failed', 'shared_itinerary_unavailable',
] as const;

export const webDecisionEvents = [...shared, 'trip_share_copied'] as const;
