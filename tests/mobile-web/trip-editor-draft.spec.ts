import { expect, test } from '@playwright/test';

test('typing keeps editor actions mounted and closing saves the last edit', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.goto('/trips');
  await page.getByRole('button', { name: 'Custom route', exact: true }).click();
  const save = page.getByRole('button', { name: 'Save draft & close', exact: true }).filter({ hasText: /^Save draft & close$/ });
  const originalButton = await save.elementHandle();
  const notes = page.getByRole('textbox', { name: 'Trip notes (optional)', exact: true });
  await notes.pressSequentially('Meet at the landing');
  expect(await save.evaluate((current, original) => current === original, originalButton)).toBe(true);
  await save.click();
  await expect(page.getByRole('button', { name: 'Resume draft', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Resume draft', exact: true }).click();
  await expect(notes).toHaveValue('Meet at the landing');
});

test('browsing routes and leaving the chooser does not create an empty guest draft', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/trips');
  await page.getByRole('button', { name: 'Choose a route', exact: true }).click();
  await page.getByRole('button', { name: 'Close route search' }).click();
  await expect(page.getByRole('button', { name: 'Choose a route', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Choose a route', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume draft' })).toHaveCount(0);
});
