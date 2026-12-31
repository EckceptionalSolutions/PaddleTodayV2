import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

for (const missing of [false, true]) {
  test('route photo loads the static size before the original, variant missing=' + missing, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', route => route.fulfill({ json: fixture }));
    await page.setViewportSize(missing ? { width: 320, height: 640 } : { width: 390, height: 844 });
    const paths: string[] = [];
    await page.route('**/gallery/**', route => {
      const path = new URL(route.request().url()).pathname;
      paths.push(path);
      if (missing && path.includes('/variants/')) return route.fulfill({ status: 404 });
      return route.fulfill({ path: 'public/gallery/rice-creek-peltier-to-long-lake/rice-creek-2.jpg', contentType: 'image/jpeg' });
    });
    await page.goto('/river/rice-creek-peltier-to-long-lake');
    await expect.poll(() => page.locator('img').evaluateAll(images => images.some(image =>
      image.src.includes('/gallery/rice-creek-') || image.src.includes('/gallery/variants/hero/rice-creek-')
        ? image.complete && image.naturalWidth > 0 : false))).toBe(true);
    const identity = page.getByTestId('route-identity');
    const strip = page.locator('[data-testid="route-identity"] + div');
    await expect(strip.locator('img[src*="/gallery/"]')).toHaveCount(1);
    await expect(page.locator('img[src*="/gallery/"]')).toHaveCount(1);
    const frame = (await strip.boundingBox())!;
    const header = (await identity.boundingBox())!;
    expect(frame.y).toBeCloseTo(header.y + header.height, 0);
    expect(frame.x).toBe(0);
    expect(frame.width).toBe(page.viewportSize()!.width);
    expect(frame.height).toBe(96);
    await expect(strip).toHaveCSS('border-radius', '0px');
    await expect(strip).toHaveCSS('overflow', 'hidden');
    const image = (await strip.locator('img').boundingBox())!;
    expect((frame.y - image.y) / (image.height - frame.height)).toBeCloseTo(0.66, 2);
    await expect(page.getByText('River photo', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Watch for' })).toBeVisible();
    expect(paths[0]).toMatch(/^\/gallery\/variants\/hero\/rice-creek-.+\.jpg\.webp$/);
    const original = paths[0].replace('/variants/hero', '').slice(0, -5);
    expect([...new Set(paths)]).toEqual(missing ? [paths[0], original] : [paths[0]]);
    await expect(page.getByText('Illustrative photo', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Show Access section' }).click();
    await expect(page.getByRole('heading', { name: 'Map and directions' })).toBeInViewport();
    await expect(strip).not.toBeInViewport();
    await expect(strip.locator('img')).toHaveCount(1);
    await identity.evaluate(el => el.scrollIntoView({ block: 'start' }));
    await expect(strip).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(strip).toHaveCSS('height', '52px');
    const compact = (await strip.boundingBox())!;
    const cropped = (await strip.locator('img').boundingBox())!;
    expect((compact.y - cropped.y) / (cropped.height - compact.height)).toBeCloseTo(0.66, 2);
    await expect(page.getByTestId('route-section-tabs')).toBeInViewport({ ratio: 1 });
  });
}

for (const riverPhoto of [true, false]) {
  test(riverPhoto ? 'same-river header is labeled' : 'no header or generic download without a real photo', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    await page.clock.setFixedTime(new Date(fixture.generatedAt));
    const river = { ...fixture.result.river, slug: 'route-without-photos', riverId: riverPhoto ? 'pike-river' : 'no-photos' };
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
      ...fixture, result: { ...fixture.result, river },
    } }));
    const photos: string[] = [];
    await page.route('**/gallery/**', route => {
      photos.push(route.request().url());
      return route.fulfill({ path: 'public/gallery/river-groups/pike-river/pike-river-usgs-sampling.webp' });
    });
    await page.goto('/river/' + river.slug);
    await expect(page.getByRole('heading', { name: 'Watch for' })).toBeVisible();
    const belowTitle = page.locator('[data-testid="route-identity"] + div');
    if (riverPhoto) {
      await expect(belowTitle.getByText('River photo', { exact: true })).toBeVisible();
      await expect(belowTitle).toHaveCSS('height', '96px');
      expect((await belowTitle.locator('img').boundingBox())!.y).toBe((await belowTitle.boundingBox())!.y);
      await expect.poll(() => photos.length).toBeGreaterThan(0);
      expect(photos[0]).toContain('/river-groups/pike-river/');
    } else {
      await expect(belowTitle.locator('img')).toHaveCount(0);
      await expect(page.getByTestId('route-call')).toBeInViewport();
      await expect(page.getByTestId('route-decision-summary')).toBeVisible();
      expect(photos).toEqual([]);
    }
    await expect(page.getByText('Illustrative photo', { exact: true })).toHaveCount(0);
  });
}

