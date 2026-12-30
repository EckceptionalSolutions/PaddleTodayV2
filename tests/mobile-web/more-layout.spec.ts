import { expect, test } from '@playwright/test';

test('compact More keeps settings and safety visible and loads coverage only on demand', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  let requests = 0;
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/rivers/catalog.json', route => {
    requests++;
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto('/more');
  const groups = page.getByRole('heading').filter({ hasText: /^(Settings|On the water|Support)$/ });
  await expect(groups).toHaveText(['Settings', 'On the water', 'Support']);
  await expect(page.getByRole('button', { name: 'Send feedback', exact: true })).toBeVisible();
  const safety = page.getByRole('button', { name: 'Before you launch' });
  for (const label of ['Account & backup', 'Notification settings', 'Before you launch']) {
    const control = page.getByRole('button', { name: label, exact: true });
    await expect(control).toBeInViewport({ ratio: 1 });
    const box = (await control.boundingBox())!;
    expect(box.y + box.height).toBeLessThan(504);
  }
  await safety.press('Enter');
  await expect(safety).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Check official sources', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open USGS Water Data' })).toBeVisible();
  await safety.press('Space');
  await expect(safety).toHaveAttribute('aria-expanded', 'false');
  expect(requests).toBe(0);
  await page.getByRole('button', { name: 'Supported rivers' }).click();
  await expect.poll(() => requests).toBe(1);
});
