import { expect, it } from 'vitest';
import { savedCaution } from './saved-display';

it('keeps storm measurements and unrelated warnings, including cold and zero values', () => {
  const text = 'Possible ice. Storm signal is present in the next 12 hours. Air temperature is around -4°F. Peak wind looks near 12 mph. Gusts reach 25 mph. Rain risk peaks around 0%. Take-out closed.';
  expect(savedCaution(text)).toBe('Possible ice. Storm risk in the next 12 hours · -4°F · wind near 12 mph · gusts to 25 mph · 0% rain chance. Take-out closed.');
  expect(savedCaution('No storm signal is showing in the next 12 hours.')).toBe('No storm signal is showing in the next 12 hours.');
});
