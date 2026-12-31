import { expect, it } from 'vitest';
import { newTripPlan } from '@paddletoday/api-contract';
import { planIssue } from './validate-plan';

it('keeps a route-only plan valid and validates optional dates before save', () => {
  const plan = newTripPlan({ name: 'Test reach' });
  expect(planIssue(plan)).toBeUndefined();
  expect(planIssue({ ...plan, launch: '09:00', date: '' })?.message).toContain('planned date');
  expect(planIssue({ ...plan, date: '2026-10-02', expectedDate: '2026-10-01', expected: '16:00' })?.message).toContain('return time');
  expect(planIssue({ ...plan, preparation: { ...plan.preparation!, note: 'a'.repeat(2001) } })?.message).toContain('2,000');
});

it('identifies the schedule or group fields that prevent saving', () => {
  const plan = { ...newTripPlan({ name: 'Test reach' }), date: '2027-03-14', timeZone: 'America/Chicago' };
  expect(planIssue({ ...plan, launch: '02:30' })?.message).toContain('clock change');
  expect(planIssue({ ...plan, timeZone: 'Bad/Zone' })?.section).toBe('schedule');
  expect(planIssue({ ...plan, expected: '02:30' })?.section).toBe('schedule');
  expect(planIssue({ ...plan, expectedDate: '2027-03-15', expected: '02:30' })).toBeUndefined();
  expect(planIssue({ ...plan, title: ' ' })?.section).toBe('crew');
  expect(planIssue({ ...plan, preparation: { ...plan.preparation!, groupSize: 101 } })?.section).toBe('crew');
  expect(planIssue({ ...plan, itinerary: [{ id: 'example-id-for-stop', location: 'Meet here', time: '26:00', note: '' }] })?.section).toBe('itinerary');
});
