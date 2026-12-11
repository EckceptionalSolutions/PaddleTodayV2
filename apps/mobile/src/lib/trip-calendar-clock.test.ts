import { expect, it } from 'vitest';
import { nextTripMidnight } from './trip-calendar-clock';

it.each([
  ['2026-03-08T06:01:00Z', ['America/Chicago'], '2026-03-09T05:00:00Z'],
  ['2026-11-01T05:01:00Z', ['America/Chicago'], '2026-11-02T06:00:00Z'],
  ['2026-12-12T16:00:00Z', ['America/Chicago', 'Asia/Kathmandu'], '2026-12-12T18:15:00Z'],
  ['2026-12-12T23:59:59.999Z', ['invalid-zone'], '2026-12-13T00:00:00Z'],
] as const)('schedules the earliest local date change from %s', (start, zones, expected) => {
  expect(nextTripMidnight(zones, new Date(start))).toBe(Date.parse(expected));
});
it('leaves the clock idle without dated plans', () => expect(nextTripMidnight([], new Date())).toBeUndefined());
