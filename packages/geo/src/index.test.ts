import { describe, expect, it } from 'vitest';
import {
  accessCoordinate,
  routeAccessSpan,
  coverageCenter,
  distanceToSegmentSquared,
  endpointSnappedRiverGeometry,
  endpointSnappedRiverLine,
  endpointSnappedRiverNetwork,
  nearestPointOnLines,
  prepareRouteTrace,
  routeEndpointLimitFeet,
  stitchRiverLines,
} from './index';

it('sorts mapped access points without changing their input, skips missing coordinates and preserves loops', () => {
  const start = { latitude: 1, longitude: 2 };
  const middle = { latitude: 3, longitude: 4 };
  const accessPoints = [
    { ...middle, mileFromStart: 4 }, { ...start, mileFromStart: 1 },
    { ...middle, latitude: NaN, mileFromStart: 3 }, { ...middle, mileFromStart: 2 },
  ];
  expect(routeAccessSpan({ putIn: start, takeOut: start, accessPoints })).toEqual([start, middle, start]);
  expect(accessPoints.map(point => point.mileFromStart)).toEqual([4, 1, 3, 2]);
  expect(routeAccessSpan({})).toEqual([]);
});

describe('shared geo primitives', () => {
  it('returns only the two finite access coordinates, including zero', () => {
    expect(accessCoordinate({ latitude: 0, longitude: 0, label: 'Landing' })).toEqual({ latitude: 0, longitude: 0 });
    for (const invalid of [null, undefined, {}, { latitude: 1 }, { latitude: NaN, longitude: 0 }, { latitude: 0, longitude: Infinity }]) {
      expect(accessCoordinate(invalid)).toBeNull();
    }
  });

  it('projects onto a segment and clamps points beyond either endpoint', () => {
    const start = { x: 0, y: 0 };
    const end = { x: 4, y: 0 };
    expect(distanceToSegmentSquared({ x: -1, y: 2 }, start, end)).toEqual({ t: 0, distanceSquared: 5 });
    expect(distanceToSegmentSquared({ x: 1, y: 2 }, start, end)).toEqual({ t: 0.25, distanceSquared: 4 });
    expect(distanceToSegmentSquared({ x: 5, y: 2 }, start, end)).toEqual({ t: 1, distanceSquared: 5 });
    expect(distanceToSegmentSquared({ x: 1, y: 2 }, start, start)).toEqual({ t: 0, distanceSquared: 5 });
  });

  it('exports the return side of a closed loop from an intermediate landing', () => {
    const line = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    const section = endpointSnappedRiverLine(line, [{ longitude: 1, latitude: 1 }, { longitude: 0, latitude: 0 }]);
    expect(section?.coordinates).toEqual([[1, 1], [0, 1], [0, 0]]);
  });

  it('keeps a closed return after six-decimal asset compaction without accepting a nearby different launch', () => {
    const line=[[-77.150318,38.454086],[-77.14,38.46],[-77.13,38.47],[-77.14,38.46],[-77.150318,38.454086]];
    const launch={longitude:-77.1503175,latitude:38.45408599};
    expect(endpointSnappedRiverLine(line,[launch,launch])?.coordinates).toEqual(line);
    const elsewhere={longitude:-77.150328,latitude:38.454086};
    expect(endpointSnappedRiverLine(line,[elsewhere,elsewhere])).toBeNull();
    expect(endpointSnappedRiverLine(line,[launch,{...launch,longitude:launch.longitude+0.0000001}])?.coordinates).not.toEqual(line);
  });
  it('requires both delivered ends within the access limit even if the average would pass', () => {
    const trace = prepareRouteTrace([[[0, 0], [1, 0]]], 'example');
    const start = { longitude: 0, latitude: 0 };
    const finish = (feet: number) => ({ longitude: 1, latitude: feet / (69.1 * 5280) });
    expect(trace([start, finish(499)])?.coordinates).toEqual([[0, 0], [1, 0]]);
    expect(trace([finish(499), start])?.coordinates).toEqual([[1, 0], [0, 0]]);
    expect(trace([start, finish(501)])).toBeNull();
    expect(trace([finish(501), start])).toBeNull();
    expect(trace([start, { longitude: NaN, latitude: 0 }])).toBeNull();
  });

  it('uses reviewed access-area limits only on the corresponding routes', () => {
    expect(routeEndpointLimitFeet('horicon-marsh-greenhead-nebraska')).toBe(1000);
    expect(routeEndpointLimitFeet('arkansas-river-stone-bridge-salida')).toBe(2000);
    expect(routeEndpointLimitFeet('unreviewed')).toBe(500);
  });

  it('recovers an exact branch connection without jumping between detached features', () => {
    const points = [{ longitude: 0, latitude: 0 }, { longitude: 2, latitude: 0 }];
    const branches = [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 0], [2, 0]]];
    expect(prepareRouteTrace(branches, 'fork')(points)?.coordinates).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(prepareRouteTrace([branches[0], [[1.01, 0], [2, 0]]], 'gap')(points)).toBeNull();
    expect(prepareRouteTrace([[[0, 0], [1, 0], [0, 0]]], 'loop')([points[0], points[0]])?.coordinates)
      .toEqual([[0, 0], [1, 0], [0, 0]]);
  });

  it('clips a line to projected route endpoints', () => {
    const result = endpointSnappedRiverLine(
      [[0, 0], [5, 0], [10, 0]],
      [{ longitude: 2, latitude: 0.01 }, { longitude: 8, latitude: -0.01 }],
    );
    expect(result?.coordinates[0][0]).toBeCloseTo(2, 6);
    expect(result?.coordinates.at(-1)?.[0]).toBeCloseTo(8, 6);
  });

  it('chooses the closest candidate line', () => {
    const result = endpointSnappedRiverGeometry(
      [[[0, 1], [10, 1]], [[0, 0], [10, 0]]],
      [{ longitude: 2, latitude: 0.01 }, { longitude: 8, latitude: -0.01 }],
    );
    expect(result?.coordinates.every((coordinate) => coordinate[1] === 0)).toBe(true);
  });

  it('preserves an explicit same-launch round trip past an intermediate bailout', () => {
    const line = [[0, 0], [1, 0], [2, 1], [1, 0], [0, 0]];
    const launch = { longitude: 0, latitude: 0 };
    for (const points of [[launch, launch], [launch, { longitude: 1, latitude: 0 }, launch]]) {
      expect(endpointSnappedRiverGeometry([line], points)?.coordinates).toEqual(line);
    }
    expect(endpointSnappedRiverGeometry([line], [launch, { longitude: 1, latitude: 0 }])?.coordinates)
      .toEqual([[0, 0], [1, 0]]);
    expect(endpointSnappedRiverGeometry([[[0, 0], [1, 0]]], [launch, launch])).toBeNull();
  });

  it('traces connected flowline pieces between exact endpoint projections', () => {
    const result = endpointSnappedRiverNetwork([
      { coordinates: [[0, 0], [1, 0]] },
      { coordinates: [[1, 0], [2, 0]] },
      { coordinates: [[2, 0], [3, 0]] },
    ], [
      { longitude: 0.25, latitude: 0.01 },
      { longitude: 2.75, latitude: -0.01 },
    ]);

    expect(result?.coordinates[0][0]).toBeCloseTo(0.25, 6);
    expect(result?.coordinates.at(-1)?.[0]).toBeCloseTo(2.75, 6);
    expect(result?.sourceLineIndexes).toEqual([0, 2, 1]);
  });

  it('prefers a visible stream channel over a lower-fidelity artificial shortcut', () => {
    const result = endpointSnappedRiverNetwork([
      { coordinates: [[0, 0], [0, 1], [2, 1], [2, 0]], costMultiplier: 1 },
      { coordinates: [[0, 0], [2, 0]], costMultiplier: 3 },
    ], [
      { longitude: 0, latitude: 0 },
      { longitude: 2, latitude: 0 },
    ]);

    expect(result?.sourceLineIndexes).toEqual([0]);
    expect(result?.coordinates).toContainEqual([0, 1]);
    expect(result?.coordinates).toContainEqual([2, 1]);
  });

  it('refuses to invent a route between disconnected water networks', () => {
    const result = endpointSnappedRiverNetwork([
      { coordinates: [[0, 0], [1, 0]] },
      { coordinates: [[3, 0], [4, 0]] },
    ], [
      { longitude: 0, latitude: 0 },
      { longitude: 4, latitude: 0 },
    ], { maxSnapDistanceMiles: 1 });

    expect(result).toBeNull();
  });

  it('stitches lines regardless of endpoint orientation', () => {
    expect(stitchRiverLines([
      [[1, 0], [2, 0]],
      [[1, 0], [0, 0]],
    ])).toEqual([[[0, 0], [1, 0], [2, 0]]]);
  });

  it('keeps short connectors in order even when a later bend is within the join tolerance', () => {
    const a = [0, 0], b = [0.01, 0], c = [0.0101, 0], d = [0.011, 0.001], e = [0.02, 0];
    const lines = [[a, b], [d, e], [c, d], [b, c]];
    expect(stitchRiverLines(lines)).toEqual([[a, b, c, d, e]]);
    expect(stitchRiverLines(lines.map(line => [...line].reverse()))[0].reverse()).toEqual([a, b, c, d, e]);
  });

  it('keeps a gap join available when a tributary meets the other bank at the junction', () => {
    const lines = [[[0, 0], [1, 0]], [[1.0003, 0], [2, 0]], [[1, 1], [1.0003, 0]]];
    const endpoints = [{ longitude: 0, latitude: 0 }, { longitude: 2, latitude: 0 }];
    expect(prepareRouteTrace(lines, 'gap-at-fork')(endpoints)?.coordinates).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(stitchRiverLines(lines, 0)).toHaveLength(2);
  });

  it('averages route centers without weighting longer spans more heavily', () => {
    expect(coverageCenter([
      [{ longitude: 0, latitude: 0 }, { longitude: 2, latitude: 0 }],
      [{ longitude: 5, latitude: 2 }],
    ])).toEqual({ longitude: 3, latitude: 1 });
  });

  it('projects a coverage center onto the nearest line segment', () => {
    expect(nearestPointOnLines(
      { longitude: 1, latitude: 1 },
      [[[0, 0], [2, 0]]],
    )).toEqual({ longitude: 1, latitude: 0 });
  });
});
