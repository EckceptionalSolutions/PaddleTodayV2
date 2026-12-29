import { expect, test } from '@playwright/test';
import { desktopBoardFixture } from './desktop-board-fixtures';

test('Explore restores a board larger than the localStorage quota after a failed refresh', async ({ page }) => {
  const payload = { ...desktopBoardFixture('fresh', new Date()), padding: 'x'.repeat(6 * 1024 * 1024) };
  let online = true;
  await page.route('**/api/rivers/explore.json', route => online
    ? route.fulfill({ json: payload })
    : route.abort('internetdisconnected'));
  await page.goto('/explore/', { waitUntil: 'domcontentloaded' });
  const count = page.locator('[data-explore-results-count]');
  await expect(count).toHaveText('1 route on 1 river');

  // Wait for the asynchronous write to commit before simulating a new page.
  await expect.poll(() => page.evaluate(async () => {
    if (!(await indexedDB.databases()).some(db => db.name === 'paddletoday-explore')) return false;
    return new Promise<boolean>((resolve, reject) => {
      const open = indexedDB.open('paddletoday-explore');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('boards');
        const request = tx.objectStore('boards').count('explore-catalog:v1');
        tx.oncomplete = () => { db.close(); resolve(request.result === 1); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  })).toBe(true);
  online = false;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(count).toHaveText('1 route on 1 river');
  await expect(page.locator('[data-board-refresh-note]')).toContainText('Showing latest available data.');
});

test('Explore waits for the catalog before reporting search results on the map', async ({ page }) => {
  const payload = desktopBoardFixture('fresh', new Date());
  Object.assign(payload.rivers[0].river, { name: 'Green River', state: 'Kentucky' });
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/rivers/explore.json', async route => {
    await pending;
    await route.fulfill({ json: payload });
  });
  await page.goto('/explore/', { waitUntil: 'domcontentloaded' });
  const input = page.locator('[data-filter-search]');
  await input.fill('Green River KY');
  const note = page.locator('[data-summary-map-results-note]');
  await expect(note).toHaveText('Loading routes…');
  release();
  await expect(page.locator('[data-explore-results-count]')).toHaveText('1 route on 1 river');
  await expect(input).toHaveValue('Green River KY');
  await input.fill('Green River UT');
  await expect(note).toHaveText('No results match these filters.');
});
