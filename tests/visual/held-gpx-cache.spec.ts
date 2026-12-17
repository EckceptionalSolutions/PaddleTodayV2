import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

// Keep the real HTTP cache. Playwright route interception would disable it.
for (const [slug, pair] of [
  ['milwaukee-river-thiensville-badger-meter', 'putin=thiensville-village-park-launch&takeout=badger-meter-river-park-launch'],
  ['big-fork-river-highway-1-highway-6-south', 'putin=highway-1-carry-in&takeout=highway-6-south'],
] as const) test(`visiting ${slug} retires both old tracks only after the API confirms the line hold`, async ({ page }, testInfo) => {
  const base = '/api/rivers/' + slug + '/trip.gpx';
  const paths = [base, base + '?' + pair];
  const root = resolve('dist');
  const hits: string[] = [];
  let refusal = '';
  const server = createServer((req, res) => {
    const url = req.url!;
    if (url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<p>Start</p>');
    if (url.startsWith(base)) {
      hits.push(url);
      if (refusal) return res.writeHead(409, {
        'content-type': 'application/json', 'cache-control': 'public, max-age=30, stale-while-revalidate=120',
      }).end(JSON.stringify({ error: refusal }));
      return res.writeHead(200, {
        'content-type': 'application/gpx+xml', 'content-disposition': 'attachment; filename="route.gpx"',
        'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      }).end('old track');
    }
    const { pathname } = new URL(url, 'http://localhost');
    const file = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
    if (url.startsWith('/api/') || !file.startsWith(root + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      return res.writeHead(404, { 'content-type': 'application/json' }).end('{}');
    }
    res.writeHead(200, {
      'content-security-policy': "default-src 'self' 'unsafe-inline' data: blob:",
      'content-type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html',
    }).end(readFileSync(file));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('Expected loopback port');
    const origin = 'http://127.0.0.1:' + address.port;
    const route = origin + '/rivers/' + slug + '/';
    const read = () => page.evaluate(urls => Promise.all(urls.map(async url => (await fetch(url)).text())), paths);
    const action = page.getByRole('button', { name: 'Refresh old GPX links' });
    const manual = testInfo.project.name === 'mobile-iphone-chromium';
    // A stale guest link may withhold the trip planner. It must still retire
    // the original download URLs, never reconstruct them from the query.
    const guest = testInfo.project.name === 'desktop-chromium' ? '?putin=retired&takeout=old' : '';
    await page.goto(route);
    await expect(page.locator('[data-trip-gpx]')).toHaveCount(0);
    expect(hits).toEqual([]);
    await page.goto(origin);
    expect(await read()).toEqual(['old track', 'old track']);
    hits.length = 0;
    refusal = 'geometry_not_found';
    expect(await read()).toEqual(['old track', 'old track']);
    expect(hits).toEqual([]);
    await page.goto(route + guest);
    await expect(page.locator('[data-gpx-hold]')).toContainText('Discard earlier GPX files');
    if (manual) {
      await expect(action).toBeVisible();
      expect(hits).toEqual([]);
      refusal = 'unverified_access_pair';
      await action.click();
      await expect(page.getByText(/Could not verify all links/)).toBeVisible();
      expect(await read()).toEqual(['old track', 'old track']);
      expect(hits.slice().sort()).toEqual(paths);
      hits.length = 0;
      refusal = 'geometry_not_found';
      await action.click();
      await expect(action).toHaveCount(0);
    }
    await expect.poll(read).toEqual(paths.map(() => '{"error":"geometry_not_found"}'));
    expect(hits.slice().sort()).toEqual([...paths, ...paths].sort());
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
