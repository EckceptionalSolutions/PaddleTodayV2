import type { ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { riverbank, southHoricon, schroonGpxPaths } from '../data/routes/schroon-holds.js';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { publicRivers } from '../data/rivers';
import { getRiverBySlug, listAllRiversForAudit, WITHHELD_ROUTE_SLUGS } from './rivers';
import { acceptsRouteGeometry } from './route-geometry-review-holds.js';
import { loadBuildRouteGeometry, loadRouteGeometry } from '../server/routes/river-geometry';
import { handleRiverTripPack } from '../server/routes/trip-pack';

it.each([southHoricon, riverbank])('keeps %s out of maps, recommendations and old exports', async slug => {
  const route = listAllRiversForAudit().find(r => r.slug === slug)!;
  expect(route.safetyProfile?.reviewStatus).toBe('needs_review');
  expect(routeAccessReviewHolds[slug]).toContain('Starbuckville Dam');
  expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
  expect(publicRivers.some(r => r.slug === slug)).toBe(false);
  expect(getRiverBySlug(slug)).toBeUndefined();
  expect(acceptsRouteGeometry(slug, {})).toBe(false);
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  expect(await loadRouteGeometry(slug)).toBeNull();
  const file = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ geometry: null, properties: { geometryReviewStatus: 'withheld' } });
  for (const bundle of ['canonical-river-geometries/states/new-york', 'explore-map-overview']) {
    expect(readFileSync('public/data/' + bundle + '.json', 'utf8').includes(slug)).toBe(false);
  }
  const links = schroonGpxPaths(slug);
  expect(links).toHaveLength(slug === riverbank ? 4 : 2);
  for (const link of links) {
    for (const format of ['ics', 'gpx'] as const) {
      const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
      await handleRiverTripPack(new URL(link.replace('trip.gpx', 'trip.' + format), 'https://example.test'), response, 'test', true, slug, format);
      expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
    }
  }
});

it('preserves the separate Schroon routes', () => {
  expect(getRiverBySlug('schroon-river-schroon-falls-schroon-lake')).toBeDefined();
  expect(getRiverBySlug('schroon-river-warrensburg-thurman-station')).toBeDefined();
});
