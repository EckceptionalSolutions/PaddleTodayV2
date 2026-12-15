import { describe, expect, it } from 'vitest';
import { formatTravelDuration, selectWeekendRoutes, uniqueWeekendRoutes, type RankedWeekendRoute } from './index';

function route(slug: string, miles: number | null, rating: RankedWeekendRoute['weekend']['rating'] = 'Good') {
  return {
    river: { slug, difficulty: 'easy', distanceLabel: '5 mi', logistics: { campingClassification: 'on_route_campsite' } },
    weekend: { rating }, distanceMiles: miles, travelMinutes: null,
  } as RankedWeekendRoute;
}

describe('shared weekend picks', () => {
  it('keeps ranked order and excludes top picks from the lower commitment list', () => {
    const rows = Array.from({ length: 12 }, (_, i) => route(String(i), 100));
    const picks = selectWeekendRoutes([...rows.slice(0, 5), rows[2], ...rows.slice(5)], true, 100);
    expect(picks.topPicks).toEqual(rows.slice(0, 5));
    expect(picks.lowerCommitment).toEqual(rows.slice(5, 9));
    expect(picks.expandedPicks).toEqual([]);
    expect(uniqueWeekendRoutes(picks.camping)).toEqual(rows);
  });
  it('features a nearby watch before farther picks and keeps skip routes separate', () => {
    const watch = route('watch', 100, 'Fair'), skip = route('skip', 20, 'No-go');
    const outside = Array.from({ length: 6 }, (_, i) => route(String(i), i ? 101 : null));
    const picks = selectWeekendRoutes([...outside, skip, watch], true, 100);
    expect(picks.featured).toBe(watch);
    expect(picks.expandedPicks).toEqual(outside.slice(0, 4));
    expect(picks.skips).toEqual([skip]);
    expect(picks.paddleCount).toBe(0);
    expect(picks.camping).toEqual([]);
  });
  it('accepts unknown distances without an active range and handles an empty board', () => {
    const rows = [route('unknown', null)];
    expect(selectWeekendRoutes(rows, true, null).topPicks).toEqual(rows);
    expect(selectWeekendRoutes(rows, false, 100).topPicks).toEqual(rows);
    expect(selectWeekendRoutes([], true, 100).featured).toBeUndefined();
  });
  it('formats durations separately from screen-specific travel labels', () => {
    expect([NaN, 0, 59, 60, 122].map(formatTravelDuration)).toEqual([null, '0 min', '59 min', '1h', '2h 2m']);
  });
});
