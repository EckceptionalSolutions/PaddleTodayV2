import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { expect, it, vi } from 'vitest';
import { listRoutePageConsolidations } from '../data/route-page-consolidations';
import { publicRivers } from '../data/rivers';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { getRiverBySlug, listAllRiversForAudit, listRiverGroups, listScoredRivers, WITHHELD_ROUTE_SLUGS } from './rivers';
import { loadBuildRouteGeometry, loadRouteGeometry } from '../server/routes/river-geometry';
import { handleRiverTripPack } from '../server/routes/trip-pack';
import { acceptsRouteGeometry, routeGeometryReviewHolds } from './route-geometry-review-holds.js';

const cases = [
  ['russian-river-healdsburg-mirabel', 'Mirabel Dam', 38.60392, 38.50001],
  ['russian-river-wohler-mirabel', 'Mirabel Dam', 38.50741, 38.50001],
  ['russian-river-mirabel-steelhead', 'Mirabel Dam', 38.50001, 38.5],
  ['russian-river-mirabel-sunset', 'Mirabel Dam', 38.50001, 38.50366],
  ['russian-river-mirabel-forestville', 'Mirabel Dam', 38.50001, 38.5107],
  ['russian-river-mirabel-guerneville', 'Mirabel Dam', 38.50001, 38.5003206],
  ['russian-river-healdsburg-steelhead', 'Mirabel Dam', 38.60392, 38.5],
  ['russian-river-healdsburg-sunset', 'Mirabel Dam', 38.60392, 38.50366],
  ['russian-river-healdsburg-forestville', 'Mirabel Dam', 38.60392, 38.5107],
  ['russian-river-healdsburg-guerneville', 'Mirabel Dam', 38.60392, 38.5003206],
  ['russian-river-wohler-steelhead', 'Mirabel Dam', 38.50741, 38.5],
  ['russian-river-wohler-sunset', 'Mirabel Dam', 38.50741, 38.50366],
  ['russian-river-wohler-forestville', 'Mirabel Dam', 38.50741, 38.5107],
  ['russian-river-wohler-guerneville', 'Mirabel Dam', 38.50741, 38.5003206],
  ['russian-river-healdsburg-monte-rio-planning', 'Mirabel Dam', 38.60392, 38.4672],
  ['russian-river-alexander-monte-rio', 'Mirabel Dam', 38.65867, 38.4672],
  ['russian-river-del-rio-monte-rio', 'Mirabel Dam', 38.62, 38.4672],
  ['russian-river-asti-monte-rio', 'Mirabel Dam', 38.764574, 38.4672],
  ['russian-river-cloverdale-monte-rio', 'Mirabel Dam', 38.82307, 38.4672],
  ['iowa-river-tailwater-east-sturgis-ferry', 'Burlington Street Dam', 41.720904434727316, 41.64132],
  ['iowa-river-marengo-amana', 'Amana Millrace Diversion Dam', 41.813, 41.7884],
  ['oatka-creek-mumford-scottsville', 'Sabin', 42.996981480623, 43.0184697],
  ['south-fork-catawba-mcadenville-cramerton', 'McAdenville Dam', 35.2636648, 35.2368443],
  ['pawcatuck-river-bradford-westerly', 'Potter Hill Dam', 41.406433, 41.375],
  ['pawcatuck-river-bradford-main-street', 'Potter Hill Dam', 41.406433, 41.37514],
  ['wood-river-switch-bradford', 'Woodville Dam', 41.4935, 41.406433],
  ['wood-river-switch-westerly', 'Potter Hill Dam', 41.4935, 41.375],
  ['merrimack-river-sewalls-falls-ferry-street', 'Garvins Falls', 43.270359, 43.1282927],
  ['merrimack-river-everett-arena-ferry-street', 'Garvins Falls', 43.2096002, 43.1282927],
  ['merrimack-river-sewalls-bow', 'Garvins Falls', 43.270359, 43.130415],
  ['merrimack-river-boscawen-bow', 'Garvins Falls', 43.363534, 43.130415],
  ['merrimack-river-boscawen-lambert-park', 'Garvins Falls', 43.363534, 43.100449],
  ['merrimack-river-intervale-bow', 'Garvins Falls', 43.353121, 43.130415],
  ['merrimack-river-intervale-lambert-park', 'Garvins Falls', 43.353121, 43.100449],
  ['merrimack-river-sewalls-lambert-park', 'Garvins Falls', 43.270359, 43.100449],
  ['penobscot-river-medway-lincoln', 'Mattaseunk', 45.61483, 45.34172],
  ['penobscot-river-lincoln-passadumkeag', 'West Enfield', 45.34172, 45.18585],
  ['penobscot-river-medway-greenbush', 'Mattaseunk', 45.61483, 45.05796],
  ['androscoggin-river-hanover-mexico', 'Rumford Falls', 44.48727, 44.55536],
  ['androscoggin-river-mexico-rumford', 'Rumford Falls', 44.51516, 44.55536],
  ['androscoggin-river-turner-durham', 'Deer Rips', 44.2573, 44.014],
  ['penobscot-river-t3r11-medway', 'Dolby', 45.8761, 45.61483],
] as const;

