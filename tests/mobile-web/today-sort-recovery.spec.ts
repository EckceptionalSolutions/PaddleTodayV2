import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { desktopBoardFixture } from '../visual/desktop-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('Today retains sorting after Nearest is denied GPS', async ({ page }) => {
  const discoveryRequests: URL[] = [];
  page.on('request', req => {
    const url = new URL(req.url());
    if (/\/api\/mobile\/(summary|catalog)\.json$/.test(url.pathname)) discoveryRequests.push(url);
  });
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    (window as any).__locationPermissionCalls = 0;
    Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: () => {
      (window as any).__locationPermissionCalls++;
      return new Promise(resolve => { (window as any).__denyLocation = () => resolve({ state: 'denied' }); });
    } });
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [{
    ...fixture.result, river: { ...fixture.result.river, difficulty: 'easy' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA fixture' }, liveData: { overall: 'stale', summary: 'QA' },
  }] } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Nearest', exact: true }).press('Enter');
  await expect(page.getByRole('button', { name: 'Nearest', exact: true })).toHaveAttribute('aria-busy', 'true');
  await page.getByRole('button', { name: 'Nearest', exact: true }).dispatchEvent('click');
  expect(await page.evaluate(() => (window as any).__locationPermissionCalls)).toBe(1);
  await page.evaluate(() => (window as any).__denyLocation());
  expect(discoveryRequests).toHaveLength(0);
  const recommended = page.getByRole('button', { name: 'Recommended', exact: true });
  await expect(recommended).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nearest', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Nearest', exact: true })).toBeFocused();
  await recommended.click();
  await expect(recommended).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Evidence first', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Evidence first', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: `tmp/today-sort-recovery-${page.viewportSize()!.width}.png` });
});

test('Today keeps the cold-water warning when the outing opts in', async ({ page }) => {
  const board = desktopBoardFixture('cautious', new Date());
  const row = board.rivers[0];
  row.winter = { code: 'water', reason: 'Cold-water exposure · 54°F. A capsize can cause cold shock.',
    cap: 74, exclude: true, allowColdWaterTrip: true };
  row.summary.shortExplanation = row.winter.reason;
  await page.addInitScript(({ latitude, longitude }) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Test city', source: 'search' }));
  }, { latitude: row.river.latitude, longitude: row.river.longitude });
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfillMobile(route, { json: board }));
  await page.goto('/');
  const option = page.getByRole('checkbox', { name: 'Include cold-water trips' });
  await expect(option).not.toBeChecked();
  await expect(page.getByText(/54°F.*capsize can cause cold shock/).first()).toHaveCount(0);
  await option.click();
  await expect(option).toBeChecked();
  await expect(page.getByText(/54°F.*capsize can cause cold shock/).first()).toBeVisible();
  await option.click();
  await expect(page.getByText(/54°F.*capsize can cause cold shock/).first()).toHaveCount(0);
});
