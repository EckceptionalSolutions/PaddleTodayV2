import type { ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { listRoutePageConsolidations } from '../data/route-page-consolidations';
import { getRiverBySlug, listAllRiversForAudit, listRiverGroups, WITHHELD_ROUTE_SLUGS } from './rivers';
import { acceptsRouteGeometry } from './route-geometry-review-holds.js';
import { loadBuildRouteGeometry, loadRouteGeometry } from '../server/routes/river-geometry';
import { handleRiverTripPack } from '../server/routes/trip-pack';

const reaches = [
  ['salmon-river-stanley-rough-creek', 'takeOut'],
  ['salmon-river-rough-creek-yankee-fork', 'putIn'],
] as const;

it.each(reaches)('excludes the unverified Rough Creek access in %s', (slug, side) => {
  const route = listAllRiversForAudit().find(r => r.slug === slug)!;
  expect(route[side]).toMatchObject({ latitude: 44.256582, longitude: -114.856228 });
  expect(route[side]?.name).toContain('Informal');
  expect(route.safetyProfile?.reviewStatus).toBe('needs_review');
  expect(routeAccessReviewHolds[slug]).toMatch(/0414-04-164.*designated/);
  expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
  expect(getRiverBySlug(slug)).toBeUndefined();
  expect(listRiverGroups().some(group => group.routes.some(r => r.slug === slug))).toBe(false);
  expect(listRoutePageConsolidations().some(r => r.slug === slug)).toBe(false);
});

it.each(reaches)('rejects previous lines and exports for %s with the original landing IDs', async slug => {
  const route = listAllRiversForAudit().find(r => r.slug === slug)!;
  const [start, end] = route.accessPoints!;
  expect(acceptsRouteGeometry(slug, { properties: { fullRouteReviewedOn: '2026-09-05' } })).toBe(false);
  expect(await loadRouteGeometry(slug)).toBeNull();
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  const asset = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
  expect(JSON.parse(readFileSync(asset, 'utf8'))).toMatchObject({ properties: { geometryReviewStatus: 'withheld' }, geometry: null });
  for (const file of ['canonical-river-geometries/states/idaho', 'explore-map-overview']) {
    expect(readFileSync('public/data/' + file + '.json', 'utf8').includes(slug)).toBe(false);
  }
  for (const format of ['gpx', 'ics'] as const) {
    const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
    const url = new URL('https://example.test/api/rivers/' + slug + '/trip.' + format);
    url.search = new URLSearchParams({ putin: start.id, takeout: end.id }).toString();
    await handleRiverTripPack(url, response, 'fixture', true, slug, format);
    expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
  }
});

it('keeps the independent Stanley and Yankee Fork routes without an informal access point', () => {
  for (const slug of ['salmon-river-stanley-sunbeam', 'salmon-river-sunbeam-torreys-hole']) {
    const route = getRiverBySlug(slug)!;
    expect(route.slug).toBe(slug);
    expect(route.accessPoints?.some(point => point.name.includes('Rough Creek'))).toBe(false);
  }
});
