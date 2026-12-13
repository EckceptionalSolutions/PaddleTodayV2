import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { westForkSlug, westForkGpxPaths } from '../../src/data/routes/bruneau-holds.js';

// Playwright request interception disables the browser cache. Serve the real
// static error page and assets here to exercise the previously published keys.
test('West Fork withdrawal warns visitors and retires only previously cached downloads', async ({ page }, testInfo) => {
  const root = resolve('dist');
  let withdrawn = false;
  const hits: string[] = [];
  const server = createServer((req, res) => {
    const url = req.url!;
    if (url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<p>Start</p>');
    if (url.includes('trip.gpx')) {
      hits.push(url);
      if (withdrawn) return res.writeHead(404, {
        'content-type': 'application/json', 'cache-control': 'public, max-age=30, stale-while-revalidate=120',
      }).end('{"error":"not_found"}');
      return res.writeHead(200, {
        'content-type': 'application/gpx+xml', 'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      }).end('old');
    }
    const missing = url.startsWith('/rivers/');
    const file = resolve(root, missing ? '404.html' : '.' + new URL(url, 'http://localhost').pathname);
    if (!file.startsWith(root + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      return res.writeHead(404, { 'content-type': 'application/json' }).end('{}');
    }
    res.writeHead(missing ? 404 : 200, {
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
    const route = origin + '/rivers/' + westForkSlug;
    const notice = page.locator('[data-missing-description]');
    const statuses = () => page.evaluate(urls => Promise.all(urls.map(async url => (await fetch(url)).status)), westForkGpxPaths);
    await page.goto(route + '/');
    await expect(notice).toContainText('Do not use previously downloaded GPX files');
    expect(hits).toEqual([]);

    await page.goto(origin);
    expect(await statuses()).toEqual([200, 200]);
    hits.length = 0;
    await page.goto(route + '-other/');
    await expect(notice).toContainText('This link may have changed');
    expect(hits).toEqual([]);

    await page.goto(route);
    const manual = testInfo.project.name === 'mobile-iphone-chromium';
    const action = page.getByRole('button', { name: 'Refresh old GPX links' });
    if (manual) {
      await expect(action).toBeVisible();
      expect(hits).toEqual([]);
      await action.click();
      await expect(page.getByText(/Could not verify all links/)).toBeVisible();
    }
    await expect.poll(() => hits.slice().sort()).toEqual(westForkGpxPaths);
    expect(await statuses()).toEqual([200, 200]);
    expect(hits).toHaveLength(2);
    withdrawn = true;
    hits.length = 0;
    await page.goto(route + '/?putin=ignored#access');
    await expect(notice).toContainText('Indian Hot Springs');
    if (manual) {
      await expect(action).toBeVisible();
      expect(hits).toEqual([]);
      await action.click();
      await expect(action).toHaveCount(0);
    }
    await expect.poll(() => hits.slice().sort()).toEqual([...westForkGpxPaths, ...westForkGpxPaths].sort());
    await expect.poll(statuses).toEqual([404, 404]);

    withdrawn = false;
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
    }, westForkGpxPaths[1]);
    hits.length = 0;
    await page.goto(route);
    const refresh = page.getByRole('button', { name: 'Refresh old GPX links' });
    await expect(refresh).toBeVisible();
    expect(hits).toEqual([]);
    await refresh.click();
    await expect(page.getByText(/Could not verify all links/)).toBeVisible();
    await expect(refresh).toBeEnabled();
    hits.length = 0;
    withdrawn = true;
    await refresh.click();
    await expect(refresh).toHaveCount(0);
    const changed = manual ? westForkGpxPaths : [westForkGpxPaths[1]];
    expect(hits.slice().sort()).toEqual([...changed, ...changed].sort());
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
