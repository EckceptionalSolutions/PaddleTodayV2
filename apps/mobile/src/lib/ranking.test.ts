import { todaySlides, watchExplanation } from './today-slides';
import { compareTodayCertainty, compareTodayScore, type RiverSummaryApiItem } from '@paddletoday/api-contract';
import { describe, expect, it } from 'vitest';
import { nearbyBoardRoutes, selectSkipExample, eligibleTodayPick, HOME_NEARBY_DISTANCE_MILES, selectBestNowPicks, selectNearbyPicks, selectHomeRanking, selectWatchForConditions } from './ranking';

function route(slug: string, longitude: number): RiverSummaryApiItem {
  return {
    river: {
      slug,
      name: 'Test River',
      reach: slug,
      state: 'Test',
      region: 'Test',
      latitude: 0,
      longitude,
      distanceLabel: '5 mi',
      estimatedPaddleTime: '2 hr',
      difficulty: 'easy',
      routeType: 'recreational',
      putIn: { name: 'In', latitude: 0, longitude },
      takeOut: { name: 'Out', latitude: 0.1, longitude },
    },
    sources: [],
    score: 80,
    rating: 'Good',
    readiness: { status: 'ready', label: 'Ready', reason: '' },
    gaugeBandLabel: '',
    explanation: '',
    confidence: { score: 80, label: 'High' },
    liveData: {
      overall: 'live',
      summary: '',
      gaugeState: 'live',
      gaugeDetail: '',
      weatherState: 'live',
      weatherDetail: '',
    },
    summary: {
      cardText: '',
      shortExplanation: '',
      rawSignalLine: '',
      gaugeNow: '',
      confidenceText: '',
      freshnessText: '',
      primaryFactor: '',
      secondaryFactor: '',
    },
    generatedAt: '',
  };
}

describe('home nearby route range', () => {
  it('uses the same 100-mile range as the Clean explore intent', () => {
    const picks = selectNearbyPicks(
      [route('inside', 1.4), route('outside', 1.6)],
      { latitude: 0, longitude: 0, label: 'Test location', source: 'search' },
      10,
    );

    expect(HOME_NEARBY_DISTANCE_MILES).toBe(100);
    expect(picks.map((pick) => pick.river.slug)).toEqual(['inside']);
  });
});

describe('Today featured conditions', () => {
  const watch = { ...route('after-hours', 0), rating: 'Fair' as const,
    winter: { code: 'past' as const, cap: 74 as const, exclude: true, reason: 'The local paddle window has passed.' } };

  it('features a current after-hours Watch while excluding it from both trip lists', () => {
    expect(selectWatchForConditions([watch])).toBe(watch);
    expect(eligibleTodayPick(watch)).toBe(false);
    expect(eligibleTodayPick(watch, true)).toBe(false);
  });

  it('keeps stale, withheld, planning-only, expired, and Skip calls out of the Watch header', () => {
    expect(selectWatchForConditions([
      { ...watch, liveData: { ...watch.liveData, overall: 'degraded' } },
      { ...watch, readiness: { ...watch.readiness, status: 'withheld' } },
      { ...watch, river: { ...watch.river, scoreEligibility: 'planning' } },
      { ...watch, winterValidUntil: new Date(0).toISOString() },
      { ...watch, rating: 'No-go' },
    ])).toBeNull();
  });

  it('ranks an eligible Paddle above a higher-scoring eligible Watch', () => {
    const paddle = route('paddle', 0);
    const eligibleWatch = { ...watch, winter: undefined, score: 99 };
    const picks = [watch, eligibleWatch, paddle].filter(row => eligibleTodayPick(row));
    expect(selectBestNowPicks(picks, null)).toEqual([paddle, eligibleWatch]);
  });
});

describe('selected Home ranking', () => {
  const base = route('base', 0);
  const paddle = { ...base, travelMinutes: 30 };
  const watch = { ...route('nearby-watch', 0), rating: 'Fair' as const, score: 99,
    confidence: { label: 'Low' as const, score: 20 }, travelMinutes: 5 };
  const tiedPaddle = { ...paddle, river: { ...paddle.river, slug: 'second-paddle' } };
  const rows = [paddle, watch, tiedPaddle];

  it.each([
    ['best', [paddle, tiedPaddle, watch]],
    ['certain', [paddle, tiedPaddle, watch]],
    ['score', [watch, paddle, tiedPaddle]],
    ['closest', [watch, paddle, tiedPaddle]],
  ] as const)('keeps the same feature and stable ties in %s mode', (mode, picks) => {
    expect(selectHomeRanking(rows, rows, mode)).toEqual({ picks, headline: paddle });
  });

  it('leaves Closest empty without travel context and keeps a current Watch when no trip qualifies', () => {
    expect(selectHomeRanking([base], [base], 'closest')).toEqual({ picks: [], headline: base });
    expect(selectHomeRanking([], [watch], 'score')).toEqual({ picks: [], headline: watch });
    expect(selectHomeRanking([], [], 'best')).toEqual({ picks: [], headline: null });
  });
});

