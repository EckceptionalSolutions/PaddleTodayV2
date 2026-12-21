import type { ServerResponse } from 'node:http';
import { expect, it, vi } from 'vitest';
import { routeAccessPoints, routeSelectionFacts, suwanneeLeg } from '@paddletoday/api-contract';
import { getRiverBySlug } from '../../lib/rivers';
import { accessDirectionsHref, accessMapHref, shuttleDirections } from '../../lib/trip-actions';
import { handleRiverTripPack } from './trip-pack';

const slug = 'suwannee-river-white-springs-outpost';
const route = getRiverBySlug(slug)!;
const points = routeAccessPoints(route);
const [start, camp, end] = points;

it('matches the Outpost trip and preserves the separate day routes', () => {
  const dayOne = getRiverBySlug('suwannee-river-wayside-woods-ferry')!;
  const dayTwo = getRiverBySlug('suwannee-river-woods-ferry-spirit')!;
  expect(points).toHaveLength(3);
  expect(route.putIn).toEqual(dayOne.putIn);
  expect(route.takeOut).toEqual(dayTwo.takeOut);
  expect(camp).toMatchObject(dayOne.takeOut!);
  expect(camp).toMatchObject(dayTwo.putIn!);
  expect(dayOne.continuityStatus).toBe('condition-family');
  expect(route.continuityStatus).toBe('verified');
  expect(route.logistics?.campingClassification).toBe('on_route_campsite');
  expect(route.logistics?.estimatedPaddleTime).toContain('Two paddling days');
  expect(suwanneeLeg(slug)?.warning).toContain('day two');
  expect(accessDirectionsHref(camp)).toBeUndefined();
  expect(accessMapHref(camp)).toBeTruthy();
  expect(shuttleDirections(start, camp)).toEqual({});
  expect(shuttleDirections(camp, end)).toEqual({});
  expect(shuttleDirections(start, end).google).toBeTruthy();
  expect(routeSelectionFacts(route, points, end.id, start.id).connected).toBe(false);
});

it.each([[0, 2, 22.5], [0, 1, 11.7], [1, 2, 10.8]])('exports the reviewed %i to %i section', async (i, j, miles) => {
  const from = points[i].id, to = points[j].id;
  const facts = routeSelectionFacts(route, points, from, to);
  expect(facts).toMatchObject({ connected: true, distanceMiles: miles });
  const response = { writeHead: vi.fn(), end: vi.fn() };
  const url = new URL('https://paddletoday.com/api/rivers/' + slug + '/trip.gpx?putin=' + from + '&takeout=' + to);
  await handleRiverTripPack(url, response as unknown as ServerResponse, 'test', true, slug, 'gpx');
  expect(response.writeHead).toHaveBeenCalledWith(200, expect.any(Object));
  const xml = String(response.end.mock.calls[0][0]);
  const markers = [...xml.matchAll(/<wpt lat="([^"]+)" lon="([^"]+)"/g)].map(m => m.slice(1).map(Number));
  expect(markers).toEqual(points.slice(i, j + 1).map(point => [point.latitude, point.longitude]));
  expect(xml).toContain('No guest vehicle access');
  expect(xml).toContain('Planned distance: ' + miles + ' mi.');
  expect(xml.match(/<trkpt /g)!.length).toBeGreaterThan(800);
});
