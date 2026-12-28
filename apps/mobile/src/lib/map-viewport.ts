import type { RoutePlotPoint } from '../components/route-plot-map-model';

const { compare: compareMarkerIds } = new Intl.Collator();

export interface MapViewport {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface MapCluster extends RoutePlotPoint {
  members: RoutePlotPoint[];
}

export function isMapCluster(point: RoutePlotPoint): point is MapCluster {
  return 'members' in point;
}

// Return candidates in their input order so marker ordering and text stay stable.
export function createViewportLookup(points: RoutePlotPoint[]) {
  const degrees = 2;
  const columns = 360 / degrees;
  const maxLatitudeDelta = 36;
  const rowOffset = Math.ceil((90 + maxLatitudeDelta * 0.7) / degrees);
  // Partition by latitude first. Only read and index longitudes in bands
  // visited by the camera, then reuse those columns for subsequent pans.
  type Band = { pending: number[]; tiles?: number[][] };
  let bands: Band[] | undefined;
  return (region: MapViewport) => {
    if (points.length < 256 || !(region.latitudeDelta > 0 && region.latitudeDelta <= maxLatitudeDelta)
      || !(region.longitudeDelta > 0 && region.longitudeDelta <= 72)
      || !Number.isFinite(region.longitude) || Math.abs(region.longitude) > 360 || Math.abs(region.latitude) > 90 || !Number.isFinite(region.latitude)) return points;
    if (!bands) {
      bands = [];
      for (let index = 0; index < points.length; index++) {
        const latitude = points[index].latitude;
        if (!Number.isFinite(latitude)) continue;
        // No eligible camera can include markers outside these latitude limits.
        if (Math.abs(latitude) > rowOffset * degrees) continue;
        const row = Math.floor(latitude / degrees);
        const band = bands[row + rowOffset];
        if (band) band.pending.push(index);
        else bands[row + rowOffset] = { pending: [index] };
      }
    }
    const west = normalizeLongitude(region.longitude) + 180;
    const firstColumn = Math.floor((west - region.longitudeDelta * 0.7 - 1e-9) / degrees);
    const lastColumn = Math.floor((west + region.longitudeDelta * 0.7 + 1e-9) / degrees);
    const firstRow = Math.floor((region.latitude - region.latitudeDelta * 0.7 - 1e-9) / degrees);
    const lastRow = Math.floor((region.latitude + region.latitudeDelta * 0.7 + 1e-9) / degrees);
    const indices: number[] = [];
    for (let row = firstRow; row <= lastRow; row++) {
      const band = bands[row + rowOffset];
      if (!band) continue;
      if (!band.tiles) {
        const tiles: number[][] = [];
        for (const index of band.pending) {
          const longitude = points[index].longitude;
          if (!Number.isFinite(longitude)) continue;
          const wrapped = longitude >= -180 && longitude < 180 ? longitude : normalizeLongitude(longitude);
          const column = Math.floor((wrapped + 180) / degrees) % columns;
          const members = tiles[column];
          if (members) members.push(index);
          else tiles[column] = [index];
        }
        band.tiles = tiles;
        band.pending = [];
      }
      for (let column = firstColumn; column <= lastColumn; column++) {
        const members = band.tiles[(column + columns) % columns];
        if (!members) continue;
        if (indices.length + members.length > points.length / 3) return points;
        for (const index of members) indices.push(index);
      }
    }
    return indices.sort((a, b) => a - b).map(index => points[index]);
  };
}

// A world-anchored grid keeps membership stable when panning at the same zoom.
// Rebuild only after the camera settles; retain a margin outside the viewport.
// Counts refer to map locations (condition zones or individual route markers).
export function mapViewportPoints(
  points: RoutePlotPoint[],
  region: MapViewport,
  width: number,
  height: number,
): RoutePlotPoint[] {
  if (![region.latitude, region.longitude, region.latitudeDelta, region.longitudeDelta, width, height].every(Number.isFinite)
    || region.latitudeDelta <= 0 || region.longitudeDelta <= 0 || width <= 0 || height <= 0) return [];
  const latStep = region.latitudeDelta * 64 / height;
  const lonStep = region.longitudeDelta * 64 / width;
  const cells = new Map<string, RoutePlotPoint[]>();
  for (const point of points) {
    if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) continue;
    const longitude = longitudeNear(point.longitude, region.longitude);
    if (Math.abs(point.latitude - region.latitude) > region.latitudeDelta * 0.7
      || Math.abs(longitude - region.longitude) > region.longitudeDelta * 0.7) continue;
    const key = `${Math.floor((longitude + 180) / lonStep)}:${Math.floor((point.latitude + 90) / latStep)}`;
    const cell = cells.get(key);
    if (cell) cell.push(point);
    else cells.set(key, [point]);
  }
  return [...cells.values()].map((members): RoutePlotPoint => {
    if (members.length === 1) return members[0];
    // Membership IDs prevent a recycled native marker from animating to an
    // unrelated cluster when the grid changes on zoom.
    const ids: string[] = [];
    const names = new Set<string>();
    const firstNames: string[] = [];
    let sorted = true;
    let latitude = 0;
    let longitude = 0;
    for (const point of members) {
      if (ids.length && point.id < ids[ids.length - 1]) sorted = false;
      ids.push(point.id);
      if (firstNames.length < 3 && !names.has(point.label)) firstNames.push(point.label);
      names.add(point.label);
      latitude += point.latitude;
      longitude += longitudeNear(point.longitude, region.longitude);
    }
    if (!sorted) ids.sort();
    const id = `cluster:${ids.join('|')}`;
    const locations = firstNames.join(', ') + (names.size > 3 ? `, and ${names.size - 3} more` : '');
    return {
      id,
      label: `${members.length} map locations`,
      markerLabel: `${members.length}+`,
      markerAccessibilityLabel: `${locations}. Zoom in to explore these locations`,
      latitude: latitude / members.length,
      longitude: normalizeLongitude(longitude / members.length),
      members,
    } as MapCluster;
  });
}

