import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

// Intercepting Playwright routes disables Chromium's HTTP cache. Serve the built
// site over loopback so a direct download can reuse a pre-correction response.
for (const [slug, putin, takeout] of [
  ['bois-brule-river-stones-winneboujou', "Stone's Bridge Landing:46.43415:-91.67486", 'Winneboujou Landing:46.5133:-91.6022'],
  ['bois-brule-river-winneboujou-bois-brule', 'winneboujou-landing-bois-brule', 'bois-brule-landing-campground'],
]) {
  test('refreshes only pre-existing GPX cache entries on ' + slug, async ({ page }) => {
    const base = '/api/rivers/' + slug + '/trip.gpx';
    const paths = [base, base + '?' + new URLSearchParams({ putin, takeout })];
    const root = resolve('dist');
    let corrected = false;
    const hits: string[] = [];
    const server = createServer((req, res) => {
      const url = req.url!;
      if (url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<p>Start</p>');
      if (url.startsWith(base)) {
        hits.push(url);
        return res.writeHead(200, {
          'content-type': 'application/gpx+xml',
          'content-disposition': 'attachment; filename="route.gpx"',
          'cache-control': corrected ? 'public, no-cache, must-revalidate' : 'public, max-age=86400, stale-while-revalidate=604800',
        }).end(corrected ? 'corrected' : 'old');
      }
      const file = resolve(root, '.' + new URL(url, 'http://localhost').pathname + (url.endsWith('/') ? 'index.html' : ''));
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
      if (!address || typeof address === 'string') throw Error('Expected a loopback port');
      const origin = 'http://127.0.0.1:' + address.port;
      const route = origin + '/rivers/' + slug + '/';
      await page.goto(route);
      await expect(page.locator('[data-landing-correction]')).toBeVisible();
      await page.locator('[data-landing-correction] a').click();
      await expect(page.locator('[data-trip-gpx]')).toBeVisible();
      expect(hits).toEqual([]);

      await page.goto(origin);
      const read = () => page.evaluate(async urls => Promise.all(urls.map(async url => (await fetch(url)).text())), paths);
      expect(await read()).toEqual(['old', 'old']);
      corrected = true;
      hits.length = 0;
      expect(await read()).toEqual(['old', 'old']);
      expect(hits).toEqual([]);

      await page.goto(route);
      await expect.poll(() => hits.slice().sort()).toEqual(paths);
      for (const path of paths) {
        const downloaded = page.waitForEvent('download');
        await page.evaluate(url => { window.location.href = url; }, path);
        expect(readFileSync(await (await downloaded).path(), 'utf8')).toBe('corrected');
      }
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
}
