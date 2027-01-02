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

test('a phone visitor can save the displayed reach beside its name and reopen it after resizing', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const slug = 'rice-creek-peltier-to-long-lake';
  const href = '/rivers/' + slug + '/?putin=baldwin-lake&takeout=lexington-avenue';
  await page.goto(href);
  const save = page.locator('[data-favorite-button]');
  await expect(save).toHaveCount(1);
  await expect(save).toBeInViewport({ ratio: 1 });
  await expect(save.locator('[data-favorite-label]')).toBeVisible();
  expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await expect(save.locator('[data-favorite-label]')).toHaveText('Saved');
  await page.setViewportSize({ width: 1180, height: 800 });
  await expect(page.locator('.river-detail__hero-title-block [data-favorite-button]')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1181, height: 800 });
  await expect(page.locator('.route-action-bar [data-favorite-button]')).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(save).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto('/favorites/');
  await page.reload();
  const open = page.locator('[data-field="favorite-link"]');
  await expect(open).toHaveAttribute('href', href);
  await open.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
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
  await expect(page.locator('[data-access-directions-google]')).toBeHidden();
  await page.locator('[data-invalid-landing] a').click();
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

const rice = 'rice-creek-peltier-to-long-lake';
const saco = 'saco-river-fryeburg-brownfield';
for (const [slug, query] of [
  [rice, 'putin=retired&takeout=baldwin-lake'],
  [rice, 'putin=baldwin-lake&takeout=aqua-lane'],
  [rice, 'putin=aqua-lane&putin=retired&takeout=baldwin-lake'],
  [saco, 'putin=&takeout='],
  [saco, 'takeout=' + saco + '-take-out'],
]) test('unmatched access never substitutes the default shuttle or trip plan for ' + query, async ({ page }) => {
  const requested = '/rivers/' + slug + '/?' + query + '&start=2030-06-14T10:00&end=2030-06-14T12:00#trip-plan';
  await page.goto(requested);
  const notice = page.locator('[data-invalid-landing]');
  await expect(notice).toBeVisible();
  await expect(page.locator('[data-access-directions-google]')).toBeHidden();
  await expect(page.locator('[data-access-putin-link]')).toBeHidden();
  await expect(page.locator('[data-detail-hero-map-shell]')).toBeHidden();
  await expect(page.locator('[data-trip-pack]')).toBeHidden();
  await expect(page.locator('[data-trip-gpx]')).not.toHaveAttribute('href', /./);
  await expect(page.locator('[data-favorite-button]')).toBeHidden();
  await expect(page.locator('.route-action-menu--share')).toBeHidden();
  expect(page.url()).toContain(requested);
  await page.reload();
  await expect(notice).toBeVisible();
  await notice.getByRole('link', { name: 'Review published access' }).click();
  await expect(page.locator('[data-access-directions-google]')).toBeVisible();
  await expect(notice).toBeHidden();
  await expect(page.locator('[data-trip-launch]')).toHaveValue('');
  await page.goBack();
  await expect(notice).toBeVisible();
  expect(page.url()).toContain(requested);
});

test('a matching two-landing link keeps its schedule and GPX available', async ({ page }) => {
  await page.goto('/rivers/' + saco + '/?putin=' + saco + '-put-in&takeout=' + saco + '-take-out&start=2030-06-14T10:00#trip-plan');
  await expect(page.locator('[data-trip-launch]')).toHaveValue('2030-06-14T10:00');
  await expect(page.locator('[data-invalid-landing]')).toBeHidden();
  await expect(page.locator('[data-trip-gpx]')).toBeVisible();
});

test('a guest trip redirect cannot turn conflicting landing IDs into a valid schedule', async ({ page }) => {
  await page.goto('/trips/browser/?route=' + rice + '&putin=aqua-lane&putin=retired&takeout=baldwin-lake&date=2030-06-14');
  await expect(page).toHaveURL(/rice-creek-peltier-to-long-lake.*#trip-plan$/);
  await expect(page.locator('[data-invalid-landing]')).toBeVisible();
  await expect(page.locator('[data-trip-pack]')).toBeHidden();
});

test('the trips page asks for review in both account and browser-only builds', async ({ page }) => {
  await page.goto('/trips/?route=' + rice + '&putin=aqua-lane&putin=retired&takeout=baldwin-lake');
  await expect(page.getByText('This link has invalid access points.', { exact: false })
    .or(page.locator('[data-invalid-landing]'))).toBeVisible();
  await expect(page.getByRole('link', { name: 'View route', exact: true })).toHaveCount(0);
});
