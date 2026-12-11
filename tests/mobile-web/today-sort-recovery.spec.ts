import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { desktopBoardFixture } from '../visual/desktop-board-fixtures';
import { test, expect } from '@playwright/test';

test('Today can sort routes from a chosen city after GPS is denied', async ({ page }) => {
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
  const board = desktopBoardFixture('fresh', new Date());
  const second = structuredClone(board.rivers[0]);
  second.river = { ...second.river, name: 'Second river', slug: 'second-river', riverId: 'second-river' };
  board.rivers.push(second);
  board.riverCount = board.rivers.length;
  await page.route('**/api/mobile/summary.json**', route => fulfillMobile(route, { json: board }));
  await page.route('https://geocoding-api.open-meteo.com/**', route => route.fulfill({ json: { results: [
    { latitude: 45.1, longitude: -93.2, name: 'Circle Pines', admin1: 'Minnesota' },
  ] } }));
  await page.goto('/');
  const gps = page.getByRole('button', { name: 'Use my location', exact: true });
  await gps.press('Enter');
  await expect(gps).toHaveAttribute('aria-busy', 'true');
  await gps.dispatchEvent('click');
  expect(await page.evaluate(() => (window as any).__locationPermissionCalls)).toBe(1);
  await page.evaluate(() => (window as any).__denyLocation());
  await expect(page.getByText(/Location access is off/)).toBeVisible();
  expect(discoveryRequests).toHaveLength(0);
  await page.getByRole('button', { name: 'Choose a city or ZIP', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'City, state, or ZIP code', exact: true }).fill('Circle Pines');
  await dialog.getByRole('button', { name: 'Use this location', exact: true }).click();
  const recommended = page.getByRole('button', { name: 'Recommended', exact: true });
  await recommended.click();
  await expect(recommended).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Evidence first', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Evidence first', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: `tmp/today-sort-recovery-${page.viewportSize()!.width}.png` });
});

test('Today features a winter Watch before opt-in and keeps its warning after opt-in', async ({ page }) => {
  const board = desktopBoardFixture('cautious', new Date());
  const row = board.rivers[0];
  row.winter = { code: 'water', reason: 'Cold-water exposure at 54Â°F. A capsize can cause cold shock.',
    cap: 74, exclude: true, allowColdWaterTrip: true };
  const secondRiver = structuredClone(row);
  secondRiver.river = { ...row.river, name: 'Second river', riverId: 'second-river', slug: 'second-river' };
  secondRiver.score--;
  board.rivers.push(secondRiver);
  board.riverCount = 2;
  await page.addInitScript(({ latitude, longitude }) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Minneapolis, MN', source: 'search' }));
  }, row.river);
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfillMobile(route, { json: board }));
  await page.goto('/');
  const option = page.getByRole('checkbox', { name: 'Include cold-water trips' });
  const hero = page.getByRole('button', { name: /^View conditions for Rice Creek/ });
  await expect(option).not.toBeChecked();
  await expect(hero.getByText('River to watch')).toBeVisible();
  await expect(hero.getByText(row.winter.reason)).toBeVisible();
  await expect(page.getByRole('button', { name: 'See all 2 Watch routes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check Weekend', exact: true })).toBeVisible();
  await expect(page.getByText('Sort todayâ€™s routes')).toHaveCount(0);
  await expect(page.getByText('Nothing here yet')).toHaveCount(0);
  await option.click();
  await expect(option).toBeChecked();
  await expect(hero.getByText(row.winter.reason)).toBeVisible();
  await expect(page.getByRole('button', { name: /^View Second river:/ })).toBeVisible();
  await option.click();
  await expect(page.getByRole('button', { name: /^View Second river:/ })).toHaveCount(0);
  await hero.click();
  await expect(page).toHaveURL(new RegExp('/river/' + row.river.slug));
});
