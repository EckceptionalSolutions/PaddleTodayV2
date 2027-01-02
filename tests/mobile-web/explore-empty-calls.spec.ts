import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

for (const viewMode of ['map', 'list']) {
  test(`${viewMode} broadens an empty call filter while retaining the search and state`, async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
    await page.addInitScript(viewMode => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      if (localStorage.getItem('qa:explore-seeded')) return;
      localStorage.setItem('qa:explore-seeded', '1');
      localStorage.setItem('paddletoday:explore-preferences:v4', JSON.stringify({ viewMode, filters: {
        sort: 'best', query: 'Rice', state: 'Minnesota', difficulty: 'any', routeType: 'all', status: 'clean',
        rating: 'any', distance: 'any', paddleTime: 'any', paddleLength: 'any', camping: 'any',
      } }));
    }, viewMode);
    const generatedAt = '2020-01-01T00:00:00Z';
    const rivers = ['Minnesota', 'Wisconsin'].map(state => ({ ...fixture.result, generatedAt,
      river: { ...fixture.result.river, slug: `rice-${state}`, riverId: `rice-${state}`, name: `Rice ${state}`, state },
      summary: { shortExplanation: 'Old QA fixture', gaugeNow: 'Old QA reading' },
      liveData: { overall: 'live', summary: 'QA fixture', gaugeState: 'live', weatherState: 'live' },
    }));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    const fulfillMobile = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { generatedAt, rivers } }));
    await page.goto('/explore');
    await expect(page.getByRole('heading', { name: '1 route matches “Rice”', exact: true })).toBeVisible();
    await expect(page.getByText('Hidden by the Paddle filter. Show all statuses to review conditions.', { exact: true })).toBeVisible();
    await expect(page.getByText('0 routes', { exact: true })).toHaveCount(0);
    const broaden = page.getByRole('button', { name: 'Show 1 route', exact: true });
    await broaden.scrollIntoViewIfNeeded();
    await expect(broaden).toBeInViewport({ ratio: 1 });
    if (viewMode === 'map') {
      await expect(page.getByRole('button', { name: 'Show all rivers', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: '2 active filters', exact: true })).toBeVisible();
    }
    await expect(page.getByText('Minnesota', { exact: true })).toBeVisible();
    await expect(broaden).toBeVisible();
    await broaden.click({ trial: true });
    await page.screenshot({ path: `tmp/explore-call-recovery-${viewMode}-${page.viewportSize()!.width}.png` });
    await broaden.press('Enter');
    await expect(page.getByText('1 route', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '1 active filter', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Search routes', exact: true })).toHaveValue('Rice');
    await expect(page.getByRole('heading', { name: '1 route matches “Rice”', exact: true })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:explore-preferences:v4')!).filters.status)).toBe('any');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:explore-preferences:v4')!).filters.state)).toBe('Minnesota');
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Search routes', exact: true })).toHaveValue('Rice');
    await expect(page.getByRole('button', { name: 'Show 1 route', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '1 active filter' }).click();
    await page.getByRole('button', { name: 'More filters' }).click();
    await page.getByRole('button', { name: 'Choose state' }).click();
    await page.getByRole('button', { name: 'All states' }).click();
    await page.getByRole('button', { name: 'Show 2 routes' }).click();
    await expect(page.getByText('2 routes', { exact: true })).toBeVisible();
    await page.getByRole('textbox', { name: 'Search routes', exact: true }).fill('Unmatched route name');
    await expect(page.getByRole('button', { name: 'Clear route search', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show 1 route', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear route search', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Search routes', exact: true })).toHaveValue('');
  });
}

test('three hidden routes retain the same call and count across both views and a detail round trip', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const generatedAt = new Date().toISOString();
  const rivers = ['Rice Creek', 'Second river', 'Third river'].map((name, index) => ({
    ...fixture.result, generatedAt, score: 54, rating: 'Fair',
    river: { ...fixture.result.river, slug: 'river-' + index, riverId: 'river-' + index, name },
    summary: { shortExplanation: 'Recheck the gauge.', gaugeNow: 'QA' },
    readiness: { status: 'verify', reason: 'Recheck the gauge.' },
    liveData: { overall: 'live', summary: 'QA', gaugeState: 'live', weatherState: 'live' },
  }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/explore.json**', route => fulfill(route, { json: { generatedAt, rivers } }));
  await page.route('**/api/rivers/river-0.json**', route => route.fulfill({ json: fixture }));
  await page.goto('/explore');
  const hidden = page.getByText('0 routes', { exact: true });
  await expect(hidden).toBeVisible();
  await page.screenshot({ path: 'tmp/explore-three.png' });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole('button', { name: 'Show all 3 routes' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'tmp/explore-three-320.png' });
  await page.getByRole('tab', { name: 'list view' }).click();
  await expect(hidden).toBeVisible();
  await page.getByRole('button', { name: 'Show all 3 routes' }).click();
  const total = page.getByText('3 routes', { exact: true });
  await expect(total).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Open route: Rice Creek/ }).click();
  await expect(page.getByTestId('route-detail-title')).toBeVisible();
  await page.goBack();
  await expect(total).toBeVisible();
  await page.getByRole('tab', { name: 'map view' }).click();
  await expect(total).toBeVisible();
});
