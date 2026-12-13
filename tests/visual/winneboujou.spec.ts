import { statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Exercise the built planner without map tiles, telemetry, or a live data service.
  const root = resolve('dist');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const path = resolve(root, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (url.origin !== new URL(test.info().project.use.baseURL!).origin || !path.startsWith(root + sep)
      || !statSync(path, { throwIfNoEntry: false })?.isFile()) return route.abort();
    return route.fulfill({ path });
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
});


for (const [slug, side] of [
  ['bois-brule-river-stones-winneboujou', 'takeout'],
  ['bois-brule-river-winneboujou-bois-brule', 'putin'],
]) {
  test('keeps corrected ' + side + ' links when the planner initializes', async ({ page }) => {
    const response = await page.goto('/rivers/' + slug + '/');
    const html = await response!.text();
    const staticGpx = html.match(/href="([^"]+\/trip\.gpx\?[^"]+)"/)?.[1].replaceAll('&amp;', '&');
    expect(staticGpx).toBeTruthy();
    const gpx = page.locator('[data-trip-gpx]');
    await expect(gpx).toHaveJSProperty('href', new URL(staticGpx!, page.url()).href);
    if (side === 'putin') {
      expect(new URL(staticGpx!, page.url()).searchParams.get('putin')).toBe('winneboujou-landing-bois-brule:46.51654:-91.60344');
    } else {
      expect(new URL(staticGpx!, page.url()).searchParams.get('takeout')).toContain('46.51654:-91.60344');
    }
    const links = page.locator('a[href*="google.com/maps"], a[href*="maps.apple.com"]');
    const destinations = await links.evaluateAll(items => items.map(item => decodeURIComponent((item as HTMLAnchorElement).href)));
    expect(destinations.filter(href => href.includes('46.51654,-91.60344'))).toHaveLength(4);
    expect(destinations.some(href => href.includes('46.5133,-91.6022'))).toBe(false);
  });
}
