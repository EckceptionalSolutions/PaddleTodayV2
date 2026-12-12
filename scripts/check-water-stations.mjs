// node --import tsx scripts/check-water-stations.mjs STATION_DIRECTORY
// Offline USGS monitoring-location features, named <site number>.json.
// Route files can contain unordered flowlines extending past an access point.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isReviewedWaterStation } from '../src/lib/winter-rating.ts';
import { reviewedWaterStations } from '../src/data/winter-evidence.ts';
import { getRiverBySlug } from '../src/lib/rivers.ts';
import { loadBuildRouteGeometry } from '../src/server/routes/river-geometry.ts';

function distance([x, y], [lon, lat]) {
  return Math.hypot((x - lon) * Math.cos(lat * Math.PI / 180), y - lat) * 111195;
}

// Distances in local meters. For the second review, project onto segments,
// including the actual start and end of the trip. A vertex can be far from
// a station on a straight stretch, and an extension past the ramp is off-trip.
function project([x, y], a, b) {
  const k = Math.cos(y * Math.PI / 180);
  const dx = (b[0] - a[0]) * k;
  const dy = b[1] - a[1];
  const fraction = dx || dy ? (((x - a[0]) * k * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)) : 0;
  const t = Math.max(0, Math.min(1, fraction));
  return { offset: Math.hypot((x - a[0]) * k - t * dx, y - a[1] - t * dy) * 111195, t };
}

function splitAtAccess(edges, access) {
  let best;
  for (const [a, b] of edges) {
    const p = project([access.longitude, access.latitude], a.pair, b.pair);
    if (!best || p.offset < best.offset) best = { ...p, a, b };
  }
  if (!best || best.offset > 160) throw Error('Access point too far from trace');
  const { a, b, t } = best;
  if (t === 0) return a;
  if (t === 1) return b;
  const node = { pair: a.pair.map((x, i) => x + t * (b.pair[i] - x)), links: new Set([a, b]) };
  a.links.delete(b);
  b.links.delete(a);
  a.links.add(node);
  b.links.add(node);
  return node;
}

function* edges(graph) {
  const seen = new Set();
  for (const a of graph.values()) {
    seen.add(a);
    for (const b of a.links) if (!seen.has(b)) yield [a, b];
  }
}

// Connect only identical vertices. Never draw a straight line between disjoint parts.
function stationPosition(geometry, putIn, takeOut, station, useSegments = false) {
  const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
  const graph = new Map();
  for (const line of lines) {
    let previous;
    for (const pair of line) {
      const key = pair.join(',');
      if (!graph.has(key)) graph.set(key, { pair, links: new Set() });
      const node = graph.get(key);
      if (previous && previous !== node) {
        previous.links.add(node);
        node.links.add(previous);
      }
      previous = node;
    }
  }
  function snap(access) {
    let nearest;
    let min = Infinity;
    for (const node of graph.values()) {
      const d = distance(node.pair, [access.longitude, access.latitude]);
      if (d < min) { nearest = node; min = d; }
    }
    if (min > 160) throw Error('Access point too far from trace');
    return nearest;
  }
  const start = useSegments ? splitAtAccess(edges(graph), putIn) : snap(putIn);
  // Include the inserted vertex when both endpoints are on the same segment.
  const end = useSegments ? splitAtAccess(edges(new Set([...graph.values(), start])), takeOut) : snap(takeOut);
  const parent = new Map([[start, null]]);
  const queue = [start];
  for (const current of queue) {
    for (const node of current.links) {
      if (!parent.has(node)) {
        parent.set(node, current);
        queue.push(node);
      } else if (parent.get(current) !== node) {
        throw Error('Ambiguous flowline network');
      }
    }
  }
  if (!parent.get(end)) throw Error('Disconnected or coincident endpoints');
  let offset = Infinity;
  let remaining = 0;
  let length = 0;
  for (let p = end; p; p = parent.get(p)) {
    const previous = parent.get(p);
    const size = previous ? distance(p.pair, previous.pair) : 0;
    const hit = useSegments && previous ? project(station, p.pair, previous.pair)
      : { offset: distance(p.pair, station), t: 0 };
    if (hit.offset < offset) { offset = hit.offset; remaining = length + hit.t * size; }
    length += size;
  }
  return { offset, along: length - remaining, remaining };
}

