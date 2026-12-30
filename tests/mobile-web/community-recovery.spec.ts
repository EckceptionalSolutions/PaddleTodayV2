import { test, expect, type Route } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('community reports distinguish unavailable from empty and retry without duplicate requests', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
  let pending: Route | null = null;
  let hold = false;
  let retries = 0;
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake/community.json', (route) => {
    if (hold) { retries += 1; pending = route; return; }
    return route.fulfill({ status: 503, json: { error: 'offline' } });
  });
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  await page.getByRole('heading', { name: 'Community updates' }).scrollIntoViewIfNeeded();
  const retry = page.getByRole('button', { name: 'Retry community reports', exact: true });
  await expect(retry).toBeVisible();
  await expect(page.getByText('Been here recently?', { exact: true })).toBeHidden();
  hold = true;
  await retry.click();
  await expect(retry).toBeDisabled();
  await expect(retry).toHaveAttribute('aria-busy', 'true');
  await retry.dispatchEvent('click');
  await expect.poll(() => retries).toBe(1);
  await pending!.fulfill({ json: { requestId: 'qa-community', riverSlug: fixture.result.river.slug, photos: [], reports: [] } });
  await expect(retry).toBeHidden();
  await expect(page.getByText('Been here recently?', { exact: true })).toBeVisible();
});

test('Today previews the latest report and expands the whole list near the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const slug = fixture.result.river.slug;
  await page.route('**/api/rivers/' + slug + '.json', route => route.fulfill({ json: fixture }));
  let requests = 0;
  const reports = [4, 3, 2, 1].map(id => ({
    id: String(id), approvedAt: '2026-07-0' + id + 'T14:00:00Z', tripDate: '2026-07-0' + id,
    sourceSubmissionId: String(id), contributorName: 'QA', sentiment: 'good', report: 'Landing report ' + id, notes: '',
  }));
  await page.route('**/api/rivers/' + slug + '/community.json', route => {
    requests++;
    return route.fulfill({ json: { requestId: 'reports', riverSlug: slug, photos: [], reports } });
  });
  await page.goto('/river/' + slug);
  const updates = page.getByRole('heading', { name: 'Community updates' });
  await expect(updates).toBeVisible();
  await expect(page.getByRole('button', { name: /^Show (Today|Access|Reports|Outlook) section$/ })).toHaveCount(3);
  expect(requests).toBe(0);
  await updates.scrollIntoViewIfNeeded();
  await expect(page.getByText('Landing report 4')).toBeVisible();
  await expect(page.getByText('Landing report 3')).toHaveCount(0);
  await page.getByRole('button', { name: 'View all 4 reports' }).press('Enter');
  await expect(page.getByText(/^Landing report/)).toHaveCount(4);
  await page.getByRole('button', { name: 'Show latest only' }).click();
  await expect(page.getByText(/^Landing report/)).toHaveCount(1);
  expect(requests).toBe(1);
});
