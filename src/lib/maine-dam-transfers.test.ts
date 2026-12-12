import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { expect, it, vi } from 'vitest';
import { publicRivers } from '../data/rivers';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { getRiverBySlug, listAllRiversForAudit, listRiverGroups, WITHHELD_ROUTE_SLUGS } from './rivers';
import { loadBuildRouteGeometry, loadRouteGeometry } from '../server/routes/river-geometry';
import { handleRiverTripPack } from '../server/routes/trip-pack';
import { acceptsRouteGeometry } from './route-geometry-review-holds.js';

const cases = [
  ['androscoggin-river-hanover-mexico', 'Rumford Falls', 44.48727, 44.55536],
  ['androscoggin-river-mexico-rumford', 'Rumford Falls', 44.51516, 44.55536],
  ['androscoggin-river-turner-durham', 'Deer Rips', 44.2573, 44.014],
  ['penobscot-river-t3r11-medway', 'Dolby', 45.8761, 45.61483],
] as const;

it.each(cases)('retains the original endpoints but withholds %s across every public route collection', (slug, barrier, start, end) => {
  const source = listAllRiversForAudit().find(route => route.slug === slug);
  expect(source?.putIn?.latitude).toBe(start);
  expect(source?.takeOut?.latitude).toBe(end);
  expect(source?.safetyProfile?.reviewStatus).toBe('needs_review');
  expect(source?.safetyProfile?.hazards).toContain('portage');
  expect(routeAccessReviewHolds[slug]).toContain(barrier);
  expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
  expect(publicRivers.some(r => r.slug === slug)).toBe(false);
  expect(getRiverBySlug(slug) === undefined).toBe(true);
  expect(listRiverGroups().some(group => group.routes.some(r => r.slug === slug))).toBe(false);
});

it.each(cases)('rejects cached lines and trip exports for %s', async slug => {
  expect(acceptsRouteGeometry(slug, { properties: { fullRouteReviewedOn: '2026-09-05' } })).toBe(false);
  expect(await loadRouteGeometry(slug) === null).toBe(true);
  expect(await loadBuildRouteGeometry(slug) === null).toBe(true);
  const file = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ properties: { geometryReviewStatus: 'withheld' }, geometry: null });
  for (const path of ['canonical-river-geometries/states/maine', 'explore-map-overview']) {
    expect(readFileSync('public/data/' + path + '.json', 'utf8').includes(slug)).toBe(false);
  }
  for (const format of ['gpx', 'ics'] as const) {
    for (const query of ['', '?putin=' + slug + '-put-in&takeout=' + slug + '-take-out']) {
      const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
      await handleRiverTripPack(new URL('https://example.test/api/rivers/' + slug + '/trip.' + format + query),
        response, 'test', true, slug, format);
      expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
    }
  }
});

it('keeps the distinct neighboring planning reaches in the catalog', () => {
  for (const slug of ['androscoggin-river-hanover-bethel', 'west-branch-penobscot-river-t3r11-t2r10']) {
    expect(getRiverBySlug(slug)?.slug).toBe(slug);
  }
});
