import { expect, test } from '@playwright/test';
import { getRiverGroupById } from '../../src/lib/rivers';
import { serializeRiverGroupResult } from '../../src/lib/api-contract';
import { installMapLibreHarness } from './maplibre-harness';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
});

for (const section of ['woonasquatucket-access-zones', 'choose-your-reach']) {
  test(`section ${section} survives hydration until an explicit trip choice`, async ({ page }) => {
    const riverId = 'woonasquatucket-river-rhode-island';
    const group = getRiverGroupById(riverId)!;
    await installMapLibreHarness(page);
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    await page.route(`**/api/river-groups/${riverId}.json*`, route => route.fulfill({
      json: { generatedAt: new Date().toISOString(), result: serializeRiverGroupResult({ riverId, routes: [], planningRoutes: group.routes }) },
    }));
    await page.goto(`/rivers/by-river/${riverId}/#${section}`);
    await expect(page.locator('[data-river-group-page]')).toHaveAttribute('data-group-loaded', 'true');
    await expect(page).toHaveURL(new RegExp(`#${section}$`));
    const slug = 'woonasquatucket-river-georgiaville-esmond';
    await page.locator(`[data-group-route-card][data-route-slug="${slug}"] [data-group-route-select]`).click();
    await expect(page).toHaveURL(new RegExp(`#trip-${slug}$`));
    await expect(page.locator(`[data-group-route-card][data-route-slug="${slug}"] [data-group-route-select]`)).toHaveAttribute('aria-pressed', 'true');
  });
}

const riverId = 'penobscot-river';
const hub = '/rivers/by-river/' + riverId + '/';
const withdrawn = 'penobscot-river-medway-lincoln';
const surviving = 'penobscot-river-lincoln-howland';

for (const link of ['#trip-' + withdrawn, '?route=' + withdrawn, '?details=' + withdrawn + '&putin=old&takeout=old']) {
  test('withdrawn trip waits for a new selection on ' + link, async ({ page }) => {
    await installMapLibreHarness(page);
    const live = getRiverGroupById(riverId)!.routes.find(route => route.slug === surviving)!;
    // An older API may still offer the withdrawn trip during deployment.
    const result = serializeRiverGroupResult({ riverId, routes: [], planningRoutes: [
      { ...live, slug: withdrawn, reach: 'Obsolete itinerary' }, live,
    ] });
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/river-groups/penobscot-river.json*', route => route.fulfill({
      json: { generatedAt: new Date().toISOString(), result },
    }));
    await page.goto(hub + link);
    await expect(page.locator('[data-river-group-page]')).toHaveAttribute('data-group-loaded', 'true');
    const notice = page.locator('[data-group-withdrawal]');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Mattaseunk Dam');
    expect(page.url().endsWith(hub + link)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await expect(page.locator('[data-group-route-card]')).toHaveCount(1);
    await expect(page.locator('[data-group-route-select][aria-pressed=true]')).toHaveCount(0);
    const endpoints = page.locator('.river-route-endpoint');
    await expect(endpoints).toHaveCount(0);
    const summary = page.locator('[data-group-selected-summary]');
    await expect(summary.locator('a,button')).toHaveCount(0);
    const select = page.locator('[data-route-slug="' + surviving + '"] [data-group-route-select]');
    await select.click();
    await expect(notice).toBeHidden();
    await expect(select).toHaveAttribute('aria-pressed', 'true');
    await expect(endpoints).toHaveCount(2);
    await expect(summary.locator('[data-trip-page-link]')).toHaveAttribute('href', '/rivers/' + surviving + '/');
    expect(new URL(page.url()).hash).toBe('#trip-' + surviving);
    for (const key of ['route', 'details', 'putin', 'takeout']) expect(new URL(page.url()).searchParams.has(key)).toBe(false);

    // Following a fragment on an open hub does not reload the document.
    await page.evaluate(slug => { location.hash = 'trip-' + slug; }, withdrawn);
    await expect(notice).toBeVisible();
    await expect(summary.locator('a,button')).toHaveCount(0);
    await expect(select).toHaveAttribute('aria-pressed', 'false');
    await expect(endpoints).toHaveCount(0);
    await page.goBack();
    await expect(notice).toBeHidden();
    await expect(select).toHaveAttribute('aria-pressed', 'true');
  });
}

test('a failed refresh never presents the static first trip in place of a withdrawn one', async ({ page }) => {
  await installMapLibreHarness(page);
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.goto(hub + '#trip-' + withdrawn);
  await expect(page.locator('[data-river-group-page]')).toHaveAttribute('data-initial-unavailable', 'true');
  await expect(page.locator('[data-group-withdrawal]')).toBeVisible();
  await expect(page.locator('[data-group-route-select][aria-pressed=true]')).toHaveCount(0);
  await expect(page.locator('[data-group-selected-summary] a, [data-group-selected-summary] button')).toHaveCount(0);
});
