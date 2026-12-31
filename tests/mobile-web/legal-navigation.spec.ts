import { expect, test } from '@playwright/test';

for (const [path, heading, section] of [
  ['/privacy', 'Privacy Policy', 'Planning data on your device'],
  ['/terms', 'Terms and Safety', 'Emergency services'],
]) {
  test(path + ' keeps the full text readable and jumps to sections by keyboard', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    await page.goto(path);
    const target = page.getByRole('heading', { name: section, exact: true });
    await expect(target).toBeVisible();
    const contents = page.getByRole('button', { name: 'Jump to section' });
    await expect(contents).toHaveAttribute('aria-expanded', 'false');
    await contents.press('Enter');
    await expect(contents).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', { name: section, exact: true }).press('Enter');
    await expect(target).toBeInViewport();
    await expect(target).toBeFocused();
    await page.getByRole('button', { name: 'Email support' }).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Back to top' }).click();
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
}
