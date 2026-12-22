import { test, expect } from '@playwright/test';
import routeFixture from '../mobile-web/fixtures/route-detail.json' with { type: 'json' };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json*', route => route.fulfill({ json: routeFixture }));
});

test('shared route offers an app handoff and preserves access choices on the website', async ({ page }) => {
  await page.goto('/rivers/rice-creek-peltier-to-long-lake/?putin=baldwin-lake&takeout=old-highway-8&openApp=1');
  const panel = page.getByRole('region', { name: 'Open shared route', exact: true });
  await expect(panel).toBeVisible();
  const open = panel.getByRole('link', { name: 'Open PaddleToday', exact: true });
  const destination = new URL((await open.getAttribute('href'))!);
  expect(destination.protocol).toBe('paddletoday:');
  expect(destination.host).toBe('river');
  expect(destination.pathname).toBe('/rice-creek-peltier-to-long-lake');
  expect(destination.searchParams.get('putin')).toBe('baldwin-lake');
  expect(destination.searchParams.get('takeout')).toBe('old-highway-8');
  expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await panel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `tmp/route-app-handoff-${page.viewportSize()!.width}.png` });
  await panel.getByRole('link', { name: 'Continue on the website', exact: true }).click();
  await expect(panel).toBeHidden();
  const current = new URL(page.url());
  expect(current.searchParams.has('openApp')).toBe(false);
  expect(current.searchParams.get('putin')).toBe('baldwin-lake');
  expect(current.searchParams.get('takeout')).toBe('old-highway-8');
});

test('editing a shared trip updates the app, browser and social links before continuing', async ({ page }) => {
  await page.goto('/rivers/rice-creek-peltier-to-long-lake/?putin=baldwin-lake&takeout=lexington-avenue&openApp=1&utm_source=club#access-plan');
  const start = page.locator('[data-access-putin]');
  const end = page.locator('[data-access-takeout]');
  await expect(end).toHaveValue('lexington-avenue');
  await page.locator('.river-access-planner-disclosure > summary').click();
  await end.selectOption('old-highway-8');
  await start.selectOption('aqua-lane');

  const app = new URL((await page.locator('[data-open-native-route]').getAttribute('href'))!);
  const website = new URL((await page.locator('[data-continue-route]').getAttribute('href'))!);
  const facebook = new URL((await page.locator('[data-share-facebook]').getAttribute('href'))!);
  const x = new URL((await page.locator('[data-share-x]').getAttribute('href'))!);
  const posted = new URL(x.searchParams.get('text')!.split('\n').at(-1)!);
  for (const link of [app, website, posted, new URL(facebook.searchParams.get('u')!)]) {
    expect.soft(link.searchParams.get('putin')).toBe('aqua-lane');
    expect.soft(link.searchParams.get('takeout')).toBe('old-highway-8');
  }
  expect([...app.searchParams.keys()]).toEqual(['putin', 'takeout']);
  expect(website.searchParams.has('openApp')).toBe(false);
  expect(website.searchParams.get('utm_source')).toBe('club');
  expect(website.hash).toBe('#access-plan');
  expect(posted.searchParams.get('utm_source')).toBe('share_card');
  await page.locator('[data-continue-route]').click();
  await expect(page.locator('[data-route-app-handoff]')).toBeHidden();
  await expect(start).toHaveValue('aqua-lane');
  await expect(end).toHaveValue('old-highway-8');
  const landing = routeFixture.result.river.accessPoints.find(point => point.id === 'old-highway-8')!;
  const directions = new URL((await page.locator('[data-access-takeout-directions]').getAttribute('href'))!);
  expect(directions.searchParams.get('destination')).toBe(`${landing.latitude},${landing.longitude}`);
});

test('resetting the full trip removes both landings from every handoff', async ({ page }) => {
  await page.goto('/rivers/rice-creek-peltier-to-long-lake/?putin=baldwin-lake&takeout=lexington-avenue&openApp=1#access-plan');
  await expect(page.locator('[data-access-putin]')).toHaveValue('baldwin-lake');
  await page.locator('.river-access-planner-disclosure > summary').click();
  await page.locator('[data-access-putin]').selectOption('peltier-lake');
  await page.locator('[data-access-takeout]').selectOption('long-lake');
  for (const name of ['open-native-route', 'continue-route', 'share-facebook', 'share-x']) {
    await expect(page.locator(`[data-${name}]`)).not.toHaveAttribute('href', /(?:putin|takeout)(?:=|%3D)/i);
  }
});
