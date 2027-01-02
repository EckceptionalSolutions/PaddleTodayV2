import { expect, it } from 'vitest';
import { routeAccessPoints, type RoutePlanningRiver } from '@paddletoday/api-contract';
import { landingCoordinates, linkedLandings, takeOutWarning } from './linked-landings';

const river: RoutePlanningRiver = {
  putIn: { name: 'Riverside Park', latitude: 44.5148835, longitude: -92.8990298 },
  takeOut: { name: 'Welch Mill (conditional)', latitude: 44.5679337, longitude: -92.7385579 },
};
const points = routeAccessPoints(river);
const [a, b] = points;
it('restores the exact published whole pair when both generated miles are zero', () => {
  expect(points.map(p => p.mileFromStart)).toEqual([0, 0]);
  expect(linkedLandings(river, points, a.id, b.id)).toEqual({ start: a, end: b });
  expect(linkedLandings(river, points, b.id, a.id)).toBeNull();
  expect(linkedLandings(river, points, a.id, 'changed')).toBeNull();
  expect(linkedLandings(river, points, a.id, a.id)).toBeNull();
  expect(linkedLandings(river, points, [a.id], b.id)).toBeNull();
});
it('checks saved names and coordinates even when the catalog reuses an ID', () => {
  const saved = { startName: a.name, endName: b.name, coordinates: landingCoordinates(a, b) };
  expect(linkedLandings(river, points, a.id, b.id, saved)).toBeTruthy();
  expect(linkedLandings(river, points, a.id, b.id, { ...saved, endName: 'Old site' })).toBeNull();
  expect(linkedLandings(river, points, a.id, b.id, { ...saved, coordinates: landingCoordinates(a, a) })).toBeNull();
  expect(takeOutWarning(b.name)).toContain('Confirm take-out permission');
  expect(takeOutWarning(a.name)).toBeNull();
  expect(takeOutWarning(a.name, true)).toContain('Access uncertain');
});
it('never promotes equal-mile intermediate, blocked, moved or ambiguous sites', () => {
  expect(linkedLandings(river, [a, a, b], a.id, b.id)).toBeNull();
  expect(linkedLandings(river, [a, { ...a, id: 'other' }, b], a.id, b.id)).toBeNull();
  expect(linkedLandings(river, [a, { ...b, accessPointRole: 'navigation-waypoint' }], a.id, b.id)).toBeNull();
  expect(linkedLandings({ ...river, takeOut: { ...b, longitude: -93 } }, points, a.id, b.id)).toBeNull();
  expect(linkedLandings({ ...river, segmentEdges: [{ fromId: a.id, toId: b.id, status: 'blocked' }] }, points, a.id, b.id)).toBeNull();
  const loop = { ...a, id: b.id };
  expect(linkedLandings({ putIn: a, takeOut: loop }, [a, loop], a.id, b.id)).toBeNull();
  expect(linkedLandings(river, [a, { ...b, mileFromStart: 3 }], a.id, b.id)).toBeTruthy();
});
