import { expect, it } from 'vitest';
import type { PaddleLog, Trip } from '@paddletoday/api-contract';
import { historyRows, tripLibraryKey, upcomingTripRows } from './trip-library-rows';

it('keeps logs before unmatched past trips, including when their ids coincide', () => {
  const rows = historyRows([{ id: 'both' }, { id: 'second' }] as PaddleLog[], [{ id: 'both' }] as Trip[]);
  expect(rows.map(tripLibraryKey)).toEqual(['log:both', 'log:second', 'past:both']);
});
it('groups plans by the launch timezone and excludes the featured card', () => {
  const trip = (id: string, date: string, timeZone = 'UTC') => ({ id, date, timeZone }) as Trip;
  const items = [trip('old', '2026-12-10'), trip('today', '2026-12-10', 'America/Chicago'), trip('featured', '2026-12-11'), trip('undated', '')];
  expect(upcomingTripRows(items, 'featured', new Date('2026-12-11T04:00:00Z')).map(tripLibraryKey)).toEqual([
    'heading:Scheduled plans', 'upcoming:today', 'heading:Choose a date later', 'upcoming:undated',
    'heading:Earlier plans · review when ready', 'upcoming:old',
  ]);
});
