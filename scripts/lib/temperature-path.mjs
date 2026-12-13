// NLDI returns whole catchment flowlines, including one common starting
// feature. A returned station ID alone cannot establish trip membership.
function checkPoint(pair) {
  if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isFinite) ||
      Math.abs(pair[0]) > 180 || Math.abs(pair[1]) > 90) throw Error('Invalid coordinates');
}

function project(point, edges) {
  checkPoint(point);
  const [lon, lat] = point;
  let best;
  for (const e of edges) {
    const x = (lon - e.lon) * e.k;
    const y = lat - e.lat;
    const t = Math.min(1, Math.max(0, (x * e.dx + y * e.dy) / (e.dx ** 2 + e.dy ** 2)));
    const offset = Math.hypot(x - t * e.dx, y - t * e.dy) * 111195;
    if (!best || offset < best.offset) {
      best = { offset, position: e.start + e.length * t, part: e.part, id: e.id };
    }
  }
  if (!best) throw Error('No usable edges');
  return best;
}

export function reviewMainstem(up, down, launch, station, landing) {
  const id = feature => String(feature.properties.nhdplus_comid);
  if (!up.length || !down.length || id(up[0]) !== id(down[0]) ||
      JSON.stringify(up[0].geometry) !== JSON.stringify(down[0].geometry)) {
    throw Error('Different station flowlines');
  }
  // Reverse the upstream feature order, never the downstream-oriented coordinates.
  const ids = new Set();
  const edges = [];
  let previous;
  let part = 0;
  let start = 0;
  for (const f of [...up.slice(1).reverse(), ...down]) {
    if (!/^\d+$/.test(id(f)) || ids.has(id(f)) || f.geometry.type !== 'LineString') throw Error('Invalid flowline');
    ids.add(id(f));
    const points = f.geometry.coordinates;
    if (points.length < 2) throw Error('Missing segment');
    points.forEach(checkPoint);
    if (previous && previous.join() !== points[0].join()) part++;
    for (let i = 1; i < points.length; i++) {
      const [lon, lat] = points[i - 1];
      const k = Math.cos(lat * Math.PI / 180);
      const dx = (points[i][0] - lon) * k;
      const dy = points[i][1] - lat;
      const length = Math.hypot(dx, dy) * 111195;
      if (!length) continue;
      edges.push({ id: id(f), lon, lat, k, dx, dy, length, start, part });
      start += length;
    }
    previous = points.at(-1);
  }
  const [a, g, b] = [launch, station, landing].map(p => project(p, edges));
  const along = g.position - a.position;
  const remaining = b.position - g.position;
  if (a.part !== g.part || b.part !== g.part || g.id !== id(up[0])) throw Error('Disconnected or wrong station reach');
  if (a.offset > 160 || b.offset > 160 || g.offset > 75 || along < 200 || remaining < 200) {
    throw Error('Review access, sensor position and trip direction');
  }
  return { flowlines: [a.id, g.id, b.id], meters: [a.offset, g.offset, b.offset, along, remaining].map(Math.round) };
}
