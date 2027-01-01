import { gpxPutInId, tripGpxPath } from '@paddletoday/api-contract/gpx-downloads';
import { routeAccessPoints } from '@paddletoday/api-contract';
import type { ServerResponse } from 'node:http';
import { expect, it, vi } from 'vitest';
import { getRiverBySlug } from '../../lib/rivers';
import { accessDirectionsHref, shuttleDirections, tripActionLinks } from '../../lib/trip-actions';
import { handleRiverTripPack } from './trip-pack';

// Wisconsin Trail Guide BB1 p. 3 lists Station Rapids before Winneboujou.
// Wisconsin DNR launch 1667 is within 11 metres of the guide's landing.
const landing = [46.51654, -91.60344];
const rapids = [46.5133, -91.6022];

async function download(slug: string, path: string) {
  const response = { writeHead: vi.fn(), end: vi.fn() };
  await handleRiverTripPack(new URL(path, 'https://paddletoday.com'), response as unknown as ServerResponse, 'landing', true, slug, 'gpx');
  expect(response.writeHead).toHaveBeenCalledWith(200, expect.any(Object));
  expect(response.writeHead.mock.calls[0][1]['cache-control']).toBe('public, no-cache, must-revalidate');
  return String(response.end.mock.calls[0][0]);
}

it.each([
  ['bois-brule-river-stones-winneboujou', 'takeOut'],
  ['bois-brule-river-winneboujou-bois-brule', 'putIn'],
] as const)('exports the designated landing on %s', async (slug, side) => {
  const route = getRiverBySlug(slug)!;
  const directions = shuttleDirections(route.putIn, route.takeOut);
  for (const href of [accessDirectionsHref(route[side]), directions.google, directions.apple]) {
    expect(decodeURIComponent(href!)).toContain(landing.join(','));
    expect(decodeURIComponent(href!)).not.toContain(rapids.join(','));
  }
  const actions = tripActionLinks(route);
  const index = side === 'putIn' ? 0 : -1;
  for (const path of [actions.gpx!, '/api/rivers/' + slug + '/trip.gpx']) {
    const xml = await download(slug, path);
    const waypoints = [...xml.matchAll(/<wpt lat="([^"]+)" lon="([^"]+)"/g)].map(m => m.slice(1).map(Number));
    expect(waypoints.at(index)).toEqual(landing);
    expect(waypoints).not.toContainEqual(rapids);
    const track = [...xml.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)];
    const [, lat, lon] = track.at(index)!;
    expect(Math.hypot((Number(lat) - landing[0]) * 111200, (Number(lon) - landing[1]) * 76600)).toBeLessThan(15);
  }
});

it('refreshes the cached connector export without invalidating saved landing IDs', () => {
  const slug = 'bois-brule-river-winneboujou-bois-brule';
  const links = tripActionLinks(getRiverBySlug(slug)!);
  expect(links.putInId).toBe('winneboujou-landing-bois-brule');
  const params = (path: string) => new URL(path, 'https://paddletoday.com').searchParams;
  expect(params(links.gpx!).get('putin')).toBe('winneboujou-landing-bois-brule:46.51654:-91.60344');
  expect(params(links.calendar!).get('putin')).toBe(links.putInId);
  expect(params(links.plan).get('putin')).toBe(links.putInId);
  expect(params(tripGpxPath('other', links.putInId!, 'end')).get('putin')).toBe(links.putInId);
});

it('replaces only the known stale Stones takeout when building a GPX link from saved data', () => {
  const slug = 'bois-brule-river-stones-winneboujou';
  const links = tripActionLinks(getRiverBySlug(slug)!);
  const old = 'Winneboujou Landing:46.5133:-91.6022';
  expect(tripGpxPath(slug, links.putInId!, old)).toBe(links.gpx);
  expect(tripGpxPath(slug, links.putInId!, old + '0')).not.toBe(links.gpx);
  expect(new URLSearchParams(tripGpxPath('other', 'start', old).split('?')[1]).get('takeout')).toBe(old);
});

