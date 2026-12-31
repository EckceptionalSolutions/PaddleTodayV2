import { expect, it } from 'vitest';
import type { Trip } from '@paddletoday/api-contract';
import { isActivePlan, tripAction, tripClock, tripPhase } from './trip-presentation';

it('chooses the next action on the local launch date and through overnight returns', () => {
  const trip = { timeZone: 'America/Chicago', date: '2027-06-01', status: 'planned' } as Trip;
  const action = (at: string, changes: Partial<Trip> = {}) =>
    tripAction(tripPhase({ ...trip, ...changes }, new Date(at)), false);
  expect(action('2027-06-01T01:00Z')).toBe('edit');
  expect(action('2027-06-02T01:00Z')).toBe('record');
  expect(action('2027-06-02T09:00Z')).toBe('log');
  expect(action('2027-06-02T09:00Z', { expectedDate: '2027-06-02' })).toBe('record');
  expect(action('2027-06-02T09:00Z', { date: '' })).toBe('edit');
  expect(action('2027-06-01T09:00Z', { status: 'cancelled' })).toBe('repeat');
  expect(action('2027-06-01T09:00Z', { status: 'completed' })).toBe('log');
  expect(tripAction('completed', true)).toBe('view');
});

it('keeps launch times in their trip zone and avoids inventing missing times', () => {
  expect(tripClock('2027-01-02', '09:15', 'America/Chicago')).toBe('9:15 AM CST');
  expect(tripClock('2027-07-02', '13:45', 'America/Chicago')).toBe('1:45 PM CDT');
  expect(tripClock('2027-07-02', '', 'America/Chicago')).toBe('');
});

it('only shows launch preparation for trips that can still launch or return', () => {
  expect(isActivePlan('past')).toBe(false);
  expect(isActivePlan('completed')).toBe(false);
  expect(isActivePlan('cancelled')).toBe(false);
  expect(isActivePlan('undated')).toBe(true);
  expect(isActivePlan('upcoming')).toBe(true);
  expect(isActivePlan('today')).toBe(true);
  expect(isActivePlan('overnight')).toBe(true);
});
