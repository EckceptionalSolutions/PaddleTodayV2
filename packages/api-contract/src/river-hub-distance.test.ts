import { expect, it } from 'vitest';
import { riverHubDistanceBand } from './river-hub-distance';

it('classifies river hub mileage at the lower edge of each band', () => {
  expect(riverHubDistanceBand(null)).toBeNull();
  expect(riverHubDistanceBand(0)).toBe('short');
  expect(riverHubDistanceBand(4.99)).toBe('short');
  expect(riverHubDistanceBand(5)).toBe('medium');
  expect(riverHubDistanceBand(9.99)).toBe('medium');
  expect(riverHubDistanceBand(10)).toBe('long');
});
