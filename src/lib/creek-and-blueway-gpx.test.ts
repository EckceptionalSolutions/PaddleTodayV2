import type { ServerResponse } from 'node:http';
import { expect, it, vi } from 'vitest';
import { handleRiverTripPack } from '../server/routes/trip-pack';
import { routeAccessPoints } from '@paddletoday/api-contract';
import { getRiverBySlug, WITHHELD_ROUTE_SLUGS } from './rivers';
import { availableGpxSegments, gpxSegment, prepareGpxTrace } from './gpx-segments';
import { canonicalRiverRouteLineFromFeature } from './canonical-river-geometries.js';
import { loadBuildRouteGeometry } from '../server/routes/river-geometry';

async function reviewedTrack(slug: string) {
  const river = getRiverBySlug(slug)!;
  const [start, finish] = routeAccessPoints(river);
  const feature = (await loadBuildRouteGeometry(slug))!;
  const line = gpxSegment(prepareGpxTrace(slug, feature), start, finish)!.coordinates;
  expect(canonicalRiverRouteLineFromFeature(feature, [start, finish])!.geometry.coordinates).toEqual(line);
  const old = { ...feature, properties: { routeId: slug } };
  expect(availableGpxSegments(river, old)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(old, [start, finish])).toBeNull();
  return { line, finish, start };
}

it('rounds the Cox Creek point before entering Warehouse Creek', async () => {
  const { line } = await reviewedTrack('kent-island-thompson-warehouse-creek-trail');
  const turn = line.findIndex(([x, y]) => x < -76.315 && y < 38.942);
  expect(turn).toBeGreaterThan(0);
  expect(line.slice(turn).some(([x, y]) => x < -76.327 && y < 38.947)).toBe(true);
  expect(line.at(-1)![1]).toBeCloseTo(38.95652, 4);
});

it.each([
  ['merrill-game-management', 6.3], ['merrill-big-creek', 17.9], ['merrill-wilkerson-ferry', 19.5],
  ['game-management-big-creek', 11.6], ['game-management-wilkerson-ferry', 13.3], ['big-creek-wilkerson-ferry', 1.7],
] as const)('keeps the %s track on the same downstream reach as its mileage', async (reach, miles) => {
  const { line, start, finish } = await reviewedTrack('pascagoula-river-' + reach);
  expect(finish.mileFromStart).toBe(miles);
  if (reach.startsWith('merrill')) expect(start.latitude).toBeCloseTo(30.97687, 4);
  const length = line.slice(1).reduce((total, [x, y], i) =>
    total + Math.hypot((x - line[i][0]) * 59.4, (y - line[i][1]) * 69.0), 0);
  expect(Math.abs(length - miles)).toBeLessThan(0.12);
  if (reach !== 'big-creek-wilkerson-ferry' && reach !== 'merrill-game-management') {
    // The through routes must pass under the bridge without using it as a landing.
    expect(line.some(([x, y]) => Math.abs(x + 88.77224) < 0.001 && Math.abs(y - 30.87848) < 0.002)).toBe(true);
  }
});

it.each(['merrill-hwy26', 'game-management-hwy26', 'hwy26-big-creek', 'hwy26-wilkerson-ferry', 'hwy26-river-park'])(
  'does not direct paddlers to the highway bridge for %s', async reach => {
    const slug = 'pascagoula-river-' + reach;
    expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
    expect(getRiverBySlug(slug)).toBeUndefined();
    expect(await loadBuildRouteGeometry(slug)).toBeNull();
    const pair = new URLSearchParams({ putin: slug + '-put-in', takeout: slug + '-take-out' });
    for (const query of ['', '?' + pair]) {
      const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
      const url = new URL('/api/rivers/' + slug + '/trip.gpx' + query, 'https://example.test');
      await handleRiverTripPack(url, response, 'test', true, slug, 'gpx');
      expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
    }
  },
);
