import type { ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { heldGeometryIds } from '../data/generated/held-geometry-ids.js';
import { expect, it } from 'vitest';
import { acceptsRouteGeometry, pendingTraceMarker } from './route-geometry-review-holds.js';
import { previousGpxPair, previousGpxPairs, tripGpxPath } from '@paddletoday/api-contract/gpx-downloads';
import { routeAccessPoints } from '@paddletoday/api-contract';
import { getRiverBySlug, listAllRiversForAudit } from './rivers';
import { canonicalRiverRouteLineFromFeature } from './canonical-river-geometries.js';
import { availableGpxSegments, gpxSegment, prepareGpxTrace } from './gpx-segments';
import { loadBuildRouteGeometry } from '../server/routes/river-geometry';
import { handleRiverTripPack } from '../server/routes/trip-pack';

it('keeps access illustrations out of GPX and distinguishes them from reviewed curated lines', async () => {
  const slug = 'blackfoot-river-roundup-whitaker';
  const route = getRiverBySlug(slug)!;
  const points = routeAccessPoints(route);
  const line = await loadBuildRouteGeometry(slug);
  expect(line?.properties?.source).toContain(pendingTraceMarker);
  expect(canonicalRiverRouteLineFromFeature(line, points)?.properties.traced).toBe(false);
  expect(availableGpxSegments(route, line)).toEqual([]);
  for (const query of ['', '?' + new URLSearchParams({ putin: points[0].id, takeout: points.at(-1)!.id })]) {
    for (const includeBody of [true, false]) {
      let status = 0, body = '';
      const response = {
        writeHead(code: number) { status = code; },
        end(data?: Buffer) { body = data?.toString() ?? ''; },
      } as unknown as ServerResponse;
      await handleRiverTripPack(new URL('https://example.test/trip.gpx' + query), response, 'fixture', includeBody, slug, 'gpx');
      expect(status).toBe(409);
      if (includeBody) expect(JSON.parse(body).error).toBe('geometry_not_found');
      else expect(body).toBe('');
    }
  }
  const reviewed = getRiverBySlug('erie-canal-little-falls-lock-e18-return')!;
  const feature = await loadBuildRouteGeometry(reviewed.slug);
  expect(feature?.properties?.traceMode).toBe('curated-access-fallback');
  expect(availableGpxSegments(reviewed, feature)).toHaveLength(3);
});

it.each([
  'kinderhook-creek-east-nassau-valatie',
  'salmon-creek-ludlowville-cayuga-lake',
  'south-branch-grass-river-spruce-first-brook',
  'yampa-river-juniper-canyon-maybell-bridge',
  'kansas-river-lecompton-lawrence-riverfront',
  'anthony-kill-round-lake-mechanicville',
  'erie-canal-macedon-newark',
  'erie-canal-newark-lyons',
  'erie-canal-lyons-seneca-county-line',
  'erie-canal-st-johnsville-canajoharie',
  'erie-canal-canajoharie-fultonville',
  'erie-canal-fultonville-amsterdam',
  'erie-canal-amsterdam-rotterdam-junction',
  'erie-canal-rotterdam-junction-freemans-bridge',
  'mohawk-river-freemans-bridge-lock-7',
  'erie-canal-lock-e7-waterford-flight',
  'erie-canal-waterford-flight',
])('withholds the unverified passage for %s including cached and saved selections', async slug => {
  const route = getRiverBySlug(slug)!;
  const points = routeAccessPoints(route);
  const stale = {
    type: 'Feature', properties: { routeId: slug, fullRouteReviewedOn: '2026-12-29' },
    geometry: { type: 'MultiLineString', coordinates: [points.map(p => [p.longitude, p.latitude])] },
  };
  expect(acceptsRouteGeometry(slug, stale)).toBe(false);
  expect(canonicalRiverRouteLineFromFeature(stale, points)).toBeNull();
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  expect(availableGpxSegments(route, stale)).toEqual([]);
  expect(route.safetyProfile?.safetyNotes?.[0]).toContain('Discard the old GPX');
  const paths = new Set(['/trip.gpx']);
  for (const [i, start] of points.entries()) {
    for (const end of points.slice(i + 1)) {
      paths.add(tripGpxPath(slug, start.id, end.id));
      paths.add('/trip.gpx?' + new URLSearchParams({ putin: start.id, takeout: end.id }));
    }
  }
  for (const path of paths) {
    let status = 0;
    const response = { writeHead(code: number) { status = code; }, end() {} } as unknown as ServerResponse;
    await handleRiverTripPack(new URL(path, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(409);
  }
});

it.each([
  ['erie-canal-newark-lyons', 'Abbey Park', '7.5', ['lock-28b', 'lock-28a']],
  ['erie-canal-macedon-newark', 'Widewaters Canal Park', '10.2', ['lock-60', 'lock-29', 'harrison']],
] as const)('uses the corrected Erie Canal landings in %s calendars', async (slug, finish, miles, controls) => {
  const [start] = routeAccessPoints(getRiverBySlug(slug)!);
  async function calendar(putin?: string, takeout?: string) {
    const url = new URL('https://example.test/trip.ics?start=2027-06-01T12:00:00Z&end=2027-06-01T18:00:00Z');
    if (putin && takeout) {
      url.searchParams.set('putin', putin);
      url.searchParams.set('takeout', takeout);
    }
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(url, response, 'fixture', true, slug, 'ics');
    return { status, body };
  }
  const current = await calendar();
  expect(current.status).toBe(200);
  expect(current.body).toContain(finish);
  expect(current.body).toContain(miles + ' mi');
  expect(current.body).not.toContain('Southside');
  expect((await calendar(start.id, slug + '-take-out')).status).toBe(400);
  for (const control of controls) {
    expect((await calendar(start.id, slug + '-' + control)).status).toBe(409);
  }
});

it('keeps the short South Chickamauga connector before the bend on the map and in GPX', async () => {
  const slug = 'south-chickamauga-creek-shallowford-sterchi';
  const [a, b] = routeAccessPoints(getRiverBySlug(slug)!);
  const feature = await loadBuildRouteGeometry(slug);
  const track = gpxSegment(prepareGpxTrace(slug, feature), a, b)!.coordinates;
  const start = track.findIndex(([x, y]) => x === -85.212281 && y === 35.06732);
  expect(start).toBeGreaterThan(0);
  expect(track.slice(start + 1, start + 3)).toEqual([[-85.21232, 35.067372], [-85.212376, 35.067447]]);
  expect(trackMiles(track, 105)).toBeCloseTo(5.45, 1);
  expect(canonicalRiverRouteLineFromFeature(feature, [a, b])?.geometry.coordinates).toEqual(track);
  const current = tripGpxPath(slug, a.id, b.id);
  const saved = '/trip.gpx?' + new URLSearchParams({ putin: a.id, takeout: b.id });
  expect(current).toContain('-trace-20261230');
  for (const path of [current, saved, '/trip.gpx']) {
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(new URL(path, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(200);
    const points = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map(m => [+m[2], +m[1]]);
    expect(points).toEqual(track);
  }
});

it.each([
  ['delaware-river-bulls-island-lambertville', 6.89, 735, 40.36028, -74.94724],
  ['delaware-river-firemens-eddy-washington-crossing', 5.17, 260, 40.29616, -74.86922],
] as const)('keeps %s on the downstream Delaware rather than the parallel canal', async (slug, miles, maxStep, lat, lon) => {
  const route = getRiverBySlug(slug)!;
  const [a, b] = routeAccessPoints(route);
  const feature = await loadBuildRouteGeometry(slug);
  const line = gpxSegment(prepareGpxTrace(slug, feature), a, b)!.coordinates;
  expect(trackMiles(line, maxStep)).toBeCloseTo(miles, 1);
  expect(line.at(-1)![0]).toBeCloseTo(lon, 4);
  expect(line.at(-1)![1]).toBeCloseTo(lat, 4);
  if (slug.includes('firemens-eddy')) expect(Math.max(...line.map(p => p[1]))).toBeLessThan(40.3424);
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  expect(previousGpxPairs(slug)).toContainEqual({ putin: a.id, takeout: b.id });
  expect(tripGpxPath(slug, a.id, b.id)).toContain('-reviewed-20261230');
});

it.each([
  ['north-branch-potomac-westernport-mccoole', 4.52, -79.019969, 39.467524],
  ['north-branch-potomac-mccoole-black-oak', 5.78, -78.956943, 39.447777],
] as const)('uses the reviewed North Branch channel for %s', async (slug, miles, lon, lat) => {
  const route = getRiverBySlug(slug)!;
  const [a, b] = routeAccessPoints(route);
  const feature = await loadBuildRouteGeometry(slug);
  const line = gpxSegment(prepareGpxTrace(slug, feature), a, b)!.coordinates;
  // The longest original USGS segments are 205 m and 224 m, entirely inside mapped water.
  expect(trackMiles(line, 225)).toBeCloseTo(miles, 1);
  expect(line.some(([x, y]) => Math.abs(x - lon) < 0.0001 && Math.abs(y - lat) < 0.0001)).toBe(true);
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  expect(previousGpxPairs(slug)).toContainEqual({ putin: a.id, takeout: b.id });
  expect(tripGpxPath(slug, a.id, b.id)).toContain('-reviewed-20261229');
});

it.each([
  'gila-river-old-safford-dry-canyon',
  'raquette-river-forked-lake-deerland',
  'raquette-river-raymondville-massena-springs',
  'raquette-river-piercefield-parmenter',
])('rejects retained geometry and every landing pair on %s', async slug => {
  const route = getRiverBySlug(slug)!;
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  expect(availableGpxSegments(route, await loadBuildRouteGeometry(slug))).toEqual([]);
  expect(route.safetyProfile?.safetyNotes?.[0]).toContain('Discard any saved GPX');
});

it.each([
  ['broad-river-us281-us172', 'GA 281 to GA 172', 5.6],
  ['ausable-east-branch-keene-upper-jay', 'Keene to Upper Jay', 4.8],
] as const)('publishes corrected bridge references and a fresh download URL on %s', async (slug, reach, miles) => {
  const route = getRiverBySlug(slug)!;
  const [start, end] = routeAccessPoints(route);
  expect(route.reach).toBe(reach);
  expect(end.mileFromStart).toBe(miles);
  expect(tripGpxPath(slug, start.id, end.id)).toContain('-reviewed-20261229');
  if (slug === 'broad-river-us281-us172') {
    const trace = prepareGpxTrace(slug, await loadBuildRouteGeometry(slug));
    const line = gpxSegment(trace, start, end)!.coordinates;
    // Stop at GA 172, before the shoals and the separate outfitter landing.
    expect(line.at(-1)![0]).toBeCloseTo(-83.0834, 3);
    expect(line.at(-1)![1]).toBeCloseTo(34.1569, 3);
    expect(Math.max(...line.map(([lon]) => lon))).toBeLessThan(-83.083);
  }
});

it.each([
  ['tilghman-bay-hundred-bayshore-lowes-wharf', true],
  ['wapsipinicon-river-independence-quasqueton', true],
  ['tilghman-bay-hundred-lowes-cabin-cove-loop', true],
  ['tilghman-bay-hundred-claiborne-tilghman-creek', true],
  ['tilghman-bay-hundred-claiborne-wades-point-loop', true],
  ['tilghman-bay-hundred-black-walnut-cove-loop', true],
  ['tilghman-bay-hundred-balls-creek-loop', true],
  ['tallapoosa-river-bibbys-germanys-ferry', true],
  ['tallapoosa-river-germanys-horseshoe-bend', true],
  ['tallapoosa-river-horseshoe-bend-jay-bird', true],
  ['tallapoosa-river-peters-island-jay-bird', true],
  ['tallapoosa-river-bibbys-horseshoe-bend', true],
  ['tallapoosa-river-germanys-jay-bird', true],
  ['tallapoosa-river-bibbys-jay-bird', true],
  ['merrimack-river-franklin-boscawen', true],
  ['merrimack-river-boscawen-intervale', true],
  ['merrimack-river-intervale-riverland', true],
  ['merrimack-river-boscawen-riverland', true],
  ['merrimack-river-intervale-sewalls-falls', true],
  ['merrimack-river-boscawen-sewalls-falls', true],
  ['merrimack-river-franklin-sewalls-falls', true],
  ['merrimack-river-franklin-everett-arena', false],
  ['merrimack-river-boscawen-everett-arena', false],
  ['merrimack-river-sewalls-falls-everett-arena', false],
  ['merrimack-river-bow-lambert-park', false],
  ['merrimack-river-ferry-street-lambert-park', false],
  ['north-branch-raritan-river-burnt-mills-confluence', true],
  ['black-river-hawkinsville-norton-road', true],
  ['black-river-watertown-dexter-canyon', false],
  ['broad-river-broad-river-landing-neal-shoals', false],
  ['broad-river-broad-river-landing-sandy', false],
  ['broad-river-broad-river-landing-shelton', false],
  ['broad-river-broad-river-landing-strother', false],
  ['broad-river-lockhart-neal-shoals', false],
  ['broad-river-lockhart-sandy', false],
  ['broad-river-lockhart-shelton', false],
  ['broad-river-lockhart-strother', false],
  ['broad-river-neal-shoals-sandy', false],
  ['broad-river-neal-shoals-shelton', false],
  ['broad-river-neal-shoals-strother', false],
  ['main-salmon-corn-creek-vinegar-carey', true],
  ['san-juan-river-navajo-dam-blanco', false],
  ['san-juan-river-navajo-dam-vereda', false],
  ['san-juan-river-navajo-dam-among-waters', false],
  ['san-juan-river-among-waters-westland-park', false],
  ['san-juan-river-among-waters-lions-park', false],
  ['san-juan-river-vereda-westland-park', false],
  ['san-juan-river-vereda-lions-park', false],
  ['deerfield-river-zoar-picnic-shunpike', true],
  ['deerfield-river-shunpike-east-charlemont', true],
  ['deerfield-river-zoar-picnic-east-charlemont', true],
  ['deerfield-river-fife-brook-zoar-picnic', false],
  ['deerfield-river-fife-brook-shunpike', false],
  ['deerfield-river-fife-brook-east-charlemont', false],
  ['deerfield-river-wilcox-hollow-stillwater', false],
  ['hudson-river-newcomb-indian-confluence', false],
  ['bog-river-lows-oswegatchie-inlet', false],
  ['oswegatchie-east-branch-flat-rock-edwards', false],
  ['oswegatchie-east-branch-inlet-wanakena', false],
  ['oswegatchie-river-heuvelton-ogdensburg', false],
  ['oswegatchie-river-inlet-high-falls', false],
  ['west-branch-oswegatchie-jerden-kimballs', false],
  ['crystal-river-marble-redstone', false],
  ['truckee-river-cottonwood-lockwood', false],
  ['truckee-river-crissie-caughlin-cottonwood', false],
  ['truckee-river-crissie-caughlin-lockwood', false],
  ['truckee-river-crystal-peak-cottonwood', false],
  ['truckee-river-crystal-peak-crissie-caughlin', false],
  ['truckee-river-crystal-peak-idlewild', false],
  ['truckee-river-crystal-peak-lockwood', false],
  ['truckee-river-crystal-peak-mayberry', false],
  ['truckee-river-crystal-peak-wingfield', false],
  ['truckee-river-floriston-crystal-peak', false],
  ['truckee-river-idlewild-cottonwood', false],
  ['truckee-river-idlewild-lockwood', false],
  ['truckee-river-mayberry-cottonwood', false],
  ['truckee-river-mayberry-crissie-caughlin', false],
  ['truckee-river-mayberry-idlewild', false],
  ['truckee-river-mayberry-lockwood', false],
  ['truckee-river-mayberry-wingfield', false],
  ['truckee-river-usa-parkway-wadsworth', false],
  ['truckee-river-wingfield-cottonwood', false],
  ['truckee-river-wingfield-lockwood', false],
  ['truckee-river-crissie-caughlin-idlewild', true],
  ['truckee-river-crissie-caughlin-wingfield', true],
  ['truckee-river-idlewild-wingfield', true],
  ['truckee-river-lockwood-usa-parkway', true],
  ['broad-river-us281-us172', true],
  ['ausable-east-branch-keene-upper-jay', true],
  ['raquette-river-forked-lake-deerland', false],
  ['delaware-river-bulls-island-lambertville', true],
  ['delaware-river-firemens-eddy-washington-crossing', true],
  ['guadalupe-river-fm766-sh72', false],
  ['guadalupe-river-fm766-fm236', false],
  ['guadalupe-river-sh72-fm236', true],
  ['delaware-river-lambertville-firemens-eddy', false],
  ['delaware-river-firemens-eddy-trenton', false],
  ['north-branch-potomac-westernport-mccoole', true],
  ['north-branch-potomac-mccoole-black-oak', true],
  ['north-branch-potomac-black-oak-fairgrounds', false],
  ['north-branch-potomac-mason-spring-gap', false],
  ['gila-river-old-safford-dry-canyon', false],
  ['fall-river-cave-falls-concrete', false],
  ['raquette-river-raymondville-massena-springs', false],
  ['raquette-river-piercefield-parmenter', false],
  ['ausable-east-branch-hulls-falls-keene', false],
  ['willimantic-river-river-park-eagleville-lake', true],
  ['willimantic-river-eagleville-route-66', true],
  ['willimantic-river-commuter-route-66', false],
  ['bitterroot-river-hannon-wally', false],
  ['bitterroot-river-wally-anglers-roost', false],
  ['bitterroot-river-anglers-roost-tucker-crossing', false],
  ['bitterroot-river-tucker-crossing-bell-crossing', false],
  ['bitterroot-river-bell-crossing-poker-joe', false],
  ['bitterroot-river-poker-joe-chief-looking-glass', false],
  ['bitterroot-river-bell-crossing-chief-looking-glass', false],
  ['bitterroot-river-hannon-chief-looking-glass', false],
  ['brushy-creek-chisholm-trail-red-bud', false],
  ['west-fork-white-river-henderson-ford-paragon', false],
  ['st-marys-river-great-mills-st-marys-city', false],
  ['colorado-river-fm960-hollywood-bottom', false],
  ['gunnison-river-almont-north-bridge', false],
  ['north-raccoon-river-eureka-henderson', false],
  ['winnebago-river-fertile-mason-city', false],
  ['pigeon-river-hemlock-crossing-sheldon-landing', true],
  ['mississippi-river-lum-park-kiwanis', false],
  ['portage-river-north-fisher-three-rivers', false],
  ['red-cedar-river-roadside-msu', false],
  ['red-cedar-river-mccormick-roadside', true],
  ['cedar-creek-ore-pond-dudley-park', false],
  ['mississippi-river-east-river-flats-hidden-falls', false],
  ['mississippi-river-hidden-falls-harriet-island', true],
  ['west-fork-trinity-river-panther-island-handley-ederville', false],
  ['milwaukee-river-thiensville-badger-meter', false],
  ['jump-south-fork-little-falls-big-falls', false],
  ['big-fork-river-highway-1-highway-6-south', false],
  ['brule-river-sauna-bath-highway-61', false],
  ['pigeon-river-old-highway-61-highway-61', false],
  ['st-john-river-fort-kent-van-buren', false],
  ['kennebec-river-gardiner-bath', false],
  ['saint-croix-river-calais-robbinston', false],
  ['penobscot-river-winn-lincoln', false],
  ['penobscot-river-eddington-orrington', true],
  ['russian-river-cloverdale-alexander', true],
] as const)('offers %s only if the track reaches both selected landings', async (slug, available) => {
  const route = getRiverBySlug(slug)!;
  const points = routeAccessPoints(route);
  const start = points[0], end = points.at(-1)!;
  const listed = availableGpxSegments(route, await loadBuildRouteGeometry(slug));
  expect(listed.some(([a, b]) => a === start.id && b === end.id)).toBe(available);
  const selected = new URLSearchParams({ putin: start.id, takeout: end.id });
  for (const query of ['', '?' + selected]) {
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(new URL('https://example.test/trip.gpx' + query), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(available ? 200 : 409);
    if (!available) {
      expect(JSON.parse(body).error).toBe('geometry_not_found');
      continue;
    }
    const track = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)];
    for (const [point, vertex] of [[start, track[0]], [end, track.at(-1)!]] as const) {
      const dy = point.latitude! - Number(vertex[1]);
      const dx = (point.longitude! - Number(vertex[2])) * Math.cos(point.latitude! * Math.PI / 180);
      // Only the reviewed midriver finish at Lambertville is beyond 500 feet.
      const lambertville = slug === 'delaware-river-bulls-island-lambertville' && point === end;
      expect(Math.hypot(dx, dy) * 69.1 * 5280).toBeLessThanOrEqual(lambertville ? 505 : 500);
    }
  }
});

it.each([
  ['potomac-river-shepherdstown-dargan', 134],
  ['rio-grande-mariscal-canyon-talley-solis', 254],
  ['elm-fork-trinity-river-llela-hebron-parkway', 180],
  ['colorado-river-fm580-colorado-bend', 287],
] as const)('keeps %s on connected flowlines without doubling back', async (slug, count) => {
  const feature = (await loadBuildRouteGeometry(slug))!;
  const { putIn, takeOut } = getRiverBySlug(slug)!;
  const track = gpxSegment(prepareGpxTrace(slug, feature), putIn, takeOut)!.coordinates;
  expect(canonicalRiverRouteLineFromFeature(feature, [putIn, takeOut])?.geometry.coordinates).toEqual(track);
  expect(track).toHaveLength(count);
  // Only the first and last vertices can be interpolated onto a source edge.
  const edges = new Set<string>();
  for (const part of feature.geometry!.coordinates as number[][][]) {
    for (let i = 1; i < part.length; i++) {
      edges.add([part[i - 1], part[i]].join('|'));
      edges.add([part[i], part[i - 1]].join('|'));
    }
  }
  const interior = track.slice(1, -1);
  expect(new Set(interior.map(String)).size).toBe(interior.length);
  expect(interior.slice(1).every((point, i) => edges.has([interior[i], point].join('|')))).toBe(true);
  if (slug === 'colorado-river-fm580-colorado-bend') {
    // The old track passed the ramp, continued southwest and returned upstream.
    expect(track.at(-2)).toEqual([-98.44628, 31.017907]);
    expect(track.at(-1)![0]).toBeGreaterThan(-98.4467);
  }
});

it('rejects cached shortcuts even when they match both Inlet and Wanakena pins', () => {
  const slug = 'oswegatchie-east-branch-inlet-wanakena';
  const route = getRiverBySlug(slug)!;
  const stale = {
    type: 'Feature' as const, properties: { routeId: slug },
    geometry: { type: 'LineString' as const, coordinates: [
      [-74.960055, 44.124464], [-74.953, 44.123], [-74.945, 44.124],
      [-74.937, 44.126], [-74.930, 44.129], [-74.924355, 44.132562],
    ] },
  };
  expect(acceptsRouteGeometry(slug, stale)).toBe(false);
  expect(availableGpxSegments(route, stale)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(stale, route.accessPoints)).toBeNull();
});

it.each([
  'hudson-river-newcomb-indian-confluence',
  'bog-river-lows-oswegatchie-inlet',
  'oswegatchie-east-branch-flat-rock-edwards',
  'oswegatchie-east-branch-inlet-wanakena',
  'oswegatchie-river-heuvelton-ogdensburg',
  'oswegatchie-river-inlet-high-falls',
  'west-branch-oswegatchie-jerden-kimballs',
])('withholds the entire map and every access pair for %s', async slug => {
  const route = getRiverBySlug(slug)!;
  const feature = await loadBuildRouteGeometry(slug);
  expect(availableGpxSegments(route, feature)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(feature, route.accessPoints)).toBeNull();
});

it.each([
  ['merrimack-river-franklin-boscawen', 6.4],
  ['merrimack-river-boscawen-intervale', 1.1],
  ['merrimack-river-intervale-riverland', 8.1],
  ['merrimack-river-boscawen-riverland', 9.1],
  ['merrimack-river-intervale-sewalls-falls', 10.8],
  ['merrimack-river-boscawen-sewalls-falls', 11.8],
  ['merrimack-river-franklin-sewalls-falls', 18.2],
] as const)('keeps %s on the reviewed Merrimack reach and renews cached GPX URLs', async (slug, miles) => {
  const [start, end] = routeAccessPoints(getRiverBySlug(slug)!);
  const feature = (await loadBuildRouteGeometry(slug))!;
  const line = gpxSegment(prepareGpxTrace(slug, feature), start, end)!.coordinates;
  expect(line.length).toBeGreaterThan(25);
  expect(end.mileFromStart).toBe(miles);
  let meters = 0;
  for (let i = 1; i < line.length; i++) {
    const step = Math.hypot((line[i][0] - line[i - 1][0]) * 81_000, (line[i][1] - line[i - 1][1]) * 111_100);
    expect(step).toBeLessThan(430);
    meters += step;
  }
  expect(Math.abs(meters / 1609.344 - miles)).toBeLessThan(0.1);
  if (slug.endsWith('sewalls-falls')) {
    expect(end.latitude).toBe(43.270359);
    // The old pin was East Concord, downstream of the breached dam.
    expect(Math.min(...line.map(p => p[1]))).toBeGreaterThan(43.270);
  }
  expect(acceptsRouteGeometry(slug, { properties: {} })).toBe(false);
  expect(tripGpxPath(slug, start.id, end.id)).not.toBe('/api/rivers/' + slug + '/trip.gpx?' +
    new URLSearchParams({ putin: start.id, takeout: end.id }));
});

it.each([
  ['willimantic-river-river-park-eagleville-lake', 1.48, [-72.2955127, 41.7950865]],
  ['willimantic-river-eagleville-route-66', 6.21, [-72.2673868, 41.7451318]],
] as const)('keeps %s on its own side of Eagleville Dam without retracing bends', async (slug, miles, bend) => {
  const route = getRiverBySlug(slug)!;
  const [start, end] = routeAccessPoints(route);
  const feature = await loadBuildRouteGeometry(slug);
  const line = gpxSegment(prepareGpxTrace(slug, feature), start, end)!.coordinates;
  expect(line).toContainEqual(bend);
  expect(line.every(([, lat]) => miles < 2 ? lat > 41.7846 : lat < 41.7841)).toBe(true);
  expect(new Set(line.map(String)).size).toBe(line.length);
  let meters = 0;
  for (let i = 1; i < line.length; i++) {
    meters += Math.hypot((line[i][0] - line[i - 1][0]) * 83_150, (line[i][1] - line[i - 1][1]) * 111_100);
  }
  expect(meters / 1609.344).toBeCloseTo(miles, 1);
  expect(acceptsRouteGeometry(slug, { properties: {} })).toBe(false);
  expect(tripGpxPath(slug, start.id, end.id)).toContain('-reviewed-');
});

it('rejects the cached Willimantic through-track even when both landings match', () => {
  const slug = 'willimantic-river-commuter-route-66';
  const route = getRiverBySlug(slug)!;
  const stale = {
    type: 'Feature' as const, properties: { routeId: slug },
    geometry: { type: 'LineString' as const, coordinates: [
      [route.putIn.longitude!, route.putIn.latitude!], [-72.281612, 41.785534],
      [-72.280687, 41.784401], [route.takeOut.longitude!, route.takeOut.latitude!],
    ] },
  };
  expect(availableGpxSegments(route, stale)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(stale, route.accessPoints)).toBeNull();
  expect(route.safetyProfile?.safetyNotes?.join(' ')).toContain('Route 275');
});

it('rejects a saved Truckee track that runs through Derby Dam despite matching the landings', () => {
  const slug = 'truckee-river-usa-parkway-wadsworth';
  const route = getRiverBySlug(slug)!;
  const { putIn, takeOut } = route;
  const stale = {
    type: 'Feature' as const, properties: { routeId: slug },
    geometry: { type: 'LineString' as const, coordinates: [
      [putIn.longitude!, putIn.latitude!], [-119.448142, 39.585892], [-119.447526, 39.5859],
      [takeOut.longitude!, takeOut.latitude!],
    ] },
  };
  expect(acceptsRouteGeometry(slug, stale)).toBe(false);
  expect(availableGpxSegments(route, stale)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(stale, route.accessPoints)).toBeNull();
  expect(route.logistics?.watchFor?.join(' ')).toMatch(/Derby Dam mandatory left-bank portage/);
});

it('rejects cached West Fork tracks for both legs around the mandatory dam portages', () => {
  const slug = 'west-fork-trinity-river-panther-island-handley-ederville';
  const river = getRiverBySlug(slug)!;
  const points = routeAccessPoints(river);
  expect(points.map(p => p.id)).toEqual(['panther-island-launch', 'beach-street-launch', 'handley-ederville-road-launch']);
  const stale = {
    type: 'Feature' as const, properties: { routeId: slug },
    geometry: { type: 'LineString' as const, coordinates: points.map(p => [p.longitude!, p.latitude!]) },
  };
  expect(availableGpxSegments(river, stale)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(stale, points)).toBeNull();
  expect(river.logistics?.accessCaveats?.join(' ')).toMatch(/Main Street Dam.*Beach Street Dam.*Hidden Dam.*river left above Handley Dam/);
  expect(river.sourceLinks.some(s => s.url === 'https://trinitycoalition.org/launch-sites-map')).toBe(true);
});

it('rejects a cached Thiensville line even when its endpoints are within the usual tolerance', () => {
  const slug = 'milwaukee-river-thiensville-badger-meter';
  const route = getRiverBySlug(slug)!;
  const stale = {
    type: 'Feature' as const, properties: { routeId: slug },
    geometry: { type: 'LineString' as const, coordinates: [
      [-87.97892, 43.23073], [-87.982837, 43.229974], [-87.956146, 43.177592], [-87.957112, 43.177165],
    ] },
  };
  expect(canonicalRiverRouteLineFromFeature(stale, route.accessPoints)).toBeNull();
  expect(availableGpxSegments(route, stale)).toEqual([]);
});

it('offers no segment for the withdrawn West Fork even from an archived route record', async () => {
  const slug = 'west-fork-bruneau-rowland-indian-hot-springs';
  const archived = listAllRiversForAudit().find(route => route.slug === slug)!;
  expect(getRiverBySlug(slug)).toBeUndefined();
  expect(availableGpxSegments(archived, await loadBuildRouteGeometry(slug))).toEqual([]);
});

it('exports the Potomac bends to the Maryland ramp on old and corrected links', async () => {
  const slug = 'potomac-river-shepherdstown-dargan';
  const river = getRiverBySlug(slug)!;
  const [launch, ramp] = routeAccessPoints(river);
  const old = '/api/rivers/' + slug + '/trip.gpx?putin=potomac-shepherdstown-princess&takeout=potomac-dargan-bend';
  const current = tripGpxPath(slug, launch.id, ramp.id);
  expect(current).not.toBe(old);
  expect(ramp).toMatchObject({ latitude: 39.3638716, longitude: -77.7408079 });
  const feature = (await loadBuildRouteGeometry(slug))!;
  const unreviewed = { ...feature, properties: { routeId: slug } };
  expect(canonicalRiverRouteLineFromFeature(unreviewed, [river.putIn, river.takeOut])).toBeNull();
  expect(availableGpxSegments(river, unreviewed)).toEqual([]);
  for (const path of [old, current, old.split('?')[0]]) {
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(new URL(path, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(200);
    const track = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map(m => [Number(m[2]), Number(m[1])]);
    const antietam = track.findIndex(([x, y]) => Math.abs(x + 77.74718) < 0.0001 && Math.abs(y - 39.41720) < 0.0001);
    const bend = track.findIndex(([x, y]) => Math.abs(x + 77.73501) < 0.0001 && Math.abs(y - 39.38717) < 0.0001);
    expect(antietam).toBeGreaterThan(0);
    expect(bend).toBeGreaterThan(antietam);
    expect(track.at(-1)![0]).toBeCloseTo(ramp.longitude!, 5);
    expect(track.at(-1)![1]).toBeCloseTo(ramp.latitude!, 5);
  }
});

it('passes Route 202 and ends at Old York Road before the Raritan confluence', async () => {
  const slug = 'north-branch-raritan-river-burnt-mills-confluence';
  const river = getRiverBySlug(slug)!;
  const [start, finish] = routeAccessPoints(river);
  expect(finish.name).toContain('Old York Road');
  expect(finish).toMatchObject({ latitude: 40.55653, longitude: -74.68831 });
  expect(river.safetyProfile?.hazards).toContain('mandatory_takeout');
  const feature = (await loadBuildRouteGeometry(slug))!;
  const track = gpxSegment(prepareGpxTrace(slug, feature), start, finish)!.coordinates;
  expect(track.at(-1)![0]).toBeCloseTo(finish.longitude!, 5);
  expect(track.at(-1)![1]).toBeCloseTo(finish.latitude!, 5);
  expect(track.some(([x, y]) => Math.abs(x + 74.6782) < 0.001 && Math.abs(y - 40.5697) < 0.001)).toBe(true);
  expect(Math.min(...track.map(([, y]) => y))).toBeGreaterThan(40.556);
  expect(canonicalRiverRouteLineFromFeature(feature, [start, finish])!.geometry.coordinates).toEqual(track);
  const old = { ...feature, properties: { routeId: slug, traceMode: 'network-traced' } };
  expect(availableGpxSegments(river, old)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(old, [start, finish])).toBeNull();
});

it('blocks cached Glen Park selections on both sides of the falls', async () => {
  const slug = 'black-river-watertown-dexter-canyon';
  const river = getRiverBySlug(slug)!;
  const [start, falls, finish] = routeAccessPoints(river);
  expect(falls.accessPointRole).toBe('navigation-waypoint');
  expect(acceptsRouteGeometry(slug, { properties: { fullRouteReviewedOn: '2026-12-01' } })).toBe(false);
  for (const [a, b] of [[start, falls], [falls, finish]]) {
    const pair = new URLSearchParams({ putin: a.id, takeout: b.id });
    let status = 0;
    const response = { writeHead(code: number) { status = code; }, end() {} } as unknown as ServerResponse;
    await handleRiverTripPack(new URL('https://example.test/trip.gpx?' + pair), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(409);
  }
});

it('follows the Black River bends below Hawkinsville Dam to the Norton Road bridge', async () => {
  const slug = 'black-river-hawkinsville-norton-road';
  const river = getRiverBySlug(slug)!;
  const [start, finish] = routeAccessPoints(river);
  const feature = (await loadBuildRouteGeometry(slug))!;
  const line = gpxSegment(prepareGpxTrace(slug, feature), start, finish)!.coordinates;
  expect(line[0][1]).toBeCloseTo(43.49424, 4);
  expect(line.at(-1)![1]).toBeCloseTo(43.53226, 4);
  // The old seven-point shortcut missed the southward bend and the loop west of Moose River Road.
  expect(line.some(([x, y]) => Math.abs(x + 75.297) < 0.001 && Math.abs(y - 43.5044) < 0.001)).toBe(true);
  expect(line.some(([x, y]) => x < -75.317 && y > 43.517 && y < 43.52)).toBe(true);
  expect(canonicalRiverRouteLineFromFeature(feature, [start, finish])!.geometry.coordinates).toEqual(line);
  const old = { ...feature, properties: { routeId: slug, traceMode: 'curated-access-fallback' } };
  expect(availableGpxSegments(river, old)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(old, [start, finish])).toBeNull();
});

it('maps the full Main Salmon and clips each download at the selected ramp', async () => {
  const slug = 'main-salmon-corn-creek-vinegar-carey';
  const river = getRiverBySlug(slug)!;
  const [corn, vinegar, carey] = routeAccessPoints(river);
  const feature = (await loadBuildRouteGeometry(slug))!;
  const map = canonicalRiverRouteLineFromFeature(feature, [corn, vinegar, carey])!.geometry.coordinates;
  expect(map[0][0]).toBeCloseTo(-114.688, 3);
  expect(map.at(-1)![0]).toBeCloseTo(-115.946, 3);
  expect(Math.max(...map.map((p: number[]) => p[1]))).toBeGreaterThan(45.56);
  expect([corn.mileFromStart, vinegar.mileFromStart, carey.mileFromStart]).toEqual([0, 79, 82]);

  const trace = prepareGpxTrace(slug, feature);
  const first = gpxSegment(trace, corn, vinegar)!.coordinates;
  const last = gpxSegment(trace, vinegar, carey)!.coordinates;
  expect(first[0]).toEqual(map[0]);
  expect(first.at(-1)![0]).toBeCloseTo(-115.893, 3);
  expect(first.at(-1)).toEqual(last[0]);
  expect(last.at(-1)).toEqual(map.at(-1));
  expect(gpxSegment(trace, corn, carey)!.coordinates).toEqual(map);
  expect(availableGpxSegments(river, feature)).toHaveLength(3);
  const archived = { ...feature, properties: { routeId: slug, traceMode: 'named-fallback' } };
  expect(canonicalRiverRouteLineFromFeature(archived, [corn, carey])).toBeNull();
  expect(availableGpxSegments(river, archived)).toEqual([]);
});

it('blocks a cached water-only line that omits the Potlatch Dam carry', async () => {
  const slug = 'mississippi-river-lum-park-kiwanis';
  const river = getRiverBySlug(slug)!;
  const points = routeAccessPoints(river);
  const stale = {
    type: 'Feature' as const, properties: { routeId: slug },
    geometry: { type: 'LineString' as const, coordinates: [
      [points[0].longitude!, points[0].latitude!],
      [-94.193639, 46.370878], [-94.194869, 46.370436],
      [points[1].longitude!, points[1].latitude!],
    ] },
  };
  expect(availableGpxSegments(river, stale)).toEqual([]);
  expect(canonicalRiverRouteLineFromFeature(stale, points)).toBeNull();
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  expect(river.logistics?.accessCaveats?.join(' ')).toMatch(/Potlatch Dam.*river right/);
  expect(river.sourceLinks.some(s => s.url === 'https://www.mississippiheadwaters.org/rivermaps/LumPark.pdf')).toBe(true);
});

it.each([
  ['plum-fall-city', 3.2],
  ['fall-city-neal', 3],
  ['plum-neal', 6.2],
  ['fall-city-tolt', 10.5],
  ['plum-tolt', 13.7],
  ['neal-tolt', 7.5],
] as const)('keeps Snoqualmie %s on the shared main stem and renews cached downloads', async (reach, miles) => {
  const slug = 'snoqualmie-river-' + reach;
  const route = getRiverBySlug(slug)!;
  const [start, end] = routeAccessPoints(route);
  const feature = (await loadBuildRouteGeometry(slug))!;
  const line = gpxSegment(prepareGpxTrace(slug, feature), start, end)!.coordinates;
  if (reach.startsWith('plum-')) {
    // East bend of the main river. The old long tracks took an intermittent channel across the course.
    expect(line.some(([x, y]) => x > -121.874 && y > 47.566 && y < 47.5675)).toBe(true);
  }
  if (reach.includes('fall-city')) {
    expect(reach.startsWith('fall-city') ? start : end).toMatchObject({ latitude: 47.56866, longitude: -121.88817 });
  }
  if (reach.endsWith('tolt')) {
    expect(end).toMatchObject({ latitude: 47.63874, longitude: -121.92762 });
    expect(line.at(-1)![0]).toBeLessThan(-121.9276);
  }
  expect(end.mileFromStart).toBe(miles);
  expect(availableGpxSegments(route, feature)).toContainEqual([start.id, end.id]);
  expect(acceptsRouteGeometry(slug, { properties: {} })).toBe(false);
  const current = tripGpxPath(slug, start.id, end.id);
  const legacy = '/api/rivers/' + slug + '/trip.gpx?' + new URLSearchParams({ putin: start.id, takeout: end.id });
  expect(current).not.toBe(legacy);
  const exports = [];
  for (const path of [current, legacy]) {
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(new URL(path, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(200);
    exports.push([...body.matchAll(/<trkpt [^>]+>/g)].map(m => m[0]));
  }
  expect(exports[0]).toHaveLength(line.length);
  expect(exports[1]).toEqual(exports[0]);
});

it.each([
  ['old-erie-canal-cedar-bay-chittenango-landing', 193],
  ['north-branch-saranac-river-north-branch-road-out-and-back', 139],
  ['taylor-river-five-mile-almont', 119],
  ['lynches-river-indigo-wicklow', 818],
] as const)('replaces land shortcuts and cached downloads for %s', async (slug, count) => {
  const route = getRiverBySlug(slug)!;
  const points = routeAccessPoints(route);
  const start = points[0], end = points.at(-1)!;
  const feature = (await loadBuildRouteGeometry(slug))!;
  const trace = prepareGpxTrace(slug, feature);
  const line = gpxSegment(trace, start, end)!.coordinates;
  expect(line).toHaveLength(count);
  expect(acceptsRouteGeometry(slug, { properties: {} })).toBe(false);
  const segments = availableGpxSegments(route, feature);
  expect(segments).toContainEqual([start.id, end.id]);
  const legacy = new URLSearchParams({ putin: start.id, takeout: end.id });
  if (slug.startsWith('old-erie-')) {
    expect(points).toHaveLength(3);
    expect(line.at(-1)![1]).toBeCloseTo(43.059839, 5);
    expect(line.some(([x, y]) => Math.abs(x + 76.01042) < 0.0001 && y < 43.045)).toBe(true);
    expect(segments).toHaveLength(3);
    legacy.set('takeout', 'Chittenango Landing Canal Boat Museum Old Erie Canal launch area:43.06041:-75.87072');
  } else if (slug.startsWith('north-branch-')) {
    expect(line).toEqual([...line].reverse());
    expect(Math.min(...line.map(p => p[0]))).toBeGreaterThan(-74.148);
    expect(line[69]).toEqual([points[1].longitude, points[1].latitude]);
    expect(segments).toHaveLength(1);
  } else if (slug.startsWith('lynches-')) {
    // The old 818-point file jumped across the same neck twice by
    // placing the head of the bend after its downstream end.
    expect(line[583][0]).toBeCloseTo(-79.6678322, 6);
    expect(line[589][0]).toBeCloseTo(-79.6674543, 6);
    for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i], [a, b] = line[i - 1];
      expect(Math.hypot((x - a) * 92400, (y - b) * 111100)).toBeLessThan(70);
    }
  } else {
    expect(line.at(-1)![0]).toBeCloseTo(-106.847422, 5);
    expect(line.some(([x, y]) => Math.abs(x + 106.826955) < 0.00001 && y > 38.679)).toBe(true);
  }
  const current = tripGpxPath(slug, start.id, end.id);
  expect(current.endsWith(legacy.toString())).toBe(false);
  for (const path of [current, '/trip.gpx?' + legacy, ...segments.map(([a, b]) => tripGpxPath(slug, a, b))]) {
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(new URL(path, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(200);
    expect(body.match(/<trkpt /g)!.length).toBeGreaterThan(8);
    if (path === current || path.startsWith('/trip.gpx?')) expect(body.match(/<trkpt /g)).toHaveLength(count);
  }
});

it('rejects old Middleville downloads and cached lines at the bridge markers', async () => {
  const slug = 'west-canada-creek-middleville-kast-bridge';
  expect(acceptsRouteGeometry(slug, {})).toBe(false);
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  const pair = new URLSearchParams({ putin: slug + '-put-in', takeout: slug + '-take-out' });
  for (const query of ['', '?' + pair]) {
    let status = 0;
    const response = { writeHead(code: number) { status = code; }, end() {} } as unknown as ServerResponse;
    await handleRiverTripPack(new URL('https://example.test/trip.gpx' + query), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(404);
  }
});

it('follows the reviewed water corridors on current and legacy GPX links', async () => {
  const ids = [
    'braddock-bay-hand-launch-lake-ontario-marsh-out-and-back',
    'selway-falls-wild-goose-clearwater',
    'deerfield-river-zoar-picnic-shunpike',
    'deerfield-river-shunpike-east-charlemont',
    'deerfield-river-zoar-picnic-east-charlemont',
    'san-miguel-river-down-valley-specie-creek',
    'san-miguel-river-specie-beaver',
    'roaring-fork-basalt-carbondale',
    'san-juan-river-blanco-vereda',
    'san-juan-river-blanco-among-waters',
    'san-juan-river-vereda-among-waters',
    'san-juan-river-westland-lions-park',
    ...listAllRiversForAudit().filter(r => r.slug.startsWith('jacks-fork-river-') && previousGpxPair(r.slug)).map(r => r.slug),
  ];
  expect(ids).toHaveLength(27);
  for (const slug of ids) {
    const route = getRiverBySlug(slug)!;
    const points = routeAccessPoints(route);
    const first = points[0], last = points.at(-1)!;
    const feature = await loadBuildRouteGeometry(slug);
    expect(acceptsRouteGeometry(slug, { properties: {} }), slug).toBe(false);
    const line = gpxSegment(prepareGpxTrace(slug, feature), first, last)!.coordinates;
    const near = (x: number, y: number) => line.some(([lon, lat]) =>
      Math.abs(lon - x) < 0.0005 && Math.abs(lat - y) < 0.0005);
    if (slug.startsWith('braddock-')) {
      expect(line).toEqual([...line].reverse());
      expect(first.latitude).toBeCloseTo(43.30637, 5);
      expect(line.every(([x, y]) => x > -77.72 || y > 43.314)).toBe(true);
    }
    if (slug.startsWith('jacks-')) {
      if (first.name.startsWith('Buck Hollow')) expect(first.longitude).toBeCloseTo(-91.667148, 5);
      if (last.name.startsWith('Bay Creek')) expect(last.longitude).toBeCloseTo(-91.50443, 5);
      if (/-(rymers|blue-spring|highway-17)-(bay-creek|alley-spring|chilton)$/.test(slug)) {
        expect(near(-91.5075, 37.10697), slug).toBe(true);
        expect(near(-91.506, 37.1058), slug).toBe(false);
      }
    }
    if (slug.startsWith('deerfield-river-')) {
      const fromZoar = slug.includes('zoar-picnic');
      const toRamp = slug.endsWith('east-charlemont');
      expect(first.longitude).toBeCloseTo(fromZoar ? -72.95226 : -72.90638, 5);
      expect(last.longitude).toBeCloseTo(toRamp ? -72.75498 : -72.90638, 5);
      expect(near(-72.90662, 42.63561)).toBe(true);
      const miles = line.slice(1).reduce((sum, [x, y], i) =>
        sum + Math.hypot((x - line[i][0]) * 0.737, y - line[i][1]) * 69.1, 0);
      expect(last.mileFromStart).toBe((fromZoar ? 3.5 : 0) + (toRamp ? 8.5 : 0));
      expect(Math.abs(miles - last.mileFromStart)).toBeLessThan(0.1);
    }
    if (slug.startsWith('san-miguel-river-')) {
      const upstream = slug.endsWith('specie-creek');
      expect(upstream ? last : first).toMatchObject({ latitude: 38.0310321, longitude: -108.1132574 });
      expect(last.mileFromStart).toBe(upstream ? 6 : 7.6);
      expect(line.length).toBeGreaterThan(250);
      expect(upstream ? near(-108.091565, 38.026812) : near(-108.146134, 38.054108)).toBe(true);
      expect(line.every(([x, y], i) => !i || Math.hypot((x - line[i - 1][0]) * 0.79, y - line[i - 1][1]) < 0.00085)).toBe(true);
    }
    if (slug === 'roaring-fork-basalt-carbondale') {
      expect(first.latitude).toBeCloseTo(39.36066, 5);
      expect(near(-107.02941, 39.36287)).toBe(true);
      expect(near(-107.18523, 39.40852)).toBe(true);
      expect(near(-107.19797, 39.411)).toBe(true);
      expect(near(-107.19542, 39.408901)).toBe(false);
      const ramp = routeAccessPoints(getRiverBySlug('roaring-fork-pink-to-black')!)[0];
      expect(last).toMatchObject({ latitude: ramp.latitude, longitude: ramp.longitude, mileFromStart: 13 });
      expect(near(ramp.longitude!, ramp.latitude!)).toBe(true);
    }
    if (slug.startsWith('selway-')) expect(near(-115.595, 46.1331)).toBe(true);
    if (slug.endsWith('-among-waters')) expect(near(-108.1218, 36.7018)).toBe(true);
    const old = previousGpxPair(slug)!;
    const current = tripGpxPath(slug, first.id, last.id);
    expect(current, slug).toContain('-reviewed-');
    for (const path of [current, '/trip.gpx?' + new URLSearchParams(old)]) {
      let status = 0, body = '';
      const response = { writeHead(code: number) { status = code; }, end(value: Buffer) { body = String(value); } } as unknown as ServerResponse;
      await handleRiverTripPack(new URL(path, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
      expect(status, slug).toBe(200);
      expect(body.match(/<trkpt /g), slug).toHaveLength(line.length);
    }
  }
});

it('rejects the Wilmington Dam trip across all published link versions', async () => {
  const slug = 'ausable-west-branch-wilmington-ausable-forks';
  expect(getRiverBySlug(slug)).toBeFalsy();
  expect(acceptsRouteGeometry(slug, {})).toBe(false);
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  const pairs = ['', '-reviewed-20261229', '-reviewed-20261229-trace-20261230'].map(suffix =>
    '?' + new URLSearchParams({ putin: slug + '-put-in' + suffix, takeout: slug + '-take-out' }));
  for (const format of ['gpx', 'ics'] as const) {
    for (const query of ['', ...pairs]) {
      for (const includeBody of [true, false]) {
        let status = 0;
        const response = { writeHead(code: number) { status = code; }, end() {} } as unknown as ServerResponse;
        await handleRiverTripPack(new URL('https://example.test/trip.' + format + query), response, 'fixture', includeBody, slug, format);
        expect(status).toBe(404);
      }
    }
  }
});

it.each([
  ['uncompahgre-river-ridgway-town-run', 'uncompahgre-ridgway-rollans-put-in', 'uncompahgre-ridgway-reservoir-take-out'],
  ['black-river-forestport-hawkinsville', 'black-river-forestport-hawkinsville-forestport', 'black-river-forestport-hawkinsville-hawkinsville'],
])('rejects withdrawn GPX for %s, including saved landing selections', async (slug, putin, takeout) => {
  expect(getRiverBySlug(slug)).toBeFalsy();
  expect(acceptsRouteGeometry(slug, {})).toBe(false);
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  const pair = new URLSearchParams({ putin, takeout });
  for (const query of ['', '?' + pair]) {
    let status = 0;
    const response = { writeHead(code: number) { status = code; }, end() {} } as unknown as ServerResponse;
    await handleRiverTripPack(new URL('https://example.test/trip.gpx' + query), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(404);
  }
});

it.each([
  ['tallapoosa-river-bibbys-germanys-ferry', 8.3],
  ['tallapoosa-river-germanys-horseshoe-bend', 9.5],
  ['tallapoosa-river-horseshoe-bend-jay-bird', 5.8],
  ['tallapoosa-river-peters-island-jay-bird', 4.7],
  ['tallapoosa-river-bibbys-horseshoe-bend', 17.8],
  ['tallapoosa-river-germanys-jay-bird', 15.3],
  ['tallapoosa-river-bibbys-jay-bird', 23.6],
] as const)('tracks the reviewed Tallapoosa channel and rejects the old line for %s', async (slug, miles) => {
  const [start, end] = routeAccessPoints(getRiverBySlug(slug)!);
  const feature = (await loadBuildRouteGeometry(slug))!;
  const line = gpxSegment(prepareGpxTrace(slug, feature), start, end)!.coordinates;
  expect(end.mileFromStart).toBe(miles);
  expect(line.length).toBeGreaterThan(250);
  let meters = 0;
  for (let i = 1; i < line.length; i++) {
    const step = Math.hypot((line[i][0] - line[i - 1][0]) * 93_450, (line[i][1] - line[i - 1][1]) * 110_900);
    expect(step).toBeLessThan(270);
    meters += step;
  }
  expect(Math.abs(meters / 1609.344 - miles)).toBeLessThan(0.1);
  // All but the upper section and the separate Peters Island launch pass the AL 49 ramp.
  if (!slug.endsWith('germanys-ferry') && !slug.includes('peters-island')) {
    expect(line.some(([x, y]) => Math.abs(x + 85.74103) < 0.00025 && Math.abs(y - 32.97617) < 0.00025)).toBe(true);
  }
  expect(acceptsRouteGeometry(slug, { properties: {} })).toBe(false);
  expect(tripGpxPath(slug, start.id, end.id)).not.toBe('/api/rivers/' + slug + '/trip.gpx?' +
    new URLSearchParams({ putin: start.id, takeout: end.id }));
});

const wapsi = 'wapsipinicon-river-independence-quasqueton';
it('ends both Wapsi approaches at the campground upstream of the rock arches', async () => {
  const river = getRiverBySlug(wapsi)!;
  const points = routeAccessPoints(river);
  const feature = await loadBuildRouteGeometry(wapsi);
  const trace = prepareGpxTrace(wapsi, feature);
  const pairs = previousGpxPairs(wapsi);
  expect(pairs).toHaveLength(3);
  expect(points.map(point => point.mileFromStart)).toEqual([0, 8, 12.8]);
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
    const start = points[a], end = points[b];
    const line = gpxSegment(trace, start, end)!.coordinates;
    expect(pairs).toContainEqual({ putin: start.id, takeout: end.id });
    expect(tripGpxPath(wapsi, start.id, end.id)).toContain('-reviewed-');
    expect(line.length).toBeGreaterThan(500);
    expect(line.every(([lon]) => lon < -91.7634)).toBe(true);
    if (b === 2) expect(line.at(-1)).toEqual([-91.763562, 42.395552]);
    if (a === 0) expect(line[0]).toEqual([-91.891372, 42.458752]);
    expect(trackMiles(line)).toBeCloseTo(end.mileFromStart - start.mileFromStart, 1);
  }
});

it('matches Alloway Creek mileage to the GPX and covers all three tidal crossings', async () => {
  const slug = 'alloway-creek-quinton-hancocks-bridge';
  const route = getRiverBySlug(slug)!;
  const [start, end] = routeAccessPoints(route);
  const trace = prepareGpxTrace(slug, (await loadBuildRouteGeometry(slug))!);
  const line = gpxSegment(trace, start, end)!.coordinates;
  expect(trackMiles(line)).toBeCloseTo(4.8, 1);
  expect(end.mileFromStart - start.mileFromStart).toBe(4.8);
  expect(route.logistics?.distanceLabel).toContain('4.8');
  const notes = route.safetyProfile?.safetyNotes?.join(' ');
  expect(notes).toMatch(/Route 49.*New Bridge.*Hancocks Bridge/);
  expect(notes).toMatch(/need not open.*24 hours/);
  expect(route.sourceLinks?.some(link => link.url.includes('QT00115'))).toBe(true);
});

it.each([
  ['short', 1.6, [-75.8487483, 38.0150575]],
  ['yellow', 2.8, [-75.8707023, 38.0161119]],
  ['blue', 3.1, [-75.8620832, 38.0052236]],
  ['black', 4.7, [-75.8719462, 38.0058537]],
  ['red', 5.1, [-75.8571729, 38.020894]],
  ['green', 6.5, [-75.8675785, 38.0211923]],
  ['brown', 12.8, [-75.8890738, 37.9683991]],
] as const)('keeps Janes Island %s on its own marked waterway and returns to the marina', async (color, miles, check) => {
  const slug = 'janes-island-' + color + '-trail-loop';
  const route = getRiverBySlug(slug)!;
  const points = routeAccessPoints(route);
  expect(points).toHaveLength(2);
  const [a, b] = points;
  const feature = (await loadBuildRouteGeometry(slug))!;
  const line = gpxSegment(prepareGpxTrace(slug, feature), a, b)!.coordinates;
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  expect(canonicalRiverRouteLineFromFeature(feature, points)?.geometry.coordinates).toEqual(line);
  expect(availableGpxSegments(route, feature)).toEqual([[a.id, b.id]]);
  expect(b.mileFromStart).toBe(miles);
  expect(Math.abs(trackMiles(line) - miles)).toBeLessThan(0.07);
  expect(line).toContainEqual(check);
  expect(line[0]).toEqual([-75.84822, 38.00993]);
  expect(line.at(-1)).toEqual(line[0]);
  if (color === 'short' || color === 'yellow') expect(line).toEqual([...line].reverse());
  const path = tripGpxPath(slug, a.id, b.id);
  expect(path).toContain('-reviewed-');
  const old = previousGpxPair(slug)!;
  expect(old.takeout).toContain('(return):38.00993:-75.84822');
  for (const url of [path, '/trip.gpx?' + new URLSearchParams(old), '/trip.gpx']) {
    let body = '', status = 0;
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(new URL(url, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(200);
    const track = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)];
    expect(track.map(([, lat, lon]) => [Number(lon), Number(lat)])).toEqual(line);
  }
});

it.each([
  ['minnesota-river-morton-highway-4', 26.42, [-94.9733846, 44.5407006], [-94.888953, 44.5145065]],
  ['minnesota-river-highway-4-harkin-store', 11.36, [-94.6988352, 44.4092955], [-94.65648, 44.3964001], [-94.6360085, 44.3939516]],
  ['minnesota-river-harkin-store-buessman', 8.97, [-94.5190974, 44.3703962]],
] as const)('keeps new and bookmarked %s exports on the DNR trail', async (slug, miles, ...bends) => {
  const route = getRiverBySlug(slug)!;
  const points = routeAccessPoints(route);
  const feature = await loadBuildRouteGeometry(slug);
  const trace = prepareGpxTrace(slug, feature);
  const old = previousGpxPairs(slug);
  const count = slug === 'minnesota-river-morton-highway-4' ? 10 : 1;
  expect(old).toHaveLength(count);
  expect(availableGpxSegments(route, feature)).toHaveLength(count);
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  const full = gpxSegment(trace, points[0], points.at(-1)!)!.coordinates;
  expect(canonicalRiverRouteLineFromFeature(feature, points)?.geometry.coordinates).toEqual(full);
  // The DNR line includes one 208 m straight section on the way to Buessman.
  expect(Math.abs(trackMiles(full, 210) - miles)).toBeLessThan(0.06);
  for (const bend of bends) expect(full).toContainEqual(bend);
  for (const [i, a] of points.entries()) {
    for (const b of points.slice(i + 1)) {
      const pair = { putin: a.id, takeout: b.id };
      expect(old).toContainEqual(pair);
      const path = tripGpxPath(slug, a.id, b.id);
      expect(path).toContain('-reviewed-20261229');
      const expected = gpxSegment(trace, a, b)!.coordinates;
      const urls = [path, '/trip.gpx?' + new URLSearchParams(pair)];
      if (i === 0 && b === points.at(-1)) urls.push('/trip.gpx');
      for (const url of urls) {
        let status = 0, body = '';
        const response = {
          writeHead(code: number) { status = code; },
          end(value: Buffer) { body = String(value); },
        } as unknown as ServerResponse;
        await handleRiverTripPack(new URL(url, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
        expect(status).toBe(200);
        const track = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)];
        expect(track.map(([, lat, lon]) => [Number(lon), Number(lat)])).toEqual(expected);
      }
    }
  }
});

it('keeps all ten Upper Hudson segments on the reviewed river line above Rockwell Falls', async () => {
  const slug = 'hudson-river-thurman-station-hadley';
  const route = getRiverBySlug(slug)!;
  const points = routeAccessPoints(route);
  const feature = await loadBuildRouteGeometry(slug);
  const trace = prepareGpxTrace(slug, feature);
  const old = previousGpxPairs(slug);
  expect(old).toHaveLength(10);
  expect(availableGpxSegments(route, feature)).toHaveLength(10);
  expect(points.map(p => p.mileFromStart)).toEqual([0, 5.9, 7.5, 11.7, 14.1]);
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  for (const [i, a] of points.entries()) {
    for (const b of points.slice(i + 1)) {
      expect(old).toContainEqual({ putin: a.id, takeout: b.id });
      expect(tripGpxPath(slug, a.id, b.id)).toContain('-reviewed-');
      const line = gpxSegment(trace, a, b)!.coordinates;
      expect(Math.abs(trackMiles(line) - (b.mileFromStart - a.mileFromStart))).toBeLessThan(0.09);
      expect(line.every(([, y]) => y >= 43.320921)).toBe(true);
      if (i === 0) {
        expect(line[0]).toEqual([-73.8191526, 43.4800718]);
        expect(line).toContainEqual([-73.8491653, 43.4563334]);
      }
      if (b === points.at(-1)) expect(line.at(-1)).toEqual([-73.846278, 43.320921]);
    }
  }
});

it('rejects the reversed downstream trip from Hadley, including saved selections', async () => {
  const slug = 'hudson-river-hadley-lake-luzerne';
  expect(getRiverBySlug(slug)).toBeFalsy();
  expect(acceptsRouteGeometry(slug, {})).toBe(false);
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  const pair = new URLSearchParams({ putin: slug + '-put-in', takeout: slug + '-take-out' });
  for (const query of ['', '?' + pair]) {
    let status = 0;
    const response = { writeHead(code: number) { status = code; }, end() {} } as unknown as ServerResponse;
    await handleRiverTripPack(new URL('https://example.test/trip.gpx' + query), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(404);
  }
});

function trackMiles(line: readonly (readonly number[])[], maxStepMeters = 190) {
  let meters = 0;
  for (let i = 1; i < line.length; ++i) {
    const [x, y] = line[i], [a, b] = line[i - 1];
    const step = Math.hypot((x - a) * Math.cos(y * Math.PI / 180) * 111500, (y - b) * 111100);
    expect(step).toBeLessThan(maxStepMeters);
    meters += step;
  }
  return meters / 1609.344;
}

it.each([
  ['tilghman-bay-hundred-bayshore-lowes-wharf', 2.9, -76.335, 38.773],
  ['tilghman-bay-hundred-lowes-cabin-cove-loop', 1.5, -76.331, 38.758],
  ['tilghman-bay-hundred-claiborne-tilghman-creek', 5.5, -76.254, 38.863],
  ['tilghman-bay-hundred-claiborne-wades-point-loop', 2.6, -76.298, 38.830],
  ['tilghman-bay-hundred-black-walnut-cove-loop', 2.9, -76.338, 38.669],
  ['tilghman-bay-hundred-balls-creek-loop', 3.2, -76.284, 38.731],
] as const)('preserves the full tidal planning line for %s', async (slug, miles, lon, lat) => {
  const route = getRiverBySlug(slug)!;
  const [a, b] = routeAccessPoints(route);
  const feature = (await loadBuildRouteGeometry(slug))!;
  const line = gpxSegment(prepareGpxTrace(slug, feature), a, b)!.coordinates;
  expect(previousGpxPair(slug)).toEqual({ putin: a.id, takeout: b.id });
  expect(tripGpxPath(slug, a.id, b.id)).toContain('-reviewed-');
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  expect(b.mileFromStart).toBe(miles);
  expect(Math.abs(trackMiles(line) - miles)).toBeLessThan(0.06);
  expect(line.some(([x, y]) => Math.hypot(x - lon, y - lat) < 0.002)).toBe(true);
  expect(canonicalRiverRouteLineFromFeature(feature, [a, b])?.geometry.coordinates).toEqual(line);
  if (slug.endsWith('-loop')) {
    expect(line.at(-1)).toEqual(line[0]);
    expect(route.logistics?.distanceLabel).toContain('round trip');
    const other = { ...a, longitude: a.longitude! + 0.00001 };
    expect(gpxSegment(prepareGpxTrace(slug, feature), other, other)).toBeNull();
  } else {
    expect(line.at(-1)).not.toEqual(line[0]);
    expect(route.logistics?.distanceLabel).toContain('one way');
  }
});

it.each(['guadalupe-river-fm766-sh72', 'guadalupe-river-fm766-fm236'])('explains the unverified Cuero bypass on %s', slug => {
  const route = getRiverBySlug(slug)!;
  expect(route.safetyProfile?.safetyNotes?.join(' ')).toContain('dam remnants');
  expect(route.safetyProfile?.hazards).not.toContain('mandatory_takeout');
  expect(JSON.stringify(route)).not.toMatch(/mandatory portage|remnant.dam portage|dam.remnant portage/i);
});

it('warns about the old Ford Dam crossing and keeps it out of downstream map data', async () => {
  const slug = 'mississippi-river-east-river-flats-hidden-falls';
  const route = getRiverBySlug(slug)!;
  expect(route.safetyProfile?.safetyNotes?.[0]).toContain('Discard the old GPX');
  expect(route.logistics?.summary).toContain('spillway');
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  const downstream = await loadBuildRouteGeometry('mississippi-river-hidden-falls-harriet-island');
  // The old NHD asset included upstream segments, even beyond the dam.
  const lines = downstream?.geometry?.coordinates as number[][][];
  expect(lines.flat().some(([lon, lat]) => lon < -93.199 && lat > 44.915 && lat < 44.916)).toBe(false);
});

it('withholds the Ore Pond dam trace and keeps Western Boulevard as a landmark only', async () => {
  const slug = 'cedar-creek-ore-pond-dudley-park';
  const route = getRiverBySlug(slug)!;
  expect(route.safetyProfile?.safetyNotes?.[0]).toContain('Discard the old GPX');
  expect(route.statusText).toContain('winter-storm');
  expect(availableGpxSegments(route, await loadBuildRouteGeometry(slug))).toEqual([]);
  const points = routeAccessPoints(route);
  expect(points.find(p => p.id === 'cedar-western-blvd')?.accessPointRole).toBe('navigation-waypoint');
  for (const format of ['ics', 'gpx'] as const) {
    const url = new URL('https://example.test/trip.' + format + '?putin=cedar-western-blvd&takeout=cedar-dudley-park');
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(url, response, 'fixture', true, slug, format);
    expect(status).toBe(409);
    expect(JSON.parse(body).error).toBe('unverified_access_pair');
  }
});

it.each([
  ['portage-river-north-fisher-three-rivers', "Boy's Dam", 'Conservation Park'],
  ['red-cedar-river-roadside-msu', 'campus weir', 'MSU'],
  ['winnebago-river-fertile-mason-city', 'East Park Dam', 'East Park Access'],
])('warns about the missing carry on %s and keeps the calendar', async (slug, obstacle, finish) => {
  const route = getRiverBySlug(slug)!;
  expect(route.safetyProfile?.safetyNotes?.[0]).toContain('Discard the old GPX');
  expect(route.logistics?.summary).toContain(obstacle);
  expect(route.safetyProfile?.hazards).toEqual(expect.arrayContaining(['dam', 'portage']));
  expect(await loadBuildRouteGeometry(slug)).toBeNull();
  let status = 0, body = '';
  const response = {
    writeHead(code: number) { status = code; },
    end(value: Buffer) { body = String(value); },
  } as unknown as ServerResponse;
  const url = new URL('https://example.test/trip.ics?start=2027-06-01T12:00:00Z&end=2027-06-01T18:00:00Z');
  await handleRiverTripPack(url, response, 'fixture', true, slug, 'ics');
  expect(status).toBe(200);
  expect(body).toContain(finish);
});

it('excludes all withheld tracks from the published Explore overview', () => {
  const overview = JSON.parse(readFileSync('public/data/explore-map-overview.json', 'utf8'));
  const shown = new Set(overview.features.map((feature: { properties: { routeId: string } }) => feature.properties.routeId));
  expect(heldGeometryIds.filter(slug => shown.has(slug))).toEqual([]);
});

it('ends the Pigeon River download off the Crab Drive landing east of the bridge', async () => {
  const slug = 'pigeon-river-hemlock-crossing-sheldon-landing';
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  const [a, b] = routeAccessPoints(getRiverBySlug(slug)!);
  expect(b).toMatchObject({ latitude: 42.90312, longitude: -86.19612 });
  const pair = { putin: 'hemlock-crossing-kayak-launch', takeout: 'sheldon-landing-pigeon-river' };
  expect(previousGpxPair(slug)).toEqual(pair);
  const current = tripGpxPath(slug, a.id, b.id);
  expect(current).toContain('-reviewed-20270101');
  for (const path of [current, '/trip.gpx?' + new URLSearchParams(pair), '/trip.gpx']) {
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(new URL(path, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
    expect(status).toBe(200);
    expect(body).toContain('Planned distance: 3.8 mi');
    const points = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map(m => [+m[2], +m[1]]);
    expect(points.at(-1)).toEqual([-86.19619, 42.90294]);
    expect(points).not.toContainEqual([-86.195905, 42.903069]);
    expect(trackMiles(points, 115)).toBeCloseTo(3.8, 1);
  }
});

it('ends the Lime Kiln trip off Village Park above the dam, including saved links', async () => {
  const slug = 'milwaukee-river-lime-kiln-village-park';
  const route = getRiverBySlug(slug)!;
  const [a, b] = routeAccessPoints(route);
  expect(b).toMatchObject({ latitude: 43.23106, longitude: -87.97861 });
  expect(route.safetyProfile?.hazards).toContain('dam');
  expect(route.logistics?.distanceLabel).toBe('About 10 river miles');
  expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
  const old = { putin: 'Lime Kiln Park canoe ramp:43.30534:-87.95358', takeout: 'Village Park boat launch (Thiensville):43.23164:-87.97648' };
  const legacy = new URLSearchParams(old);
  const traced = new URLSearchParams({ ...old, putin: old.putin + '-trace-20261230' });
  const current = tripGpxPath(slug, a.id, b.id);
  expect(current).not.toContain('43.23164');
  for (const path of [current, '/trip.gpx', '/trip.gpx?' + legacy, '/trip.gpx?' + traced,
    '/trip.ics?' + legacy, '/trip.ics?' + new URLSearchParams({ putin: a.id, takeout: b.id })]) {
    const url = new URL(path, 'https://example.test');
    const format = url.pathname.endsWith('.ics') ? 'ics' : 'gpx';
    if (format === 'ics') {
      url.searchParams.set('start', '2027-06-01T12:00:00Z');
      url.searchParams.set('end', '2027-06-01T17:00:00Z');
    }
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(value: Buffer) { body = String(value); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(url, response, 'fixture', true, slug, format);
    expect(status, path).toBe(200);
    expect(body).toContain('10.0 mi');
    expect(body).not.toContain('43.23164');
    if (format === 'ics') continue;
    expect(body).toContain('Mequon-Thiensville Dam');
    expect(body).toContain('<wpt lat="43.23106" lon="-87.97861">');
    const line = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map(m => [+m[2], +m[1]]);
    expect(line.at(-1)).toEqual([-87.97838, 43.23088]);
    expect(line.every(([lon]) => lon >= -87.97838)).toBe(true);
    expect(trackMiles(line, 275)).toBeCloseTo(10, 1);
  }
});

it('uses one Tioughnioga approach in opposite directions at Chenango Forks', async () => {
  async function track(slug: string) {
    const [start, end] = routeAccessPoints(getRiverBySlug(slug)!);
    const feature = await loadBuildRouteGeometry(slug);
    expect(acceptsRouteGeometry(slug, { properties: { routeId: slug } })).toBe(false);
    const line = gpxSegment(prepareGpxTrace(slug, feature), start, end)!.coordinates;
    const current = tripGpxPath(slug, start.id, end.id);
    const pair = { putin: start.id, takeout: end.id };
    expect(previousGpxPairs(slug)).toContainEqual(pair);
    const previous = '/trip.gpx?' + new URLSearchParams(pair);
    expect(current).toContain('-reviewed-20270101');
    for (const path of [previous, current]) {
      let status = 0, body = '';
      const response = {
        writeHead(code: number) { status = code; },
        end(value: Buffer) { body = String(value); },
      } as unknown as ServerResponse;
      await handleRiverTripPack(new URL(path, 'https://example.test'), response, 'fixture', true, slug, 'gpx');
      expect(status).toBe(200);
      expect(body).toContain('Tioughnioga');
      if (slug.includes('greene')) expect(body).toContain('upstream');
      expect(body).toContain('lat="42.238463" lon="-75.845933"');
    }
    return line;
  }
  const arrival = await track('chenango-river-greene-chenango-forks');
  const departure = await track('chenango-river-chenango-forks-port-crane');
  const fork = departure.findIndex(([x, y]) => x === -75.842201 && y === 42.237869);
  expect(fork).toBeGreaterThan(10);
  expect(arrival.at(-1)).toEqual([-75.845933, 42.238463]);
  expect(arrival.slice(-fork - 1).reverse()).toEqual(departure.slice(0, fork + 1));
  // Stay north of the exposed bar on the bend and out of the narrow southern braid.
  for (const [lon, lat] of departure.slice(0, fork)) {
    if (lon > -75.8436 && lon < -75.8428) expect(lat).toBeGreaterThan(42.23796);
  }
});

it('ends Lorraine Gulf at US 11 and rejects the old Lakeview export', async () => {
  const slug = 'south-sandy-creek-route-95-route-11';
  const points = routeAccessPoints(getRiverBySlug(slug)!);
  expect(points.map(p => p.id)).toEqual([slug + '-cr95', slug + '-us11']);
  expect(acceptsRouteGeometry(slug, { properties: { source: 'USGS NHD Flowline' } })).toBe(false);
  for (const retired of [false, true]) {
    for (const format of ['gpx', 'ics'] as const) {
      const url = new URL('https://example.test/trip.' + format);
      url.searchParams.set('putin', retired ? 'County Route 95 South Sandy Creek access area:43.78694:-75.8975' : points[0].id);
      url.searchParams.set('takeout', retired ? slug + '-lakeview' : points[1].id);
      url.searchParams.set('start', '2027-04-10T12:00:00Z');
      url.searchParams.set('end', '2027-04-10T21:00:00Z');
      let status = 0, body = '';
      const response = {
        writeHead(code: number) { status = code; },
        end(data: unknown) { body = String(data); },
      } as unknown as ServerResponse;
      await handleRiverTripPack(url, response, 'fixture', true, slug, format);
      expect(status).toBe(retired ? 400 : 200);
      if (retired) continue;
      expect(body).toContain('12.0 mi');
      expect(body).not.toContain('Lakeview');
      if (format === 'gpx') {
        const track = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map(m => [+m[1], +m[2]]);
        expect(track[0]).toEqual([43.787683, -75.89488]);
        expect(track.at(-1)).toEqual([43.774526, -76.036739]);
        expect(track.every(([, lon]) => lon >= -76.036739)).toBe(true);
        const steps = track.slice(1).map(([lat, lon], i) =>
          Math.hypot((lat - track[i][0]) * 69.1, (lon - track[i][1]) * 49.9));
        expect(Math.max(...steps)).toBeLessThan(0.08);
        expect(steps.reduce((sum, miles) => sum + miles, 0)).toBeCloseTo(12, 1);
      }
    }
  }
});

it('places the Maybell Ditch hazard below the Juniper ramp and uses the guide distance in calendars', async () => {
  const upstream = getRiverBySlug('yampa-river-duffy-mountain-juniper-canyon')!;
  const downstream = getRiverBySlug('yampa-river-juniper-canyon-maybell-bridge')!;
  expect(upstream.takeOut).toEqual(downstream.putIn);
  expect(upstream.statusText).toContain('Take out at Juniper Canyon before');
  expect(availableGpxSegments(upstream, await loadBuildRouteGeometry(upstream.slug))).toHaveLength(1);
  expect(downstream.scoreEligibility).toBe('planning');
  expect(downstream.logistics?.distanceLabel).toBe('About 6 river miles');
  expect(downstream.safetyProfile?.safetyNotes?.join(' ')).toContain('1.75 river miles below');
  expect(downstream.safetyProfile?.hazards).toContain('portage');
  const [from, to] = routeAccessPoints(downstream);
  expect(to.mileFromStart).toBe(6);
  const query = new URLSearchParams({ putin: from.id, takeout: to.id,
    start: '2027-06-01T14:00:00Z', end: '2027-06-01T22:00:00Z' });
  let status = 0, body = '';
  const response = {
    writeHead(code: number) { status = code; },
    end(chunk: Buffer) { body = String(chunk); },
  } as unknown as ServerResponse;
  await handleRiverTripPack(new URL('https://example.test/trip.ics?' + query), response, 'fixture', true, downstream.slug, 'ics');
  expect(status).toBe(200);
  expect(body).toContain('6.0 mi');
  expect(body).not.toContain('13.0 mi');
});

it('distinguishes the Energy Center hazard on the trip from Bowersock below Riverfront Park', () => {
  const route = getRiverBySlug('kansas-river-lecompton-lawrence-riverfront')!;
  expect(route.statusText).toContain('river right');
  expect(route.logistics?.watchFor?.join(' ')).toMatch(/Lawrence Energy Center.*river right.*Bowersock Dam/);
  expect(route.logistics?.distanceLabel).toBe('About 10.2 mi');
  expect(routeAccessPoints(route).at(-1)?.name).toBe('Lawrence Riverfront Park Access Ramp');
  expect(route.sourceLinks?.some(link => link.url.endsWith('/lawrence-low-head-dam/'))).toBe(true);
});
