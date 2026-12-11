import { expect, test } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };
import { installMobileBoardFixtures } from './mobile-board-fixtures';

test('a separate catalog checkpoint restores the saved route after an offline reload', async ({ page }) => {
  const slug = fixture.result.river.slug;
  await page.addInitScript(slug => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify([{ slug, name: 'Rice Creek', reach: 'Peltier to Long Lake', savedAt: '2026-09-06T12:00:00Z' }]));
  }, slug);
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfill(route, { json: {
    generatedAt: new Date().toISOString(),
    rivers: [{ ...fixture.result, generatedAt: new Date().toISOString(), score: 80, rating: 'Good',
      river: { ...fixture.result.river, scoreEligibility: 'scored' }, readiness: { status: 'ready', label: 'Ready', reason: 'Fixture' },
      summary: { gaugeNow: 'Fixture', shortExplanation: 'Fixture' }, liveData: { overall: 'live', summary: 'Fixture' } }],
  } }));
  await page.goto('/saved');
  await expect(page.getByLabel('Current calls: 1/1', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const key = 'paddletoday-mobile-query-cache';
    const main = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!main?.catalog) return false;
    const part = JSON.parse(localStorage.getItem(key + '.catalog-' + main.catalog.slot) ?? 'null');
    return part?.generation === main.catalog.generation &&
      part.queries.some((q: { queryKey: string[] }) => q.queryKey[0] === 'mobile-route-catalog') &&
      main.clientState.queries.some((q: { queryKey: string[] }) => q.queryKey[0] === 'river-summary');
  })).toBe(true);
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.reload();
  await expect(page.getByLabel('Current calls: 1/1', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Open route: Rice Creek/ }).first()).toBeVisible();
});
