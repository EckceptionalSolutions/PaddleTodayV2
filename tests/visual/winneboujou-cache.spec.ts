import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

// Intercepting Playwright routes disables Chromium's HTTP cache. Serve the built
// site over loopback so a direct download can reuse a pre-correction response.
for (const [slug, putin, takeout] of [
  ['potomac-river-shepherdstown-dargan', 'potomac-shepherdstown-princess', 'potomac-dargan-bend'],
  ['bois-brule-river-stones-winneboujou', "Stone's Bridge Landing:46.43415:-91.67486", 'Winneboujou Landing:46.5133:-91.6022'],
  ['bois-brule-river-winneboujou-bois-brule', 'winneboujou-landing-bois-brule', 'bois-brule-landing-campground'],
]) {
  test('refreshes only pre-existing GPX cache entries on ' + slug, async ({ page }, testInfo) => {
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

      // Keep the repair independent of a saved pair the planner can no longer resolve.
      await page.goto(route + (testInfo.project.name === 'desktop-chromium' ? '?putin=retired&takeout=old' : ''));
      // The iPhone project uses a Safari user agent. Even an empty cache
      // can trigger a network request on that engine, so require a click.
      const manual = testInfo.project.name === 'mobile-iphone-chromium';
      if (manual) {
        const action = page.getByRole('button', { name: 'Refresh old GPX links' });
        await expect(action).toBeVisible();
        expect(hits).toEqual([]);
        await action.click();
        await expect(action).toHaveCount(0);
      }
      await expect.poll(() => hits.slice().sort()).toEqual(paths);
      for (const path of paths) {
        const downloaded = page.waitForEvent('download');
        await page.evaluate(url => { window.location.href = url; }, path);
        expect(readFileSync(await (await downloaded).path(), 'utf8')).toBe('corrected');
      }

      corrected = false;
      // Simulate a browser that partitions anonymous and ordinary link caches.
      // Keep the real HTTP cache for the normal lane, including its network misses.
      await page.addInitScript(() => {
        const original = window.fetch.bind(window);
        window.fetch = (input, init) => {
          if (input instanceof Request && input.cache === 'only-if-cached' && input.credentials === 'omit') {
            return Promise.reject(new TypeError('Separate cache'));
          }
          return original(input, init);
        };
      });
      await page.goto(origin);
      await page.evaluate(async path => {
        const response = await fetch(path, { cache: 'reload' });
        await response.arrayBuffer();
      }, paths[1]);
      hits.length = 0;
      await page.goto(route);
      const refresh = page.getByRole('button', { name: 'Refresh old GPX links' });
      await expect(refresh).toBeVisible();
      expect(hits).toEqual([]);
      await refresh.click();
      await expect(page.getByText(/Could not verify all links/)).toBeVisible();
      await expect(refresh).toBeEnabled();
      hits.length = 0;
      corrected = true;
      await refresh.click();
      await expect(refresh).toHaveCount(0);
      expect(hits.slice().sort()).toEqual(manual ? paths : [paths[1]]);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
}
