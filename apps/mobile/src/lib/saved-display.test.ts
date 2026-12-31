import { expect, it } from 'vitest';
import { savedCaution, savedWatchlistDelta } from './saved-display';

it('keeps storm measurements and unrelated warnings, including cold and zero values', () => {
  const text = 'Possible ice. Storm signal is present in the next 12 hours. Air temperature is around -4°F. Peak wind looks near 12 mph. Gusts reach 25 mph. Rain risk peaks around 0%. Take-out closed.';
  expect(savedCaution(text)).toBe('Possible ice. Storm risk in the next 12 hours · -4°F · wind near 12 mph · gusts to 25 mph · 0% rain chance. Take-out closed.');
  expect(savedCaution('No storm signal is showing in the next 12 hours.')).toBe('No storm signal is showing in the next 12 hours.');
});

const start = { generatedAt: '2026-12-31T10:00:00Z', score: 74, cautions: [], gauge: { value: 439, unit: 'cfs' } };
const latest = { ...start, generatedAt: '2026-12-31T11:00:00Z', gauge: { value: 440, unit: 'cfs' } };

it('does not promote a tiny rise, and keeps concurrent score and warning changes', () => {
  expect(savedWatchlistDelta(start, latest)).toBeNull();
  expect(savedWatchlistDelta(start, { ...latest, score: 68, cautions: ['Rapid rise'] })).toEqual({
    gauge: null, score: { from: 74, to: 68, delta: -6 }, cautions: ['Rapid rise'],
  });
});

it.each([
  ['cfs', 440, 461, false],
  ['cfs', 440, 462, true],
  ['cfs', 3140, 3160, false],
  ['cfs', 10, 11, false],
  ['cfs', 10, 12, true],
  ['cfs', 0, 2, true],
  ['ft', 2.3, 2.39, false],
  ['ft', 2.3, 2.4, true],
  ['ft', -0.2, -0.1, true],
  ['ft', 4, 3.5, false],
] as const)('filters watchlist rises from %s %s to %s', (unit, from, to, visible) => {
  const change = savedWatchlistDelta({ ...start, gauge: { value: from, unit } }, { ...latest, gauge: { value: to, unit } });
  expect(change?.gauge ?? null).toEqual(visible ? { from, to, unit } : null);
});
