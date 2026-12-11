import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
});
afterEach(() => vi.useRealTimers());

it('shares a failure across remounts, retries after one minute and keeps sizes independent', async () => {
  const { markPhotoFailure, photoRecentlyFailed, subscribePhotoFailures } = await import('./photo-failures');
  const notified = vi.fn();
  const unsubscribe = subscribePhotoFailures(notified);
  markPhotoFailure('river?imageSize=card');
  markPhotoFailure('river?imageSize=card');
  expect(notified).toHaveBeenCalledTimes(1);
  expect(photoRecentlyFailed('river?imageSize=hero')).toBe(false);
  unsubscribe();
  vi.advanceTimersByTime(59_999);
  expect(photoRecentlyFailed('river?imageSize=card')).toBe(true);
  const remounted = vi.fn();
  subscribePhotoFailures(remounted);
  vi.advanceTimersByTime(1);
  expect(remounted).toHaveBeenCalledTimes(1);
  expect(photoRecentlyFailed('river?imageSize=card')).toBe(false);
});

it('evicts the oldest failure and preserves later expiry times', async () => {
  const { markPhotoFailure, photoRecentlyFailed } = await import('./photo-failures');
  for (let i = 0; i < 128; i++) markPhotoFailure(String(i));
  vi.advanceTimersByTime(1000);
  markPhotoFailure('128');
  expect(photoRecentlyFailed('0')).toBe(false);
  expect(photoRecentlyFailed('1')).toBe(true);
  vi.advanceTimersByTime(59_000);
  expect(photoRecentlyFailed('1')).toBe(false);
  expect(photoRecentlyFailed('128')).toBe(true);
  vi.advanceTimersByTime(1000);
  expect(photoRecentlyFailed('128')).toBe(false);
});
