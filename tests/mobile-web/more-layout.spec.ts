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
  const groups = page.getByRole('heading').filter({ hasText: /^(Preferences|On the water|Support)$/ });
  await expect(groups).toHaveText(['Preferences', 'On the water', 'Support']);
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

test('More shows the main actions together and reveals the selected support section', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/more');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const feedback = button('Send feedback');
  const request = button('Request a route');
  const help = button('Help & policies');
  const check = button('Troubleshooting');
  for (const control of [feedback, request, help, check]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  }
  expect((await feedback.boundingBox())!.y).toBe((await request.boundingBox())!.y);
  await check.click();
  await expect(button('Check connection')).toBeInViewport({ ratio: 1 });
  await expect(button('Account & backup')).not.toBeInViewport({ ratio: 0.01 });
  await check.click();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(async () => {
    const first = await feedback.boundingBox();
    const second = await request.boundingBox();
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(second!.y - first!.y).toBeGreaterThanOrEqual(first!.height);
  }).toPass({ timeout: 3000 });
  await help.press('Enter');
  await expect(help).toHaveAttribute('aria-expanded', 'true');
  for (const name of ['Take the app tour', 'Email support', 'Privacy policy', 'Terms and safety']) {
    await expect(button(name)).toBeInViewport({ ratio: 1 });
  }
  await check.click();
  await expect(help).toHaveAttribute('aria-expanded', 'false');
  await expect(button('Check connection')).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Build details', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Settings and help', { exact: true })).toBeInViewport({ ratio: 1 });
});
