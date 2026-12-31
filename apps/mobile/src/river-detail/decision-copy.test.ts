import { describe, expect, it } from 'vitest';
import { decisionCopy, observationTimes, routeConditionText } from './decision-copy';

describe('decision summaries', () => {
  it('keeps the first rise warning and the distinct 24-hour change', () => {
    const warning = 'Recent rise from 4,750 to 7,920 cfs in 3h. Check upstream conditions and any scheduled releases before launch.';
    const change = '24h change: 4,360 cfs (rising).';
    expect(decisionCopy([warning, change, warning].join(' '))).toBe(warning + ' ' + change);
  });

  it('keeps different thresholds, times and warnings, even when they share text', () => {
    const first = 'Closed at 3 p.m. Monday. Rise of 1.5 ft in 3h.';
    const second = 'Closed at 3 p.m. Tuesday. Rise of 1.6 ft in 3h.';
    expect(decisionCopy(first + ' ' + second)).toBe(first + ' ' + second);
    expect(decisionCopy('Ice possible. Check landings.', ['Ice possible.'])).toBe('Check landings.');
  });

  const gauge = '2026-12-29T14:00:00Z';
  const weather = '2026-12-29T14:45:00Z';
  const now = Date.parse('2026-12-29T15:12:00Z');

  it('ages the two observations independently and retains exact times on request', () => {
    expect(observationTimes(gauge, weather, now, false)).toBe('Gauge 1h 12m ago · Weather 27m ago');
    expect(observationTimes(gauge, weather, now, true)).toMatch(/Gauge observed .* · Weather observed /);
    expect(observationTimes(gauge, gauge, now, false)).toBe('Gauge and weather 1h 12m ago');
    expect(observationTimes(weather, weather, Date.parse(weather), false)).toBe('Gauge and weather just now');
  });

  it('never marks unavailable or future observations as live', () => {
    expect(observationTimes(null, 'invalid', now, false)).toBe('Gauge time unavailable · Weather time unavailable');
    expect(observationTimes(gauge, weather, Date.parse(gauge), false)).toMatch(/Gauge just now · Weather observed /);
  });
});

it('uses plain gauge language without losing units, rapid changes or local cautions', () => {
  expect(routeConditionText('-0.25 ft over the last 24h. Still in range, but keep an eye on whether it keeps dropping.'))
    .toBe('Water levels have dropped 0.25 ft in 24 hours. Still within the preferred range, but watch for further declines.');
  expect(routeConditionText('Launch closed. +1,200 cfs over the last 24h. This is a rapid change relative to the configured river range.'))
    .toBe('Launch closed. Flow has risen 1,200 cfs in 24 hours. That’s a rapid change for this river.');
  const other = 'Recent rise from 300 to 740 cfs in 3h. +0 ft over the last 24h.';
  expect(routeConditionText(other)).toBe(other);
});
