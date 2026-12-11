import type { DehydratedState } from '@tanstack/react-query';

type Query = DehydratedState['queries'][number];
type RecordValue = Record<string, unknown>;
const coordinates = ['name', 'latitude', 'longitude'] as const;
function record(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function endpoint(value: unknown, points: unknown[], decode: boolean) {
  if (decode && typeof value === 'number') {
    const point = points[value];
    if (!Number.isInteger(value) || !record(point) || !coordinates.every(key => key in point)) {
      throw Error('Invalid catalog endpoint reference.');
    }
    return { name: point.name, latitude: point.latitude, longitude: point.longitude };
  }
  if (decode || !record(value) || Object.keys(value).length !== coordinates.length || !coordinates.every(key => key in value)) return value;
  const index = points.findIndex(point => record(point) && coordinates.every(key => point[key] === value[key]));
  return index < 0 ? value : index;
}

/** Only the on-disk route catalog substitutes indices for exact endpoint projections. */
export function transformCatalogEndpoints(queries: Query[], decode: boolean) {
  let changed = false;
  const result = queries.map(query => {
    if (query.queryKey[0] !== 'mobile-route-catalog') return query;
    const data = query.state.data;
    if (!record(data) || !Array.isArray(data.rivers)) return query;
    let routesChanged = false;
    const rivers = data.rivers.map((river: unknown) => {
      if (!record(river) || !Array.isArray(river.accessPoints)) return river;
      const putIn = endpoint(river.putIn, river.accessPoints, decode);
      const takeOut = endpoint(river.takeOut, river.accessPoints, decode);
      if (putIn === river.putIn && takeOut === river.takeOut) return river;
      routesChanged = true;
      return { ...river, putIn, takeOut };
    });
    if (!routesChanged) return query;
    changed = true;
    return { ...query, state: { ...query.state, data: { ...data, rivers } } };
  });
  return changed ? result : queries;
}
