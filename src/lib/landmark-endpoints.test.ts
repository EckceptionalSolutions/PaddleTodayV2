import type { ServerResponse } from 'node:http';
import { expect, it } from 'vitest';
import { buildRouteSegments, routeAccessPoints, routeSelectionFacts } from '@paddletoday/api-contract';
import { listRivers } from './rivers';
import { loadBuildRouteGeometry } from '../server/routes/river-geometry';
import { isAccessIllustration, isRouteGeometryHeld } from './route-geometry-review-holds.js';
import { handleRiverTripPack } from '../server/routes/trip-pack';
import { routeAccessPoints as tripChoices } from './trip-planning';

const routes = listRivers().filter(r => r.accessPoints?.some(p => p.accessPointRole === 'navigation-waypoint'));
const pairs = routes.flatMap(route => {
  const points = routeAccessPoints(route);
  return points.flatMap((from, i) => points.slice(i + 1).map(to => ({ route, points, from, to })));
});
const withLandmark = pairs.filter(({ from, to }) =>
  from.accessPointRole === 'navigation-waypoint' || to.accessPointRole === 'navigation-waypoint');

async function send({ route, from, to }: typeof pairs[number], format: 'ics' | 'gpx', explicit = false, body = true) {
  const url = new URL('https://example.test/trip.' + format);
  url.search = new URLSearchParams({ putin: from.id, takeout: to.id }).toString();
  if (explicit) {
    url.searchParams.set('start', '2027-06-01T10:00Z');
    url.searchParams.set('end', '2027-06-01T15:00Z');
  }
  let status = 0, data = '';
  const response = { writeHead(code: number) { status = code; }, end(bytes?: Buffer) { data = bytes?.toString() ?? ''; } };
  await handleRiverTripPack(url, response as unknown as ServerResponse, 'fixture', body, route.slug, format);
  return { status, data };
}

it('never assigns a distance or time to a navigation landmark used as a landing', () => {
  expect(withLandmark.length).toBeGreaterThan(0);
  for (const { route, points, from, to } of withLandmark) {
    expect(routeSelectionFacts(route, points, from.id, to.id)).toMatchObject({
      connected: false, distanceMiles: null, minutes: null, timeLabel: null,
    });
  }
});

it('keeps landmarks out of shortening filters and trip pickers', () => {
  for (const route of routes) {
    const segments = buildRouteSegments(route);
    for (const mark of route.accessPoints!.filter(p => p.accessPointRole === 'navigation-waypoint')) {
      expect(segments.some(s => s.putIn.id === mark.id || s.takeOut.id === mark.id)).toBe(false);
      expect(tripChoices(route).some(p => p.id === mark.id)).toBe(false);
    }
  }
});

it('keeps catalog IDs and roles when older endpoints repeat their names without IDs', () => {
  const { route, points } = withLandmark[0];
  const landing = points.find(p => p.accessPointRole !== 'navigation-waypoint')!;
  const marker = points.find(p => p.accessPointRole === 'navigation-waypoint')!;
  const choices = tripChoices({ ...route, putIn: { ...landing, id: undefined }, takeOut: { ...marker, id: undefined, accessPointRole: undefined } });
  expect(choices.filter(point => point.name === landing.name).map(point => point.id)).toContain(landing.id);
  expect(choices.some(point => !point.id || point.name === marker.name)).toBe(false);
});

it('refuses calendar and GPX downloads even when explicit times are supplied', async () => {
  for (const pair of withLandmark) {
    for (const format of ['ics', 'gpx'] as const) {
      for (const explicit of [true, false]) {
        const reply = await send(pair, format, explicit);
        expect(reply.status).toBe(409);
        expect(JSON.parse(reply.data).error).toBe('unverified_access_pair');
        expect(await send(pair, format, explicit, false)).toEqual({ status: 409, data: '' });
      }
    }
  }
});

it('keeps verified end-to-end trips and their intermediate navigation notes', async () => {
  const controls = pairs.filter(p => !withLandmark.includes(p));
  expect(controls.length).toBeGreaterThan(0);
  for (const pair of controls) {
    expect((await send(pair, 'ics', true)).status).toBe(200);
    const track = await send(pair, 'gpx');
    // A valid pair of landings does not verify the track through a portage.
    if (isRouteGeometryHeld(pair.route.slug) || isAccessIllustration(await loadBuildRouteGeometry(pair.route.slug))) {
      expect(track.status, pair.route.slug).toBe(409);
      expect(JSON.parse(track.data).error).toBe('geometry_not_found');
      expect(await send(pair, 'gpx', true, false)).toEqual({ status: 409, data: '' });
      continue;
    }
    expect(track.status, pair.route.slug).toBe(200);
    const mark = pair.points.slice(pair.points.indexOf(pair.from) + 1, pair.points.indexOf(pair.to))
      .find(p => p.accessPointRole === 'navigation-waypoint');
    if (mark) expect(track.data).toContain('Navigation landmark');
  }
});
