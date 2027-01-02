import type { ServerResponse } from 'node:http';
import { handleRiverTripPack } from '../server/routes/trip-pack';
import { expect, it } from 'vitest';
import { distanceMiles, boundedPaddleTimeHours, fullRouteDistanceMiles, routeSelectionFacts, paddleTimeBucketForRoute, routeAccessPoints, routeMatchesPaddleFilters } from '@paddletoday/api-contract';
import { routeAccessReviewHolds } from '../data/route-access-review-holds';
import { listAllRiversForAudit, listRivers, WITHHELD_ROUTE_SLUGS } from './rivers';
import { distanceReview } from './route-estimate-review';

it('retains conflicting source measurements for review without recommending them publicly', () => {
  const published = new Map(listRivers().map(route => [route.slug, route]));
  const conflicts = listAllRiversForAudit().filter(route => distanceReview.has(route.slug));
  expect(conflicts).toHaveLength(distanceReview.size);
  for (const source of conflicts) {
    const route = published.get(source.slug);
    expect(source.accessPoints).toHaveLength(2);
    expect(source.scoreEligibility).toBe('planning');
    expect(fullRouteDistanceMiles(source)).toBeGreaterThan(0);
    if (WITHHELD_ROUTE_SLUGS.has(source.slug)) {
      // Access withdrawals can ship independently of the mileage corrections.
      expect(routeAccessReviewHolds[source.slug]).toBeTruthy();
      expect(source.safetyProfile?.reviewStatus).toBe('needs_review');
      expect(route).toBeUndefined();
      continue;
    }
    if (!route) throw new Error('Unexplained catalog removal: ' + source.slug);
    expect(routeAccessPoints(route).map(point => point.id)).toEqual(routeAccessPoints(source).map(point => point.id));
    expect(fullRouteDistanceMiles(route)).toBeNull();
    expect(paddleTimeBucketForRoute(route)).toBe('');
    expect(routeMatchesPaddleFilters(route, { paddleLength: 'under-5' })).toBe(false);
    expect(route.summary).toContain('mapped endpoints');
    expect(route.summary).not.toMatch(/\d+(?:\.\d+)?[- ](?:river )?miles?\b/);
    expect(route.logistics?.distanceLabel).toBe('Distance under review');
  }
});

it('distinguishes the upstream High Falls turnaround from the return to Inlet', () => {
  const route = listRivers().find(r => r.slug === 'oswegatchie-river-inlet-high-falls')!;
  expect(fullRouteDistanceMiles(route)).toBe(11.1);
  expect(route.logistics?.distanceLabel).toContain('22.2 miles round trip');
  expect(route.logistics?.estimatedPaddleTime).toContain('8 hours upstream and 5 hours back');
  expect(route.logistics?.watchFor?.join(' ')).toContain('High Falls');
});

it.each([
  ['penobscot-river-winn-lincoln', 17, 30, 'South Lincoln Boat Launch', 45.34172, -68.56991],
  ['penobscot-river-eddington-orrington', 71.2, 87, 'South Orrington Boat Launch', 44.69094, -68.81878],
] as const)('uses the trail mile markers for the actual landing on %s and checks GPX separately from mileage', async (slug, start, end, name, latitude, longitude) => {
  const route = listRivers().find(r => r.slug === slug)!;
  const miles = Number((end - start).toFixed(1));
  expect(route.takeOut).toMatchObject({ name, latitude, longitude });
  expect(routeAccessPoints(route).at(-1)).toMatchObject({ name, mileFromStart: miles });
  expect(fullRouteDistanceMiles(route)).toBe(miles);
  expect(route.logistics?.distanceLabel).toBe('About ' + miles + ' river miles');
  expect(boundedPaddleTimeHours(route.logistics?.estimatedPaddleTime)).toBeNull();
  expect(paddleTimeBucketForRoute(route)).toBe('');
  expect(route.evidenceNotes[0].note).toContain('mile ' + start);
  expect(route.evidenceNotes[0].note).toContain('mile ' + end);
  expect(route.summary).toContain(name);
  expect(route.scoreEligibility).toBe('planning');
  const url = new URL('https://example.test/api/rivers/' + slug + '/trip.gpx');
  url.searchParams.set('putin', slug + '-put-in');
  url.searchParams.set('takeout', slug + '-take-out');
  let status = 0, file = '';
  const response = {
    writeHead(code: number) { status = code; },
    end(data: Buffer) { file = String(data); },
  } as unknown as ServerResponse;
  await handleRiverTripPack(url, response, 'fixture', true, slug, 'gpx');
  // The Winn source miles are valid, but the available line misses both ramps.
  if (slug.endsWith('winn-lincoln')) {
    expect(status).toBe(409);
    expect(JSON.parse(file).error).toBe('geometry_not_found');
    return;
  }
  expect(status).toBe(200);
  expect(file).toContain('Take-out: ' + name + '. Planned distance: ' + miles.toFixed(1) + ' mi. Paddle time: Time unknown.');
  if (slug.endsWith('orrington')) {
    expect(route.safetyProfile?.hazards).toContain('whitewater');
    expect(route.safetyProfile?.safetyNotes.join(' ')).toMatch(/Veazie.*Treat Falls/);
  }
});

