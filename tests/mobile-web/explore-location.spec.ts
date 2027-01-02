import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('state browsing keeps the original city until a visitor chooses a start and can restore it', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ label: 'Hastings, Minnesota', source: 'search', latitude: 44.7, longitude: -92.85 }));
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: { rivers: [] } }));
  await page.route('https://geocoding-api.open-meteo.com/**', route => route.fulfill({ json: { results: [
    { name: 'Gainesville', admin1: 'Georgia', latitude: 34.3, longitude: -83.8 },
    { name: 'Gainesville', admin1: 'Florida', latitude: 29.65, longitude: -82.32 },
  ] } }));
  await page.goto('/explore?state=Florida');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const old = button('Change planning location, Hastings, Minnesota');
  await expect(old).toContainText('Drive from Hastings');
  await old.click();
  await page.getByRole('textbox', { name: 'City, state, or ZIP code' }).fill('Gainesville');
  await button('Use this location').click();
  await expect(page.getByRole('button', { name: /^Use Gainesville/ }).first()).toContainText('Florida');
  await button('Use Gainesville, Florida').click();
  const away = button('Change planning location, Gainesville, Florida');
  await expect(away).toContainText('Florida');
  await expect(away).toContainText('Drive from Gainesville');
  await page.getByRole('tab', { name: 'list view' }).click();
  await away.click();
  await button('Back to Hastings, Minnesota').click();
  await expect(old).toContainText('Within 100 mi');
  await expect(old).not.toContainText('Florida');
});

test('Explore focuses a saved planning city without replacing it with GPS', async ({ page }) => {
  const location = { latitude: 46.78, longitude: -92.1, label: 'Duluth', source: 'search' };
  await page.addInitScript((location) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify(location));
    (window as unknown as { gpsCalls: number }).gpsCalls = 0;
    Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: async () => ({ state: 'granted' }) });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: (success: PositionCallback, _failure: PositionErrorCallback, options: PositionOptions) => {
      if (!options.enableHighAccuracy || options.maximumAge !== 0) throw new Error('Expected a fresh high-accuracy request');
      success({ coords: { latitude: 41.97, longitude: -91.66, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition);
      (window as unknown as { gpsCalls: number }).gpsCalls += 1;
    } });
  }, location);
  const generatedAt = new Date().toISOString();
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { generatedAt, rivers: [{
    ...fixture.result, generatedAt, readiness: { status: 'ready', label: 'Ready', reason: 'QA fixture' },
    summary: { shortExplanation: 'QA fixture', gaugeNow: 'QA reading' },
    liveData: { overall: 'live', summary: 'Fixture', gaugeState: 'live', weatherState: 'live' },
  }] } }));
  await page.goto('/explore');
  const controls = page.getByRole('button', { name: 'Change planning location, Duluth' });
  await expect(controls).toHaveText(/Duluth/);
  await controls.press('Space');
  await expect(page.getByText('Set your planning location')).toBeVisible();
  await page.getByRole('button', { name: 'Close location search' }).click();
  await expect(page.getByRole('button', { name: 'Show all rivers' })).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { gpsCalls: number }).gpsCalls)).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!))).toEqual(location);
  const locate = page.getByRole('button', { name: 'Locate me', exact: true });
  const cityBox = (await controls.boundingBox())!;
  const locateBox = (await locate.boundingBox())!;
  expect(cityBox.x + cityBox.width).toBeLessThanOrEqual(locateBox.x);
  await locate.click();
  await expect(page.getByRole('button', { name: 'Plan from here' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!))).toEqual(location);
  const marker = page.getByTestId('projected-map-origin');
  await expect(marker).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => {
    const box = await marker.boundingBox();
    return box && Math.round(box.x + box.width / 2);
  }).toBe(Math.round(page.viewportSize()!.width / 2));
  await page.getByRole('button', { name: 'Plan from here' }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:user-location')!).latitude)).toBe(41.97);
});

