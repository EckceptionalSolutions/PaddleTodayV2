import { test, expect } from '@playwright/test';
import { desktopBoardFixture } from '../visual/desktop-board-fixtures';
import { installMobileBoardFixtures } from './mobile-board-fixtures';

for (const width of [320, 390]) {
  test('Today pages through distinct nearby rivers and opens the selected reach at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
    const board = desktopBoardFixture('fresh', new Date());
    const first = board.rivers[0];
    const { latitude, longitude } = first.river;
    await page.addInitScript(city => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      localStorage.setItem('paddletoday:user-location', JSON.stringify(city));
      localStorage.setItem('paddletoday:board-preferences', '{"mode":"score"}');
    }, { latitude: latitude + 0.1, longitude, label: 'Circle Pines, MN', source: 'search' });
    function add(name: string, slug: string, reach: string, delta: number, score: number) {
      const item = structuredClone(first);
      item.river = { ...item.river, slug, riverId: slug, name, reach, estimatedPaddleTime: '4 hr',
        latitude: latitude + delta, routeType: 'recreational', logistics: { campingClassification: 'unknown' } };
      item.score = score;
      board.rivers.push(item);
      return item;
    }
    add('Rum River', 'rum-river', 'Princeton to Cambridge', 0.1, 81);
    add('Cannon River', 'cannon-river', 'Welch to Red Wing', 1.1, 93);
    add('Minnehaha Creek', 'minnehaha-creek', 'Edina to Lake Hiawatha', 0.3, 82).river.estimatedPaddleTime = '1–2 hr';
    add('St. Croix River', 'st-croix-river', 'Taylors Falls to Osceola', 0.5, 80).river.logistics = { campingClassification: 'nearby_basecamp' };
    board.riverCount = board.rivers.length;
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    // Register the fixture handlers above the catch-all route.
    const serve = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/summary.json**', route => serve(route, { json: board }));
    await page.route('**/gallery/**', route => route.fulfill({
      path: route.request().url().includes('rum-river') ? 'public/gallery/river-groups/rum-river/rum-river-princeton.webp'
        : 'public/gallery/rice-creek-peltier-to-long-lake/rice-creek-1.jpg',
    }));
    await page.goto('/');
    const pager = page.getByTestId('today-pager');
    const recommended = page.getByRole('button', { name: 'Recommended, Rice Creek, 1 of 5' });
    const closest = page.getByRole('button', { name: 'Closest, Rum River, 2 of 5' });
    await expect(recommended).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Highest rated, Cannon River, 3 of 5' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Quick float, Minnehaha Creek, 4 of 5' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Camping, St. Croix River, 5 of 5' })).toBeVisible();
    await expect(page.getByRole('button', { name: /More nearby|Sort routes/ })).toHaveCount(0);
    await expect(page.getByText(first.summary.shortExplanation)).toHaveCount(0);
    await expect(pager.getByText('Rice Creek', { exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: 'tmp/today-feature-' + width + '.png', animations: 'disabled' });
    await pager.hover();
    await page.mouse.wheel(width - 26, 0);
    await expect(closest).toHaveAttribute('aria-pressed', 'true');
    await expect(pager.getByText('Rum River', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: /^View conditions for / })).toHaveCount(1);
    await page.screenshot({ path: 'tmp/today-closest-' + width + '.png', animations: 'disabled' });
    await page.getByRole('button', { name: /^Bookmark route: Rum River/ }).click();
    await expect(page.getByRole('button', { name: /^Remove saved route: Rum River/ })).toBeVisible();
    await expect(page).toHaveURL('/');
    await recommended.click();
    await expect(recommended).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Next river' }).click();
    await expect(closest).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /^View conditions for Rum River/ }).click();
    await expect(page).toHaveURL(/\/river\/rum-river/);
  });
}

test('a single eligible river needs no page controls', async ({ page }) => {
  const board = desktopBoardFixture('fresh', new Date());
  await page.addInitScript(({ latitude, longitude }) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Circle Pines, MN', source: 'search' }));
  }, board.rivers[0].river);
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/summary.json**', route => fulfill(route, { json: board }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^View conditions for Rice Creek/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Next|Previous) river$/ })).toHaveCount(0);
});
