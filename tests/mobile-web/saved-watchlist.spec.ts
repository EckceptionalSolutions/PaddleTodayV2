import { expect, test } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('changed routes appear once, with compact deltas, and filtering stays local', async ({ page }) => {
  const generatedAt = new Date().toISOString();
  const rivers = ['Rice Creek', 'Rum River', 'Cannon River', 'Crow River'].map((name, i) => ({
    ...fixture.result, generatedAt, rating: i < 2 ? 'Good' : 'Fair', score: i < 2 ? 83 : 64,
    readiness: { status: i < 2 ? 'ready' : i === 2 ? 'verify' : 'withheld', reason: i === 2 ? 'Rising water' : 'Gauge unavailable' },
    river: { ...fixture.result.river, slug: 'watch-' + i, name, safetyProfile: { hazards: [] }, scoreEligibility: 'scored' },
    liveData: { overall: 'live', summary: 'Live' }, summary: { gaugeNow: '713 cfs', shortExplanation: 'Check the forecast' },
  }));
  const saved = rivers.map(({river: {slug, name, reach}}) => ({slug, name, reach, savedAt: generatedAt}));
  await page.addInitScript(records => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(records));
    const routes = Object.fromEntries(records.map((r, i) => [r.slug, {
      savedAt: r.savedAt, snapshot: {
        generatedAt: '2025-10-10T00:00:00Z', score: i === 0 ? 75 : i === 1 ? 83 : 64,
        gauge: { value: i === 2 ? 653 : 713, unit: 'cfs' }, cautions: i === 3 ? ['Gauge unavailable'] : [],
      },
    }]));
    localStorage.setItem('paddletoday:saved-route-changes:v1', JSON.stringify({ version: 1, routes }));
  }, saved);
  let requests = 0;
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => {
    requests++;
    return fulfillMobile(route, { json: { generatedAt, rivers } });
  });
  await page.goto('/saved');
  await expect(page.getByRole('heading', { name: 'Since your last visit' })).toBeVisible();
  const rows = page.getByRole('button', { name: /^Open route:/ });
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Score +8');
  await expect(rows.nth(1)).toContainText('↑ 60 cfs');
  await expect(rows.nth(1)).toContainText('New caution · Rising water');
  await expect(rows.nth(2)).toContainText('Rum River');
  await expect(page.getByRole('button', { name: 'Skip, 0 routes' })).toBeDisabled();
  const initial = requests;
  const watch = page.getByRole('button', { name: 'Watch, 1 route' });
  await watch.click();
  await expect(watch).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Cannon River');
  await page.getByRole('button', { name: 'No call, 1 route' }).click();
  await expect(rows).toContainText('Crow River');
  await expect(rows).not.toContainText('64');
  await page.getByRole('button', { name: 'No call, 1 route' }).click();
  await expect(rows).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Since your last visit' })).toBeVisible();
  expect(requests).toBe(initial);
});
