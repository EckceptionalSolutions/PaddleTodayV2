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

test('a navigation-only turnaround remains visible without creating a shorter trip', async ({ page }) => {
  const slug = 'east-canada-creek-powley-place-out-and-back';
  await page.goto(`/rivers/${slug}/?putin=${slug}-powley&takeout=${slug}-turnaround#access-plan`);
  await expect(page.locator('[data-invalid-landing]')).toBeVisible();
  await expect(page.getByLabel('Navigation landmarks')).toContainText('Navigation only');
  await expect(page.locator('[data-access-takeout]')).toHaveCount(0);
  await expect(page.locator('[data-overview-time]')).toContainText('return conditions');
});

test('a landmark link warns and keeps valid landings selectable on either side', async ({ page }) => {
  const slug = 'champlain-canal-moreau-lock-c5';
  await page.goto(`/rivers/${slug}/?putin=${slug}-put-in&takeout=${slug}-lock-c6#access-plan`);
  await expect(page.locator('[data-invalid-landing]')).toBeVisible();
  await expect(page.locator('select option[value$="-lock-c6"]')).toHaveCount(0);
  await page.locator('.river-access-planner-disclosure > summary').click();
  await page.locator('[data-access-takeout]').selectOption(slug + '-route-4');
  await expect(page.locator('[data-invalid-landing]')).toBeHidden();
  await expect(page.locator('[data-access-distance]')).toHaveText('6.3 mi');
  await expect(page.locator('[data-access-time]')).toContainText('144–216 min');
  await expect(page.locator('[data-overview-time]')).toHaveText((await page.locator('[data-access-time]').innerText()).trim());
});

test('an unknown section keeps the qualified full-route time separate', async ({ page }) => {
  const slug = 'saluda-river-saluda-shoals-gardendale';
  await page.goto(`/rivers/${slug}/?putin=${slug}-put-in&takeout=${slug}-alternate-put-in#access-plan`);
  await expect(page.locator('[data-access-distance]')).toHaveText('Distance unknown');
  for (const field of ['access-time', 'overview-time']) {
    await expect(page.locator('[data-' + field + ']')).toHaveText(/Section time unknown.*Full route:.*longer for scouting and release changes/);
  }
});
