import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import { desktopBoardFixture } from '../visual/desktop-board-fixtures';

const key = 'paddletoday:board-preferences';
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 45.15, longitude: -93.15, label: 'Circle Pines, MN' }));
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  const board = desktopBoardFixture('fresh', new Date());
  const second = structuredClone(board.rivers[0]);
  second.river = { ...second.river, name: 'Second river', slug: 'second-river', riverId: 'second-river' };
  board.rivers.push(second);
  board.riverCount = 2;
  await page.route('**/api/mobile/summary.json**', route => fulfillMobile(route, { json: board }));
});

test('a late Today preference read cannot replace the chosen sort', async ({ page }) => {
  await page.addInitScript(key => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function (name) {
      if (name === key) return new Promise(resolve => {
        (window as any).__releaseTodayRead = () => resolve('{"mode":"certain"}');
      }) as unknown as string;
      return original.call(this, name);
    };
  }, key);
  await page.goto('/');
  await page.getByRole('button', { name: /^More nearby routes/ }).click();
  const score = page.getByRole('button', { name: 'Score ranking', exact: true });
  await page.getByRole('button', { name: /^Sort routes:/ }).click();
  await score.click();
  await page.evaluate(() => (window as any).__releaseTodayRead());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.getByRole('button', { name: 'Sort routes: Score ranking' })).toHaveAttribute('aria-expanded', 'false');
});

test('Today saves sorts in order and retries the currently applied choice', async ({ page }) => {
  await page.addInitScript(key => {
    const original = Storage.prototype.setItem;
    let first = true;
    (window as any).__todayWrites = [];
    Storage.prototype.setItem = function (name, value) {
      if (name !== key) return original.call(this, name, value);
      (window as any).__todayWrites.push(JSON.parse(value).mode);
      if ((window as any).__failTodaySave) throw new Error('QA storage failure');
      if (first) {
        first = false;
        return new Promise<void>(resolve => {
          (window as any).__releaseTodayWrite = () => { original.call(this, name, value); resolve(); };
        });
      }
      return original.call(this, name, value);
    };
  }, key);
  await page.goto('/');
  await page.getByRole('button', { name: /^More nearby routes/ }).click();
  await page.getByRole('button', { name: /^Sort routes:/ }).click();
  await page.getByRole('button', { name: 'Score ranking', exact: true }).click();
  await page.getByRole('button', { name: /^Sort routes:/ }).click();
  await page.getByRole('button', { name: 'Evidence first', exact: true }).click();
  expect(await page.evaluate(() => (window as any).__todayWrites)).toEqual(['score']);
  await page.evaluate(() => (window as any).__releaseTodayWrite());
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}').mode, key)).toBe('certain');
  await page.evaluate(() => { (window as any).__failTodaySave = true; });
  await page.getByRole('button', { name: /^Sort routes:/ }).click();
  await page.getByRole('button', { name: 'Recommended', exact: true }).click();
  const retry = page.getByRole('button', { name: 'Retry saving sort', exact: true });
  await expect(retry).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sort routes: Recommended' })).toBeVisible();
  await page.evaluate(() => { (window as any).__failTodaySave = false; });
  await retry.click();
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}').mode, key)).toBe('best');
  await expect(retry).toBeHidden();
});

test('Today keeps nearby alternatives collapsed until requested and scrolls them sideways', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/gallery/**', route => route.fulfill({ path: 'public/gallery/rice-creek-peltier-to-long-lake/rice-creek-1.jpg', contentType: 'image/jpeg' }));
  const board = desktopBoardFixture('fresh', new Date());
  const first = board.rivers[0];
  first.summary.shortExplanation = 'Long routine explanation for the detail screen.';
  for (let n = 1; n <= 5; n++) {
    const river = { ...first.river, name: 'Alternative ' + n, slug: 'alternative-' + n, riverId: 'alt-' + n };
    board.rivers.push({ ...first, river, score: first.score - n });
  }
  board.riverCount = board.rivers.length;
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfill(route, { json: board }));
  await page.goto('/');
  const hero = page.getByRole('button', { name: /^View conditions for Rice Creek/ });
  await expect(hero).toBeVisible();
  await expect(hero.getByText(first.summary.shortExplanation)).toHaveCount(0);
  const toggle = page.getByRole('button', { name: 'More nearby routes (5)' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const carousel = page.getByTestId('nearby-carousel');
  await expect(carousel).toHaveCount(0);
  await page.screenshot({ path: 'tmp/today-compact.png' });
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(carousel.getByText('Rice Creek', { exact: true })).toHaveCount(0);
  await expect(carousel.getByText('Alternative 1', { exact: true })).toBeInViewport();
  await page.screenshot({ path: 'tmp/today-expanded.png' });
  await carousel.hover();
  await page.mouse.wheel(280, 0);
  await expect.poll(() => carousel.evaluate(node => node.scrollLeft)).toBeGreaterThan(120);
  await expect(carousel.getByText('Alternative 2', { exact: true })).toBeInViewport();
  await toggle.click();
  await expect(carousel).toHaveCount(0);
});
