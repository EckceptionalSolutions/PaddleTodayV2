import { describe, expect, it } from 'vitest';
import { boundedPaddleTimeHours, formatPaddleTimeLabel, parsePaddleTimeHours, fitsPaddleTimeLimit } from './paddle-duration';
import { paddleTimeBucketForRoute, routeSelectionFacts } from './route-planning';

it.each([
  ['About 2 hr 30 min to 4 hr', { min: 2.5, max: 4 }],
  ['About 30–90 minutes including scouting', { min: 0.5, max: 1.5 }],
  ['45 minutes to 1 hour 30 minutes', { min: 0.75, max: 1.5 }],
  ['About 4 to 6 hr', { min: 4, max: 6 }],
  ['Plan 4–6 daylight hours for scouting', { min: 4, max: 6 }],
  ['About 6 to 9 on-water hours, plus one portage', { min: 6, max: 9 }],
  ['About 3-4 on-water hours, longer with stops', { min: 3, max: 4 }],
  ['About 8 hr to 10+ hr depending on level', null],
  ['1h 30m', { min: 1.5, max: 1.5 }],
  ['2.5–3.5 hours', { min: 2.5, max: 3.5 }],
  ['4 hr to 6', { min: 4, max: 6 }],
  ['12 mile route taking 2 hours', { min: 2, max: 2 }],
  ['2 to 3', { min: 2, max: 3 }],
  ['Plan a full daylight window for 12 miles', null],
  ['2 days', null],
  ['0 minutes', null],
  ['', null],
])('parses %s', (label, expected) => {
  expect(parsePaddleTimeHours(label as string)).toEqual(expected);
});

it('classifies minute-based route labels as short paddles', () => {
  expect(paddleTimeBucketForRoute({ estimatedPaddleTime: 'About 30–90 minutes including scouting' })).toBe('up-to-3');
  expect(paddleTimeBucketForRoute({ estimatedPaddleTime: 'About 2 hr 30 min to 4 hr' })).toBe('3-to-5');
});

it.each([
  'About 2–3 hours, longer with low water or wood scouting',
  '1–2 hours for the float. Allow more time for a difficult carry',
  'At least 1 hour', '2 hours or longer', '2 hours plus scouting and shuttle',
  '2–3 hours on the water. Add time for portages', '2 hours or a full day',
])('keeps the stated hours but does not promise a strict deadline for %s', label => {
  expect(parsePaddleTimeHours(label)).not.toBeNull();
  expect(fitsPaddleTimeLimit(label, 3)).toBe(false);
});

it('distinguishes conditional water time from extra time and open ends', () => {
  expect(fitsPaddleTimeLimit('2–3 hours depending on current', 3)).toBe(true);
  expect(paddleTimeBucketForRoute({ estimatedPaddleTime: '2–3 hours plus shuttle' })).toBe('up-to-3');
  expect(paddleTimeBucketForRoute({ estimatedPaddleTime: '2–3 hours, longer in low water' })).toBe('');
  expect(paddleTimeBucketForRoute({ estimatedPaddleTime: '2–6 hours' })).toBe('5-to-7');
  expect(paddleTimeBucketForRoute({ estimatedPaddleTime: '3–8 hours' })).toBe('7-plus');
});

describe('qualifying a compact paddle-time estimate', () => {
  it.each([
    ['Allow 2–4 hours, longer for scouting or carries', 'About 2–4 hr or more'],
    ['About 6 hr or more', 'About 6 hr or more'],
    ['Full day; allow 6–8 hours with breaks', 'About 6–8 hr · full day'],
    ['Allow 12–19 hours; plan an overnight', 'About 12–19 hr · check overnight needs'],
    ['About 7–10 hours, longer with stops or an overnight', 'About 7–10 hr or more · check overnight needs'],
    ['1–2 hours on the water; allow more time for low water', 'About 1–2 hr or more'],
  ])('retains the open planning window for %s', (source, expected) => {
    const label = formatPaddleTimeLabel(source);
    expect(label).toBe(expected);
    expect(boundedPaddleTimeHours(label)).toBeNull();
  });
  it('keeps extra time separate from the paddle estimate and avoids losing a one-way qualifier', () => {
    const label = formatPaddleTimeLabel('1–3 hours one way; allow extra time to return');
    expect(label).toBe('About 1–3 hr one way · add time');
    expect(boundedPaddleTimeHours(label)).toEqual({ min: 1, max: 3 });
    expect(fitsPaddleTimeLimit(label, 3)).toBe(false);
    expect(formatPaddleTimeLabel('Allow 40 min plus shuttle')).toBe('About 40 min · add time');
  });
  it('keeps the direction of explicit limits and accounts for transfers on a selected reach', () => {
    expect(formatPaddleTimeLabel('Under 3 hours of paddling, plus lock or portage time')).toBe('Under 3 hours · add time');
    const points = [0, 3, 6].map(mileFromStart => ({
      id: String(mileFromStart), name: String(mileFromStart), mileFromStart, segmentKind: 'creek' as const,
    }));
    const selected = (estimatedPaddleTime: string) => routeSelectionFacts({ estimatedPaddleTime }, points, '0', '3');
    expect(selected('2–4 hours plus shuttle')).toMatchObject({
      minutes: { min: 60, max: 120 }, timeLabel: 'About 60–120 min for selected segment · add time',
    });
    const open = selected('2–4 hours, longer with stops');
    expect(open.minutes).toBeNull();
    expect(formatPaddleTimeLabel(open.timeLabel, 'mobile')).toBe('Full route: 2h–4h or more');
  });
  it('keeps full route fallback labels distinct from selected segment estimates', () => {
    expect(formatPaddleTimeLabel('Full route: 2–4 hours, longer with stops')).toBe('Full route: About 2–4 hr or more');
    expect(formatPaddleTimeLabel('Full route: no estimate')).toBe('Full route: no estimate');
    expect(formatPaddleTimeLabel('Up to 40 minutes')).toBe('Up to 40 minutes');
    expect(formatPaddleTimeLabel('About 3+ hours')).toBe('About 3+ hours');
  });
});
