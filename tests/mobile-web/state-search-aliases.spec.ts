import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('postal state searches work in Today, Saved, Explore and the state picker', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const rivers = ['New Jersey', 'Ohio'].map((state, index) => ({ ...fixture.result,
    river: { ...fixture.result.river, state, slug: `state-search-${index}`, riverId: `state-search-${index}`, name: `River ${index}`, reach: 'Park to bridge', difficulty: 'easy' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA route' },
    liveData: { overall: 'stale', summary: 'QA' },
  }));
  await page.addInitScript(records => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 45.08, longitude: -93.2, label: 'Test city', source: 'search' }));
    localStorage.setItem('paddletoday:account-backup-invitation-shown:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(records));
  }, rivers.map(route => ({ slug: route.river.slug, name: route.river.name, reach: route.river.reach, savedAt: new Date().toISOString() })));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Search for a river or route', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Search rivers and routes', exact: true }).fill('nj');
  await expect(dialog.getByRole('button', { name: 'View River 0: Park to bridge', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'View River 1: Park to bridge', exact: true })).toHaveCount(0);
  await page.goto('/saved');
  await page.getByRole('button', { name: 'Search saved routes' }).click();
  await page.getByRole('textbox', { name: 'Search saved routes', exact: true }).fill('NJ');
  await expect(page.getByText('Showing 1 of 2 saved routes.', { exact: true })).toBeVisible();
  await expect(page.getByText('River 0', { exact: true })).toBeVisible();
  await page.goto('/explore?intent=no-call');
  await page.getByRole('tab', { name: 'list view', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search routes', exact: true }).fill('NJ');
  await expect(page.getByRole('button', { name: /^Open route: River 0,/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Open route: River 1,/ })).toHaveCount(0);
  await page.getByRole('button', { name: '2 active filters', exact: true }).click();
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  await page.getByRole('button', { name: 'Choose state', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search states', exact: true }).fill('NJ');
  await expect(page.getByRole('button', { name: 'New Jersey', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ohio', exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a Pennsylvania landing finds the New York trip across Today, Saved, Explore and Trips', async ({ page }) => {
  const rivers = ['West End Beach to Milford Beach, Pennsylvania', 'West End Beach to Other Park'].map((reach, i) => ({
    ...fixture.result,
    river: { ...fixture.result.river, name: 'Delaware River', state: 'New York', reach,
      slug: 'border-' + i, riverId: 'delaware', difficulty: 'easy' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA route' },
    liveData: { overall: 'stale', summary: 'QA' },
  }));
  await page.addInitScript(records => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:account-backup-invitation-shown:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(records));
  }, rivers.map(({ river }) => ({ slug: river.slug, name: river.name, reach: river.reach, savedAt: new Date().toISOString() })));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfill = await installMobileBoardFixtures(page, rivers);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: { rivers } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Search for a river or route', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Search rivers and routes' });
  await input.fill('Milford Beach PA');
  await expect(page.getByRole('button', { name: /^View Delaware River: .*Milford/ })).toBeVisible();
  await page.goto('/saved');
  await page.getByRole('button', { name: 'Search saved routes' }).click();
  await page.getByRole('textbox', { name: 'Search saved routes' }).fill('Milford Beach, Pennsylvania');
  await expect(page.getByText('Showing 1 of 2 saved routes.', { exact: true })).toBeVisible();
  await page.goto('/explore?intent=no-call');
  await page.getByRole('tab', { name: 'list view', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search routes', exact: true }).fill('Milford Beach PA');
  await expect(page.getByRole('button', { name: /^See all 2 routes: Delaware River, .*Milford/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^See all 2 routes: Delaware River, .*Other Park/ })).toHaveCount(0);
  await page.goto('/trips');
  await page.getByRole('button', { name: 'Choose a route', exact: true }).click();
  await input.fill('Milford Beach PA');
  await expect(page.getByRole('button', { name: /^Choose Delaware River: .*Milford/ })).toBeVisible();
});

test('Green River KY finds Kentucky from Today, Saved, Explore and Trips', async ({ page }) => {
  const rivers = ['Kentucky', 'Utah'].map((state, i) => ({
    ...fixture.result,
    river: { ...fixture.result.river, name: 'Green River', state, reach: i ? 'Rocky to Utah' : 'Dennison Ferry to Green River Ferry',
      slug: 'green-' + i, riverId: 'green-' + i, difficulty: 'easy' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA route' },
    liveData: { overall: 'stale', summary: 'QA' },
  }));
  await page.addInitScript(records => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 45.08, longitude: -93.2, label: 'Test city', source: 'search' }));
    localStorage.setItem('paddletoday:account-backup-invitation-shown:v1', '1');
    localStorage.setItem('paddletoday:saved-rivers', JSON.stringify(records));
  }, rivers.map(({ river }) => ({ slug: river.slug, name: river.name, reach: river.reach, savedAt: new Date().toISOString() })));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfill = await installMobileBoardFixtures(page, rivers);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: { rivers } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Search for a river or route', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Search rivers and routes' });
  for (const q of ['Green River KY', 'Green River, KY', 'Green River Kentucky']) {
    await input.fill(q);
    await expect(page.getByRole('button', { name: /^View Green River: Dennison/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^View Green River: Rocky/ })).toHaveCount(0);
  }
  await page.goto('/saved');
  await page.getByRole('button', { name: 'Search saved routes' }).click();
  await page.getByRole('textbox', { name: 'Search saved routes' }).fill('Green River, KY');
  await expect(page.getByText('Showing 1 of 2 saved routes.', { exact: true })).toBeVisible();
  await page.goto('/explore?intent=no-call');
  await page.getByRole('tab', { name: 'list view', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search routes', exact: true }).fill('Green River KY');
  await expect(page.getByRole('button', { name: /^Open route: Green River, Dennison/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Open route: Green River, Rocky/ })).toHaveCount(0);
  await page.goto('/trips');
  await page.getByRole('button', { name: 'Choose a route', exact: true }).click();
  await input.fill('Green River KY');
  await expect(page.getByRole('button', { name: /^Choose Green River: Dennison/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Choose Green River: Rocky/ })).toHaveCount(0);
});