it('never substitutes an on-water turnaround for the return landing', () => {
  const published = new Map(listRivers().map(route => [route.slug, route]));
  for (const slug of [
    'south-branch-black-river-south-lake-out-and-back',
    'piseco-outlet-route-10-west-branch-out-and-back',
    'miami-river-lewey-lake-out-and-back',
  ]) {
    const route = published.get(slug)!;
    expect(routeAccessPoints(route)).toHaveLength(1);
    expect(fullRouteDistanceMiles(route)).toBeNull();
  }
});

it.each([
  'east-branch-delaware-river-downsville-shinhopple',
  'salmon-river-pineville-compactor',
  'chemung-river-elmira-chemung',
])('keeps the trace but omits conflicting mileage and time for %s', async slug => {
  const route = listRivers().find(r => r.slug === slug)!;
  expect(distanceReview.has(slug)).toBe(true);
  expect(route.logistics?.estimatedPaddleTime).toContain('Time unknown');
  const oldEstimate = /\b(?:six|6|3\.6|10|12\.5)[- ](?:planning )?(?:river )?miles?\b/i;
  expect(JSON.stringify([route.summary, route.logistics, route.accessPoints, route.evidenceNotes])).not.toMatch(oldEstimate);
  let status = 0;
  let body = '';
  const response = {
    writeHead(code: number) { status = code; },
    end(chunk: unknown) { body = String(chunk); },
  } as unknown as ServerResponse;
  await handleRiverTripPack(new URL('https://example.test/trip.gpx'), response, 'fixture', true, slug, 'gpx');
  expect(status).toBe(200);
  expect(body).toContain('<trkpt');
  expect(body).not.toMatch(oldEstimate);
});

it('uses the West End Beach and Milford Beach river miles for the plan and GPX', async () => {
  const slug = 'delaware-river-port-jervis-milford';
  const route = listRivers().find(r => r.slug === slug)!;
  const miles = Number((255.3 - 246.2).toFixed(1));
  expect(fullRouteDistanceMiles(route)).toBe(miles);
  expect(routeAccessPoints(route).map(p => p.mileFromStart)).toEqual([0, miles]);
  expect(route.logistics?.distanceLabel).toBe('9.1 river miles');
  expect(route.evidenceNotes.some(n => n.note.includes('255.3') && n.note.includes('246.2'))).toBe(true);
  let status = 0, body = '';
  const response = {
    writeHead(code: number) { status = code; },
    end(chunk: unknown) { body = String(chunk); },
  } as unknown as ServerResponse;
  await handleRiverTripPack(new URL('https://example.test/trip.gpx'), response, 'fixture', true, slug, 'gpx');
  expect(status).toBe(200);
  expect(body).toContain('Planned distance: 9.1 mi. Paddle time: About 4 hours');
  expect(body).toContain('<trkpt');
});