for (const path of ['/river/rice-creek-peltier-to-long-lake', '/saved', '/weekend']) {
  for (const scenicAvailable of [false, true]) {
    const title = path.startsWith('/river/')
      ? 'failed header is removed, scenic available=' + scenicAvailable
      : `failed route photos have a ${scenicAvailable ? 'scenic' : 'clear offline'} fallback on ${path}`;
    if (path === '/saved' && scenicAvailable) continue;
    test(path === '/saved' ? 'compact saved rows do not request route photos' : title, async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem('paddletoday:welcome-completed:v1', '1');
        localStorage.setItem('paddletoday:saved-rivers', JSON.stringify([{
          slug: 'rice-creek-peltier-to-long-lake', name: 'Rice Creek', reach: 'Peltier Lake to Long Lake', savedAt: '2026-09-06T12:00:00.000Z',
        }]));
      });
      await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
      await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
      const fulfillMobile = await installMobileBoardFixtures(page);
      await page.route('**/api/mobile/{summary,explore}.json**', (route) => fulfillMobile(route, { json: { rivers: [{
        ...fixture.result,
        summary: { gaugeNow: 'Check source', shortExplanation: 'QA fixture.' },
        liveData: { overall: 'stale', summary: 'Check current conditions.' },
      }] } }));
      await page.route('**/api/mobile/weekend.json**', (route) => fulfillMobile(route, { json: { generatedAt: new Date().toISOString(), rivers: [{
        river: { ...fixture.result.river, difficulty: 'easy' },
        current: { score: 80, rating: 'Good', gaugeBandLabel: 'QA fixture' },
        weekend: { label: 'Weekend', score: 80, rating: 'Good', confidence: 'High', explanation: 'QA fixture.', summary: 'QA fixture.', signalLine: '' },
        liveData: { overall: 'stale', summary: 'Check current conditions.' },
        generatedAt: new Date().toISOString(),
      }] } }));
      const imagesRequested: string[] = [];
      await page.route('**/gallery/**', (route) => {
        imagesRequested.push(route.request().url());
        return scenicAvailable && route.request().url().includes('/fallbacks/')
          ? route.fulfill({ path: 'public/gallery/fallbacks/river-fallback-stream.jpg', contentType: 'image/jpeg' }) : route.abort();
      });
      await page.goto(path);
      if (path === '/saved') {
        const card = page.getByRole('button', { name: 'Open route: Rice Creek, Peltier Lake to Long Lake', exact: true });
        await expect(card).toBeVisible();
        await expect(card.locator('img')).toHaveCount(0);
        expect(imagesRequested).toHaveLength(0);
        return;
      }
      if (scenicAvailable && !path.startsWith('/river/')) {
        const label = page.getByText('Illustrative photo', { exact: true }).first();
        await expect(label).toBeVisible();
        await expect.poll(() => page.locator('img').evaluateAll(images => images.some(image => image.src.includes('/fallbacks/') && image.complete && image.naturalWidth > 0))).toBe(true);
        await expect(page.getByText('Photo unavailable', { exact: true })).toBeHidden();
        await label.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `tmp/scenic-fallback-${path.split('/')[1]}-${page.viewportSize()!.width}.png` });
        return;
      }
      await expect.poll(() => imagesRequested.length).toBeGreaterThan(0);
      await expect(page.getByText('Photo unavailable', { exact: true })).toHaveCount(0);
      await expect(page.getByText('No photo yet', { exact: true })).toBeHidden();
      if (path === '/weekend') {
        await page.getByRole('button', { name: /^Rice Creek,.*?, score 80$/ }).press('Enter');
        await expect(page).toHaveURL(/river\/rice-creek-peltier-to-long-lake/);
      } else {
        await expect(page.locator('img[src*="/gallery/"]')).toHaveCount(0);
        expect(imagesRequested.some(url => url.includes('/fallbacks/'))).toBe(false);
        await expect(page.getByText('Illustrative photo', { exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'More route actions' }).click();
        await expect(page.getByRole('button', { name: 'Share route' })).toBeVisible();
        await page.getByRole('button', { name: 'Close route actions' }).click();
        await page.getByRole('heading', { name: 'Community updates' }).scrollIntoViewIfNeeded();
        await page.getByRole('button', { name: 'Add photo', exact: true }).click();
        await expect(page).toHaveURL(/contribute-photo\/rice-creek-peltier-to-long-lake/);
      }
    });
  }
}
