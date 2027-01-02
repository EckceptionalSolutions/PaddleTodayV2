import { expect, it } from 'vitest';
import { routeAccessPoints, routeSelectionFacts } from '@paddletoday/api-contract';
import type { OfflineTrip } from '../../apps/mobile/src/lib/offline-trips';
import { routeGeometryReviewHolds } from './route-geometry-review-holds.js';
import { offlineOutlineNotice, offlineReview, reviewOfflineTrip } from '../../apps/mobile/src/lib/offline-trip-review';
import { allowsUnverifiedTrace } from './gpx-segments';
import { distanceReview } from './route-estimate-review';
import { getRiverBySlug, listRivers, WITHHELD_ROUTE_SLUGS } from './rivers';

it('retires the inland Widewaters and downstream Lyons plans including the old Abbey mileage', () => {
  const routeSlug = 'erie-canal-newark-lyons';
  const [wide, putIn, , , takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  expect(offlineReview({ ...target, putInId: routeSlug + '-put-in' })).toBe('landing');
  expect(offlineReview({ ...target, takeOutId: routeSlug + '-take-out' })).toBe('landing');
  const facts = [{ label: 'Full route distance', text: 'About 7.2 official Canalway miles one way to Lyons Southside' }];
  expect(offlineReview(target, { putIn, takeOut, facts })).toBe('landing');
  expect(offlineReview({ ...target, putInId: wide.id }, { putIn: wide, takeOut })).toBeUndefined();
  const upstream = 'erie-canal-macedon-newark';
  expect(offlineReview({ routeSlug: upstream, putInId: upstream + '-put-in', takeOutId: upstream + '-take-out' })).toBe('landing');
});

it('rejects the inland Dry Canyon pin and hides any saved Gila Box line', () => {
  const routeSlug = 'gila-river-old-safford-dry-canyon';
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const oldPin = { ...takeOut, latitude: 32.8922, longitude: -109.4921 };
  expect(offlineReview(target, { putIn, takeOut: oldPin })).toBe('landing');
  const packet = { target, putIn, takeOut, missing: [], facts: [],
    geometry: { type: 'LineString' }, segment: { distanceMiles: 22, missing: [], geometry: { type: 'LineString' } } } as unknown as OfflineTrip;
  const restored = reviewOfflineTrip(packet);
  expect(restored.review).toBeUndefined();
  expect(restored.geometry).toBeNull();
  expect(restored.segment?.geometry).toBeNull();
  expect(offlineOutlineNotice(routeSlug)).toContain('Dry Canyon');
});

it.each([
  ['kinderhook-creek-east-nassau-valatie', 'East Nassau', 18.7],
  ['salmon-creek-ludlowville-cayuga-lake', 'Ludlowville Falls', 1.6],
  ['south-branch-grass-river-spruce-first-brook', 'Copper Rock Falls', 7.9],
  ['yampa-river-juniper-canyon-maybell-bridge', 'Maybell Ditch', 6],
  ['kansas-river-lecompton-lawrence-riverfront', 'Lawrence Energy Center', 10.2],
  ['anthony-kill-round-lake-mechanicville', 'Mechanicville City Dock', 7],
  ['erie-canal-lyons-seneca-county-line', 'Lock E26', 14.4],
  ['erie-canal-st-johnsville-canajoharie', 'Lock E15', 10.4],
  ['erie-canal-canajoharie-fultonville', 'Lock E13', 12.6],
  ['erie-canal-fultonville-amsterdam', 'Lock E12', 9.3],
  ['erie-canal-amsterdam-rotterdam-junction', 'Lock E10', 9.3],
  ['erie-canal-rotterdam-junction-freemans-bridge', 'Lock E8', 9],
  ['mohawk-river-freemans-bridge-lock-7', 'Vischer Ferry', 6.9],
  ['erie-canal-lock-e7-waterford-flight', 'Crescent', 9.95],
  ['erie-canal-waterford-flight', 'Lock E5', 2.74],
  ['fall-river-cave-falls-concrete', 'Concrete CCC Bridge', 14.7],
  ['portage-river-north-fisher-three-rivers', "Boy's Dam", null],
  ['red-cedar-river-roadside-msu', 'campus weir', null],
  ['cedar-creek-ore-pond-dudley-park', 'Ore Pond dam', 6.4],
  ['mississippi-river-east-river-flats-hidden-falls', 'Ford Dam', 5],
  ['guadalupe-river-fm766-sh72', 'dam remnants', 6.6],
  ['guadalupe-river-fm766-fm236', 'dam remnants', 13.8],
  ['delaware-river-lambertville-firemens-eddy', 'wing dam', 1.8],
  ['delaware-river-firemens-eddy-trenton', 'Scudders', 14.5],
  ['north-branch-potomac-black-oak-fairgrounds', 'Black Oak', 16.4],
  ['north-branch-potomac-mason-spring-gap', 'Spring Gap', 10.8],
  ['raquette-river-forked-lake-deerland', 'Buttermilk Falls', 4.5],
  ['raquette-river-raymondville-massena-springs', 'Baxterville', 7.8],
  ['raquette-river-piercefield-parmenter', 'Moody Falls', 17.6],
  ['broad-river-neal-shoals-strother', 'Neal Shoals Dam', 20.8],
  ['black-river-watertown-dexter-canyon', 'Glen Park Dam', 7.4],
  ['willimantic-river-commuter-route-66', 'Eagleville Dam', 21.4],
  ['milwaukee-river-thiensville-badger-meter', 'below the dam', 4.7],
  ['bitterroot-river-bell-crossing-chief-looking-glass', 'ends inland at Chief Looking Glass', 21],
  ['st-marys-river-great-mills-st-marys-city', 'No bypass has been verified', 7],
] as const)('hides both retained outlines for %s while keeping the trip and other missing details', (routeSlug, notice, miles) => {
  const route = getRiverBySlug(routeSlug)!;
  const points = routeAccessPoints(route);
  const putIn = points[0], takeOut = points.at(-1)!;
  const geometry = { type: 'LineString', coordinates: [putIn, takeOut].map(p => [p.longitude, p.latitude]) };
  const packet = {
    target: { routeSlug, putInId: putIn.id, takeOutId: takeOut.id },
    putIn, takeOut, geometry, facts: [], missing: ['Route geometry', 'Weather'],
    segment: { geometry, distanceMiles: miles, missing: ['Selected segment geometry'] },
  } as unknown as OfflineTrip;
  expect(offlineOutlineNotice(routeSlug)).toContain(notice);
  const restored = reviewOfflineTrip(packet);
  expect(restored.review).toBeUndefined();
  expect(restored.geometry).toBeNull();
  expect(restored.segment?.geometry).toBeNull();
  expect(restored.segment?.distanceMiles).toBe(miles);
  expect(restored.missing).toEqual(['Weather']);
  expect(restored.segment?.missing).toEqual(miles === null
    ? ['Selected segment distance', 'Selected segment time estimate'] : []);
  expect(packet.geometry).toBe(geometry);
});

it.each([
  ['ausable-east-branch-hulls-falls-keene', 6.3],
  ['ausable-east-branch-keene-upper-jay', 6.3],
  ['broad-river-us281-us172', 5.8],
] as const)('rejects outdated saved mileage and outlines on %s', (routeSlug, distanceMiles) => {
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { target, putIn, takeOut, facts: [{ label: 'Full route distance', text: distanceMiles + ' miles' }],
    segment: { distanceMiles }, geometry: { type: 'LineString' } } as unknown as OfflineTrip;
  const restored = reviewOfflineTrip(packet);
  expect(restored.review).toBe('landing');
  expect(restored.geometry).toBeNull();
  expect(restored.segment).toBeUndefined();
});

it('applies the catalog holds and verified access pairs to offline copies without blocking corrected landings', () => {
  for (const routeSlug of WITHHELD_ROUTE_SLUGS) {
    expect(offlineReview({ routeSlug, putInId: 'a', takeOutId: 'b' }), routeSlug).toBe('withdrawn');
  }
  let checked = 0;
  for (const route of listRivers()) {
    if (routeGeometryReviewHolds.has(route.slug)) expect(offlineOutlineNotice(route.slug), route.slug).toBeTruthy();
    const points = routeAccessPoints(route);
    for (const old of route.accessPoints ?? []) {
      if (!points.some(point => point.id === old.id)) {
        expect(offlineReview({ routeSlug: route.slug, putInId: points[0].id, takeOutId: old.id })).toBe('waypoint');
      }
    }
    for (const [i, putIn] of points.entries()) {
      for (const takeOut of points.slice(i + 1)) {
        const target = { routeSlug: route.slug, putInId: putIn.id, takeOutId: takeOut.id };
        const pair = routeSelectionFacts(route, points, putIn.id, takeOut.id);
        const landmark = [putIn, takeOut].some(p => p.accessPointRole === 'navigation-waypoint');
        const expected = landmark ? 'waypoint' : !pair.connected ? (allowsUnverifiedTrace(route) ? 'section' : 'pair')
          : distanceReview.has(route.slug) ? 'distance' : undefined;
        // The mobile fix can ship before the corrected catalog. Reject the old
        // Lincoln listing even if an older API still returns its unchanged IDs.
        if (route.slug === 'penobscot-river-lincoln-howland' && putIn.name === 'Lincoln Boat Launch') {
          expect(offlineReview(target, { putIn, takeOut })).toBe('landing');
          continue;
        }
        expect(offlineReview(target, { putIn, takeOut }), JSON.stringify(target)).toBe(expected);
        // Recreate the old numeric fields from access markers or the first
        // number in a full-route label. Old packets had no timeBasis field.
        const distance = route.logistics?.distanceLabel ?? '';
        const time = route.logistics?.estimatedPaddleTime ?? '';
        const raw = takeOut.mileFromStart - putIn.mileFromStart;
        const oldMiles = raw > 0 ? Number(raw.toFixed(1)) : pair.fullRoute ? Number(distance.match(/\d+(?:\.\d+)?/)?.[0]) || null : null;
        const restored = reviewOfflineTrip({
          target, putIn, takeOut, missing: ['Route geometry'],
          facts: [{ label: 'Full route distance', text: distance }, { label: 'Full route paddle time', text: time }],
          segment: { distanceMiles: oldMiles, estimatedPaddleMinutes: { min: 30, max: 30 }, geometry: null, missing: [] },
        } as OfflineTrip);
        expect(restored.segment?.distanceMiles ?? null, JSON.stringify(target)).toBe(landmark ? null : pair.distanceMiles);
        expect(restored.segment?.estimatedPaddleMinutes ?? null, JSON.stringify(target)).toEqual(landmark ? null : pair.minutes);
        checked++;
      }
    }
  }
  expect(checked).toBeGreaterThan(4000);
});

it('rejects saved Brushy Creek directions downstream of the Red Bud bridge', () => {
  const routeSlug = 'brushy-creek-chisholm-trail-red-bud';
  const route = getRiverBySlug(routeSlug)!;
  const [putIn, takeOut] = routeAccessPoints(route);
  const bridge = { id: 'brushy-red-bud-cr122', latitude: 30.531, longitude: -97.61425 };
  expect(route.takeOut).toMatchObject(bridge);
  expect(takeOut).toMatchObject({ ...bridge, mileFromStart: 5.7 });
  expect(putIn).toMatchObject({ latitude: 30.51307, longitude: -97.68939 });
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { target, putIn, takeOut, missing: [], segment: { distanceMiles: 5.7 },
    facts: [{ label: 'Full route distance', text: 'About 5.7 miles' }] } as unknown as OfflineTrip;
  const old = { ...takeOut, latitude: 30.53082, longitude: -97.61374 };
  expect(offlineOutlineNotice(routeSlug)).toContain('three portages');
  expect(offlineOutlineNotice(routeSlug)).toBe(routeGeometryReviewHolds.get(routeSlug));
  expect(reviewOfflineTrip({ ...packet, takeOut: old })).toMatchObject({ review: 'landing', geometry: null, segment: undefined });
  expect(offlineReview(target, packet)).toBeUndefined();
});

it('uses the DNR Burnett ramp and retires the old White River take-out even with the same landing ID', () => {
  const routeSlug = 'west-fork-white-river-henderson-ford-paragon';
  const route = getRiverBySlug(routeSlug)!;
  const [putIn, takeOut] = routeAccessPoints(route);
  const ramp = { id: 'white-river-burnett-landing-paragon', latitude: 39.37353002, longitude: -86.5582389 };
  expect(route.takeOut).toMatchObject(ramp);
  expect(takeOut).toMatchObject({ ...ramp, mileFromStart: 23.5 });
  expect(putIn).toMatchObject({ latitude: 39.49870436, longitude: -86.35706695 });
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { target, putIn, takeOut, missing: [], segment: { distanceMiles: 23.5 },
    facts: [{ label: 'Full route distance', text: 'About 23.5 miles' }] } as unknown as OfflineTrip;
  const old = { ...takeOut, latitude: 39.434075, longitude: -86.44855 };
  expect(offlineOutlineNotice(routeSlug)).toContain('Burnett Landing');
  expect(offlineOutlineNotice(routeSlug)).toBe(routeGeometryReviewHolds.get(routeSlug));
  expect(reviewOfflineTrip({ ...packet, takeOut: old })).toMatchObject({ review: 'landing', geometry: null, segment: undefined });
  expect(offlineReview(target, packet)).toBeUndefined();
});

it('retires the old Eureka pin and trace even though both access IDs are unchanged', () => {
  const routeSlug = 'north-raccoon-river-eureka-henderson';
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  expect(putIn).toMatchObject({ id: 'eureka-bridge-access', latitude: 42.01347, longitude: -94.43156 });
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const old = { ...putIn, latitude: 42.0156, longitude: -94.4384 };
  const packet = { target, putIn: old, takeOut, missing: [], segment: { distanceMiles: 4.5 } } as unknown as OfflineTrip;
  expect(offlineOutlineNotice(routeSlug)).toContain('Henderson');
  expect(reviewOfflineTrip(packet)).toMatchObject({ review: 'landing', geometry: null, segment: undefined });
  expect(offlineReview(target, { putIn, takeOut })).toBeUndefined();
});

it('rejects the old Lum Park mileage even with unchanged access IDs and coordinates', () => {
  const routeSlug = 'mississippi-river-lum-park-kiwanis';
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = {
    target, putIn, takeOut, facts: [{ label: 'Full route distance', text: 'About 3.5 mi plus 201-yard portage' }],
    segment: { distanceMiles: 3.5 }, missing: [],
  } as unknown as OfflineTrip;
  expect(offlineOutlineNotice(routeSlug)).toContain('Potlatch Dam');
  expect(reviewOfflineTrip(packet)).toMatchObject({ review: 'landing', geometry: null, segment: undefined });
});

it('retires an offline Snoqualmie detour even when the Plum and Neal pins match', () => {
  const routeSlug = 'snoqualmie-river-plum-neal';
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { target, putIn, takeOut, facts: [{ label: 'Full route distance', text: 'About 8 river miles' }],
    geometry: { type: 'LineString', coordinates: [] }, missing: [] } as unknown as OfflineTrip;
  expect(reviewOfflineTrip(packet)).toMatchObject({ review: 'landing', geometry: null });
  expect(reviewOfflineTrip({ ...packet, facts: [] }).review).toBe('landing');
  packet.facts[0].text = 'About 6.2 river miles';
  expect(reviewOfflineTrip(packet).review).toBeUndefined();
});

it.each([
  'old-erie-canal-cedar-bay-chittenango-landing',
  'north-branch-saranac-river-north-branch-road-out-and-back',
  'jacks-fork-river-blue-spring-bay-creek',
  'san-juan-river-vereda-among-waters',
  'selway-falls-wild-goose-clearwater',
  'janes-island-short-trail-loop',
  'janes-island-yellow-trail-loop',
  'janes-island-blue-trail-loop',
  'janes-island-black-trail-loop',
  'janes-island-red-trail-loop',
  'janes-island-green-trail-loop',
  'janes-island-brown-trail-loop',
  'minnesota-river-morton-highway-4',
  'minnesota-river-highway-4-harkin-store',
  'minnesota-river-harkin-store-buessman',
  'delaware-river-bulls-island-lambertville',
  'delaware-river-firemens-eddy-washington-crossing',
  'north-branch-potomac-westernport-mccoole',
  'north-branch-potomac-mccoole-black-oak',
  'hudson-river-thurman-station-hadley',
  'tilghman-bay-hundred-bayshore-lowes-wharf',
  'wapsipinicon-river-independence-quasqueton',
  'tilghman-bay-hundred-lowes-cabin-cove-loop',
  'tilghman-bay-hundred-claiborne-tilghman-creek',
  'tilghman-bay-hundred-claiborne-wades-point-loop',
  'tilghman-bay-hundred-black-walnut-cove-loop',
  'tilghman-bay-hundred-balls-creek-loop',
  'tallapoosa-river-bibbys-germanys-ferry',
  'tallapoosa-river-germanys-horseshoe-bend',
  'tallapoosa-river-horseshoe-bend-jay-bird',
  'tallapoosa-river-peters-island-jay-bird',
  'tallapoosa-river-bibbys-horseshoe-bend',
  'tallapoosa-river-germanys-jay-bird',
  'tallapoosa-river-bibbys-jay-bird',
  'merrimack-river-franklin-boscawen',
  'merrimack-river-boscawen-intervale',
  'merrimack-river-intervale-riverland',
  'merrimack-river-boscawen-riverland',
  'merrimack-river-intervale-sewalls-falls',
  'merrimack-river-boscawen-sewalls-falls',
  'merrimack-river-franklin-sewalls-falls',
  'deerfield-river-zoar-picnic-shunpike',
  'deerfield-river-shunpike-east-charlemont',
  'deerfield-river-zoar-picnic-east-charlemont',
  'san-miguel-river-down-valley-specie-creek',
  'san-miguel-river-specie-beaver',
  'roaring-fork-basalt-carbondale',
  'lynches-river-indigo-wicklow',
  'taylor-river-five-mile-almont',
])('rejects offline shortcuts for %s even with current access IDs', routeSlug => {
  const points = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const putIn = points[0], takeOut = points.at(-1)!;
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { target, putIn, takeOut, facts: [], missing: [],
    geometry: { lines: [], source: 'USGS NHD Flowline' } } as unknown as OfflineTrip;
  expect(reviewOfflineTrip(packet)).toMatchObject({ review: 'landing', geometry: null });
  packet.geometry!.source = routeSlug.startsWith('minnesota-river-')
    ? 'Minnesota DNR State Water Trails - Map 4 corridor, access and imagery review' : 'USGS NHD and access review - test';
  expect(reviewOfflineTrip(packet).review).toBeUndefined();
  if (routeSlug.startsWith('deerfield-river-')) {
    const old = routeSlug.includes('zoar-picnic')
      ? { putIn: { ...putIn, longitude: -72.948609 }, takeOut }
      : { putIn, takeOut: { ...takeOut, longitude: -72.822 } };
    expect(offlineReview(target, old)).toBe('landing');
  }
  if (routeSlug.startsWith('san-miguel-river-')) {
    expect(offlineReview(target, { putIn: { ...putIn, latitude: 38.030917 }, takeOut })).toBe('landing');
    expect(offlineReview(target, { putIn, takeOut: { ...takeOut, latitude: 38.106897 } })).toBe('landing');
  }
  if (routeSlug === 'roaring-fork-basalt-carbondale') {
    expect(offlineReview(target, { putIn: { ...putIn, latitude: 39.367508 }, takeOut })).toBe('landing');
    expect(offlineReview(target, { putIn, takeOut: { ...takeOut, longitude: -107.224 } })).toBe('landing');
  }
  if (routeSlug === 'hudson-river-thurman-station-hadley') {
    const facts = [{ label: 'Full route distance', text: 'Approximately 14 river miles' }];
    expect(offlineReview(target, { putIn, takeOut, facts })).toBe('landing');
    facts[0].text = 'Approximately 14.1 river miles';
    expect(offlineReview(target, { putIn, takeOut, facts })).toBeUndefined();
  }
  if (routeSlug === 'wapsipinicon-river-independence-quasqueton') {
    const iron = points[1];
    expect(offlineReview({ ...target, putInId: iron.id }, {
      putIn: iron, takeOut: { ...takeOut, latitude: 42.39221 },
    })).toBe('landing');
    expect(offlineReview({ ...target, takeOutId: iron.id }, {
      putIn: { ...putIn, longitude: -91.8948 }, takeOut: iron,
    })).toBe('landing');
  }
  if (routeSlug.startsWith('janes-island-') || routeSlug.startsWith('tilghman-bay-hundred-')) {
    expect(offlineReview(target, { putIn, takeOut,
      facts: [{ label: 'Full route distance', text: 'Approximately 3.33 miles round trip from Bayshore Road to Lowes Wharf' }],
    })).toBe('landing');
  }
  if (routeSlug.startsWith('old-erie-')) {
    expect(offlineReview(target, { putIn: { ...putIn, latitude: 43.04328 }, takeOut })).toBe('landing');
  }
});

it('rejects the misplaced Wilcox portage marker as either end of a saved trip', () => {
  const routeSlug = 'deerfield-river-wilcox-hollow-stillwater';
  const [start, end] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const old = routeSlug + '-portage';
  expect(offlineReview({ routeSlug, putInId: start.id, takeOutId: old })).toBe('landing');
  expect(offlineReview({ routeSlug, putInId: old, takeOutId: end.id })).toBe('landing');
});

it('removes saved Lane City Dam crossings and rejects the old Hollywood Bottom pin and incomplete distance', () => {
  const routeSlug = 'colorado-river-fm960-hollywood-bottom';
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  expect(offlineOutlineNotice(routeSlug)).toContain('Lane City Dam');
  expect(offlineReview(target, { putIn, takeOut: { ...takeOut, longitude: -96.04 } })).toBe('landing');
  const old = { target, putIn, takeOut, missing: [], geometry: { lines: [] },
    facts: [{ label: 'Full route distance', text: 'About 19 mi' }] } as unknown as OfflineTrip;
  expect(reviewOfflineTrip(old)).toMatchObject({ review: 'landing', geometry: null, facts: [] });
});

it.each([
  ['delaware-river-port-jervis-milford', 8, 9.1],
  ['american-river-harrington-howe', 6.3, 4.1],
  ['kennebec-river-sidney-augusta', 16, 9.1],
  ['kennebec-river-waterville-augusta', 24, 17.1],
  ['kennebec-river-augusta-gardiner', 9, 6.6],
  ['kennebec-river-augusta-hallowell', 6, 2.4],
  ['kennebec-river-augusta-chelsea', 8, 2.9],
  ['clinch-river-blackford-pucketts-hole', 7.3, 8.9],
  ['south-branch-grass-river-spruce-first-brook', 6.5, 7.9],
  ['yampa-river-juniper-canyon-maybell-bridge', 13, 6],
  ['chenango-river-greene-chenango-forks', 12, 16],
  ['chenango-river-chenango-forks-port-crane', 5, 5.6],
  ['north-branch-au-sable-lovells-kelloggs', 8, 11.3],
  ['esopus-creek-mount-marion-saugerties', 5, 3],
  ['clark-fork-river-milltown-sharon', 5, 2.5],
  ['clark-fork-river-sharon-jacobs-island', 5, 3.6],
  ['clark-fork-river-jacobs-silver-park', 3.5, 1.4],
  ['clark-fork-river-milltown-jacobs-island', 10, 6.1],
  ['clark-fork-river-sharon-silver-park', 8.5, 5],
  ['clark-fork-river-milltown-silver-park', 14, 7.5],
] as const)('flags old mileage for %s even though both landing IDs are unchanged', (routeSlug, old, miles) => {
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { target, putIn, takeOut, facts: [{ label: 'Full route distance', text: old + ' river miles' }],
    segment: { distanceMiles: old, estimatedPaddleMinutes: 210, missing: [] }, missing: [] } as unknown as OfflineTrip;
  expect(reviewOfflineTrip(packet)).toMatchObject({ review: 'distance', facts: [],
    segment: { distanceMiles: null, estimatedPaddleMinutes: null } });
  packet.facts[0].text = miles + ' river miles';
  expect(offlineReview(target, packet)).toBe('distance');
  packet.segment!.distanceMiles = miles;
  expect(offlineReview(target, packet)).toBeUndefined();
});

it.each([[0, 2, 18.7], [0, 1, 11], [1, 2, 7.7]])('flags old Delhi–Walton mileage for stops %i to %i', (start, end, old) => {
  const routeSlug = 'west-branch-delaware-river-delhi-walton';
  const route = getRiverBySlug(routeSlug)!;
  const points = routeAccessPoints(route);
  const putIn = points[start], takeOut = points[end];
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { target, putIn, takeOut, facts: [{ label: 'Full route distance',
    text: 'Approximately 18.7 river miles from Delhi Riverwalk to the Walton hand launch' }],
    segment: { distanceMiles: old, missing: [] }, missing: [] } as unknown as OfflineTrip;
  expect(reviewOfflineTrip(packet)).toMatchObject({ review: 'distance', facts: [],
    segment: { distanceMiles: null, estimatedPaddleMinutes: null } });
  packet.facts[0].text = route.logistics!.distanceLabel!;
  expect(offlineReview(target, packet)).toBe('distance');
  packet.segment!.distanceMiles = routeSelectionFacts(route, points, putIn.id, takeOut.id).distanceMiles;
  expect(offlineReview(target, packet)).toBeUndefined();
});

it('keeps a valid Little Fork bailout while rejecting truncated mileage to Lofgren', () => {
  const routeSlug = 'little-fork-river-fiedler-lofgren-park';
  const [putIn, midway, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { putIn, takeOut, segment: { distanceMiles: 7.7 } } as unknown as OfflineTrip;
  expect(offlineReview(target, packet)).toBe('distance');
  expect(offlineReview({ ...target, takeOutId: midway.id }, { ...packet, takeOut: midway })).toBeUndefined();
  packet.segment!.distanceMiles = 16.1;
  expect(offlineReview({ ...target, putInId: midway.id }, { ...packet, putIn: midway })).toBeUndefined();
});

it('rejects old Cedar Creek plans using Western Boulevard as a landing', () => {
  const routeSlug = 'cedar-creek-ore-pond-dudley-park';
  expect(offlineReview({ routeSlug, putInId: 'cedar-western-blvd', takeOutId: 'cedar-dudley-park' })).toBe('waypoint');
  expect(offlineReview({ routeSlug, putInId: 'cedar-white-bridge', takeOutId: 'cedar-western-blvd' })).toBe('waypoint');
});

it.each([
  ['milwaukee-river-lime-kiln-village-park', 43.23164, -87.97648, 43.23106, -87.97861, 10],
  ['winnebago-river-fertile-mason-city', 43.1546609, -93.1832896, 43.156164, -93.183519, 19.4],
  ['pigeon-river-hemlock-crossing-sheldon-landing', 42.90377, -86.19734, 42.90312, -86.19612, 3.8],
] as const)('retires the old finish and saved line for %s', (routeSlug, lat, lon, latitude, longitude, miles) => {
  const route = getRiverBySlug(routeSlug)!;
  const points = routeAccessPoints(route);
  const [putIn, takeOut] = points;
  expect(takeOut).toMatchObject({ latitude, longitude });
  expect(routeSelectionFacts(route, points, putIn.id, takeOut.id).distanceMiles).toBe(miles);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  expect(offlineReview(target, { putIn, takeOut, facts: [{ label: 'Full route distance', text: route.logistics!.distanceLabel! }] })).toBeUndefined();
  const packet = { target, putIn, takeOut: { ...takeOut, latitude: lat, longitude: lon },
    geometry: { lines: [] }, missing: [], facts: [] } as unknown as OfflineTrip;
  expect(reviewOfflineTrip(packet)).toMatchObject({ review: 'landing', geometry: null, segment: undefined });
  expect(offlineReview(target, { putIn, takeOut })).toBeUndefined();
});

it.each(['chenango-river-greene-chenango-forks', 'chenango-river-chenango-forks-port-crane'])('requires a reviewed Forks channel for offline %s', routeSlug => {
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const geometry = { lines: [[[-75.845227, 42.238143], [-75.843277, 42.236149]]], source: 'USGS NHD Flowline' };
  expect(offlineReview(target, { putIn, takeOut, geometry })).toBe('landing');
  expect(offlineReview(target, { putIn, takeOut, geometry: { ...geometry, source: 'USGS NHD and access review - Chenango Forks channel' } })).toBeUndefined();
});

it('keeps the old Lakeview trip out of the Lorraine Gulf offline map', () => {
  const routeSlug = 'south-sandy-creek-route-95-route-11';
  const [putIn, takeOut] = routeAccessPoints(getRiverBySlug(routeSlug)!);
  const target = { routeSlug, putInId: putIn.id, takeOutId: takeOut.id };
  const packet = { target, putIn, takeOut, missing: [], segment: { distanceMiles: 12 },
    facts: [{ label: 'Full route distance', text: 'About 12 river miles' }] } as unknown as OfflineTrip;
  expect(offlineReview(target, packet)).toBeUndefined();
  const old = { ...packet, takeOut: { ...takeOut, latitude: 43.710084, longitude: -76.182183 } };
  expect(reviewOfflineTrip(old)).toMatchObject({ review: 'landing', geometry: null, segment: undefined });
});
