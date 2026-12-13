import { expect, it } from 'vitest';
import { cohortRetention, decisionTable, providerCount } from './decision-metrics';

it('reads explicit zeros without inventing counts for malformed provider data', () => {
  expect(providerCount({ y: 0, total: 12 })).toBe(0);
  expect(providerCount({ count: '0' })).toBe(0);
  for (const input of [{}, { total: '' }, { count: -1 }, { y: null }, { y: 'NaN' }]) {
    expect(providerCount(input)).toBeNull();
  }
});

const row = (retained: number, total: number) => ({
  dimensions: { cohortNthWeek: '0001' }, metrics: { cohortActiveUsers: retained, cohortTotalUsers: total },
});

it('keeps absent cohorts and invalid denominators separate from observed zero retention', () => {
  expect(cohortRetention([])).toMatchObject({ acquiredUsers: null, retainedUsers: null, weekOneRate: null });
  expect(cohortRetention([row(0, 2)])).toMatchObject({ retainedUsers: 0, acquiredUsers: 2, weekOneRate: 0 });
  expect(cohortRetention([row(1, 2)]).weekOneRate).toBe(0.5);
  expect(cohortRetention([row(0, 0)]).weekOneRate).toBeNull();
  expect(cohortRetention([row(3, 2)]).weekOneRate).toBeNull();
  expect(cohortRetention([row(1, 2), row(0, 3)]).weekOneRate).toBeNull();
});

it('reconciles action totals independently across channels, including missing data', () => {
  const report = decisionTable({
    route_save_added: { events: 2 }, route_save_removed: { events: 1 },
    decision_viewed: { events: 7 }, decision_wait: { events: 1 }, decision_abandoned: { events: 1 },
    decision_recheck_failed: { events: 2 }, trip_share_cancelled: { events: 2 }, trip_share_unavailable: { events: 1 },
    trip_prepared: { events: 3 }, directions_opened: { events: 0 },
    directions_failed: { events: 1 }, private_token: { events: 901 },
  }, [{ name: 'shared_itinerary_rendered', events: 4 }, { name: 'directions_opened', events: null }]).join('\n');
  expect(report).toContain('Current route decision displayed | 7 | —');
  expect(report).toContain('Saved to recheck later | 1 | n/a');
  expect(report).toContain('Discarded unsaved trip edits after a save error | 1 | n/a');
  expect(report).toContain('Manual recheck without a current call | 2 | —');
  expect(report).toContain('Trip sharing cancelled | 2 | —');
  expect(report).toContain('Trip sharing unavailable | 1 | —');
  expect(report).toContain('Route saved | 2 | —');
  expect(report).toContain('Route removed | 1 | —');
  expect(report).toContain('Trip plan saved | 3 | —');
  expect(report).toContain('Map handoff succeeded | 0 | n/a');
  expect(report).toContain('Map handoff failed | 1 | n/a');
  expect(report).toContain('Shared itinerary displayed | — | n/a');
  expect(report).toContain('Qualified return within 28 days | — | —');
  expect(report).not.toMatch(/private_token|901/);
});