it.each([
  [0, 2, 16.9], [0, 1, 8.4], [1, 2, 8.5],
])('matches Delhi–Walton plan %i to %i to its exported river line', async (start, end, miles) => {
  const slug = 'west-branch-delaware-river-delhi-walton';
  const route = listRivers().find(r => r.slug === slug)!;
  const points = routeAccessPoints(route);
  const url = new URL('https://example.test/trip.gpx');
  url.searchParams.set('putin', points[start].id);
  url.searchParams.set('takeout', points[end].id);
  let status = 0, body = '';
  const response = {
    writeHead(code: number) { status = code; },
    end(chunk: unknown) { body = String(chunk); },
  } as unknown as ServerResponse;
  await handleRiverTripPack(url, response, 'fixture', true, slug, 'gpx');
  expect(status).toBe(200);
  const track = Array.from(body.matchAll(/<trkpt lat="([\d.-]+)" lon="([\d.-]+)"/g), m => [+m[1], +m[2]]);
  const length = track.slice(1).reduce((sum, [lat, lon], i) =>
    sum + distanceMiles(track[i][0], track[i][1], lat, lon), 0);
  expect(length).toBeCloseTo(miles, 1);
  expect(body.includes('Planned distance: ' + miles + ' mi.')).toBe(true);
  expect(fullRouteDistanceMiles(route)).toBe(16.9);
  expect(route.logistics?.distanceLabel).toBe('About 16.9 river miles');
});

