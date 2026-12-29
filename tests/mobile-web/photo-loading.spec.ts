import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

for (const missing of [false, true]) {
  test('route photo loads the static size before the original, variant missing=' + missing, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', route => route.fulfill({ json: fixture }));
    await page.setViewportSize(missing ? { width: 320, height: 640 } : { width: 390, height: 844 });
    const paths: string[] = [];
    await page.route('**/gallery/**', route => {
      const path = new URL(route.request().url()).pathname;
      paths.push(path);
      if (missing && path.includes('/variants/')) return route.fulfill({ status: 404 });
      return route.fulfill({ path: 'public/gallery/rice-creek-peltier-to-long-lake/rice-creek-1.jpg', contentType: 'image/jpeg' });
    });
    await page.goto('/river/rice-creek-peltier-to-long-lake');
    await expect.poll(() => page.locator('img').evaluateAll(images => images.some(image =>
      image.src.includes('/gallery/rice-creek-') || image.src.includes('/gallery/variants/hero/rice-creek-')
        ? image.complete && image.naturalWidth > 0 : false))).toBe(true);
    const about = page.getByRole('heading', { name: 'About this route' });
    const photo = page.locator('img[src*="/gallery/"]').first();
    const frame = (await photo.boundingBox())!;
    const card = await about.evaluate(heading => {
      let container = heading.parentElement!;
      while (!container.querySelector('img[src*="/gallery/"]')) container = container.parentElement!;
      const { top, left, width } = container.getBoundingClientRect();
      return { top, left, width };
    });
    expect(frame.width / frame.height).toBeCloseTo(16 / 9, 1);
    expect(frame.y - card.top).toBeCloseTo(1, 0);
    expect(frame.x - card.left).toBeCloseTo(1, 0);
    expect(card.width - frame.width).toBeCloseTo(2, 0);
    expect((await about.boundingBox())!.y - frame.y - frame.height).toBeCloseTo(16, 0);
    expect(paths[0]).toMatch(/^\/gallery\/variants\/hero\/rice-creek-.+\.jpg\.webp$/);
    const original = paths[0].replace('/variants/hero', '').slice(0, -5);
    expect([...new Set(paths)]).toEqual(missing ? [paths[0], original] : [paths[0]]);
    await expect(page.getByText('Illustrative photo', { exact: true })).toHaveCount(0);
  });
}

for (const path of ['/river/rice-creek-peltier-to-long-lake', '/saved', '/weekend']) {
  for (const scenicAvailable of [false, true]) {
  test(`failed route photos have a ${scenicAvailable ? 'scenic' : 'clear offline'} fallback on ${path}`, async ({ page }) => {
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
    await page.route('**/api/mobile/weekend.json**', (route) => fulfillMobile(route, { json: { rivers: [{
      river: { ...fixture.result.river, difficulty: 'easy' },
      current: { score: 80, rating: 'Good', gaugeBandLabel: 'QA fixture' },
      weekend: { label: 'Weekend', score: 80, rating: 'Good', confidence: 'High', explanation: 'QA fixture.', summary: 'QA fixture.', signalLine: '' },
      liveData: { overall: 'stale', summary: 'Check current conditions.' },
      generatedAt: new Date().toISOString(),
    }] } }));
    let imagesRequested = 0;
    await page.route('**/gallery/**', (route) => {
      imagesRequested += 1;
      return scenicAvailable && route.request().url().includes('/fallbacks/')
        ? route.fulfill({ path: 'public/gallery/fallbacks/river-fallback-stream.jpg', contentType: 'image/jpeg' }) : route.abort();
    });
    await page.goto(path);
    if (scenicAvailable) {
      const label = page.getByText('Illustrative photo', { exact: true }).first();
      await expect(label).toBeVisible();
      await expect.poll(() => page.locator('img').evaluateAll(images => images.some(image => image.src.includes('/fallbacks/') && image.complete && image.naturalWidth > 0))).toBe(true);
      await expect(page.getByText('Photo unavailable', { exact: true })).toBeHidden();
      await label.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `tmp/scenic-fallback-${path.split('/')[1]}-${page.viewportSize()!.width}.png` });
      if (path.startsWith('/river/')) {
        await expect(page.getByRole('button', { name: /^Add a photo of/ })).toHaveCount(0);
        expect((await label.boundingBox())!.y).toBeGreaterThan((await page.getByTestId('route-detail-title').boundingBox())!.y);
      }
      return;
    }
    await expect.poll(() => imagesRequested).toBeGreaterThan(0);
    await expect(page.getByText('Photo unavailable', { exact: true })).toHaveCount(0);
    await expect(page.getByText('No photo yet', { exact: true })).toBeHidden();
    if (path === '/saved') {
      await expect(page.getByRole('button', { name: 'Open route: Rice Creek, Peltier Lake to Long Lake', exact: true })).toBeVisible();
    } else if (path === '/weekend') {
      await page.getByRole('button', { name: /^Rice Creek,.*?, score 80$/ }).press('Enter');
      await expect(page).toHaveURL(/river\/rice-creek-peltier-to-long-lake/);
    } else {
      await expect(page.locator('img[src*="/gallery/"]')).toHaveCount(0);
      const about = page.getByRole('heading', { name: 'About this route' });
      await expect(about).toBeVisible();
      // A failed cover leaves only the normal top inset and border.
      await expect.poll(() => about.evaluate(heading => {
        let card = heading.parentElement!;
        while (getComputedStyle(card).borderTopWidth === '0px') card = card.parentElement!;
        return heading.getBoundingClientRect().top - card.getBoundingClientRect().top;
      })).toBeCloseTo(17, 0);
      await page.getByRole('button', { name: 'Show Reports section' }).click();
      await page.getByRole('button', { name: 'Add photo', exact: true }).click();
      await expect(page).toHaveURL(/contribute-photo\/rice-creek-peltier-to-long-lake/);
    }
  });
  }
}
