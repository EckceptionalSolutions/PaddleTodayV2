const queryFamilies = new Set([
  'river-explore-catalog', 'river-summary', 'weekend-summary', 'river-detail',
  'river-geometry', 'river-group', 'river-history', 'river-community', 'river-catalog',
  'account', 'trips', 'upload',
]);

export function queryFamily(key?: readonly unknown[]) {
  const head = key?.[0];
  return typeof head === 'string' && queryFamilies.has(head) ? head : 'other';
}

const handlers = new Set([
  'api_diagnostic_failed',
  'area_notification_location_persistence_failed',
  'area_notification_location_update_failed',
  'area_notification_subscription_failed',
  'feedback_experience_failed',
  'mutation_error',
  'native_alert_create_failed',
  'notification_registration_failed',
  'query_error',
  'render_error',
  'render_error_cache_reset',
  'route_cache_storage_error',
  'route_photo_contribution_failed',
  'route_report_failed',
  'store_review_page_failed',
]);

export const outcomeEvents = new Set([
  'decision_dated', 'decision_viewed', 'decision_recheck', 'decision_recheck_failed',
  'trip_share_cancelled', 'trip_share_handoff', 'trip_share_unavailable', 'trip_share_failed',
  'decision_wait', 'decision_abandoned', 'decision_return_28d',
  'route_save_added', 'route_save_removed', 'route_save_restored', 'route_save_failed',
  'trip_prepared', 'trip_guest_draft_saved', 'trip_prepare_failed',
  'directions_opened', 'directions_failed', 'shared_itinerary_rendered',
  'shared_itinerary_failed', 'shared_itinerary_unavailable',
]);

export const appEvents = new Set([
  ...outcomeEvents,
  'api_diagnostic_failed',
  'api_diagnostic_started',
  'api_diagnostic_succeeded',
  'app_feedback_dismissed',
  'app_feedback_form_started',
  'app_feedback_opened',
  'app_feedback_prompt_shown',
  'app_feedback_submitted',
  'app_opened',
  'app_tour_open_app_tapped',
  'app_tour_shown',
  'area_notification_opened',
  'first_route_opened_after_welcome',
  'area_notification_location_updated',
  'area_notification_permission_result',
  'area_notification_prompt_accepted',
  'area_notification_prompt_shown',
  'area_notification_subscription_created',
  'area_notification_subscription_updated',
  'corridor_trip_selected',
  'explore_filter_applied',
  'gauge_source_opened',
  'native_alert_create_started',
  'native_alert_create_succeeded',
  'prepare_trip_action',
  'prepare_trip_opened',
  'river_hub_filter_applied',
  'river_hub_viewed',
  'route_alert_sheet_opened',
  'route_opened',
  'route_photo_contribution_started',
  'route_photo_contribution_submitted',
  'route_planner_opened_from_filter',
  'route_planner_viewed',
  'route_report_started',
  'route_report_submitted',
  'route_segment_selected',
  'route_share_started',
  'saved_river_toggled',
  'store_review_chooser_shown',
  'store_review_page_opened',
  'store_review_requested',
  'support_link_opened',
  'today_board_load',
  'welcome_slide_viewed',
]);

export function diagnosticFailure(error: unknown, name?: string, family?: unknown) {
  const status = error instanceof Error && 'status' in error ? error.status : undefined;
  const type = typeof status === 'number' && Number.isInteger(status) && status >= 400 && status <= 599
    ? 'http_error' : error instanceof TypeError ? 'type_error'
      : error instanceof Error && error.name === 'AbortError' ? 'aborted' : 'app_error';
  const safe = new Error(type);
  // The original error, cause, native stack, source URLs and free text never cross this boundary.
  safe.stack = 'Error: ' + type + '\n    at handled (app:1:1)';
  return {
    error: safe,
    context: {
      name: name && handlers.has(name) ? name : 'handled_error',
      extra: { family: queryFamily([family]), error_type: type, status: type === 'http_error' ? Number(status) : 0 },
    },
  };
}