it('preserves ties at the 24-route boundary, all four modes and the Skip explanation', () => {
  const location = { latitude: 0, longitude: 0, label: 'fixture', source: 'search' as const };
  const rows = Array.from({ length: 100 }, (_, i) => ({
    ...route(String(i), ((i * 17) % 80) / 100), score: 72 + (i % 3),
    rating: (i % 7 ? 'Good' : 'No-go') as RiverSummaryApiItem['rating'],
  }));
  const old = selectNearbyPicks(rows, location, rows.length);
  const unsorted = nearbyBoardRoutes(rows, location);
  const eligible = old.filter(row => eligibleTodayPick(row));
  const input = unsorted.filter(row => eligibleTodayPick(row));
  const best = selectBestNowPicks(eligible, undefined, 24);
  const expected = {
    best, score: [...eligible].sort(compareTodayScore).slice(0, 24),
    certain: [...eligible].sort(compareTodayCertainty).slice(0, 24),
    closest: [...eligible].sort((a, b) => a.travelMinutes - b.travelMinutes).slice(0, 24),
  };
  for (const mode of ['best', 'score', 'certain', 'closest'] as const) {
    expect(selectHomeRanking(input, unsorted, mode)).toEqual({ picks: expected[mode], headline: best[0] });
  }
  expect(selectSkipExample(unsorted)).toEqual(old.find(row => row.rating === 'No-go'));
});

it('matches a stable full ranking across dense fields and repeated names', () => {
  const city = { latitude: 0, longitude: 0, label: 'Test', source: 'search' as const };
  const rows = Array.from({ length: 420 }, (_, i) => {
    const row = route(String(i), ((i * 13) % 35) / 100);
    return {
      ...row,
      river: { ...row.river, name: ['A', 'B', 'Á', 'C'][i % 4] },
      confidence: { ...row.confidence, label: i % 3 ? 'High' as const : 'Low' as const },
      score: 72 + ((i * 17) % 13),
      rating: i % 7 ? 'Good' as const : 'Fair' as const,
    };
  });
  for (const input of [rows, [...rows].reverse(), rows.slice(0, 24), rows.slice(0, 25)]) {
    const nearby = nearbyBoardRoutes(input, city);
    const ordered = selectNearbyPicks(input, city, input.length);
    const best = selectBestNowPicks(ordered, null, 24);
    const expected = {
      best, score: [...ordered].sort(compareTodayScore).slice(0, 24),
      certain: [...ordered].sort(compareTodayCertainty).slice(0, 24),
      closest: [...ordered].sort((a, b) => a.travelMinutes - b.travelMinutes).slice(0, 24),
    };
    const original = nearby.slice();
    for (const mode of ['best', 'score', 'closest', 'certain'] as const) {
      const result = selectHomeRanking(nearby, nearby, mode);
      expect(result.picks.map(r => r.river.slug)).toEqual(expected[mode].map(r => r.river.slug));
      expect(result.headline?.river.slug).toBe(best[0].river.slug);
    }
    expect(nearby).toEqual(original);
  }
});

it('keeps distant and invalid rows out of the nearby board without restricting unrestricted picks', () => {
  const city = { latitude: 0, longitude: 0, label: 'Test', source: 'search' as const };
  const far = route('distant', 40);
  expect(nearbyBoardRoutes([far, route('invalid', NaN)], city)).toEqual([]);
  expect(selectBestNowPicks([far], city)[0].river.slug).toBe('distant');
});

