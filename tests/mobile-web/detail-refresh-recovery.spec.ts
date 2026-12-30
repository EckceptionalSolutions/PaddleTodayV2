import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect, type Route } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('saving a Watch call for later preserves the visible explanation and a single bookmark', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const { slug } = fixture.result.river;
  const generatedAt = new Date().toISOString();
  await page.route('**/api/rivers/' + slug + '.json', route => route.fulfill({ json: {
    ...fixture, generatedAt, snapshotStatus: 'fresh',
    result: { ...fixture.result, generatedAt, gauge: { ...fixture.result.gauge, observedAt: generatedAt },
      readiness: { status: 'verify', label: 'Watch', reason: 'Check the water level.' } },
  } }));
  await page.goto('/river/' + slug);
  const explanation = page.getByRole('heading', { name: 'Why this call?', exact: true });
  const wait = page.getByRole('button', { name: 'Save to recheck later' });
  await expect(explanation).toBeVisible();
  await expect(wait).toHaveCount(0);
  const bookmark = page.getByRole('button', { name: /^Bookmark route: Rice Creek/ });
  await expect(bookmark).toHaveCount(1);
  await bookmark.click();
  const saved = page.getByRole('button', { name: /^Remove saved route: Rice Creek/ });
  await expect(saved).toBeVisible();
  await expect(wait).toBeHidden();
  await expect(explanation).toBeVisible();
  await page.reload();
  await expect(explanation).toBeVisible();
  await expect(wait).toBeHidden();
  await expect(saved).toBeVisible();
  const saves = await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:saved-rivers') || '[]'));
  expect(saves).toEqual([expect.objectContaining({ slug })]);
});

test('cached route details stay usable during a failed refresh and explicit retry', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  let mode: 'success' | 'offline' | 'pending' = 'success';
  let pending: Route | null = null;
  let retries = 0;
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => {
    if (mode === 'pending') { pending = route; retries += 1; return; }
    return mode === 'success' ? route.fulfill({ json: fixture }) : route.fulfill({ status: 503, json: { error: 'offline' } });
  });
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  await page.getByRole('button', { name: 'More route actions' }).click();
  await expect(page.getByRole('button', { name: 'Share route', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const cache = JSON.parse(localStorage.getItem('paddletoday-mobile-query-cache') || 'null');
    return cache?.clientState?.queries?.some((query: { queryKey: string[] }) => query.queryKey[0] === 'river-detail') ?? false;
  })).toBe(true);
  await page.addInitScript(() => {
    const key = 'paddletoday-mobile-query-cache';
    const cache = JSON.parse(localStorage.getItem(key)!);
    for (const query of cache.clientState.queries) query.state.dataUpdatedAt = Date.now() - 30 * 60 * 1000;
    localStorage.setItem(key, JSON.stringify(cache));
  });
  mode = 'offline';
  await page.reload();
  const retry = page.getByRole('button', { name: 'Retry route details', exact: true });
  await expect(retry).toBeVisible();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await expect(page.getByRole('button', { name: 'Share route', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close route actions' }).click();
  mode = 'pending';
  await retry.click();
  await expect(retry).toBeDisabled();
  await expect(retry).toHaveAttribute('aria-busy', 'true');
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await expect(page.getByRole('button', { name: 'Plan this route', exact: true })).toBeVisible();
  await expect.poll(() => retries).toBe(1);
  await pending!.fulfill({ json: fixture });
  await expect(page.getByRole('button', { name: 'Plan this route', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close route actions' }).click();
  await expect(retry).toBeHidden();
});

for (const hasCount of [true, false]) {
  test(`route details show the sibling count with ${hasCount ? 'inline metadata' : 'a legacy group lookup'}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    const { river } = fixture.result;
    await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
      ...fixture, ...(hasCount && { groupCounts: { [river.riverId]: 3 } }),
    } }));
    let groupRequests = 0;
    await page.route('**/api/river-groups/' + river.riverId + '.json', route => {
      groupRequests++;
      return route.fulfill({ json: { ...fixture, result: { routes: [fixture.result, fixture.result, fixture.result] } } });
    });
    await page.goto('/river/' + river.slug);
    await expect(page.getByRole('button', { name: 'Compare 3 routes on ' + river.name })).toBeVisible();
    expect(groupRequests).toBe(hasCount ? 0 : 1);
  });
}

test('opening a legacy detail from Explore reuses its catalog count across reaches', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const { river } = fixture.result;
  const row = { ...fixture.result, river: { ...river, difficulty: 'easy' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA fixture' },
    liveData: { overall: 'stale', summary: 'Check current conditions.' } };
  const sibling = { ...row, river: { ...row.river, slug: 'another-reach' } };
  const fulfillMobile = await installMobileBoardFixtures(page, [row, sibling]);
  await page.route('**/api/mobile/explore.json**', route => fulfillMobile(route, { json: { rivers: [row] } }));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: fixture }));
  let groupRequests = 0;
  await page.route('**/api/river-groups/**', route => { groupRequests++; return route.fulfill({ status: 404, json: {} }); });
  await page.goto('/explore?intent=no-call');
  await page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ }).first().press('Enter');
  await page.getByRole('button', { name: 'Expand route drawer' }).click();
  await page.getByRole('button', { name: 'Open route: ' + river.name + ', ' + river.reach }).first().click();
  await expect(page.getByRole('button', { name: 'Compare 2 routes on ' + river.name })).toBeVisible();
  expect(groupRequests).toBe(0);
});
