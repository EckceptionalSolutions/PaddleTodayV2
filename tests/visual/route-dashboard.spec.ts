import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { CoverageRow } from '../../src/lib/route-coverage';

test('route dashboard scopes gaps, lists and exports to the same public trips', async ({ page }) => {
  await page.route('**/api/admin/session', route => route.fulfill({ json: { authenticated: true } }));
  await page.route('**/api/admin/operations', route => route.fulfill({ status: 503 }));
  await page.goto('/admin/operations/#routes');
  const dashboard = page.locator('[data-operations-panel="routes"]');
  await expect(dashboard).toBeVisible();
  await expect(page.locator('[data-operations-totals]')).toBeHidden();
  const rows: CoverageRow[] = JSON.parse((await dashboard.locator('[data-catalog]').textContent())!);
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
});
