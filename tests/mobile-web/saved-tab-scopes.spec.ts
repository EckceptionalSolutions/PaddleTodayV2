import { expect, test } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('Offline skips conditions, Saved requests bookmarks and Alerts includes unbookmarked routes', async ({ page }) => {
  const saved = fixture.result.river.slug;
  await page.addInitScript(slug => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify([{
      slug, name: 'Rice Creek', reach: 'Peltier to Long Lake', savedAt: '2026-09-06T12:00:00Z',
    }]));
    localStorage.setItem('paddletoday:alert-preferences', JSON.stringify({ email: '', routeAlerts: [{
      riverSlug: 'unbookmarked-river', threshold: 'good', deliveryMethod: 'push', updatedAt: '2026-09-08T12:00:00Z',
    }] }));
  }, saved);
  const scopes: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/mobile/summary.json')) scopes.push(url.searchParams.get('slugs') ?? '');
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfill(route, { json: { generatedAt: new Date().toISOString(), rivers: [{
    ...fixture.result, river: { ...fixture.result.river, scoreEligibility: 'scored' }, generatedAt: new Date().toISOString(), rating: 'Good', score: 82,
    readiness: { status: 'ready', label: 'Ready', reason: 'QA fixture' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA fixture' }, liveData: { overall: 'live', summary: 'QA' },
  }] } }));
  const tabs = page.getByRole('tablist', { name: 'Saved route sections' });
  await page.goto('/saved?tab=offline');
  await expect(tabs.getByRole('tab', { name: 'Offline' })).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.getByRole('tab', { name: 'Saved routes' })).toBeVisible();
  expect(scopes).toEqual([]);
  await tabs.getByRole('tab', { name: 'Saved routes' }).click();
  await expect.poll(() => scopes.slice()).toEqual([saved]);
  await expect(page.getByLabel('Current calls: 1/1', { exact: true })).toBeVisible();
  await tabs.getByRole('tab', { name: 'Alerts' }).click();
  await expect.poll(() => scopes.slice()).toEqual([saved, [saved, 'unbookmarked-river'].sort().join(',')]);
  // Simulate upgrading with only the old Saved+Alerts scope persisted.
  const cacheKey = 'paddletoday-mobile-query-cache';
  await expect.poll(() => page.evaluate(key => {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null');
    return stored?.clientState.queries.some((query: { queryKey: [string, { slugs?: string[] }] }) =>
      query.queryKey[0] === 'river-summary' && query.queryKey[1]?.slugs?.length === 2);
  }, cacheKey)).toBe(true);
  await page.evaluate(key => {
    const stored = JSON.parse(localStorage.getItem(key)!);
    stored.clientState.queries = stored.clientState.queries.filter((query: { queryKey: [string, { slugs?: string[] }] }) =>
      query.queryKey[0] === 'river-summary' && query.queryKey[1]?.slugs?.length === 2);
    localStorage.setItem(key, JSON.stringify(stored));
  }, cacheKey);
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/saved?tab=routes');
  await expect(page.getByRole('button', { name: /^Open route: Rice Creek/ }).first()).toBeVisible();
  await expect(page.getByLabel('Current calls: 1/1', { exact: true })).toBeVisible();
});

test('Saved keeps the same section controls above a long list and after switching sections', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(Array.from({ length: 10 }, (_, i) => ({
      slug: 'creek-' + i, name: 'Creek ' + i, reach: 'Long reach', savedAt: '2026-12-01T12:00:00Z',
    }))));
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/saved?tab=routes');
  const tabs = page.getByRole('tablist', { name: 'Saved route sections' });
  await expect(tabs).toBeVisible();
  const top = (await tabs.boundingBox())!.y;
  await page.getByRole('button', { name: /^Add personal note: Creek/ }).last().scrollIntoViewIfNeeded();
  await expect(tabs).toBeInViewport({ ratio: 1 });
  for (const name of ['Alerts', 'Offline', 'Saved routes']) {
    const tab = tabs.getByRole('tab', { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    expect((await tabs.boundingBox())!.y).toBe(top);
  }
});
