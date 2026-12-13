import type { ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { westForkGpxPaths, westForkSlug } from '../data/routes/bruneau-holds.js';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { publicRivers } from '../data/rivers';
import { getRiverBySlug, listAllRiversForAudit, listRiverGroups, WITHHELD_ROUTE_SLUGS } from './rivers';
import { acceptsRouteGeometry } from './route-geometry-review-holds.js';
import { loadBuildRouteGeometry, loadRouteGeometry } from '../server/routes/river-geometry';
import { handleRiverTripPack } from '../server/routes/trip-pack';

const slug = 'west-fork-bruneau-rowland-indian-hot-springs';

it('preserves the disputed Indian Hot Springs pin only for review and excludes the West Fork trip', () => {
  const route = listAllRiversForAudit().find(r => r.slug === slug)!;
  expect(route.takeOut).toMatchObject({ latitude: 42.58055, longitude: -115.63722 });
  expect(route.safetyProfile?.reviewStatus).toBe('needs_review');
  expect(routeAccessReviewHolds[slug]).toContain('Indian Hot Springs');
  expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
  expect(publicRivers.some(r => r.slug === slug)).toBe(false);
  expect(getRiverBySlug(slug)).toBeUndefined();
  expect(listRiverGroups().some(group => group.routes.some(r => r.slug === slug))).toBe(false);
  for (const neighbor of ['bruneau-indian-hot-springs-bruneau', 'jarbidge-river-murphy-bruneau']) {
    expect(getRiverBySlug(neighbor)?.slug).toBe(neighbor);
  }
});

it('rejects stale West Fork lines and leaves a withdrawal notice at the existing geometry URL', async () => {
  expect(acceptsRouteGeometry(slug, { properties: { fullRouteReviewedOn: '2026-09-05' } })).toBe(false);
  expect(await loadRouteGeometry(slug)).toBeNull();
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  const asset = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
  expect(JSON.parse(readFileSync(asset, 'utf8'))).toMatchObject({
    properties: { routeId: slug, geometryReviewStatus: 'withheld', geometryReviewReason: routeAccessReviewHolds[slug] },
    geometry: null,
  });
  for (const file of ['canonical-river-geometries/states/idaho', 'explore-map-overview']) {
    expect(readFileSync('public/data/' + file + '.json', 'utf8').includes(slug)).toBe(false);
  }
});

it.each(['gpx', 'ics'] as const)('rejects default and explicit West Fork %s export links', async format => {
  const [start, end] = listAllRiversForAudit().find(r => r.slug === slug)!.accessPoints!;
  const url = new URL('https://example.test/api/rivers/' + slug + '/trip.' + format);
  for (const query of ['', new URLSearchParams({ putin: start.id, takeout: end.id }).toString()]) {
    url.search = query;
    if (format === 'gpx') {
      expect(westForkSlug).toBe(slug);
      expect(westForkGpxPaths[query ? 1 : 0]).toBe(url.pathname + url.search);
    }
    const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
    await handleRiverTripPack(url, response, 'fixture', true, slug, format);
    expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
  }
});
