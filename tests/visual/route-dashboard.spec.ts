import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { CoverageRow } from '../../src/lib/route-coverage';
import { openLocalOperations } from './admin-session';

test('route dashboard scopes gaps, lists and exports to the same public trips', async ({ page }) => {
  await page.route('**/api/admin/operations', route => route.fulfill({ status: 503 }));
  const request = page.waitForResponse('**/api/admin/route-coverage');
  await openLocalOperations(page, '#routes');
  const dashboard = page.locator('[data-operations-panel="routes"]');
  await expect(dashboard).toBeVisible();
  await expect(page.locator('[data-operations-totals]')).toBeHidden();
  const response = await request;
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-store');
  const rows: CoverageRow[] = (await response.json()).rows;
  await expect(dashboard.locator('[data-catalog]')).toHaveCount(0);
  const upper = rows.filter(row => row.scoring && row.scoring.upper == null);
  const status = dashboard.getByRole('status');
  await expect(status).toContainText('of ' + upper.length.toLocaleString('en-US') + ' routes');
  const downloaded = page.waitForEvent('download');
  await dashboard.getByText('Export CSV').click();
  const csv = await readFile(await (await downloaded).path(), 'utf8');
  expect(csv.split('\r\n').slice(1).map(line => line.split('/').at(-2))).toEqual(upper.map(row => row.slug));
  await dashboard.getByText('Next').click();
  await expect(status).toContainText('21–');
  for (const value of ['yes', 'no']) {
    await dashboard.locator('[data-stage]').selectOption(value);
    const total = upper.filter(row => row.scoring?.stageCheck === (value === 'yes')).length;
    await expect(dashboard.locator('[data-title]')).toContainText('· ' + total.toLocaleString('en-US'));
  }
  await dashboard.locator('[data-stage]').selectOption('');
  await dashboard.locator('[data-states] button').first().click();
  const state = await dashboard.locator('[data-state]').inputValue();
  const local = rows.filter(r => r.state === state);
  await expect(dashboard.locator('[data-total="all"] strong')).toHaveText(String(local.length));
  await dashboard.locator('[data-metric="photo"] [data-gap]').click();
  await expect(dashboard.locator('[data-title]')).toContainText('· ' + local.filter(r => r.photo !== 'route').length);
  await dashboard.locator('[data-total="all"]').click();
  await dashboard.getByRole('searchbox').fill(local[0].slug);
  await expect(dashboard.locator('tbody a').first()).toHaveAttribute('href', '/rivers/' + local[0].slug + '/');
  await dashboard.getByRole('searchbox').fill('no-such-route-ever');
  await expect(dashboard.getByText('Export CSV')).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator('[data-operations-tab="overview"]').click();
  await expect(dashboard).toBeHidden();
  await expect(page.locator('[data-operations-totals]')).toBeVisible();
  await page.locator('[data-operations-logout]').click();
  await expect(dashboard.locator('[data-export]')).toHaveCount(0);
  await expect(page.locator('[data-operations-private]')).toBeHidden();
});

test('signed out visitors cannot read coverage', async ({ page }) => {
  const response = await page.request.get('/api/admin/route-coverage');
  expect(response.status()).toBe(401);
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(await response.json()).not.toHaveProperty('rows');
  await page.goto('/admin/operations/#routes');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('[data-catalog], [data-export]')).toHaveCount(0);
});

test('login returns to the dashboard and a signed-out reload cannot restore the list', async ({ page }) => {
  const origin = new URL(process.env.PADDLETODAY_BASE_URL || 'http://127.0.0.1:4323');
  if (origin.hostname !== '127.0.0.1' || !process.env.PT_PREVIEW_TEST_PASSWORD) throw new Error('Requires local test credentials.');
  await page.route('**/api/admin/operations', route => route.fulfill({ json: { snapshot: { tasks: [] } } }));
  await page.goto('/admin/operations/#routes');
  await expect(page).toHaveURL(/\/admin\/login\/\?page=operations#routes$/);
  await page.getByLabel('Password', { exact: true }).fill(process.env.PT_PREVIEW_TEST_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Export CSV')).toBeVisible();
  const logout = page.waitForResponse('**/api/admin/logout');
  await page.locator('[data-operations-logout]').click();
  await logout;
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/login\//);
  await expect(page.locator('[data-operations-private]')).toHaveCount(0);
  expect((await page.request.get('/api/admin/route-coverage')).status()).toBe(401);
});
