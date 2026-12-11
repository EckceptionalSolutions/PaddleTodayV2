import { expect, it } from 'vitest';
import { distanceMiles } from '@paddletoday/api-contract';
import { nearestMapPoints } from './nearest-map-points';

it('retains the first twelve nearest markers in stable distance order', () => {
  const location = { latitude: 0, longitude: 0 };
  const points = Array.from({ length: 50 }, (_, i) => ({
    id: String(i), label: String(i), latitude: 0, longitude: i % 6,
  }));
  for (const rows of [[], points.slice(0, 4), points, [...points, { ...points[0], latitude: NaN }]]) {
    const expected = [...rows].sort((a, b) =>
      distanceMiles(0, 0, a.latitude, a.longitude) - distanceMiles(0, 0, b.latitude, b.longitude)).slice(0, 12);
    expect(nearestMapPoints(rows, location)).toEqual(expected);
  }
});