it.each([
  ['wv-little-coal-donald-kuhn-waterways', 83, /\b7(?:\.0)?[- ]mi(?:les?)?\b|4–6 hr/i],
  ['slate-creek-franklin-mine-st-joe', 195, /\b7\.9[- ](?:river )?mi(?:les?)?\b|3-6 hours/i],
] as const)('keeps %s usable without the disputed distance or duration', async (slug, count, oldEstimate) => {
  const route = listRivers().find(r => r.slug === slug)!;
  expect(JSON.stringify([route.summary, route.logistics, route.accessPoints, route.evidenceNotes, route.safetyProfile]))
    .not.toMatch(oldEstimate);
  const [start, end] = routeAccessPoints(route);
  for (const format of ['gpx', 'ics'] as const) {
    const url = new URL('https://example.test/trip.' + format);
    if (format === 'ics') {
      url.searchParams.set('start', '2027-05-01T13:00:00Z');
      url.searchParams.set('end', '2027-05-01T22:00:00Z');
    } else {
      url.searchParams.set('putin', start.id);
      url.searchParams.set('takeout', end.id);
    }
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(chunk: unknown) { body = String(chunk); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(url, response, 'fixture', true, slug, format);
    expect(status).toBe(200);
    expect(body).not.toMatch(oldEstimate);
    expect(body).not.toMatch(/distance: [\d.]+ mi/i);
    if (format === 'gpx') expect(body.match(/<trkpt /g)).toHaveLength(count);
    else expect(body).toContain('DTEND:20270501T220000Z');
  }
});

it.each([
  ['little-fork-river-fiedler-lofgren-park', 23.8, null],
  ['american-river-sailor-bar-harrington', 10.2, null],
  ['american-river-sailor-bar-upper-sunrise', 1.8, null],
  ['american-river-harrington-watt', 2.5, null],
  ['american-river-watt-howe', 1.6, null],
  ['american-river-sailor-bar-watt', 12.8, null],
  ['american-river-upper-sunrise-harrington', 8.4, null],
  ['american-river-sailor-bar-howe', 14.3, null],
  ['american-river-harrington-howe', 4.1, null],
  ['american-river-upper-sunrise-watt', 10.9, null],
  ['american-river-upper-sunrise-howe', 12.5, null],
  ['kennebec-river-sidney-augusta', 9.1, null],
  ['kennebec-river-waterville-augusta', 17.1, null],
  ['kennebec-river-augusta-gardiner', 6.6, null],
  ['kennebec-river-augusta-hallowell', 2.4, null],
  ['kennebec-river-augusta-chelsea', 2.9, null],
  ['clinch-river-blackford-pucketts-hole', 8.9, null],
  ['chenango-river-greene-chenango-forks', 16, null],
  ['chenango-river-chenango-forks-port-crane', 5.6, null],
  ['north-branch-au-sable-lovells-kelloggs', 11.3, null],
  ['esopus-creek-mount-marion-saugerties', 3, null],
  ['clark-fork-river-milltown-sharon', 2.5, 2],
  ['clark-fork-river-sharon-jacobs-island', 3.6, 2],
  ['clark-fork-river-jacobs-silver-park', 1.4, 1],
  ['clark-fork-river-milltown-jacobs-island', 6.1, 4],
  ['clark-fork-river-sharon-silver-park', 5, 3],
  ['clark-fork-river-milltown-silver-park', 7.5, 4],
] as const)('matches the guide and exported track for %s', async (slug, miles, hours) => {
  const route = listRivers().find(r => r.slug === slug)!;
  expect(fullRouteDistanceMiles(route)).toBe(miles);
  expect(route.logistics?.distanceLabel).toBe(slug === 'little-fork-river-fiedler-lofgren-park' ? '23.8 mi' : `About ${miles} river miles`);
  if (hours !== null) expect(route.logistics?.estimatedPaddleTime).toContain(`About ${hours} hour`);
  for (const format of ['gpx', 'ics'] as const) {
    const url = new URL('https://example.test/trip.' + format);
    if (format === 'ics') {
      url.searchParams.set('start', '2027-05-01T13:00:00Z');
      url.searchParams.set('end', '2027-05-01T22:00:00Z');
    }
    let status = 0, body = '';
    const response = {
      writeHead(code: number) { status = code; },
      end(chunk: unknown) { body = String(chunk); },
    } as unknown as ServerResponse;
    await handleRiverTripPack(url, response, 'fixture', true, slug, format);
    expect(status).toBe(200);
    expect(body).toContain(`${miles.toFixed(1)} mi`);
    if (format === 'ics') {
      expect(body).toContain('DTEND:20270501T220000Z');
    } else {
      const track = [...body.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map(m => [+m[1], +m[2]]);
      const length = track.slice(1).reduce((sum, [lat, lon], i) =>
        sum + distanceMiles(track[i][0], track[i][1], lat, lon), 0);
      expect(Number(length.toFixed(1))).toBe(miles);
    }
  }
});

it.each([
  ['little-fork-river-fiedler-lofgren-park', 23.8],
  ['little-fork-river-dentaybow-devereaux', 20.8],
  ['little-fork-river-highway-73-silverdale', 26.9],
  ['loup-river-monroe-adm-access', 20.5],
  ['st-louis-river-forbes-toivola', 31.7],
  ['vermilion-river-dam-county-road-24', 13.8],
] as const)('does not stop counting at the final intermediate access on %s', (slug, miles) => {
  const route = listRivers().find(r => r.slug === slug)!;
  const points = routeAccessPoints(route);
  expect(fullRouteDistanceMiles(route)).toBe(miles);
  expect(points.at(-1)?.mileFromStart).toBe(miles);
  expect(points.at(-2)!.mileFromStart).toBeLessThan(miles);
  if (slug === 'little-fork-river-fiedler-lofgren-park') {
    expect(routeSelectionFacts(route, points, 'fiedler', 'devereaux').distanceMiles).toBe(7.7);
    expect(routeSelectionFacts(route, points, 'devereaux', 'lofgren-park').distanceMiles).toBe(16.1);
  }
});

it('uses the same Upper Sunrise ramp on all four routes', () => {
  const routes = listRivers().filter(route => route.slug.startsWith('american-river-') && route.slug.includes('upper-sunrise'));
  expect(routes).toHaveLength(4);
  for (const r of routes) {
    const ramp = r.slug.endsWith('upper-sunrise') ? r.takeOut : r.putIn;
    expect(ramp).toMatchObject({ latitude: 38.63634, longitude: -121.26417 });
  }
});
