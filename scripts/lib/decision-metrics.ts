// Aggregate only. Do not include route, identity, date, location or link fields.
export const decisionLabels = {
  decision_dated: 'Dated decision recorded',
  route_save_added: 'Route saved',
  route_save_removed: 'Route removed',
  route_save_restored: 'Removal undone',
  route_save_failed: 'Save change failed',
  trip_prepared: 'Trip plan saved',
  trip_guest_draft_saved: 'Guest draft retained for sign-in',
  trip_prepare_failed: 'Trip save failed',
  directions_opened: 'Map handoff succeeded',
  directions_failed: 'Map handoff failed',
  shared_itinerary_rendered: 'Shared itinerary displayed',
  shared_itinerary_failed: 'Shared itinerary load failed',
  shared_itinerary_unavailable: 'Shared itinerary unavailable',
  decision_wait: 'Chose to wait',
  decision_recheck: 'Rechecked a decision',
  decision_abandoned: 'Explicitly left without a decision',
  decision_return_28d: 'Qualified return within 28 days',
} as const;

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
  const browser = new Map(web?.map(row => [row.name, row.events]));
  return [
    '## Decision outcomes', '',
    'Counts are independent actions. A map handoff does not confirm arrival. A dash means no usable observation. Zero requires an explicit count.',
    '',
    '| Outcome | Mobile | Web |', '|---|---:|---:|',
    ...decisionNames.map(name => {
      const appCount = observedCount(mobile?.[name]?.events);
      const webCount = observedCount(browser.get(name));
      return '| ' + decisionLabels[name] + ' | ' + (appCount ?? '—') + ' | ' + (webCount ?? '—') + ' |';
    }), '',
  ];
}
