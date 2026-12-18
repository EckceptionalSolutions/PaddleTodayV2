import { describe, expect, it } from 'vitest';
import { deviceFixDescription, locationDescription, hasValidLocationCoordinates, needsDeviceFix, DEVICE_FIX_MAX_AGE } from './location';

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

it('shows time and accuracy for device fixes and leaves planning cities alone', () => {
  const fixedAt = Date.now() - 60_000;
  const device = { latitude: 45, longitude: -93, label: 'Minneapolis', source: 'device' as const, fixedAt };
  const clock = new Date(fixedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  expect(locationDescription(device, 'ready')).toContain('Minneapolis · Device · ');
  expect(deviceFixDescription(device, 'ready')).toContain(clock);
  expect(deviceFixDescription({ ...device, approximate: true }, 'ready')).toContain('Approximate');
  expect(deviceFixDescription({ ...device, approximate: true }, 'error')).toContain('Last known, approximate');
  expect(deviceFixDescription({ ...device, fixedAt: undefined }, 'ready')).toBe('Last known');
  expect(locationDescription({ ...device, source: 'search' }, 'ready')).toBe('Minneapolis');
});
