import { expect, it } from 'vitest';
import { reconcileDecisions, renderReconciliation } from './decision-reconciliation';

const dates = { startDate: '2026-11-29', endDate: '2026-12-05' };
const timezone = 'America/Chicago';
const weekly = {
  generatedAt: '2026-12-09T16:00:00Z', period: { current: dates, timezone },
  sources: {
    firebase: { status: 'ready', value: { coverage: { events: 'partial' }, productEvents: {
      decision_viewed: { events: 2, users: 1 }, directions_failed: { events: 0 }, 'private-marker': { events: 99 },
    } } },
    umami: { status: 'manual', reason: 'private-marker' },
  },
};
const display = { platform: 'mobile', event: 'decision_viewed', count: 2 };
const control = { mode: 'controlled', ...dates, timezone, rows: [display] };

it('compares controlled counts including observed zero and never returns provider identifiers', () => {
  const result = reconcileDecisions(weekly, { ...control, rows: [display, { ...display, event: 'directions_failed', count: 0 }] });
  expect(result).toMatchObject({ matched: 2, allMatched: true });
  expect(renderReconciliation(result)).toContain('Map handoff failed | 0 | 0 | matched');
  expect(JSON.stringify(result) + renderReconciliation(result)).not.toMatch(/private-marker|users/);
});

it('separates unknown, changed and unexpected outcomes instead of reconciling totals', () => {
  const review = reconcileDecisions(weekly, { ...control, rows: [
    { ...display, event: 'route_save_added', count: 0 }, { ...display, event: 'directions_failed', count: 2 },
  ] });
  expect(review.allMatched).toBe(false);
  expect(review.comparisons.map(row => row.result)).toEqual(['unknown', 'different', 'unexpected']);
});

it('retains manual observations separately and never verifies them against themselves', () => {
  const row = { ...display, platform: 'web', event: 'Open route directions', count: 4 };
  const review = reconcileDecisions(weekly, { ...control, mode: 'dashboard', rows: [row] });
  expect(review).toMatchObject({ allMatched: false, matched: 0, comparisons: [{ expected: 4, reported: null, result: 'manual' }] });
  expect(reconcileDecisions(weekly, { ...control, rows: [row] }).comparisons[0].result).toBe('unknown');
});

it('rejects mixed periods and extra, private or ambiguous fields', () => {
  expect(() => reconcileDecisions({ ...weekly, period: { current: dates } }, control)).toThrow();
  for (const invalid of [
    { startDate: '2026-11-28' }, { timezone: 'UTC' }, { email: 'private-marker' }, { rows: [] },
    { rows: [display, display] }, { rows: [{ ...display, route: 'private-marker' }] },
    { rows: [{ ...display, event: 'trip_share_copied' }] }, { rows: [{ ...display, platform: 'web', event: 'directions_opened' }] },
    ...[-1, 1.5, null, '0', Number.MAX_SAFE_INTEGER + 1].map(count => ({ rows: [{ ...display, count }] })),
  ]) expect(() => reconcileDecisions(weekly, { ...control, ...invalid })).toThrow();
});

it.each([
  ['America/Chicago', '2026-11-29', '2026-12-05', '2026-12-06T06:00:00Z'],
  ['America/Chicago', '2026-03-08', '2026-03-14', '2026-03-15T05:00:00Z'],
  ['America/Chicago', '2026-11-01', '2026-11-07', '2026-11-08T06:00:00Z'],
  ['Etc/GMT+5', '2026-11-01', '2026-11-07', '2026-11-08T05:00:00Z'],
  ['Asia/Kathmandu', '2026-11-29', '2026-12-05', '2026-12-05T18:15:00Z'],
])('requires the last local day to finish in %s for the week of %s', (zone, startDate, endDate, close) => {
  const period = { current: { startDate, endDate }, timezone: zone };
  const input = { ...control, mode: 'dashboard', ...period.current, timezone: zone };
  const early = new Date(Date.parse(close) - 1).toISOString();
  expect(() => reconcileDecisions({ ...weekly, period, generatedAt: early }, input)).toThrow();
  expect(reconcileDecisions({ ...weekly, period, generatedAt: close }, input).allMatched).toBe(true);
});

it('requires an unambiguous observation timestamp even when both counts agree', () => {
  expect(() => reconcileDecisions({ ...weekly, generatedAt: '2026-12-06T08:00:00' }, control)).toThrow();
  expect(reconcileDecisions({ ...weekly, generatedAt: '2026-12-06T00:00:00-06:00' }, control).allMatched).toBe(true);
});
