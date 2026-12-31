import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('state search explains no matches and cancel discards draft filters', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [{ ...fixture.result,
    river: { ...fixture.result.river, difficulty: 'easy', state: 'MN' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA fixture' }, liveData: { overall: 'stale', summary: 'QA' },
  }] } }));
  await page.goto('/explore?intent=no-call');
  await page.getByRole('button', { name: '1 active filter', exact: true }).click();
  await expect(page.getByRole('button', { name: 'No call', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Choose state' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Overnight', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  for (const label of ['Any call', 'Paddle', 'Watch closely', 'Skip']) {
    await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible();
  }
  for (const label of ['Quick float', 'Best nearby', 'Strong conditions', 'Good conditions']) {
    await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
  }
  const easy = page.getByRole('button', { name: 'Easy', exact: true });
  expect((await easy.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: 'Moderate', exact: true }).click();
  await expect(page.getByText('0 routes match these filters', { exact: true })).toBeVisible();
  await easy.click();
  await expect(page.getByText('1 route matches these filters', { exact: true })).toBeVisible();
  await expect(easy).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: `tmp/explore-filter-targets-${page.viewportSize()!.width}.png` });
  await page.getByRole('button', { name: 'Choose state', exact: true }).click();
  const search = page.getByRole('textbox', { name: 'Search states', exact: true });
  await search.fill('zzzz');
  await expect(page.getByText('No states match your search. Try another name or clear the search.', { exact: true })).toBeVisible();
  await search.fill('MN');
  await page.getByRole('button', { name: 'MN', exact: true }).click();
  await expect(search).toBeHidden();
  await expect(page.getByText('Apply filters to load routes in this area.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel filters', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Filters', exact: true })).toBeHidden();
  await page.getByRole('button', { name: '1 active filter', exact: true }).click();
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  await page.getByRole('button', { name: 'Choose state', exact: true }).click();
  await expect(page.getByRole('button', { name: 'All states', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const close = page.getByRole('button', { name: 'Close state picker', exact: true });
  const bounds = (await close.boundingBox())!;
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(bounds.width).toBeGreaterThanOrEqual(44);
  await close.press('Enter');
  await expect(search).toBeHidden();
  await expect(page.getByText('1 route matches these filters', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel filters', exact: true }).press('Enter');
  await expect(page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ })).toBeVisible();
  const routeSearch = page.getByRole('textbox', { name: 'Search routes', exact: true });
  await routeSearch.fill('Rice');
  const clear = page.getByRole('button', { name: 'Clear search', exact: true });
  const clearBounds = (await clear.boundingBox())!;
  expect(clearBounds.width).toBeGreaterThanOrEqual(44);
  expect(clearBounds.height).toBeGreaterThanOrEqual(44);
  await clear.press('Enter');
  await expect(routeSearch).not.toBeFocused();
  await expect(routeSearch).toHaveValue('');
  await page.screenshot({ path: `tmp/explore-controls-${page.viewportSize()!.width}.png` });
});
