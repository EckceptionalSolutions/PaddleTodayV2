import { expect, it } from 'vitest';
import type { PaddleLog, Trip } from '@paddletoday/api-contract';
import { historyRows, journalTotals, nextPaddleSchedule, tripLibraryKey, tripRowTitle, tripUpdateLabel, upcomingTripRows } from './trip-library-rows';

it('includes untracked outings but only sums recorded distance and elapsed time', () => {
  const logs = [{}, { track: { distanceMeters: 40, elapsedSeconds: 25 } }, { track: { distanceMeters: 60, elapsedSeconds: 37 } }] as PaddleLog[];
  const going = { uid: 'me', rsvp: 'going' };
  const past = [{ status: 'completed', members: [going] }, { status: 'cancelled', members: [going] },
    { status: 'completed', members: [{ uid: 'me', rsvp: 'not-going' }] }] as Trip[];
  expect(journalTotals(logs, past, 'me')).toEqual({ paddles: 4, meters: 100, seconds: 62, tracked: 2 });
  expect(journalTotals([{} as PaddleLog], [], 'me').tracked).toBe(0);
});

it('uses the launch zone across midnight and a daylight-saving transition', () => {
  const trip = { date: '2027-03-14', launch: '10:00', timeZone: 'America/Chicago' } as Trip;
  expect(nextPaddleSchedule(trip, new Date('2027-03-14T03:00Z'))).toEqual({
    countdown: 'Tomorrow', when: 'Sunday, Mar 14 at 10:00 AM CDT',
  });
  expect(nextPaddleSchedule(trip, new Date('2027-03-14T07:00Z')).countdown).toBe('Today');
  expect(nextPaddleSchedule({ ...trip, launch: '' }, new Date('2027-03-12T18:00Z'))).toEqual({
    countdown: 'In 2 days', when: 'Sunday, Mar 14 · Launch time undecided',
  });
});

it('labels only the current unread revision and falls back when the activity is missing', () => {
  const trip = { revision: 2, activity: [{ revision: 2, action: 'rsvp' }] } as Trip;
  expect(tripUpdateLabel(trip, 1)).toBe('RSVP changed');
  expect(tripUpdateLabel(trip, 2)).toBeUndefined();
  expect(tripUpdateLabel({ ...trip, revision: 3 }, 1)).toBe('New update');
});

it('folds four or more earlier plans and restores them newest first', () => {
  const plans = [1, 2, 3, 4].map(n => ({ id: String(n), date: '2026-10-0' + n, timeZone: 'UTC' } as Trip));
  const now = new Date('2026-11-01');
  expect(upcomingTripRows(plans.slice(0, 3), undefined, now)).toHaveLength(4);
  expect(upcomingTripRows(plans, undefined, now)).toEqual([{ kind: 'heading', title: 'Earlier plans', toggleCount: 4 }]);
  expect(upcomingTripRows(plans, undefined, now, true).slice(1).map(tripLibraryKey)).toEqual(['upcoming:4', 'upcoming:3', 'upcoming:2', 'upcoming:1']);
});

it('separates a catalog reach without cutting a custom title or duplicating the river', () => {
  const route = { name: 'Rice Creek · Peltier Lake to Long Lake' } as Trip['route'];
  expect(tripRowTitle({ title: route.name, route })).toEqual({ title: 'Rice Creek', subtitle: 'Peltier Lake to Long Lake' });
  expect(tripRowTitle({ title: 'Family · Reunion', route })).toEqual({ title: 'Family · Reunion', subtitle: route.name });
  expect(tripRowTitle({ title: 'Rice Creek', route: { ...route, name: 'Rice Creek' } })).toEqual({ title: 'Rice Creek', subtitle: '' });
});

it('keeps logs before unmatched past trips, including when their ids coincide', () => {
  const rows = historyRows([{ id: 'both' }, { id: 'second' }] as PaddleLog[], [{ id: 'both' }] as Trip[]);
  expect(rows.map(tripLibraryKey)).toEqual(['log:both', 'log:second', 'past:both']);
});
it('groups plans by the launch timezone and excludes the featured card', () => {
  const trip = (id: string, date: string, timeZone = 'UTC') => ({ id, date, timeZone }) as Trip;
  const items = [trip('old', '2026-12-10'), trip('today', '2026-12-10', 'America/Chicago'), trip('featured', '2026-12-11'), trip('undated', '')];
  expect(upcomingTripRows(items, 'featured', new Date('2026-12-11T04:00:00Z')).map(tripLibraryKey)).toEqual([
    'heading:Scheduled plans', 'upcoming:today', 'heading:Choose a date later', 'upcoming:undated',
    'heading:Earlier plans', 'upcoming:old',
  ]);
});
