import { test, expect } from '@playwright/test';
import { installMobileBoardFixtures } from './mobile-board-fixtures';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('a guest without a location can browse and open a route with no current call', async ({ page }) => {
  const river = {
    ...fixture.result,
    summary: { gaugeNow: 'Unavailable', shortExplanation: 'Gauge reading unavailable.' },
    readiness: { status: 'withheld', label: 'Withheld', reason: 'Gauge reading unavailable.' },
    liveData: { overall: 'stale', summary: 'Gauge reading unavailable.' },
  };
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [river] } }));
  await page.route(`**/api/rivers/${river.river.slug}.json*`, route => route.fulfill({ json: { ...fixture, result: river } }));
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Browse all routes', exact: true }).click();
  await expect(page).toHaveURL(/\/explore(?:\?|$)/);
  expect(await page.evaluate(() => localStorage.getItem('paddletoday:user-location'))).toBeNull();
  await page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ }).press('Enter');
  await expect(page.getByText('Gauge reading unavailable.')).toBeVisible();
  await page.getByRole('button', { name: /^Open route: Rice Creek/ }).click();
  await expect(page).toHaveURL(new RegExp(`/river/${river.river.slug}(?:\\?|$)`));
});

for (const mode of ['analytics', 'progress']) {
  test(`welcome recovers from ${mode} storage failure`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript((mode) => {
      localStorage.setItem('qa:fail-storage', '1');
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        const target = mode === 'analytics' ? 'first-route-open-pending' : 'welcome-completed';
        if (localStorage.getItem('qa:fail-storage') === '1' && key.includes(target)) {
          throw new Error('QA storage unavailable');
        }
        return original.call(this, key, value);
      };
    }, mode);
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline', message: 'Offline test' } }));
    await page.goto('/welcome');
    const proceed = page.getByRole('button', { name: 'Browse all routes', exact: true });
    await proceed.click();
    if (mode === 'progress') {
      await expect(page.getByText("Couldn't save your choice. Please try again.")).toBeVisible();
      await expect(proceed).toBeEnabled();
      await page.evaluate(() => localStorage.removeItem('qa:fail-storage'));
      await proceed.click();
    }
    await expect(page).toHaveURL(/\/explore(?:\?|$)/);
    expect(errors).toEqual([]);
  });
}

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test('guest tabs and search remain usable at ' + size.width, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    const row = { ...fixture.result, summary: { shortExplanation: 'QA', gaugeNow: 'QA' } };
    const fulfill = await installMobileBoardFixtures(page, [row]);
    await page.route('**/api/mobile/summary.json**', route => fulfill(route, { json: { rivers: [row] } }));
    await page.route('**/api/rivers/' + row.river.slug + '.json**', route => route.fulfill({ json: fixture }));
    await page.goto('/');
    const search = page.getByRole('button', { name: 'Search for a river or route', exact: true });
    await expect(search).toBeInViewport({ ratio: 1 });
    for (const label of ['Today', 'Explore', 'Weekend', 'Saved', 'Trips', 'More']) {
      const text = page.getByRole('tab').getByText(label, { exact: true });
      await expect(text).toBeVisible();
      expect(await text.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    const tabs = await page.getByRole('tab').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width));
    expect(tabs).toHaveLength(6);
    expect(Math.max(...tabs) - Math.min(...tabs)).toBeLessThan(1);
    await page.screenshot({ path: 'tmp/guest-' + size.width + '.png' });
    await search.click();
    const input = page.getByRole('textbox', { name: 'Search rivers and routes' });
    await input.fill('Rice Creek');
    await page.getByRole('button', { name: /^View Rice Creek:/ }).click();
    await expect(page.getByTestId('route-detail-title')).toBeVisible();
    await page.goBack();
    await search.click();
    await expect(input).toHaveValue('Rice Creek');
    expect(await page.evaluate(() => localStorage.getItem('paddletoday:user-location'))).toBeNull();
  });
}

test('Welcome uses a city without GPS and opens Today with that choice', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: { rivers: [] } }));
  await page.route('https://geocoding-api.open-meteo.com/**', route => route.fulfill({ json: {
    results: [{ latitude: 45.755, longitude: -93.654, name: 'Milaca', admin1: 'Minnesota' }],
  } }));
  await page.goto('/welcome');
  await expect(page.getByText('SAMPLE ROUTE')).toBeVisible();
  const nearby = page.getByRole('button', { name: 'Find nearby routes' });
  await expect(nearby).toBeInViewport({ ratio: 1 });
  await nearby.click();
  await page.getByRole('button', { name: 'Close location search' }).click();
  expect(await page.evaluate(() => localStorage.getItem('paddletoday:welcome-completed:v1'))).toBeNull();
  await nearby.click();
  await page.getByRole('textbox', { name: 'City, state, or ZIP code' }).fill('Milaca');
  await page.getByRole('button', { name: 'Use this location' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: 'Search for a river or route' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!)))
    .toMatchObject({ label: 'Milaca, Minnesota', source: 'search' });
  expect(await page.evaluate(() => localStorage.getItem('paddletoday:welcome-choice:v1'))).toBe('guest');
});

test('Welcome requests GPS only on demand and keeps browsing available after denial', async ({ page }) => {
  await page.addInitScript(() => {
    const deny = (_ok: PositionCallback, fail: PositionErrorCallback) => {
      sessionStorage.setItem('qa:asked-for-gps', '1');
      fail({ code: 1, message: 'Permission denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
    };
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: deny });
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503 }));
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Find nearby routes' }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('qa:asked-for-gps'))).toBeNull();
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await expect(page.getByRole('dialog').getByText(/Location access is off|Location unavailable/)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'City, state, or ZIP code' })).toBeEditable();
  await page.getByRole('button', { name: 'Close location search' }).click();
  await page.getByRole('button', { name: 'Browse all routes' }).click();
  await expect(page).toHaveURL(/\/explore(?:\?|$)/);
  expect(await page.evaluate(() => localStorage.getItem('paddletoday:user-location'))).toBeNull();
});

test('an explicit device location choice opens Today and persists the fix', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 45.755, longitude: -93.654, accuracy: 50 });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Find nearby routes' }).click();
  expect(await page.evaluate(() => localStorage.getItem('paddletoday:user-location'))).toBeNull();
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await expect(page).toHaveURL('/');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!)))
    .toMatchObject({ latitude: 45.755, longitude: -93.654, source: 'device' });
});
