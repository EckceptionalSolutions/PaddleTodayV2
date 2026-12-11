import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { desktopBoardFixture } from '../visual/desktop-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(({ latitude, longitude }) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Minneapolis, MN', source: 'search' }));
  }, fixture.result.river);
});

test('Today omits the no-call tile while keeping the other call shortcuts', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [{
    ...fixture.result, summary: { gaugeNow: 'Unavailable', shortExplanation: 'Fixture' },
    liveData: { overall: 'offline', summary: 'Unavailable' },
  }] } }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^0 Paddle routes$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^0 Watch routes$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^0 Skip routes$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /[0-9]+ No call routes?$/ })).toHaveCount(0);
});

for (const scenario of ['skip', 'unavailable'] as const) {
  test(`Today explains a nearby ${scenario} board and opens Weekend`, async ({ page }) => {
    const board = desktopBoardFixture(scenario === 'skip' ? 'cautious' : 'stale', new Date());
    if (scenario === 'skip') {
      board.rivers[0].rating = 'No-go';
      board.rivers[0].readiness = { status: 'skip', label: 'Skip', reason: 'River levels are too high.' };
    }
    const fulfill = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/summary.json**', route => fulfill(route, { json: board }));
    await page.goto('/');
    const headline = scenario === 'skip' ? 'Skip paddling nearby today' : 'Current conditions need a recheck';
    await expect(page.getByRole('heading', { name: headline })).toBeVisible();
    if (scenario === 'skip') await expect(page.getByText('Rice Creek: River levels are too high.')).toBeVisible();
    await expect(page.getByText('Sort today’s routes')).toHaveCount(0);
    await page.getByRole('button', { name: 'Check Weekend', exact: true }).click();
    await expect(page).toHaveURL(/\/weekend/);
  });
}
