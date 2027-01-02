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
    const recommended = page.getByRole('button', { name: /^View conditions for Rice Creek/ });
    const closest = pager.getByRole('button', { name: /^View conditions for Rum River/ });
    const next = page.getByRole('button', { name: 'Next river' });
    const previous = page.getByRole('button', { name: 'Previous river' });
    await expect(page.getByRole('heading', { name: 'Best Today' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('heading', { name: 'More trips today' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^All nearby routes · \d+$/ })).toBeVisible();
    await expect(pager.getByText('Rice Creek')).toHaveCount(0);
    await expect(closest.getByText('Closest', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(previous).toBeDisabled();
    await expect(recommended.getByText(first.summary.shortExplanation)).toBeVisible();
    await expect(recommended.getByText('Paddle today', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(recommended.getByLabel('Score ' + first.score + ' out of 100')).toBeInViewport({ ratio: 1 });
    const drive = recommended.getByLabel(/^Drive · /);
    const paddle = recommended.getByLabel(/^Paddle · /);
    await expect(drive).toBeVisible();
    await expect(paddle).toBeVisible();
    expect((await paddle.boundingBox())!.x).toBeGreaterThan((await drive.boundingBox())!.x);
    const photo = recommended.locator('img').first();
    const thumb = closest.locator('img').first();
    await expect(photo).toBeVisible();
    await expect(thumb).toBeVisible();
    const banner = (await photo.boundingBox())!;
    const name = (await recommended.getByText('Rice Creek', { exact: true }).boundingBox())!;
    const call = (await recommended.getByText('Paddle today', { exact: true }).boundingBox())!;
    expect(banner.width).toBeGreaterThan(width * 0.85);
    expect(banner.y + banner.height).toBeLessThanOrEqual(name.y);
    expect(call.y).toBeGreaterThanOrEqual(banner.y);
    expect(call.y + call.height).toBeLessThan(banner.y + banner.height);
    const quickPhoto = (await thumb.boundingBox())!;
    expect(quickPhoto.width).toBeGreaterThan(width * 0.18);
    expect(quickPhoto.x + quickPhoto.width).toBeLessThan((await closest.getByText('Rum River', { exact: true }).boundingBox())!.x);
    await expect(closest).toContainText('Princeton to Cambridge');
    await expect(page.getByTestId('today-board')).toHaveCSS('opacity', '1');
    await page.screenshot({ path: 'tmp/today-feature-' + width + '.png', animations: 'disabled' });
    const start = await recommended.boundingBox();
    const stride = await pager.evaluate(el => (el.scrollWidth - el.clientWidth) / 3);
    await pager.hover();
    await page.mouse.wheel(stride, 0);
    await expect(pager.getByRole('button', { name: /Cannon River.*Highest rated/ })).toBeInViewport({ ratio: 0.95 });
    await next.click();
    await expect(pager.getByRole('button', { name: /Minnehaha Creek.*Quick float/ })).toBeInViewport({ ratio: 0.98 });
    await next.press('Enter');
    await expect(pager.getByRole('button', { name: /St. Croix River.*Camping/ })).toBeInViewport({ ratio: 0.98 });
    await expect(next).toBeDisabled();
    await expect(recommended).toHaveCount(1);
    expect(await recommended.boundingBox()).toEqual(start);
    for (const river of ['Minnehaha Creek', 'Cannon River', 'Rum River']) {
      await previous.click();
      await expect(pager.getByRole('button', { name: 'View conditions for ' + river })).toBeInViewport({ ratio: 0.98 });
    }
    await page.getByRole('button', { name: /^Bookmark route: Rum River/ }).click();
    await expect(page.getByRole('button', { name: /^Remove saved route: Rum River/ })).toBeVisible();
    await expect(page).toHaveURL('/');
    await closest.click();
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
  await expect(page.getByText('More trips today')).toHaveCount(0);
  await expect(page.getByTestId('today-pager')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(Next|Previous) river$/ })).toHaveCount(0);
});
