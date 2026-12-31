import { expect, it } from 'vitest';
import type { PaddleLog, Trip } from '@paddletoday/api-contract';
import { historyRows, tripLibraryKey, tripRowTitle, upcomingTripRows } from './trip-library-rows';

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