test('Explore has one location prompt with pending and failed retry states', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    const state = window as unknown as { gpsCalls: number; failGps: () => void };
    state.gpsCalls = 0;
    Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: async () => ({ state: 'granted' }) });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { configurable: true, value: (_success: PositionCallback, failure: PositionErrorCallback) => {
      state.gpsCalls += 1;
      state.failGps = () => failure({ code: 2, message: 'QA unavailable' } as GeolocationPositionError);
    } });
  });
  const generatedAt = new Date().toISOString();
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { generatedAt, rivers: [{
    ...fixture.result, generatedAt, readiness: { status: 'ready', label: 'Ready', reason: 'QA fixture' },
    summary: { shortExplanation: 'QA fixture', gaugeNow: 'QA reading' },
    liveData: { overall: 'live', summary: 'Fixture', gaugeState: 'live', weatherState: 'live' },
  }] } }));
  await page.goto('/explore');
  await expect(page.getByRole('button', { name: /^Focus (nearest rivers|rivers near)/ })).toHaveCount(0);
  const focus = page.getByRole('button', { name: 'Locate me', exact: true });
  await focus.press('Space');
  const finding = page.getByRole('button', { name: 'Finding location', exact: true });
  await expect(finding).toBeDisabled();
  await expect(finding).toHaveAttribute('aria-busy', 'true');
  await finding.dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => (window as unknown as { gpsCalls: number }).gpsCalls)).toBe(1);
  await page.evaluate(() => (window as unknown as { failGps: () => void }).failGps());
  await expect(page.getByText('Location unavailable · Retry', { exact: true })).toBeVisible();
  const retry = page.getByRole('button', { name: 'Location unavailable · Retry', exact: true });
  await expect(retry).toBeEnabled();
  await retry.press('Space');
  await expect.poll(() => page.evaluate(() => (window as unknown as { gpsCalls: number }).gpsCalls)).toBe(2);
  await page.evaluate(() => (window as unknown as { failGps: () => void }).failGps());
});

test('reset clears retained Skip and radius filters and choosing a city closes Explore search', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({
      latitude: 44.98, longitude: -93.26, label: 'Minneapolis', source: 'search',
    }));
    localStorage.setItem('paddletoday:explore-preferences:v4', JSON.stringify({ viewMode: 'map', filters: {
      sort: 'best', query: '', state: '', difficulty: 'any', routeType: 'all', status: 'skip',
      rating: 'any', distance: '100', paddleTime: 'any', paddleLength: 'any', camping: 'any',
    } }));
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfill = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfill(route, { json: { rivers: [] } }));
  await page.route('https://geocoding-api.open-meteo.com/**', route => route.fulfill({ json: { results: [
    { name: 'Cedar Rapids', admin1: 'Iowa', latitude: 41.98, longitude: -91.67 },
    { name: 'Cedar Rapids', admin1: 'Nebraska', latitude: 41.56, longitude: -98.14 },
  ] } }));
  await page.goto('/explore');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('2 active filters')).toContainText('Skip');
  await expect(button('2 active filters')).not.toContainText('+1');
  await expect(button('Change planning location, Minneapolis')).toContainText('Within 100 mi');
  await expect(button('Within 100 mi · Search nationwide')).toHaveCount(0);
  await button('Change planning location, Minneapolis').click();
  await expect(button('Drive distance 100 mi')).toHaveAttribute('aria-pressed', 'true');
  await button('Close location search').click();
  await page.screenshot({ path: `tmp/toolbar-${page.viewportSize()!.width}.png` });
  await button('2 active filters').click();
  await button('Easy').click();
  await button('Under 3h').click();
  await page.getByRole('button', { name: /^(?:Show routes|Apply filters)$/ }).click();
  await expect(button('4 active filters')).toContainText('Skip +2');
  await page.getByRole('tab', { name: 'list view' }).click();
  await expect(button('4 active filters')).toContainText('Skip +2');
  await expect(button('Change planning location, Minneapolis')).toContainText('Within 100 mi');
  await button('4 active filters').click();
  await button('Clear filters').click();
  await page.getByRole('button', { name: /^(?:Show routes|Apply filters)$/ }).click();
  await expect(button('Filters')).toBeVisible();
  await expect(button('Change planning location, Minneapolis')).not.toContainText('Within 100 mi');
  await expect(button('Reset all Explore filters')).toHaveCount(0);
  await button('Change planning location, Minneapolis').click();
  const city = page.getByRole('textbox', { name: 'City, state, or ZIP code' });
  await city.fill('Cedar Rapids');
  await button('Use this location').click();
  await button('Use Cedar Rapids, Iowa').click();
  await expect(button('Change planning location, Cedar Rapids, Iowa')).toBeVisible();
  await expect(city).toBeHidden();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:explore-preferences:v4')!).filters))
    .toMatchObject({ status: 'any', distance: 'any' });
});
