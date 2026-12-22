import type { RiverGeometryResponse } from '@paddletoday/api-contract';
import { describe, expect, it } from 'vitest';
import { endpointSnappedRouteCoordinates } from './river-geometry';

const start = { latitude: 0, longitude: 0 };
const middle = { latitude: 0, longitude: 1 };
const end = { latitude: 0, longitude: 2 };
const line = [[0, 0], [0, 0], [1, 0], [2, 0]];

function project(geometry: RiverGeometryResponse['geometry']) {
  return endpointSnappedRouteCoordinates({ requestId: '', routeId: 'example', state: null, source: 'fixture', geometry }, [start, end]);
}

describe('mobile route geometry', () => {
  it('retains a short connecting flowline instead of jumping to a nearby downstream piece', () => {
    const bend = { longitude: 1.001, latitude: 0.001 };
    const points = endpointSnappedRouteCoordinates({
      requestId: '', routeId: 'colorado-river-fm580-colorado-bend', state: null, source: 'fixture',
      geometry: { type: 'MultiLineString', coordinates: [
        [[0, 0], [1, 0]], [[1.001, 0.001], [2, 0]], [[1, 0], [1.001, 0.001]],
      ] },
    }, [start, end]);
    expect(points).toEqual([start, middle, bend, end]);
  });

  it('keeps the same usable coordinates for single lines and multipart equivalents', () => {
    const cases: RiverGeometryResponse['geometry'][] = [
      { type: 'LineString', coordinates: line },
      { type: 'MultiLineString', coordinates: [line] },
      { type: 'MultiLineString', coordinates: [line, [...line].reverse()] },
      { type: 'MultiLineString', coordinates: [[[0, 0], [1, 0]], [[1, 0], [2, 0]]] },
    ];
    for (const geometry of cases) expect(project(geometry)).toEqual([start, middle, end]);
  });

  it('keeps a line with too few valid vertices unavailable', () => {
    expect(project({ type: 'LineString', coordinates: [[0, 0], [NaN, 1], [0, 0]] })).toBeNull();
    expect(project({ type: 'MultiLineString', coordinates: [] })).toBeNull();
  });
});