it('leaves the guarded ID unresolved if the catalog still has the old location', () => {
  const slug = 'bois-brule-river-winneboujou-bois-brule';
  const points = routeAccessPoints(getRiverBySlug(slug)!);
  const alias = 'winneboujou-landing-bois-brule:46.51654:-91.60344';
  expect(gpxPutInId(slug, alias, points)).toBe('winneboujou-landing-bois-brule');
  const stale = points.map(point => ({ ...point, latitude: rapids[0], longitude: rapids[1] }));
  expect(gpxPutInId(slug, alias, stale)).toBe(alias);
  expect(gpxPutInId(slug, alias, [])).toBe(alias);
  expect(gpxPutInId('other', alias, points)).toBe(alias);
});

it('supports older connector requests and preserves canonical selections inside guarded exports', async () => {
  const slug = 'bois-brule-river-winneboujou-bois-brule';
  const links = tripActionLinks(getRiverBySlug(slug)!);
  const old = '/api/rivers/' + slug + '/trip.gpx?' + new URLSearchParams({ putin: links.putInId!, takeout: links.takeOutId! });
  const current = await download(slug, links.gpx!);
  expect(current).toContain('putin=winneboujou-landing-bois-brule&amp;takeout=');
  expect(current).not.toContain('winneboujou-landing-bois-brule%3A');
  expect(await download(slug, old)).toContain('lat="46.51654" lon="-91.60344"');
  const res = { writeHead: vi.fn(), end: vi.fn() };
  await handleRiverTripPack(new URL(links.gpx!, 'https://paddletoday.com'), res as unknown as ServerResponse, 'head', false, slug, 'gpx');
  expect(res.writeHead).toHaveBeenCalledWith(200, expect.any(Object));
});

it('rejects a changed coordinate, a different route, and a GPX-only alias in the calendar', async () => {
  const slug = 'bois-brule-river-winneboujou-bois-brule';
  const { gpx } = tripActionLinks(getRiverBySlug(slug)!);
  for (const [route, format, path] of [
    [slug, 'gpx', gpx!.replace('46.51654', '46.5133')],
    ['bois-brule-river-stones-winneboujou', 'gpx', gpx!],
    [slug, 'ics', gpx!.replace('.gpx', '.ics') + '&start=2026-07-01T10:00:00Z&end=2026-07-01T14:00:00Z'],
  ] as const) {
    const res = { writeHead: vi.fn(), end: vi.fn() };
    await handleRiverTripPack(new URL(path, 'https://paddletoday.com'), res as unknown as ServerResponse, 'test', true, route, format);
    expect(res.writeHead).toHaveBeenCalledWith(400, expect.any(Object));
    expect(String(res.end.mock.calls[0][0])).toContain('invalid_access_selection');
  }
});

it('refreshes the legacy Stones URL only for the exact published GPX pair', async () => {
  const slug = 'bois-brule-river-stones-winneboujou';
  const path = '/api/rivers/' + slug + '/trip.gpx?' + new URLSearchParams({
    putin: "Stone's Bridge Landing:46.43415:-91.67486", takeout: 'Winneboujou Landing:46.5133:-91.6022',
  });
  const body = await download(slug, path);
  expect(body).toContain('lat="46.51654" lon="-91.60344"');
  expect(body).not.toContain('46.5133%3A-91.6022');
  for (const [route, format, url] of [
    [slug, 'gpx', path + '0'],
    [slug, 'gpx', path.replace('46.43415', '46.43416')],
    [slug, 'gpx', '/trip.gpx?takeout=' + path.split('takeout=')[1]],
    [slug, 'ics', path.replace('.gpx', '.ics')],
    ['bois-brule-river-winneboujou-bois-brule', 'gpx', path],
  ] as const) {
    const res = { writeHead: vi.fn(), end: vi.fn() };
    await handleRiverTripPack(new URL(url, 'https://paddletoday.com'), res as unknown as ServerResponse, 'test', true, route, format);
    expect(res.writeHead).toHaveBeenCalledWith(400, expect.any(Object));
    expect(String(res.end.mock.calls[0][0])).toContain('invalid_access_selection');
  }
});