it('keeps the trips clear of Mirabel Dam available and removes the spill-response pin from public access', () => {
  expect(getRiverBySlug('russian-river-healdsburg-wohler')).toBeDefined();
  expect(getRiverBySlug('russian-river-steelhead-sunset')).toBeDefined();
  for (const route of publicRivers.filter(r => r.riverId === 'russian-river-california')) {
    for (const point of [route.putIn, route.takeOut, ...(route.accessPoints ?? [])]) {
      expect(point?.latitude === 38.50001 && point?.longitude === -122.88607, route.slug).toBe(false);
    }
  }
});

it.each(cases)('retains the original endpoints but withholds %s across every public route collection', (slug, barrier, start, end) => {
  const source = listAllRiversForAudit().find(route => route.slug === slug);
  expect(source?.putIn?.latitude).toBe(start);
  expect(source?.takeOut?.latitude).toBe(end);
  expect(source?.safetyProfile?.reviewStatus).toBe('needs_review');
  expect(source?.safetyProfile?.hazards).toContain('portage');
  expect(routeAccessReviewHolds[slug]).toContain(barrier);
  expect(WITHHELD_ROUTE_SLUGS.has(slug)).toBe(true);
  expect(listRoutePageConsolidations().some(route => route.slug === slug)).toBe(false);
  expect(publicRivers.some(r => r.slug === slug)).toBe(false);
  expect(listScoredRivers().some(r => r.slug === slug)).toBe(false);
  expect(getRiverBySlug(slug) === undefined).toBe(true);
  expect(listRiverGroups().some(group => group.routes.some(r => r.slug === slug))).toBe(false);
});

it.each(cases)('rejects cached lines and trip exports for %s', async slug => {
  expect(acceptsRouteGeometry(slug, { properties: { fullRouteReviewedOn: '2026-09-05' } })).toBe(false);
  expect(await loadRouteGeometry(slug) === null).toBe(true);
  expect(await loadBuildRouteGeometry(slug) === null).toBe(true);
  const file = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ properties: { geometryReviewStatus: 'withheld' }, geometry: null });
  const state = listAllRiversForAudit().find(route => route.slug === slug)!.state.toLowerCase().replaceAll(' ', '-');
  for (const path of [`canonical-river-geometries/states/${state}`, 'explore-map-overview']) {
    expect(readFileSync('public/data/' + path + '.json', 'utf8').includes(slug)).toBe(false);
  }
  const source = listAllRiversForAudit().find(route => route.slug === slug)!;
  const pair = new URLSearchParams({
    putin: source.putIn?.id || slug + '-put-in',
    takeout: source.takeOut?.id || slug + '-take-out',
  });
  for (const format of ['gpx', 'ics'] as const) {
    for (const query of ['', '?' + pair, '?putin=&takeout=']) {
      const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
      await handleRiverTripPack(new URL('https://example.test/api/rivers/' + slug + '/trip.' + format + query),
        response, 'test', true, slug, format);
      expect(response.writeHead).toHaveBeenCalledWith(404, expect.any(Object));
    }
  }
});

it('keeps South Lincoln to Howland as a staged plan without a continuous line across the dam', async () => {
  const slug = 'penobscot-river-lincoln-howland';
  const route = getRiverBySlug(slug);
  expect(route?.putIn).toMatchObject({ name: 'South Lincoln Boat Launch', latitude: 45.34172, longitude: -68.56991 });
  expect(route?.logistics?.distanceLabel).toContain('9.6 river-mile span');
  expect(route?.summary).toContain('Merrill Brook');
  const reason = routeGeometryReviewHolds.get(slug);
  expect(reason).toContain('ends near Merrill Brook, short of Howland');
  expect(reason).toContain('carry around West Enfield Dam');
  const feature = JSON.parse(readFileSync('public/data/canonical-river-geometries/routes/' + slug + '.json', 'utf8'));
  expect(feature).toMatchObject({ geometry: null, properties: { geometryReviewStatus: 'withheld', geometryReviewReason: reason } });
  expect(await loadRouteGeometry(slug) === null).toBe(true);
  expect(acceptsRouteGeometry(slug, {})).toBe(false);
  const response = { writeHead: vi.fn(), end: vi.fn() } as unknown as ServerResponse;
  await handleRiverTripPack(new URL('https://example.test/api/rivers/' + slug + '/trip.gpx'), response, 'test', true, slug, 'gpx');
  expect(response.writeHead).toHaveBeenCalledWith(409, expect.any(Object));
});

