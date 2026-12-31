import { test, expect } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { desktopBoardFixture, desktopWeekendFixture } from '../visual/desktop-board-fixtures';

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`Saved shows a real route and an immediately selectable comparison at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const board = desktopBoardFixture('fresh', new Date());
    const first = board.rivers[0];
    first.river.estimatedPaddleTime = 'At least 5 hours including scouting';
    for (const name of ['Aspen', 'Maple', 'Oak', 'Cedar', 'Pine']) {
      board.rivers.push({ ...first, river: { ...first.river, name, slug: name.toLowerCase(), riverId: name.toLowerCase() } });
    }
    board.riverCount = board.rivers.length;
    await page.addInitScript(saved => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(saved));
    }, board.rivers.map(({ river: { name, reach, slug } }) => ({ name, reach, slug, savedAt: board.generatedAt })));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    await page.route('**/gallery/**', route => route.abort());
    const fulfill = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/summary.json**', route => fulfill(route, { json: board }));
    await page.goto('/saved');
    const card = page.getByRole('button', { name: /^Open route:/ }).first();
    await expect(card).toBeVisible();
    const nav = page.getByRole('tab', { name: 'Today', exact: true });
    const duration = card.getByText('At least 5 hours including scouting', { exact: true });
    await expect(duration).toBeInViewport({ ratio: 1 });
    expect((await duration.boundingBox())!.y + (await duration.boundingBox())!.height).toBeLessThan((await nav.boundingBox())!.y);
    const search = await page.getByRole('textbox', { name: 'Search saved routes' }).boundingBox();
    const compare = await page.getByRole('button', { name: 'Compare saved routes' }).boundingBox();
    expect(Math.abs(search!.y - compare!.y)).toBeLessThan(6);
    await expect(card.getByText('5h', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Compare saved routes' }).click();
    const firstChoice = page.getByRole('checkbox', { name: /^Compare route:/ }).first();
    await expect(firstChoice).toBeInViewport({ ratio: 1 });
    await firstChoice.click({ trial: true });
    await firstChoice.press('Space');
    await expect(firstChoice).toBeChecked();
  });
}

test('Weekend states each travel and paddle time once', async ({ page }) => {
  const board = desktopWeekendFixture('fresh', new Date());
  const river = board.rivers[0].river;
  river.estimatedPaddleTime = 'About 5 hr to 7 hr';
  await page.addInitScript(({ latitude, longitude }) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Test city', source: 'search' }));
  }, river);
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/weekend.json**', route => fulfill(route, { json: board }));
  await page.goto('/weekend');
  const card = page.getByRole('button', { name: /^Rice Creek,.*score 90$/ }).first();
  await expect(card.getByText('5 min', { exact: true })).toHaveCount(1);
  await expect(card.getByText(/5h|5 hr/)).toHaveCount(1);
  await expect(card.getByText('5h–7h', { exact: true })).toBeVisible();
});