const directory = process.argv[2];
if (!directory) throw Error('Supply the directory of USGS station metadata');
const record = readFileSync('docs/audits/cold-water-2026-12-11.md', 'utf8');
const rows = record.split('\n').filter(line => /^\| [\w-]+ \| \[\d+\]/.test(line));
if (rows.length !== 42 || new Set(rows.map(row => row.split('|')[1])).size !== rows.length) {
  throw Error('Expected 42 distinct December 11 station reviews');
}
for (const row of rows) {
  const [, slug, link, name, ...measurements] = row.split('|').map(cell => cell.trim());
  const site = link.match(/^\[(\d+)\]/)[1];
  const river = getRiverBySlug(slug);
  const { properties, geometry } = JSON.parse(readFileSync(join(directory, site + '.json'), 'utf8'));
  const feature = await loadBuildRouteGeometry(slug);
  if (properties.monitoring_location_number !== site || properties.monitoring_location_name !== name ||
      properties.site_type_code !== 'ST' || properties.state_name !== river.state || geometry.type !== 'Point' ||
      river.gaugeSource.siteId !== site || reviewedWaterStations[slug] !== river.gaugeSource.id ||
      feature?.properties?.source !== 'USGS NHD Flowline') throw Error('Source changed for ' + slug);
  const { offset, along, remaining } = stationPosition(feature.geometry, river.putIn, river.takeOut, geometry.coordinates);
  if (!(offset <= 75 && along >= 200 && remaining >= 200) ||
      [offset, along, remaining].some((d, i) => Math.round(d) !== Number(measurements[i]))) {
    throw Error('Review geometry again for ' + slug);
  }
}
console.log('Verified station identity and in-reach distances for ' + rows.length + ' reviewed routes.');

// The second review includes specific bank and endpoint matches with
// supporting records. Distance alone never adds a route to the allowlist.
const supplement = readFileSync('docs/audits/cold-water-2026-12-12.md', 'utf8');
const matches = supplement.split('\n').filter(line => /^\| [\w-]+ \| \[\d+\]/.test(line));
const seen = new Set();
for (const row of matches) {
  const [, slug, link, name, state, ...distances] = row.split('|').map(cell => cell.trim());
  const site = link.match(/^\[(\d+)\]/)[1];
  const river = getRiverBySlug(slug);
  const { properties, geometry } = JSON.parse(readFileSync(join(directory, site + '.json'), 'utf8'));
  const feature = await loadBuildRouteGeometry(slug);
  if (seen.has(slug) || properties.monitoring_location_number !== site ||
      properties.monitoring_location_name !== name || properties.state_name !== state ||
      properties.site_type_code !== 'ST' || geometry.type !== 'Point' ||
      river.gaugeSource.siteId !== site || !isReviewedWaterStation(river, river.gaugeSource.id) ||
      !['USGS NHD Flowline', 'USGS NHD Flowline composed from adjacent, reviewed access-pair route traces']
        .includes(feature?.properties?.source)) throw Error('Check the station and reach for ' + slug);
  seen.add(slug);
  const position = stationPosition(feature.geometry, river.putIn, river.takeOut, geometry.coordinates, true);
  if ([position.offset, position.along, position.remaining].some((d, i) => Math.round(d) !== Number(distances[i]))) {
    throw Error('Review the projected reach again for ' + slug);
  }
}
if (seen.size !== 19) throw Error('Expected 19 distinct December 12 station reviews');
console.log('Verified site IDs, banks and projected distances for ' + seen.size + ' additional routes.');
