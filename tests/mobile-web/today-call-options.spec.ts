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

test('Today distinguishes unavailable calls from zero counts and keeps the review link', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [{
    ...fixture.result, summary: { gaugeNow: 'Unavailable', shortExplanation: 'Fixture' },
    liveData: { overall: 'offline', summary: 'Unavailable' },
  }] } }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: '1 without a current assessment' })).toBeVisible();
  for (const label of ['Recommended', 'Watch', 'Skip']) {
    await expect(page.getByLabel(label + ' count unavailable', { exact: true })).toContainText('—');
  }
  await expect(page.getByRole('button', { name: /^0 (Recommended|Watch|Skip|No call) routes$/ })).toHaveCount(0);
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

for (const [scenario, active, intent] of [
  ['fresh', 'Recommended', 'clean-now'], ['cautious', 'Watch', 'watch'], ['skip', 'Skip', 'skip'],
] as const) {
  test(`Today keeps Recommended, Watch and Skip in order with only ${active} available`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 568 });
    const board = desktopBoardFixture(scenario === 'skip' ? 'cautious' : scenario, new Date());
    if (scenario === 'skip') {
      board.rivers[0].rating = 'No-go';
      board.rivers[0].readiness = { status: 'skip', label: 'Skip', reason: 'River levels are too high.' };
    }
    const fulfill = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: board }));
    await page.goto('/');
    const link = page.getByRole('button', { name: '1 ' + active + ' route', exact: true });
    if (scenario === 'cautious') {
      await expect(page.getByRole('heading', { name: 'No recommended trips nearby today' })).toBeInViewport();
      await expect(page.getByText('Rivers to watch')).toBeInViewport();
      await expect(page.getByText(/Possible ice|Cold water is a concern/)).toHaveCount(0);
    }
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport({ ratio: 1 });

    for (const label of ['Recommended', 'Watch', 'Skip']) {
      const cell = label === active ? link : page.getByLabel('0 ' + label + ' routes', { exact: true });
      await expect(cell).toBeInViewport({ ratio: 1 });
      if (label !== active) {
        await expect(cell).toContainText('0');
        await expect(cell).not.toHaveRole('button');
      }
    }
    // Sample the whole row in the same frame, even during the Today entrance animation.
    const boxes = await page.getByLabel(/^[01] (Recommended|Watch|Skip) routes?$/).evaluateAll(nodes =>
      nodes.map(node => {
        const { x, y } = node.getBoundingClientRect();
        return { x, y, label: node.getAttribute('aria-label')!.split(' ')[1] };
      }).sort((a, b) => a.x - b.x));
    expect(boxes.map(box => box.label)).toEqual(['Recommended', 'Watch', 'Skip']);
    expect(new Set(boxes.map(box => box.y)).size).toBe(1);
    await link.press('Enter');
    await expect(page).toHaveURL(new RegExp('/explore.*intent=' + intent));
  });
}

test('mixed nearby totals retain withheld routes and open only those matches', async ({ page }) => {
  const board = desktopBoardFixture('fresh', new Date());
  const first = board.rivers[0];
  const second = { ...first, river: { ...first.river, name: 'Missing reading', slug: 'missing-reading', riverId: 'missing-reading' },
    readiness: { status: 'withheld', label: 'Unavailable', reason: 'No current reading.' } };
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route =>
    fulfill(route, { json: { ...board, rivers: [first, second] } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'All nearby routes · 2' })).toBeVisible();
  await expect(page.getByRole('button', { name: '1 Recommended route' })).toBeVisible();
  await page.getByRole('button', { name: /1 without a current assessment/ }).click();
  await expect(page).toHaveURL(/intent=no-call/);
  await expect(page.getByText('1 route', { exact: true })).toBeVisible();
});
