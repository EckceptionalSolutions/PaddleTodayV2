import { describe, expect, it } from 'vitest';
import { type RankedWeekendRoute } from '@paddletoday/api-contract';
import { weekendShortlist } from './weekend-shortlist';

function route(slug: string, miles: number | null, rating: RankedWeekendRoute['weekend']['rating'] = 'Good') {
  return {
    river: { slug, difficulty: 'easy', distanceLabel: '5 mi', logistics: { campingClassification: 'on_route_campsite' } },
    weekend: { rating }, distanceMiles: miles, travelMinutes: null,
  } as RankedWeekendRoute;
}

describe('mobile weekend distance consent', () => {
  it('shares only local options across list, map and comparison until the user widens the range', () => {
    const watch = route('watch', 100, 'Fair'), skip = route('skip', 20, 'No-go');
    const outside = route('far', 501);
    const rows = [outside, route('unknown', null), watch, skip];
    const picks = weekendShortlist(rows, true, 100);
    expect(picks).toMatchObject({ canExpand: true, inRangeCount: 2, paddleCount: 0, watchCount: 1, skipCount: 1 });
    expect(picks.allWeekendRoutes).toEqual([watch, skip]);
    expect(picks.topPicks).toEqual([]);
    expect(picks.campingPicks).toEqual([]);
    expect(weekendShortlist([outside], true, 100).allWeekendRoutes).toEqual([]);
    expect(weekendShortlist(rows, true, null).allWeekendRoutes).toContain(outside);
  });
});
