import { expect, it } from 'vitest';
import { trackingElapsedSeconds, pointAge, recordingStart } from './recording-display';

const clock = { startedAt: 1_000, pausedDurationMs: 5_000, endedAt: null, pausedAt: null };

it('freezes elapsed time across a pause, recovery and save retries', () => {
  expect(trackingElapsedSeconds({ ...clock, status: 'recording' }, 16_000)).toBe(10);
  expect(trackingElapsedSeconds({ ...clock, status: 'paused', pausedAt: 16_000 }, 45_000)).toBe(10);
  const resumed = { ...clock, pausedDurationMs: 34_000 };
  expect(trackingElapsedSeconds({ ...resumed, status: 'recording' }, 48_000)).toBe(13);
  expect(trackingElapsedSeconds({ ...resumed, status: 'finished', endedAt: 48_000 }, 90_000)).toBe(13);
  expect(trackingElapsedSeconds({ ...clock, status: 'recording' }, 0)).toBe(0);
});

it('describes actual point age, without implying location accuracy or signal strength', () => {
  expect(pointAge(undefined, 5000)).toBe('Waiting for a GPS point');
  expect(pointAge(5100, 5000)).toBe('GPS point just recorded');
  expect(pointAge(0, 13500)).toBe('Last GPS point 13s ago');
  expect(pointAge(0, 125000)).toBe('Last GPS point 2 min ago');
});

it('keeps the launch date and time in the same zone when recording away from home', () => {
  const start = Date.parse('2026-10-02T04:35:00Z');
  expect(recordingStart(start, 'America/Chicago')).toEqual({ date: '2026-10-01', time: '23:35', timeZone: 'America/Chicago' });
  expect(recordingStart(start, 'America/New_York')).toEqual({ date: '2026-10-02', time: '00:35', timeZone: 'America/New_York' });
});
