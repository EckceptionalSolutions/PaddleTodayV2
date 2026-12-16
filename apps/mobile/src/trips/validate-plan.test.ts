import { expect, it } from 'vitest';
import { newTripPlan } from '@paddletoday/api-contract';
import { validatePlan } from './validate-plan';

it('keeps a route-only plan valid and validates optional dates before save', () => {
  const plan = newTripPlan({ name: 'Test reach' });
  expect(() => validatePlan(plan)).not.toThrow();
  expect(() => validatePlan({ ...plan, launch: '09:00', date: '' })).toThrow('planned date');
  expect(() => validatePlan({ ...plan, date: '2026-10-02', expectedDate: '2026-10-01', expected: '16:00' })).toThrow('return time');
  expect(() => validatePlan({ ...plan, preparation: { ...plan.preparation!, note: 'a'.repeat(2001) } })).toThrow('2,000');
});
