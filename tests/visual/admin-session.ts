import { expect, type Page } from '@playwright/test';

export async function openLocalOperations(page: Page, hash = '') {
  const origin = new URL(process.env.PADDLETODAY_BASE_URL || 'http://127.0.0.1:4323');
  if (origin.hostname !== '127.0.0.1' || !process.env.PT_PREVIEW_TEST_PASSWORD) throw new Error('Admin tests require a loopback preview with a test password.');
  const response = await page.request.post('/api/admin/session', {
    data: { password: process.env.PT_PREVIEW_TEST_PASSWORD },
    maxRedirects: 0,
  });
  expect(response.ok()).toBe(true);
  await page.goto('/admin/operations/' + hash);
}
