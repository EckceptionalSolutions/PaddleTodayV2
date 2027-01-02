import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('Explore matches accents and repeated spaces without changing the typed query', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', (route) => fulfillMobile(route, { json: { rivers: ['Cañon Creek', 'Other Creek'].map((name, index) => ({
    ...fixture.result, score: 80, rating: 'Good',
    river: { ...fixture.result.river, name, slug: `search-${index}`, riverId: `search-${index}`, difficulty: 'easy' },
    summary: { gaugeNow: 'Check source', shortExplanation: 'QA fixture.' },
    liveData: { overall: 'stale', summary: 'Check current conditions.' },
  })) } }));
  await page.route('**/api/mobile/search-index.json', route => route.fulfill({ json: {
    catalogRevision: 'mobile-browser-fixture',
    entries: [{ slug: 'search-0', name: 'Cañon Creek', reach: 'Peltier Lake to Long Lake', state: 'Minnesota',
      region: 'Metro', group: 'search-0', access: 'Peltier Lake', terms: 'Old Mill Run', score: 80 }],
  } }));
  await page.goto('/explore?intent=best-nearby');
  const input = page.getByRole('textbox', { name: 'Search routes', exact: true });
  await expect(page.getByRole('button', { name: /^Cañon Creek,.*Call unavailable/ })).toBeVisible();
  await input.fill('  CANON   creek ');
  await expect(page.getByRole('button', { name: /^Cañon Creek,.*Call unavailable/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Other Creek,/ })).toHaveCount(0);
  await expect(input).toHaveValue('  CANON   creek ');
  await input.fill('Missing creek');
  await expect(page.getByText('No routes on this map')).toBeVisible();
  await expect(input).toBeFocused();
  await input.fill('Old Mill Run');
  await expect(page.getByText('1 route')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Cañon Creek,/ })).toBeVisible();
  await input.fill('Peltier Lake');
  await expect(page.getByText('2 routes')).toBeVisible();
  for (const text of ['FL', 'Florida']) {
    await input.fill(text);
    await expect(page.getByRole('button', { name: 'Browse Florida routes' })).toBeVisible();
    await expect(input).toBeFocused();
  }
  await input.fill('Cedar Rapids');
  await page.getByRole('button', { name: /Search around.*Cedar Rapids/ }).click();
  await expect(page.getByRole('textbox', { name: 'City, state, or ZIP code' })).toHaveValue('Cedar Rapids');
});

test('a named river search lists each matching section and opens the selected one', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  const board = { generatedAt: new Date().toISOString(), rivers: ['North landing', 'South landing'].map((reach, i) => ({
    ...fixture.result, river: { ...fixture.result.river, name: 'Rice Creek', riverId: 'rice', slug: 'rice-' + i, reach },
    summary: { gaugeNow: 'No reading', shortExplanation: 'Check source' },
    liveData: { overall: 'offline', summary: 'No reading' },
  })) };
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: board }));
  await page.goto('/explore?intent=all-routes');
  await page.getByRole('tab', { name: 'list view', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search routes' }).fill('Rice');
  await expect(page.getByRole('button', { name: /^Open route: Rice Creek,/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Open route: Rice Creek, South landing' }).click();
  await expect(page).toHaveURL(/\/river\/rice-1/);
});
