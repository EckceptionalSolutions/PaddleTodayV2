import { test, expect, type Route } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';

for (const path of ['/', '/explore', '/weekend']) {
  test(`an uncached offline board can reconnect on ${path}`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 46.78, longitude: -92.1, label: 'Duluth', source: 'search' }));
    });
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    const fulfillMobile = await installMobileBoardFixtures(page);
    let requests = 0;
    const endpoint = path === '/weekend' ? 'weekend' : path === '/explore' ? 'explore' : 'summary';
    await page.route('**/api/mobile/' + endpoint + '.json**', async route => {
      requests++;
      await fulfillMobile(route, { json: { generatedAt: new Date().toISOString(), rivers: [] } });
    });
    await page.goto(path);
    const offline = page.getByText('Routes unavailable offline', { exact: true });
    await expect(offline).toBeVisible();
    expect(requests).toBe(0);
    await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }));
    await page.getByRole('button', { name: 'Check connection', exact: true }).click();
    await expect.poll(() => requests).toBe(1);
    await expect(offline).toBeHidden();
  });

  test(`cached routes remain usable while retrying a failed refresh on ${path}`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 46.78, longitude: -92.1, label: 'Duluth', source: 'search' }));
    });
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
    let mode: 'success' | 'offline' | 'pending' = 'success';
    let pending: Route | null = null;
    let retryRequests = 0;
    const queryKey = path === '/weekend' ? 'weekend-summary'
      : path === '/explore' ? 'river-explore-catalog' : 'river-summary';
    const fulfillMobile = await installMobileBoardFixtures(page);
    const endpoint = path === '/weekend' ? '**/api/mobile/weekend.json**'
      : path === '/explore' ? '**/api/mobile/explore.json**' : '**/api/mobile/summary.json**';
    await page.route(endpoint, async (route) => {
      if (mode === 'pending') {
        retryRequests += 1;
        pending = route;
      } else if (mode === 'offline') {
        await route.fulfill({ status: 503, json: { error: 'offline' } });
      } else {
        await fulfillMobile(route, { json: { generatedAt: new Date().toISOString(), rivers: [] } });
      }
    });
    await page.goto(path);
    await expect.poll(() => page.evaluate((queryKey) => {
      const cache = JSON.parse(localStorage.getItem('paddletoday-mobile-query-cache') || 'null');
      return cache?.clientState?.queries?.some((query: { queryKey: string[] }) => query.queryKey[0] === queryKey) ?? false;
    }, queryKey)).toBe(true);
    await page.evaluate(() => {
      const key = 'paddletoday-mobile-query-cache';
      const cache = JSON.parse(localStorage.getItem(key)!);
      for (const query of cache.clientState.queries) query.state.dataUpdatedAt = Date.now() - 30 * 60 * 1000;
      localStorage.setItem(key, JSON.stringify(cache));
    });
    // The persister may write a final snapshot after the first page settles.
    // Reapply the stale timestamp before the reload so hydration deterministically
    // exercises the cached-data/refetch-error path.
    await page.addInitScript(() => {
      const key = 'paddletoday-mobile-query-cache';
      const cache = JSON.parse(localStorage.getItem(key) || 'null');
      if (!cache?.clientState?.queries) return;
      for (const query of cache.clientState.queries) query.state.dataUpdatedAt = Date.now() - 30 * 60 * 1000;
      localStorage.setItem(key, JSON.stringify(cache));
    });
    mode = 'offline';
    await page.reload();
    await expect(page.getByText('Could not refresh', { exact: true })).toBeVisible();
    // A failed refresh used to evict the last successful board on the next write.
    await expect.poll(() => page.evaluate(key => {
      const cache = JSON.parse(localStorage.getItem('paddletoday-mobile-query-cache') || 'null');
      return cache?.clientState.queries.find((q: { queryKey: string[] }) => q.queryKey[0] === key)?.state.data.snapshotStatus;
    }, queryKey)).toBe('stale');
    await page.reload();
    await expect(page.getByText('Could not refresh', { exact: true })).toBeVisible();
    mode = 'pending';
    const retry = page.getByRole('button', { name: 'Retry refresh', exact: true });
    await retry.click();
    await expect.poll(() => pending !== null).toBe(true);
    await expect(retry).toBeDisabled();
    await expect(retry).toHaveAttribute('aria-busy', 'true');
    await expect(retry).toHaveText('Retrying…');
    if (path === '/explore') {
      await page.getByRole('tab', { name: 'list view', exact: true }).click();
      await expect(retry).toBeDisabled();
      await expect(retry).toHaveAttribute('aria-busy', 'true');
    }
    expect(retryRequests).toBe(1);
    await fulfillMobile(pending!, { json: { generatedAt: new Date().toISOString(), rivers: [] } });
    await expect(page.getByText('Could not refresh', { exact: true })).toBeHidden();
  });
}
