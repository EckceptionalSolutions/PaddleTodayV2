import { test, expect } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('a guest without a location can browse and open a route with no current call', async ({ page }) => {
  const river = {
    ...fixture.result,
    summary: { gaugeNow: 'Unavailable', shortExplanation: 'Gauge reading unavailable.' },
    readiness: { status: 'withheld', label: 'Withheld', reason: 'Gauge reading unavailable.' },
    liveData: { overall: 'stale', summary: 'Gauge reading unavailable.' },
  };
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [river] } }));
  await page.route(`**/api/rivers/${river.river.slug}.json*`, route => route.fulfill({ json: { ...fixture, result: river } }));
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Explore PaddleToday', exact: true }).click();
  await page.getByRole('button', { name: 'Browse all routes without setting a location' }).click();
  await page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ }).press('Enter');
  await page.getByRole('button', { name: /^Open route: Rice Creek/ }).click();
  await expect(page).toHaveURL(new RegExp(`/river/${river.river.slug}(?:\\?|$)`));
});

for (const mode of ['analytics', 'progress']) {
  test(`welcome recovers from ${mode} storage failure`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript((mode) => {
      localStorage.setItem('qa:fail-storage', '1');
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        const target = mode === 'analytics' ? 'first-route-open-pending' : 'welcome-completed';
        if (localStorage.getItem('qa:fail-storage') === '1' && key.includes(target)) {
          throw new Error('QA storage unavailable');
        }
        return original.call(this, key, value);
      };
    }, mode);
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline', message: 'Offline test' } }));
    await page.goto('/welcome');
    const proceed = page.getByRole('button', { name: 'Explore PaddleToday', exact: true });
    await proceed.click();
    if (mode === 'progress') {
      await expect(page.getByText("Couldn't save your choice. Please try again.")).toBeVisible();
      await expect(proceed).toBeEnabled();
      await page.evaluate(() => localStorage.removeItem('qa:fail-storage'));
      await proceed.click();
    }
    await expect(page).toHaveURL('/');
    expect(errors).toEqual([]);
  });
}