it('keeps the distinct neighboring planning reaches in the catalog', () => {
  for (const slug of ['merrimack-river-intervale-sewalls-falls', 'merrimack-river-bow-lambert-park', 'merrimack-river-ferry-street-lambert-park', 'androscoggin-river-hanover-bethel', 'west-branch-penobscot-river-t3r11-t2r10']) {
    expect(getRiverBySlug(slug)?.slug).toBe(slug);
  }
});

it('names all three Brushy Creek portages in the guide and track warning', () => {
  const slug = 'brushy-creek-chisholm-trail-red-bud';
  const reason = routeGeometryReviewHolds.get(slug);
  const route = getRiverBySlug(slug)!;
  expect(route.safetyProfile?.hazards).toContain('portage');
  for (const obstacle of ['Summit Street / Lee Street', 'Veterans Park Dam', 'Lance Lane']) {
    expect(reason).toContain(obstacle);
    expect(route.safetyProfile?.safetyNotes.join(' ')).toContain(obstacle);
  }
});

it.each([
  ['willimantic-river-commuter-route-66', 'connecticut', 'Eagleville Dam'],
  ['brushy-creek-chisholm-trail-red-bud', 'texas', 'three portages'],
  ['west-fork-white-river-henderson-ford-paragon', 'indiana', 'Burnett Landing'],
])('blocks the old %s track on the guide and maps even if a cached file claims review', async (slug, state, warning) => {
  const reason = routeGeometryReviewHolds.get(slug);
  expect(reason).toContain(warning);
  expect(getRiverBySlug(slug)?.embedAccessNotice?.message).toBe(reason);
  expect(acceptsRouteGeometry(slug, { properties: { fullRouteReviewedOn: '2026-12-28' } })).toBe(false);
  expect(await loadRouteGeometry(slug)).toBeNull();
  const file = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
    geometry: null, properties: { geometryReviewStatus: 'withheld', geometryReviewReason: reason },
  });
  for (const map of [`canonical-river-geometries/states/${state}.json`, 'explore-map-overview.json']) {
    const data = JSON.parse(readFileSync('public/data/' + map, 'utf8'));
    expect(data.features.some((feature: { properties: { routeId: string } }) => feature.properties.routeId === slug)).toBe(false);
  }
});

it('keeps Lane City Dam out of the FM 960 track and uses the full LCRA span', async () => {
  const slug = 'colorado-river-fm960-hollywood-bottom';
  const route = getRiverBySlug(slug)!;
  expect(route.putIn).toMatchObject({ latitude: 29.335611, longitude: -96.197889 });
  expect(route.takeOut).toMatchObject({ latitude: 29.161611, longitude: -96.042861 });
  expect(route.accessPoints?.map(p => p.mileFromStart)).toEqual([0, 24]);
  expect(route.logistics?.distanceLabel).toContain('24 river miles');
  expect(route.profile.requiredAccessCheck).toContain('river-right portage');
  expect(route.safetyProfile?.hazards).toEqual(expect.arrayContaining(['dam', 'portage', 'mandatory_takeout']));
  expect(routeGeometryReviewHolds.get(slug)).toContain('Lane City Dam');
  expect(acceptsRouteGeometry(slug, { properties: { fullRouteReviewedOn: '2026-12-27' } })).toBe(false);
  expect(await loadRouteGeometry(slug)).toBeNull();
  const file = 'public/data/canonical-river-geometries/routes/' + slug + '.json';
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
    geometry: null, properties: { geometryReviewStatus: 'withheld', geometryReviewReason: routeGeometryReviewHolds.get(slug) },
  });
  const texas = JSON.parse(readFileSync('public/data/canonical-river-geometries/states/texas.json', 'utf8'));
  expect(texas.unmatchedRouteIds).toContain(slug);
  const overview = JSON.parse(readFileSync('public/data/explore-map-overview.json', 'utf8'));
  for (const asset of [texas, overview]) {
    expect(asset.features).not.toContainEqual(expect.objectContaining({
      properties: expect.objectContaining({ routeId: slug }),
    }));
  }
});