export function clusterFocusRegion(cluster: MapCluster, current: MapViewport): MapViewport {
  // Even co-located routes zoom predictably instead of a zero-size bounds fit.
  return {
    latitude: cluster.latitude,
    longitude: cluster.longitude,
    latitudeDelta: Math.max(current.latitudeDelta / 3, 0.0005),
    longitudeDelta: Math.max(current.longitudeDelta / 3, 0.0005),
  };
}

export function individualRoutesAtZoom(current: boolean, zoom: number) {
  if (!Number.isFinite(zoom)) return current;
  return current ? zoom >= 8.2 : zoom >= 8.8;
}

function normalizeLongitude(longitude: number) {
  return ((longitude + 180) % 360 + 360) % 360 - 180;
}

function longitudeNear(longitude: number, center: number) {
  return center + normalizeLongitude(longitude - center);
}

// Score placement is recalculated only after the camera settles. Keep route
// identities and coordinates intact; a collision changes only badge vs dot.
export function mapScoreLayout(
  points: RoutePlotPoint[], region: MapViewport, width: number, height: number, selectedId?: string | null,
) {
  const scoreIds = new Set<string>();
  if (![region.latitude, region.longitude, region.latitudeDelta, region.longitudeDelta, width, height].every(Number.isFinite)
    || region.latitudeDelta <= 0 || region.longitudeDelta <= 0 || width <= 0 || height <= 0) {
    return { points: [] as RoutePlotPoint[], scoreIds };
  }
  const visible = points.filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && Math.abs(point.latitude - region.latitude) <= region.latitudeDelta * 0.7
    && Math.abs(longitudeNear(point.longitude, region.longitude) - region.longitude) <= region.longitudeDelta * 0.7);
  const mercator = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, latitude)) * Math.PI / 360));
  const north = mercator(region.latitude + region.latitudeDelta / 2);
  const south = mercator(region.latitude - region.latitudeDelta / 2);
  const cells = new Map<string, Array<{ x: number; y: number }>>();
  const spacing = 44; // 36px badge, selected border, and breathing room.
  // Keep isolated no-call badges visible, but never let a dash displace a
  // score. Selection wins even when the route has no public score.
  const ordered = [...visible].sort((a, b) =>
    Number(b.id === selectedId) - Number(a.id === selectedId)
    || Number(a.score === null) - Number(b.score === null)
    || compareMarkerIds(a.id, b.id));
  for (const point of ordered) {
    const x = (0.5 + (longitudeNear(point.longitude, region.longitude) - region.longitude) / region.longitudeDelta) * width;
    const y = (north - mercator(point.latitude)) / Math.max(north - south, 0.000001) * height;
    const cx = Math.floor(x / spacing);
    const cy = Math.floor(y / spacing);
    const radius = point.score === null ? 2 : 1;
    const clearance = radius * spacing;
    let overlaps = false;
    for (let dx = -radius; dx <= radius; dx++) for (let dy = -radius; dy <= radius; dy++) {
      if (cells.get(`${cx + dx}:${cy + dy}`)?.some((other) => Math.abs(x - other.x) < clearance && Math.abs(y - other.y) < clearance)) overlaps = true;
    }
    if (overlaps) continue;
    scoreIds.add(point.id);
    const key = `${cx}:${cy}`;
    const cell = cells.get(key) ?? [];
    cell.push({ x, y });
    cells.set(key, cell);
  }
  return { points: visible, scoreIds };
}
