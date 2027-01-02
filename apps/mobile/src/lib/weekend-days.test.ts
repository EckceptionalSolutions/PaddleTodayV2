import { expect, it } from 'vitest';
import { dayDifference, weekendDays } from './weekend-days';

it('describes only complete, matching weekend weather without ranking days by route score', () => {
  const sat = { date: '2027-01-02', hours: 24, rain: 2, wind: 7, gust: 18, storm: false };
  const sun = { ...sat, date: '2027-01-03', rain: 20, wind: 14, gust: 28 };
  expect(dayDifference([{ ...sat, hours: 17 }, sun], sat.date, '2027-01-04')).toBe('Partial forecast · Sat 17h, Sun 24h');
  expect(dayDifference([sat, sun], sat.date, '2027-01-05')).toBeNull();
  expect(dayDifference([sat, sun], sat.date, sun.date)).toBe('Sat · less wind and lower rain chance');
  expect(dayDifference([sun, sat])).toBe('Sat · less wind and lower rain chance');
  expect(dayDifference([sat, { ...sun, rain: 0 }])).toBe('Sat · lighter wind and lower gusts\nSun · lower rain chance');
  expect(dayDifference([sat, { ...sun, storm: true }])).toBe('Storm risk · Sunday');
  expect(dayDifference([sat, { ...sun, hours: 9 }])).toMatch(/^Partial/);
  expect(dayDifference([sat, { ...sun, gust: null }])).toBeNull();
  expect(dayDifference([sat, { ...sun, date: '2027-01-10' }])).toBeNull();
  expect(dayDifference([sat, sun], '2027-01-09')).toBeNull();
  expect(dayDifference([sat])).toBeNull();
});

it('keeps missing and incomplete days distinct from dry days', () => {
  expect(weekendDays()).toContain('Weekend forecast only');
  const sat = { date: '2027-01-02', rain: 0, gust: null, wind: 8, storm: false, hours: 24 };
  expect(weekendDays([sat])).toBe('Sat · 0% rain · 8 mph wind\nSun · No hourly forecast');
  expect(weekendDays([sat, { ...sat, date: '2027-01-03', hours: 4, rain: 70, storm: true }]))
    .toContain('Sun · Storm risk · 70% rain · 8 mph wind · Partial day');
});
