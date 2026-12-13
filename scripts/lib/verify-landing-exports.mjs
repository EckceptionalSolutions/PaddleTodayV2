import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { parse } from 'parse5';

// Independent expectations for the built links and the API behind them.
const landing = [46.51654, -91.60344];
const routes = [
  {
    slug: 'bois-brule-river-stones-winneboujou', index: -1,
    putin: "Stone's Bridge Landing:46.43415:-91.67486", takeout: 'Winneboujou Landing:46.51654:-91.60344',
    legacyTakeout: 'Winneboujou Landing:46.5133:-91.6022',
    waypoints: [[46.43415, -91.67486], landing],
  },
  {
    slug: 'bois-brule-river-winneboujou-bois-brule', index: 0,
    putin: 'winneboujou-landing-bois-brule:46.51654:-91.60344', takeout: 'bois-brule-landing-campground',
    legacyPutin: 'winneboujou-landing-bois-brule',
    waypoints: [landing, [46.54042, -91.59408]],
  },
];

function selectedExport(html, path) {
  const links = [];
  function visit(node) {
    const attr = name => node.attrs?.find(a => a.name === name)?.value;
    assert.notEqual(node.tagName, 'base', 'Unexpected base URL on route page');
    if (attr('hidden') !== undefined) return;
    if (node.tagName === 'a' && attr('data-trip-gpx') !== undefined) links.push(attr('href'));
    node.childNodes?.forEach(visit);
  }
  visit(parse(html));
  assert.equal(links.length, 1, 'Expected one visible GPX link for ' + path);
  return links[0];
}

function verifyGpx(xml, route, path) {
  assert.doesNotMatch(xml, /<!DOCTYPE/i, path);
  // xmldom can silently repair mismatched closing tags. Require the actual
  // end of the single track emitted by buildGpx, even after a valid last point.
  assert.match(xml, /<\/trkseg>\s*<\/trk>\s*<\/gpx>\s*$/, 'Invalid GPX ending at ' + path);
  let invalid = false;
  const doc = new DOMParser({ errorHandler: () => { invalid = true; } }).parseFromString(xml, 'application/xml');
  assert.ok(!invalid, 'Invalid GPX XML at ' + path);
  const ns = 'http://www.topografix.com/GPX/1/1';
  const root = doc.documentElement;
  assert.equal(root.localName, 'gpx', path);
  assert.equal(root.namespaceURI, ns, path);
  const points = (name, parent) => Array.from(root.getElementsByTagNameNS(ns, name), node => {
    assert.equal(node.parentNode.localName, parent, path);
    return [Number(node.getAttribute('lat')), Number(node.getAttribute('lon'))];
  });
  assert.deepEqual(points('wpt', 'gpx'), route.waypoints, 'Incorrect waypoints at ' + path);
  const track = points('trkpt', 'trkseg');
  assert.ok(track.length >= 2, 'Missing track at ' + path);
  const [lat, lon] = track.at(route.index);
  const metres = Math.hypot((lat - landing[0]) * 111200, (lon - landing[1]) * 76600);
  assert.ok(metres < 15, 'Track misses Winneboujou Landing at ' + path);
}

export async function verifyLandingExports(get) {
  for (const route of routes) {
    const page = await get('/rivers/' + route.slug + '/', 200);
    assert.match(page.headers.get('content-type') || '', /^text\/html\b/i);
    const path = '/api/rivers/' + route.slug + '/trip.gpx';
    const selected = selectedExport(await page.text(), path);
    const params = new URLSearchParams({ putin: route.putin, takeout: route.takeout });
    // Only probe the exact root-relative link published by this build.
    assert.equal(selected, path + '?' + params, 'Unexpected GPX link for ' + route.slug);
    // A returning browser can hold both the unqualified URL and the exact
    // selection from the previous route page. Both must be safe to refresh.
    const previous = new URLSearchParams({
      putin: route.legacyPutin ?? route.putin, takeout: route.legacyTakeout ?? route.takeout,
    });
    for (const url of [path, selected, path + '?' + previous]) {
      const response = await get(url, 200);
      assert.match(response.headers.get('content-type') || '', /^application\/gpx\+xml(?:;|$)/i, url);
      const policy = (response.headers.get('cache-control') || '').toLowerCase().split(',').map(s => s.trim());
      assert.ok(policy.includes('no-cache') && policy.includes('must-revalidate'), 'GPX must revalidate at ' + url);
      verifyGpx(await response.text(), route, url);
    }
  }
}
