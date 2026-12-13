import type { ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { publicRivers } from '../data/rivers';
import { getRiverBySlug, listAllRiversForAudit, listRiverGroups, WITHHELD_ROUTE_SLUGS } from './rivers';
import { loadBuildRouteGeometry, loadRouteGeometry } from '../server/routes/river-geometry';
import { handleRiverTripPack } from '../server/routes/trip-pack';

const slug = 'grass-river-pyrites-canton';

it('keeps the downstream DEC site for research only, outside public routes and group recommendations', () => {
  const route = listAllRiversForAudit().find(r => r.slug === slug);
  expect(route?.takeOut).toMatchObject({ latitude: 44.621358, longitude: -75.226687 });
  expect(route?.safetyProfile?.reviewStatus).toBe('needs_review');
  expect(routeAccessReviewHolds[slug]).toContain('below the village');
  expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
  expect(publicRivers.some(r => r.slug === slug)).toBe(false);
  expect(getRiverBySlug(slug) === undefined).toBe(true);
  expect(listRiverGroups().some(group => group.routes.some(r => r.slug === slug))).toBe(false);
  expect(getRiverBySlug('grass-river-degrasse-pyrites')?.slug).toBe('grass-river-degrasse-pyrites');
});

it('withdraws the route line even when older asset directories are still present', async () => {
  expect(await loadRouteGeometry(slug) === null).toBe(true);
  expect(await loadBuildRouteGeometry(slug) === null).toBe(true);
  const file = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ properties: { geometryReviewStatus: 'withheld' }, geometry: null });
  for (const path of ['canonical-river-geometries/states/new-york', 'explore-map-overview']) {
    expect(readFileSync('public/data/' + path + '.json', 'utf8').includes(slug)).toBe(false);
  }
});

it.each(['ics', 'gpx'] as const)('blocks old %s export links, including explicit access IDs', async format => {
  for (const query of ['', '?putin=' + slug + '-put-in&takeout=' + slug + '-take-out']) {
    const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
    await handleRiverTripPack(new URL('https://example.test/api/rivers/' + slug + '/trip.' + format + query),
      response, 'test', true, slug, format);
    expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
  }
});
