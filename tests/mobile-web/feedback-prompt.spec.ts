import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';

for (const [path, label] of [['/', 'How can we improve PaddleToday?'], ['/more', 'Send feedback']]) {
  test('manual feedback opens the private form directly from ' + path, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    await page.route('**/api/**', route => route.fulfill({ json: { rivers: [] } }));
    const submissions: unknown[] = [];
    await page.route('**/api/feedback', route => {
      submissions.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true, stored: true } });
    });
    await page.goto(path);
    const entry = page.getByRole('button', { name: label, exact: true });
    await entry.scrollIntoViewIfNeeded();
    await expect(entry).toBeInViewport({ ratio: 0.99 });
    await page.screenshot({ path: 'tmp/feedback-' + (path === '/' ? 'today' : 'more') + '.png' });
    await entry.click();
    const dialog = page.getByRole('dialog');
    const message = dialog.getByRole('textbox', { name: 'What should we know?' });
    await expect(message).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Private feedback' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Back to feedback choices|Rate PaddleToday/ })).toHaveCount(0);
    await message.fill('A draft for testing');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await dialog.getByRole('button', { name: 'Discard draft' }).click();
    await expect(dialog).toBeHidden();
    await entry.click();
    await expect(message).toHaveValue('');
    await message.fill('Test the launch instructions.');
    await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
    await expect(dialog.getByText('Feedback received')).toBeVisible();
    expect(submissions).toEqual([expect.objectContaining({ sourceScreen: path, message: 'Test the launch instructions.' })]);
  });
}

test('eligible automatic feedback still opens and can be dismissed without sending anything', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:feedback-usage:v1', JSON.stringify({
      firstOpenedAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
      openCount: 3,
      meaningfulActionCount: 3,
    }));
  });
  let submissions = 0;
  await page.route('**/api/**', (route) => {
    if (route.request().method() !== 'GET') submissions++;
    return route.fulfill({ json: { rivers: [] } });
  });
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore,weekend}.json**', route => fulfillMobile(route, { json: { rivers: [] } }));
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('A quick question', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Send private feedback', exact: true }).press('Space');
  const message = dialog.getByRole('textbox', { name: 'What should we know?', exact: true });
  await message.fill('Keep my draft while I check the choices.');
  await dialog.getByRole('button', { name: 'Back to feedback choices', exact: true }).press('Space');
  await dialog.getByRole('button', { name: 'Rate PaddleToday in the app store', exact: true }).press('Space');
  await expect(dialog.getByText('Choose your store', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Send private feedback', exact: true }).press('Space');
  await expect(message).toHaveValue('Keep my draft while I check the choices.');
  await dialog.getByRole('button', { name: 'Back', exact: true }).press('Space');
  await dialog.getByRole('button', { name: 'Maybe later', exact: true }).press('Space');
  await expect(dialog.getByRole('heading', { name: 'Discard feedback draft?', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expect(message).toHaveValue('Keep my draft while I check the choices.');
  await expect(message).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('heading', { name: 'Discard feedback draft?', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Discard draft', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('paddletoday:feedback-usage:v1')!);
    return state.nextFeedbackPromptAt > Date.now();
  })).toBe(true);
  expect(submissions).toBe(0);
});

test('a store-link completion cannot close a newly opened private-feedback form', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:feedback-usage:v1', JSON.stringify({
      firstOpenedAt: Date.now() - 8 * 24 * 60 * 60 * 1000, openCount: 5, meaningfulActionCount: 3,
    }));
    window.open = () => {
      // Simulate changing views before the asynchronous link-opening result.
      queueMicrotask(() => document.querySelector<HTMLButtonElement>('[aria-label="Send private feedback"]')?.click());
      return null;
    };
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { rivers: [] } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore,weekend}.json**', route => fulfillMobile(route, { json: { rivers: [] } }));
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Rate PaddleToday in the app store', exact: true }).click();
  await dialog.getByRole('button', { name: 'Open Apple App Store review page', exact: true }).click();
  const message = dialog.getByRole('textbox', { name: 'What should we know?', exact: true });
  await expect(message).toBeVisible();
  await message.fill('The newer form should stay open.');
  await expect(message).toHaveValue('The newer form should stay open.');
});

test('a failed store-review link leaves the feedback sheet open for retry', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:feedback-usage:v1', JSON.stringify({
      firstOpenedAt: Date.now() - 8 * 24 * 60 * 60 * 1000, openCount: 5, meaningfulActionCount: 3,
    }));
    window.open = (url) => {
      if (!localStorage.getItem('qa:allow-store-link')) throw new Error('QA store link unavailable');
      localStorage.setItem('qa:opened-store-url', String(url));
      return null;
    };
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { rivers: [] } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore,weekend}.json**', route => fulfillMobile(route, { json: { rivers: [] } }));
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Rate PaddleToday in the app store', exact: true }).press('Space');
  const apple = dialog.getByRole('button', { name: 'Open Apple App Store review page', exact: true });
  await apple.press('Space');
  await expect(dialog.getByText('The store review page could not be opened. Please try again.', { exact: true })).toBeVisible();
  await expect(apple).toBeEnabled();
  await page.evaluate(() => localStorage.setItem('qa:allow-store-link', '1'));
  await apple.press('Space');
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('qa:opened-store-url'))).toContain('apps.apple.com/app/id6769542734');
});

test('feedback retains message and email after failure and closes normally after confirmation', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:feedback-usage:v1', JSON.stringify({
      firstOpenedAt: Date.now() - 8 * 86400000, openCount: 5, meaningfulActionCount: 3,
    }));
  });
  await page.route('**/api/**', route => route.fulfill({ json: { rivers: [] } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore,weekend}.json**', route => fulfillMobile(route, { json: { rivers: [] } }));
  let pending: import('@playwright/test').Route | null = null;
  let submissions = 0;
  await page.route('**/api/feedback', route => { pending = route; submissions++; });
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Send private feedback', exact: true }).click();
  const message = dialog.getByRole('textbox', { name: 'What should we know?', exact: true });
  const email = dialog.getByRole('textbox', { name: 'Email for follow-up (optional)', exact: true });
  await message.fill('The route picker could explain the selected access points.');
  await email.fill('paddler@example.com');
  const send = dialog.getByRole('button', { name: 'Send feedback', exact: true });
  await send.click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await expect(send).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Close feedback form', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await pending!.fulfill({ status: 503, json: { error: 'offline', message: 'Please retry feedback later.' } });
  await expect(send).toBeEnabled();
  await expect(message).toHaveValue('The route picker could explain the selected access points.');
  await expect(email).toHaveValue('paddler@example.com');
  await dialog.getByRole('button', { name: 'Close feedback form', exact: true }).click();
  await dialog.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expect(email).toHaveValue('paddler@example.com');
  pending = null;
  await send.click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await pending!.fulfill({ json: { requestId: 'qa', ok: true, stored: true } });
  await expect(dialog.getByText('Feedback received', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(submissions).toBe(2);
});
