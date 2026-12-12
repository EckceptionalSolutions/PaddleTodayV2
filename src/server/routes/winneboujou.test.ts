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
  expect(links.gpx).toContain('&landing=winneboujou-202612');
  expect(links.calendar).not.toContain('&landing=');
});
