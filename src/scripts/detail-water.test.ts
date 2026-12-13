import { expect, it } from 'vitest';
import { detailWaterTemperature } from './detail-water.js';

const now = Date.parse('2026-12-12T17:00:00Z');
const hour = 3600000;
const water = (waterTempF: number, age = 0) => ({
  waterTempF, waterTempObservedAt: new Date(now - age * hour).toISOString(),
});
const gauge = water(70, 1);
const trip = (f: number, age = 0) => ({ gauge, winterTrip: { representative: true, water: water(f, age) } });

it('labels unverified readings while current and after expiry', () => {
  const result = { ...trip(38), winterTrip: { ...trip(38).winterTrip, waterUnverified: true } };
  expect(detailWaterTemperature(result, now)).toBe('Unverified · 38°F');
  expect(detailWaterTemperature(result, now + 25 * hour)).toContain('Unverified · Last measured 38°F');
});

it('shows the sample used for the call even if the raw gauge is older or missing', () => {
  expect(detailWaterTemperature(trip(38), now)).toBe('38°F');
  expect(detailWaterTemperature({ ...trip(70), gauge: water(38, 1) }, now)).toBe('70°F');
  expect(detailWaterTemperature({ ...trip(38), gauge: null }, now)).toBe('38°F');
  expect(detailWaterTemperature({ gauge, winterTrip: { representative: true, water: null } }, now)).toBeNull();
  expect(detailWaterTemperature({ gauge }, now)).toBe('70°F');
  expect(detailWaterTemperature({ gauge, winterTrip: { representative: false, water: gauge } }, now))
    .toBe('Station only · 70°F');
});

it('labels old or expired evidence and rejects future, invalid and week-old-plus readings', () => {
  expect(detailWaterTemperature(trip(38, 25), now)).toBe('Last measured 38°F on 2026-12-11 UTC');
  expect(detailWaterTemperature({ ...trip(38), winterValidUntil: new Date(now).toISOString() }, now))
    .toBe('Last measured 38°F on 2026-12-12 UTC');
  for (const result of [trip(38, 169), trip(38, -1), trip(NaN), trip(-9999), trip(125)]) {
    expect(detailWaterTemperature(result, now)).toBeNull();
  }
});

it('avoids rounding across the water bands', () => {
  expect(detailWaterTemperature(trip(40.01), now)).toBe('above 40°F');
  expect(detailWaterTemperature(trip(59.99), now)).toBe('below 60°F');
  expect(detailWaterTemperature(trip(64.99), now)).toBe('below 65°F');
});
