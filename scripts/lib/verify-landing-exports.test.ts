import { expect, it } from 'vitest';
import { verifyLandingExports } from './verify-landing-exports.mjs';

const stones = 'bois-brule-river-stones-winneboujou';
const connector = 'bois-brule-river-winneboujou-bois-brule';
const start = 'lat="46.43415" lon="-91.67486"';
const landing = 'lat="46.51654" lon="-91.60344"';
const end = 'lat="46.54042" lon="-91.59408"';
const rapids = 'lat="46.5133" lon="-91.6022"';

function fixture(slug: string, query: string, a: string, b: string) {
  const path = '/api/rivers/' + slug + '/trip.gpx';
  const selected = path + '?' + query;
  const html = '<p><a data-trip-gpx href="' + selected.replace('&', '&amp;') + '">Download GPX</a></p>';
  const xml = '<gpx xmlns="http://www.topografix.com/GPX/1/1"><wpt ' + a + '/><wpt ' + b + '/>' +
    '<trk><trkseg><trkpt ' + a + '/><trkpt ' + b + '/></trkseg></trk></gpx>';
  const legacy = slug === stones
    ? selected.replace('46.51654%3A-91.60344', '46.5133%3A-91.6022')
    : selected.replace('%3A46.51654%3A-91.60344', '');
  return { ['/rivers/' + slug + '/']: html, [path]: xml, [selected]: xml, [legacy]: xml };
}

function setup(cache = 'public, no-cache, must-revalidate') {
  const files = {
    ...fixture(stones, 'putin=Stone%27s+Bridge+Landing%3A46.43415%3A-91.67486&takeout=Winneboujou+Landing%3A46.51654%3A-91.60344', start, landing),
    ...fixture(connector, 'putin=winneboujou-landing-bois-brule%3A46.51654%3A-91.60344&takeout=bois-brule-landing-campground', landing, end),
  };
  const calls: string[] = [];
  const run = () => verifyLandingExports(async (path: string, expected: number) => {
    calls.push(path);
    expect(expected).toBe(200);
    if (!Object.hasOwn(files, path)) throw Error('Unexpected path');
    return new Response(files[path], { headers: { 'cache-control': cache, 'content-type': path.endsWith('/') ? 'text/html' : 'application/gpx+xml; charset=utf-8' } });
  });
  return { files, calls, run };
}

it('checks the selected URL, default export and exact previous link for each side of the landing', async () => {
  const { files, calls, run } = setup();
  await run();
  expect(calls).toEqual(Object.keys(files));
});

it.each([
  ['off-site', 'href="/api', 'href="https://example.invalid/api'],
  ['old launch ID', '%3A46.51654%3A-91.60344', ''],
  ['extra parameter', 'trip.gpx?', 'trip.gpx?landing=old&amp;'],
  ['withheld', '<p>', '<p hidden>'],
])('rejects a %s link before probing any connector GPX', async (_, before, after) => {
  const { files, calls, run } = setup();
  const page = '/rivers/' + connector + '/';
  files[page] = files[page].replace(before, after);
  await expect(run()).rejects.toThrow(/GPX link/);
  expect(calls.at(-1)).toBe(page);
});

it('halts when the old browser cache policy is still present', async () => {
  const { run } = setup('public, max-age=86400, stale-while-revalidate=604800');
  await expect(run()).rejects.toThrow(/must revalidate/);
});

it.each([1, 2, 3, 5, 6, 7])('rejects a stale waypoint or track independently on export %i', async index => {
  for (const tag of ['wpt', 'trkpt']) {
    const { files, calls, run } = setup();
    const path = Object.keys(files)[index];
    files[path] = files[path].replace('<' + tag + ' ' + landing, '<' + tag + ' ' + rapids);
    await expect(run()).rejects.toThrow(/waypoints|Track misses/);
    expect(calls.filter(url => url === path)).toHaveLength(1);
  }
});

it('rejects malformed XML even when the coordinates still match', async () => {
  const { files, run } = setup();
  const path = '/api/rivers/' + stones + '/trip.gpx';
  files[path] = files[path].replace('</trk>', '</bad>');
  await expect(run()).rejects.toThrow(/Invalid GPX/);
});

it('allows a snapped track 14 metres away but rejects one 16 metres away', async () => {
  const { files, run } = setup();
  const path = '/api/rivers/' + connector + '/trip.gpx';
  const track = (metres: number) => '<trkpt lat="' + (46.51654 + metres / 111200) + '" lon="-91.60344"';
  files[path] = files[path].replace('<trkpt ' + landing, track(14));
  await run();
  files[path] = files[path].replace(track(14), track(16));
  await expect(run()).rejects.toThrow(/Track misses/);
});
