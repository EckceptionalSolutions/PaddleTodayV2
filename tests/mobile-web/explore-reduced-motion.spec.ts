import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('Explore preview stays stable through reduced motion changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [{
    ...fixture.result,
    river: { ...fixture.result.river, difficulty: 'easy' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA fixture' },
    liveData: { overall: 'stale', summary: 'Check current conditions.' },
  }] } }));
  await page.goto('/explore?intent=no-call');
  await page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ }).press('Enter');
  const open = page.getByRole('button', { name: /^Open route: Rice Creek/ });
  await expect(open).toBeInViewport({ ratio: 1 });
  const frame = await open.boundingBox();
  for (const reducedMotion of ['reduce', 'no-preference'] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await open.boundingBox()).toEqual(frame);
    await expect(page.getByRole('button', { name: 'Expand route drawer' })).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Close route preview' }).press('Enter');
  await expect(open).toBeHidden();
});
