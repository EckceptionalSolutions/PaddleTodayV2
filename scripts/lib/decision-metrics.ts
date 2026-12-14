import { mobileDecisionEvents, webDecisionEvents } from '../../packages/api-contract/src/decision-events';

// Compare calendar days in the reporting zone. A week can span a clock change.
export function reportingDay(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant);
  const part = (type: string) => parts.find(value => value.type === type)!.value;
  return [part('year'), part('month'), part('day')].join('-');
}

// Before schema 3, reports had no section metadata. Partial sections still
// certify the individual rows that were returned, including explicit zeroes.
export function eventCoverage(schemaVersion: unknown, coverage: unknown) {
  if (coverage === undefined && (schemaVersion === undefined || schemaVersion === 1 || schemaVersion === 2)) {
    return { state: 'ready', usable: true };
  }
  const state = coverage && typeof coverage === 'object' && 'events' in coverage ? coverage.events : undefined;
  if (state === 'ready' || state === 'partial') return { state, usable: true };
  if (state === 'missing' || state === 'error') return { state, usable: false };
  return { state: 'invalid', usable: false };
}

export const mobileEvents = [
  "app_opened",
  "river_hub_viewed",
  "corridor_trip_selected",
  "route_opened",
  "saved_river_toggled",
  "native_alert_create_succeeded",
  ...mobileDecisionEvents,
  "route_report_submitted",
  "route_photo_contribution_submitted",
];
export const webEvents = [
  ...webDecisionEvents,
  "Route card referral",
  "Route view",
  "Guide-to-route click",
  "Submit route request",
  "Toggle favorite",
  "Submit route alert",
  "Share route",
  "Open app download",
  "Submit condition report",
  "Submit route photos",
  "river_hub_viewed",
  "corridor_trip_selected",
  "Open route directions",
  "river_hub_no_results",
];

// Aggregate only. Do not include route, identity, date, location or link fields.
export const decisionLabels = {
  decision_viewed: 'Current route decision displayed',
  decision_dated: 'Dated decision recorded',
  route_save_added: 'Route saved',
  route_save_removed: 'Route removed',
  route_save_restored: 'Removal undone',
  route_save_failed: 'Save change failed',
  trip_share_handoff: 'Trip handed to system sharing',
  trip_share_copied: 'Trip copied to clipboard',
  trip_share_cancelled: 'Trip sharing cancelled',
  trip_share_unavailable: 'Trip sharing unavailable',
  trip_share_failed: 'Trip link preparation failed',
  trip_prepared: 'Trip plan saved',
  trip_guest_draft_saved: 'Guest draft retained for sign-in',
  trip_prepare_failed: 'Trip save failed',
  directions_opened: 'Map handoff succeeded',
  directions_failed: 'Map handoff failed',
  shared_itinerary_rendered: 'Shared itinerary displayed',
  shared_itinerary_failed: 'Shared itinerary load failed',
  shared_itinerary_unavailable: 'Shared itinerary unavailable',
  decision_wait: 'Saved to recheck later',
  decision_recheck: 'Rechecked a decision',
  decision_recheck_failed: 'Manual recheck without a current call',
  decision_abandoned: 'Discarded unsaved trip edits after a save error',
  decision_return_28d: 'Qualified return within 28 days',
} as const satisfies Record<typeof mobileDecisionEvents[number] | typeof webDecisionEvents[number], string>;

export const decisionNames = Object.keys(decisionLabels) as Array<keyof typeof decisionLabels>;

export function observedCount(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function providerCount(input: unknown) {
  if (!input || typeof input !== 'object') return null;
  const row = input as Record<string, unknown>;
  const count = row.y ?? row.count ?? row.total;
  if (typeof count === 'string') return /^\d+$/.test(count) ? observedCount(Number(count)) : null;
  return observedCount(count);
}

export function cohortRetention(rows: Array<{ dimensions: Record<string, string>; metrics: Record<string, number> }>) {
  const observed = rows.filter(row => row.dimensions.cohortNthWeek === '0001');
  const metrics = observed.length === 1 ? observed[0].metrics : undefined;
  const acquiredUsers = observedCount(metrics?.cohortTotalUsers);
  const retainedUsers = observedCount(metrics?.cohortActiveUsers);
  const usable = acquiredUsers !== null && acquiredUsers > 0 && retainedUsers !== null && retainedUsers <= acquiredUsers;
  return {
    definition: 'Week-one activity for the previous complete acquisition week.',
    acquiredUsers, retainedUsers,
    weekOneRate: usable ? retainedUsers / acquiredUsers : null,
  };
}

export function decisionTable(
  mobile: Record<string, { events?: number | null }> | undefined,
  web: Array<{ name: string; events: number | null }> | undefined,
) {
  const browser = new Map<string, number | null>();
  for (const { name, events } of web ?? []) browser.set(name, browser.has(name) ? null : events);
  const cell = (supported: readonly string[], name: string, value: unknown) =>
    supported.includes(name) ? observedCount(value) ?? '—' : 'n/a';
  return [
    '## Decision outcomes', '',
    'Counts are independent actions. A map handoff does not confirm arrival. A dash means no usable observation. The n/a label marks actions this platform does not report. Zero requires an explicit count.',
    '',
    'A return counts once per browser or app on a later UTC day, within 28 days of its previous current decision display. These counts cannot establish unique paddlers or a retention rate.',
    'Waiting requires an explicit save for later. Only a confirmed discard after a draft save error counts as abandonment. Closing a retained draft does not count.',
    '',
    'A web directions click records a request to open a map. Only the app reports whether the system accepted the handoff.', '',
    '| Outcome | Mobile | Web |', '|---|---:|---:|',
    '| Web directions link clicked | n/a | ' + (observedCount(browser.get('Open route directions')) ?? '—') + ' |',
    ...decisionNames.map(name => {
      const appCount = cell(mobileDecisionEvents, name, mobile?.[name]?.events);
      const webCount = cell(webDecisionEvents, name, browser.get(name));
      return '| ' + decisionLabels[name] + ' | ' + appCount + ' | ' + webCount + ' |';
    }), '',
  ];
}
