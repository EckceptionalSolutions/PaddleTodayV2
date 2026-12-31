import type { ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { newJerseyRoutes } from '../data/routes/new-jersey';
import { getRiverBySlug, listRiverGroups, WITHHELD_ROUTE_SLUGS } from './rivers';
import { loadBuildRouteGeometry, loadRouteGeometry } from '../server/routes/river-geometry';
import { handleRiverTripPack } from '../server/routes/trip-pack';
import { offlineReview } from '../../apps/mobile/src/lib/offline-trip-review';

const routes = newJerseyRoutes.filter(route => route.accessPoints?.some(p => p.id === 'rancocas-hainesport'));

it('identifies both uses of the North Branch point labeled as Hainesport Launch', () => {
  expect(routes.map(r => r.slug).sort()).toEqual([
    'rancocas-creek-hainesport-mount-holly', 'rancocas-creek-iron-works-hainesport',
  ]);
});

for (const { slug, accessPoints = [], safetyProfile, statusText } of routes) {
  it('keeps ' + slug + ' out of planning, groups and maps', async () => {
    expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
    expect(safetyProfile?.reviewStatus).toBe('needs_review');
    expect(statusText).toContain('South Branch');
    expect(getRiverBySlug(slug) === undefined).toBe(true);
    expect(listRiverGroups().some(group => group.routes.some(route => route.slug === slug))).toBe(false);
    expect(await loadRouteGeometry(slug) === null).toBe(true);
    expect(await loadBuildRouteGeometry(slug) === null).toBe(true);
    const file = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
      properties: { geometryReviewStatus: 'withheld' }, geometry: null,
    });
    for (const path of ['canonical-river-geometries/states/new-jersey', 'explore-map-overview']) {
      expect(readFileSync('public/data/' + path + '.json', 'utf8').includes(slug)).toBe(false);
    }
  });

  it.each(['ics', 'gpx'] as const)('blocks saved %s links for all sections of ' + slug, async format => {
    const queries = [''];
    for (const [i, from] of accessPoints.entries()) {
      for (const to of accessPoints.slice(i + 1)) {
        queries.push('?putin=' + from.id + '&takeout=' + to.id);
        expect(offlineReview({ routeSlug: slug, putInId: from.id, takeOutId: to.id })).toBe('withdrawn');
      }
    }
    for (const query of queries) {
      const url = new URL('https://example.test/api/rivers/' + slug + '/trip.' + format + query);
      if (format === 'ics') {
        url.searchParams.set('start', '2027-05-01T13:00:00Z');
        url.searchParams.set('end', '2027-05-01T22:00:00Z');
      }
      const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
      await handleRiverTripPack(url, response, 'test', true, slug, format);
      expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
    }
  });
}