describe('Today swipe choices', () => {
  function pick(name: string, miles: number, score: number) {
    const item = route(name, 0);
    item.river = { ...item.river, name, riverId: name, estimatedPaddleTime: '4 hr' };
    return { ...item, score, distanceMiles: miles, travelMinutes: miles * 2, effectiveScore: score };
  }
  it('keeps Watch explanations conservative across mixed ice evidence without promoting trips', () => {
    function slide(iceContext?: 'recent-freeze' | 'reported') {
      const route = pick('River', 3, 70);
      route.rating = 'Fair';
      route.winter = { code: 'possible-ice', cap: 74, exclude: true, reason: 'Check', iceContext };
      expect(eligibleTodayPick(route, true, 5)).toBe(false);
      return { label: 'Watch report' as const, route };
    }
    const thaw = slide('recent-freeze');
    expect(watchExplanation([thaw])).toMatch(/^Recent freeze/);
    expect(watchExplanation([thaw, slide()])).toMatch(/^Possible ice/);
    expect(watchExplanation([slide(), thaw, slide('reported')])).toMatch(/^Ice reported/);
  });

  const first = pick('First', 10, 95);
  const close = pick('Close', 2, 80);
  const highest = pick('Highest', 95, 99);

  it('finds categories beyond the former shortlist and excludes repeated names and river groups', () => {
    const quick = pick('Quick', 30, 74);
    quick.river.estimatedPaddleTime = '2 to 3 hr';
    const camp = pick('Camp', 60, 75);
    camp.river.logistics = { campingClassification: 'nearby_basecamp' };
    const anotherReach = pick('Other reach', 1, 83);
    anotherReach.river.riverId = first.river.riverId;
    const sameName = pick(' First ', 1, 83);
    const middles = Array.from({ length: 40 }, (_, i) => pick('Middle ' + i, 15, 86));
    const rows = [first, ...middles, highest, close, camp, quick, anotherReach, sameName];
    for (const board of [rows, [...rows].reverse()]) {
      const before = board.slice();
      const { slides, recommendedCount } = todaySlides(board, false);
      expect(recommendedCount).toBe(board.length);
      expect(slides.map(s => [s.label, s.route.river.name])).toEqual([
        ['Recommended', 'First'], ['Closest', 'Close'], ['Highest rated', 'Highest'],
        ['Quick float', 'Quick'], ['Camping', 'Camp'],
      ]);
      expect(board).toEqual(before);
    }
  });

  it('omits duplicate winners, unsupported camping and uncertain quick floats', () => {
    const remaining = pick('Farther', 42, 85);
    remaining.river.logistics = { campingClassification: 'unknown' };
    const hard = pick('Hard', 50, 80);
    hard.river.difficulty = 'hard';
    hard.river.estimatedPaddleTime = '2 hr';
    const rapids = pick('Rapids', 60, 82);
    rapids.river.routeType = 'whitewater';
    rapids.river.estimatedPaddleTime = '1 hr';
    const uncertain = pick('Uncertain', 63, 82);
    uncertain.river.estimatedPaddleTime = '2 hr or more';
    expect(todaySlides([first, remaining, hard, rapids, uncertain], false).slides.map(s => s.label))
      .toEqual(['Recommended', 'Next closest']);
    expect(todaySlides([first], false).slides).toEqual([{ label: 'Recommended', route: first }]);
  });

  it('never promotes an excluded, expired, stale, Watch or Skip route into a trip category', () => {
    const row = pick('Risk', 1, 100);
    const watch = { ...row, rating: 'Fair' as const };
    const winter = { ...watch, winter: { code: 'water' as const, reason: 'Cold', cap: 74 as const,
      exclude: true, allowColdWaterTrip: true as const } };
    const withheld = [
      { ...row, liveData: { ...row.liveData, overall: 'degraded' as const } },
      { ...watch, winterValidUntil: new Date(5).toISOString() },
      { ...row, rating: 'No-go' as const },
      { ...row, river: { ...row.river, scoreEligibility: 'planning' as const } },
    ];
    expect(todaySlides(withheld, false, 5)).toEqual({ slides: [], recommendedCount: 0 });
    expect(todaySlides([first, winter, watch, ...withheld], false, 5)).toEqual({
      slides: [{ label: 'Recommended', route: first }], recommendedCount: 1,
    });
    expect(todaySlides([winter], false, 5).slides).toEqual([{ label: 'Conditions only', route: winter }]);
    expect(todaySlides([winter], true, 5).slides).toEqual([{ label: 'Watch report', route: winter }]);
  });
});

it('excludes a mandatory local check even with the cold-water opt-in', () => {
  const row = route('local-review', 0);
  row.readiness = { status: 'verify', label: 'Verify', reason: 'Heat review', reviewRequired: true };
  expect(eligibleTodayPick(row, true)).toBe(false);
});
