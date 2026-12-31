import { describe, expect, it } from 'vitest';
import { routeSpanCoordinatesForRiver, buildExploreMapPoints, nearbyRouteSlugs, type ExploreRiver } from './explore-map-model';
import { buildRouteGroupMeta } from './route-groups';

function route(slug: string, riverId: string, zone: string, score = 80): ExploreRiver {
  return {
    river: {
      slug, riverId, conditionZoneId: zone, name: riverId, reach: slug,
      region: zone, putIn: { latitude: 45, longitude: -93 },
      takeOut: { latitude: 45.2, longitude: -93.2 },
    },
    score, rating: 'Good', readiness: { status: 'ready', label: 'Ready', reason: 'Fixture' }, selectedSegment: null,
  } as ExploreRiver;
}

describe('Explore map grouping', () => {
  it('orders other filtered map pins from the tapped route without disturbing marker order', () => {
    const inputs = ['far', 'same', 'start', 'near'].map(slug => route(slug, 'river', 'zone'));
    const points = buildExploreMapPoints(inputs, new Map(), inputs, true)
      .map((point, index) => ({ ...point, latitude: [43, 45, 45, 45.1][index] }));
    expect(nearbyRouteSlugs(points, 'start')).toEqual(['start', 'same', 'near', 'far']);
    expect(points[0].routeSlug).toBe('far');
    expect(nearbyRouteSlugs(points, null)).toEqual([]);
    expect(nearbyRouteSlugs(points, 'filtered-out')).toEqual([]);
    expect(nearbyRouteSlugs([points[0]], 'far')).toEqual([]);
  });

  it('reuses unchanged individual markers and refreshes calls and corrected metadata', () => {
    const input = route('first', 'river', 'zone');
    const plot = (value: ExploreRiver) => {
      const list = [value];
      return buildExploreMapPoints(list, new Map(), list, true)[0];
    };
    const point = plot(input);
    expect(plot({ ...input, distanceMiles: 40, travelLabel: '1 hour' })).toBe(point);
    const scored = plot({ ...input, score: 98 });
    expect(scored).not.toBe(point);
    expect(scored.score).toBe(98);
    const withheld = plot({ ...input, score: 98, readiness: { ...input.readiness, status: 'withheld' } });
    expect(withheld.score).toBeNull();
    expect(withheld.markerAccessibilityLabel).not.toContain('98');
    expect(plot(input)).toMatchObject({ score: 80 });
    const changed = plot({ ...input, river: { ...input.river, name: 'Changed' } });
    expect(changed.label).toBe('Changed');
    expect(changed).not.toBe(point);
  });

  it('keeps the Thiensville marker without drawing a substitute line near the dam', () => {
    const river = route('milwaukee-river-thiensville-badger-meter', 'milwaukee', 'zone');
    expect(routeSpanCoordinatesForRiver(river)).toBeNull();
    for (const individual of [true, false]) {
      const points = buildExploreMapPoints([river], buildRouteGroupMeta([river]), [river], individual);
      expect(points).toHaveLength(1);
      expect(points[0]?.spanSegments).toEqual([]);
    }
  });

  it('keeps different calls separate even when their zone and raw score match', () => {
    const current = route('current', 'river', 'zone', 95);
    const withheld: ExploreRiver = { ...route('withheld', 'river', 'zone', 95), readiness: { status: 'withheld', label: 'Withheld', reason: 'Missing evidence' } };
    const inputs = [current, withheld];
    for (const individual of [false, true]) {
      const points = buildExploreMapPoints(inputs, buildRouteGroupMeta(inputs), inputs, individual);
      expect(points).toHaveLength(2);
      expect(points.find(point => point.routeSlug === 'current')?.score).toBe(95);
      const missing = points.find(point => point.routeSlug === 'withheld');
      expect(missing?.score).toBeNull();
      expect(missing?.rating).toBe('unavailable');
      expect(missing?.markerLabel).toBe('—');
      expect(missing?.markerAccessibilityLabel).not.toContain('95');
    }
  });
  const routes = [route('a', 'river-1', 'north'), route('b', 'river-1', 'north'), route('c', 'river-1', 'south', 70), route('d', 'river-2', 'east')];
  const counts = buildRouteGroupMeta(routes);

  it('keeps all matching siblings for a displayed river, including routes beyond the representative limit', () => {
    const points = buildExploreMapPoints(routes.slice(0, 1), counts, routes);
    expect(points.map((point) => point.routeSlugs)).toEqual([['a', 'b'], ['c']]);
    expect(points.map((point) => point.routeSlug)).toEqual(['a', 'c']);
    expect(points[0].markerAccessibilityLabel).toContain('2 routes, including a');
    expect(points[1].markerAccessibilityLabel).toContain('1 route, c');
  });

  it('preserves selected route identity when switching from zones to individual markers', () => {
    const zones = buildExploreMapPoints(routes, counts);
    const individual = buildExploreMapPoints(routes, counts, routes, true);
    for (const route of routes) {
      expect(zones.some((point) => point.routeSlugs.includes(route.river.slug))).toBe(true);
      expect(individual.find((point) => point.id === `route:${route.river.slug}`)?.routeSlug).toBe(route.river.slug);
    }
    expect(new Set(individual.map((point) => point.id)).size).toBe(routes.length);
  });

  it('does not pull filtered-out siblings back into the map', () => {
    const filtered = [routes[0], routes[3]];
    expect(buildExploreMapPoints(filtered, counts).flatMap((point) => point.routeSlugs)).toEqual(['a', 'd']);
  });

  it('gives filtered segments distinct markers even when their river, zone and score match', () => {
    const segments = routes.slice(0, 2).map((route) => ({
      ...route,
      selectedSegment: {
        putIn: { ...route.river.putIn, id: 'in', mileFromStart: 0 },
        takeOut: { ...route.river.takeOut, id: 'out', mileFromStart: 5 },
        distanceMiles: 5,
      } as NonNullable<ExploreRiver['selectedSegment']>,
    }));
    const mixed = [segments[0], routes[1]];
    const individual = buildExploreMapPoints(mixed, counts, mixed, true);
    expect(individual.map(point => point.id)).toEqual(['route:a', 'route:b']);
    expect(buildExploreMapPoints([routes[1]], counts, mixed, true)).toEqual(individual);
    const points = buildExploreMapPoints(segments, counts);
    expect(points.map((point) => point.id)).toEqual(['segment:a', 'segment:b']);
    expect(points.map((point) => point.routeSlugs)).toEqual([['a'], ['b']]);
  });
});

