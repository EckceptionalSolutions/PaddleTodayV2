import type { RiverOutlook } from '@paddletoday/api-contract';
import { expect, it } from 'vitest';
import { forecastCopy, forecastDates, forecastLines, weekendRatingReason } from './forecast-lines';

const outlook: RiverOutlook = {
  id: 'tomorrow', label: 'Tomorrow', availability: 'available',
  score: 34, scoreRange: { min: 22, max: 34, limited: true }, rating: null,
  confidence: 'Medium', direction: 'uncertain', explanation: '',
};

it('preserves warnings before and after weather, including storm risk, gusts and scoring limits', () => {
  const warning = 'Skip this window due to forecast wind. Recent rise from 300 to 740 cfs in 3h.';
  const lines = forecastLines({ ...outlook, explanation: warning +
    ' Tomorrow: Storm signal is present, 80% rain chance, winds up to 23 mph, gusts to 41 mph.' +
    ' Tomorrow is an early read, not a promise. A scoring limit shapes this range. Actual conditions remain uncertain. Launch closed.' });
  expect(lines).toEqual([warning, 'Storm risk · 80% rain chance · winds up to 23 mph · gusts to 41 mph.',
    'Score range limited. Conditions uncertain. Launch closed.']);
});

it('retains unfamiliar explanations verbatim and keeps withheld dates distinct', () => {
  const explanation = 'The landing closes at 3 p.m. Check upstream releases.';
  expect(forecastLines({ ...outlook, explanation })).toEqual([explanation]);
  const dates = ['2027-01-02 — Ice reported.', '2027-01-03 — Access unverified.'];
  expect(forecastLines({ ...outlook, availability: 'withheld', explanation: dates.join(' ') })).toEqual([
    'Sat, Jan 2 — Ice reported.', 'Sun, Jan 3 — Access unverified.',
  ]);
});

it('pairs the right low with each date and keeps all distinct advisories', () => {
  const text = '2027-01-02 — Freezing air. Forecast low 28°F. Water temperature unknown. ' +
    '2027-01-03 — Freezing air. Forecast low 32°F. Water temperature unknown.';
  const weekend = { ...outlook, availability: 'withheld' as const, explanation: text };
  expect(forecastLines(weekend)).toEqual(['Sat, Jan 2 low 28°F · Sun, Jan 3 low 32°F', 'Freezing air. Water temperature unknown.']);
  expect(forecastLines({ ...weekend, explanation: text + ' Launch closed.' })).toEqual([
    'Sat, Jan 2 — Freezing air. Forecast low 28°F. Water temperature unknown.',
    'Sun, Jan 3 — Freezing air. Forecast low 32°F. Water temperature unknown. Launch closed.',
  ]);
});

it('keeps dates stable across year boundaries and leaves malformed dates and timestamps intact', () => {
  expect(forecastDates('2026-12-31 to 2027-01-01')).toBe('Thu, Dec 31 to Fri, Jan 1');
  const text = '2027-02-29 2027-01-02T01:00:00Z';
  expect(forecastDates(text)).toBe(text);
});

it('keeps each day’s warnings and makes winter forecast wording readable in both views', () => {
  const explanation = '2027-01-02 — Freezing air during the trip. Forecast low -4°F. Current water temperature unknown. ' +
    'Assessed window: 10 a.m. to 4 p.m. local time. Landing closed. 2027-01-03 — No winter cap indicated.';
  expect(forecastLines({ ...outlook, availability: 'withheld', explanation })).toEqual([
    'Sat, Jan 2 — Freezing air · Low -4°F. Water temperature unknown. 10 AM–4 PM local time. Landing closed.',
    'Sun, Jan 3 — Winter conditions don’t limit the rating.',
  ]);
  expect(forecastCopy(explanation)).not.toContain('winter cap');
  expect(forecastCopy(explanation)).toContain('Assessed window: 10 a.m. to 4 p.m. local time. Landing closed.');
});

it('explains known rating gaps and preserves additional or unfamiliar warnings', () => {
  const hidden = { ...outlook, score: null, scoreRange: null, availability: 'withheld' as const };
  const explanation = 'Tomorrow is hidden because a current river reading is unavailable.';
  expect(forecastLines({ ...hidden, explanation })).toEqual(['A current river reading is needed to rate this trip.']);
  const warning = explanation + ' Landing closed.';
  expect(forecastLines({ ...hidden, explanation: warning })).toEqual([warning]);
  expect(forecastLines({ ...hidden, explanation: "Tomorrow is hidden because today's evidence strength is only 40/100." }))
    .toEqual(['There isn’t enough reliable information to rate this trip.']);
  const days = '2027-01-02 — Freezing air. 2027-01-03 — No winter cap indicated.';
  const weekend = { ...hidden, id: 'weekend' as const, explanation: days };
  expect(weekendRatingReason(weekend)).toContain('Conditions differ by day');
  expect(weekendRatingReason({ ...weekend, explanation: days.replace('No winter cap indicated.', 'Freezing air.') })).toBeNull();
  expect(weekendRatingReason({ ...weekend, explanation: warning })).toBeNull();
  expect(weekendRatingReason({ ...outlook, id: 'weekend', explanation: days })).toBeNull();
});
