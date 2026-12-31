import { test, expect } from '@playwright/test';

test('welcome keeps short-screen content reachable and exposes only the active slide', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.goto('/tour');
  const finish = page.getByRole('button', { name: "Open PaddleToday", exact: true });
  await expect(finish).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Read a route card', exact: true })).toBeVisible();
  const previewEnd = page.getByText(/put-in and take-out details/);
  await previewEnd.scrollIntoViewIfNeeded();
  await expect(previewEnd).toBeInViewport();
  await expect(finish).toBeInViewport();
  await page.getByRole('button', { name: 'Next welcome page', exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Read a route card', exact: true })).toHaveCount(0);
  const secondSlide = page.getByTestId('welcome-slide-2');
  await expect(secondSlide).not.toHaveAttribute('aria-hidden', 'true');
  await secondSlide.getByText('Rain and season', { exact: true }).scrollIntoViewIfNeeded();
  await expect(secondSlide.getByText('Rain and season', { exact: true })).toBeInViewport();
  await page.getByRole('button', { name: 'Next welcome page', exact: true }).press('Enter');
  const thirdSlide = page.getByTestId('welcome-slide-3');
  await expect(thirdSlide).not.toHaveAttribute('aria-hidden', 'true');
  await expect(secondSlide).toHaveAttribute('aria-hidden', 'true');
  await thirdSlide.getByRole('button', { name: 'Trips' }).scrollIntoViewIfNeeded();
  await expect(thirdSlide.getByRole('button', { name: 'Trips' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: "Open PaddleToday", exact: true })).toBeInViewport();
  await page.screenshot({ path: `tmp/welcome-short-${page.viewportSize()!.width}.png` });
  await page.getByRole('button', { name: 'Go to welcome page 1', exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Read a route card', exact: true })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('the last tour page opens the chosen destination directly', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503 }));
  await page.goto('/tour');
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Go to welcome page 3' }).click();
  await page.getByRole('button', { name: 'Saved', exact: true }).press('Enter');
  await expect(page).toHaveURL('/saved');
});
