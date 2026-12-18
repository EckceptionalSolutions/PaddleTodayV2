import { describe, expect, it } from 'vitest';
import { hasValidLocationCoordinates, needsDeviceFix, DEVICE_FIX_MAX_AGE } from './location';

describe('location coordinate validation', () => {
  it.each([
    { latitude: 0, longitude: 0 },
    { latitude: -90, longitude: -180 },
    { latitude: 90, longitude: 180 },
    { latitude: 45.08, longitude: -93.2 },
  ])('accepts geographic coordinates %j', (value) => expect(hasValidLocationCoordinates(value)).toBe(true));

  it.each([
    null, undefined, {}, { latitude: 45 },
    { latitude: '45', longitude: -93 },
    { latitude: 91, longitude: -93 },
    { latitude: -91, longitude: -93 },
    { latitude: 45, longitude: 181 },
    { latitude: 45, longitude: -181 },
    { latitude: NaN, longitude: -93 },
    { latitude: 45, longitude: Infinity },
  ])('rejects invalid coordinates %j', (value) => expect(hasValidLocationCoordinates(value)).toBe(false));
});

it('refreshes only old device fixes, including legacy device fixes without a timestamp', () => {
  const device = { latitude: 45, longitude: -93, label: 'Minneapolis', source: 'device' as const };
  const now = Date.now();
  expect(needsDeviceFix(device)).toBe(true);
  expect(needsDeviceFix({ ...device, fixedAt: now - DEVICE_FIX_MAX_AGE }, now)).toBe(true);
  expect(needsDeviceFix({ ...device, fixedAt: now - DEVICE_FIX_MAX_AGE + 1 }, now)).toBe(false);
  expect(needsDeviceFix({ ...device, fixedAt: now + 1 }, now)).toBe(true);
  expect(needsDeviceFix({ ...device, source: 'search' })).toBe(false);
  expect(needsDeviceFix(null)).toBe(false);
});
