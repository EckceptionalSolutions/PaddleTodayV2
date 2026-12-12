import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { routeAccessPoints } from '@paddletoday/api-contract';
import { getRiverBySlug } from './rivers';
import { availableGpxSegments, prepareGpxTrace } from './gpx-segments';

// Wisconsin Trail Guide BB1 p. 3 lists Station Rapids immediately before
// Winneboujou. WI DNR canoe launch 1667 independently locates the landing.
const landing = { latitude: 46.51654, longitude: -91.60344 };
const launch = { latitude: 46.51652794, longitude: -91.60358084 };
const offset = (lat: number, lon: number) =>
  Math.hypot((lat - launch.latitude) * 111200, (lon - launch.longitude) * 76600);

it.each([
  ['bois-brule-river-stones-winneboujou', 'takeOut'],
  ['bois-brule-river-winneboujou-bois-brule', 'putIn'],
] as const)('uses Winneboujou for the landing, directions and GPX on %s', (slug, side) => {
  const river = getRiverBySlug(slug)!;
  expect(river[side]).toMatchObject(landing);
  if (side === 'putIn') expect(river).toMatchObject(landing);
  const points = routeAccessPoints(river);
  expect(points).toHaveLength(2);
  const idx = side === 'putIn' ? 0 : 1;
  expect(points[idx]).toMatchObject({ ...landing, name: 'Winneboujou Landing' });
  expect(offset(landing.latitude, landing.longitude)).toBeLessThan(15);
  const feature = JSON.parse(readFileSync('public/data/canonical-river-geometries/routes/' + slug + '.json', 'utf8'));
  expect(availableGpxSegments(river, feature)).toEqual([[points[0].id, points[1].id]]);
  const trace = prepareGpxTrace(slug, feature)([landingPoint(points[0]), landingPoint(points[1])])!;
  const [lon, lat] = trace.coordinates.at(idx === 0 ? 0 : -1)!;
  expect(offset(lat, lon)).toBeLessThan(30);
});

function landingPoint(point: ReturnType<typeof routeAccessPoints>[number]) {
  return { latitude: point.latitude!, longitude: point.longitude! };
}
