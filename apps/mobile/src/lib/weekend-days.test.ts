import { expect, it } from 'vitest';
import { weekendDays } from './weekend-days';

it('keeps missing and incomplete days distinct from dry days', () => {
  expect(weekendDays()).toContain('Weekend forecast only');
  const sat = { date: '2027-01-02', rain: 0, gust: null, wind: 8, storm: false, hours: 24 };
  expect(weekendDays([sat])).toBe('Sat · 0% rain · 8 mph wind\nSun · No hourly forecast');
  expect(weekendDays([sat, { ...sat, date: '2027-01-03', hours: 4, rain: 70, storm: true }]))
    .toContain('Sun · Storm risk · 70% rain · 8 mph wind · Partial day');
});
