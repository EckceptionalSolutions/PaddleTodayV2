import { expect, it } from 'vitest';
import { getRiverBySlug } from '../lib/rivers';
import { routeAccessPoints } from '../lib/trip-planning';
import { offlineReview } from '../../apps/mobile/src/lib/offline-trip-review';

const routeSlug = 'san-marcos-river-city-park-smrr';
const river = getRiverBySlug(routeSlug)!;

it('keeps Westerfield downstream of Cummings Dam out of rental and saved shuttle choices', () => {
  const [start, bridge, finish] = river.accessPoints!;
  expect(bridge).toMatchObject({
    id: 'westerfield-crossing-cr101', mileFromStart: 5.5, accessPointRole: 'navigation-waypoint',
  });
  expect(routeAccessPoints(river).map(point => point.id)).toEqual([start.id, finish.id]);
  expect(offlineReview({ routeSlug, putInId: start.id, takeOutId: bridge.id })).toBe('waypoint');
  expect(offlineReview({ routeSlug, putInId: start.id, takeOutId: finish.id })).toBeUndefined();
  expect(river.logistics!.shuttle).toMatch(/no early pickup/i);
  expect(river.logistics!.accessCaveats?.join(' ')).toMatch(/downstream of Cummings Dam.*Do not park/i);
});

it('separates the public route from the rental and the fishing access agreement', () => {
  expect(river.logistics!.distanceLabel).toContain('6.0');
  expect(river.logistics!.shuttle).toContain('6.5 miles');
  expect(river.logistics!.permits).toMatch(/fishing access/i);
  const sources = river.sourceLinks.map(link => link.url);
  expect(sources).toContain('https://www.texascanoesandkayaks.com/rental-san-marcos');
  expect(sources).toContain('https://tpwd.texas.gov/fishboat/fish/recreational/rivers/lease_access/sanmarcos_retreat.phtml');
});