it('reuses static spans across conditions and invalidates on catalog and segment changes', () => {
  const original = route('reach', 'river', 'zone');
  const changed = { ...original, score: 50 };
  const counts = buildRouteGroupMeta([original]);
  const markers = (row: ExploreRiver) => buildExploreMapPoints([row], counts, [row], true)[0];
  const before = markers(original);
  const after = markers(changed);
  expect(after.spanSegments![0]).toBe(before.spanSegments![0]);
  expect(after.score).toBe(50);
  const corrected = { ...changed, river: { ...changed.river, takeOut: { ...changed.river.takeOut, latitude: 46 } } } as ExploreRiver;
  expect(routeSpanCoordinatesForRiver(corrected)).not.toEqual(routeSpanCoordinatesForRiver(original));
  const segment = { putIn: { latitude: 45.05, longitude: -93.05, mileFromStart: 1 },
    takeOut: { latitude: 45.15, longitude: -93.15, mileFromStart: 2 } } as ExploreRiver['selectedSegment'];
  const selected = { ...original, selectedSegment: segment };
  expect(routeSpanCoordinatesForRiver(selected)).not.toEqual(routeSpanCoordinatesForRiver(original));
  expect(routeSpanCoordinatesForRiver({ ...selected, selectedSegment: { ...segment!, putIn: { ...segment!.putIn } } } as ExploreRiver))
    .toBe(routeSpanCoordinatesForRiver(selected));
});
