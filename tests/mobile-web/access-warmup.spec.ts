import { expect, test, type Page } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

const { river } = fixture.result;
const accessButton = (page: Page) => page.getByRole('button', { name: 'Show Access section', exact: true }).first();

async function visit(page: Page, slug = river.slug, failFirst = false) {
  let requests = 0;
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route(`**/api/rivers/${slug}.json`, route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...river, slug } },
  } }));
  await page.route(`**/api/rivers/${slug}/geometry.json`, route => {
    requests++;
    if (failFirst && requests === 1) return route.fulfill({ status: 503, json: { error: 'offline' } });
    return route.fulfill({ json: { routeId: slug, geometry: {
      type: 'LineString', coordinates: river.accessPoints.map(point => [point.longitude, point.latitude]),
    } } });
  });
  await page.goto(`/river/${slug}`);
  await expect(accessButton(page)).toBeVisible();
  return () => requests;
}

test('Today warms one outline and Access reuses it across tab changes', async ({ page }) => {
  const requests = await visit(page);
  await expect.poll(requests).toBe(1);
  for (let i = 0; i < 2; i++) {
    await accessButton(page).click();
    await expect(page.getByRole('button', { name: /^Select Put-in, currently / })).toBeVisible();
    await page.getByRole('button', { name: 'Show Today section', exact: true }).first().click();
  }
  expect(requests()).toBe(1);
});

test('failed warmup can retry when the paddler opens Access', async ({ page }) => {
  const requests = await visit(page, river.slug, true);
  await expect.poll(requests).toBe(1);
  await accessButton(page).click();
  await expect.poll(requests).toBe(2);
});

test('withdrawn outlines are never requested by Today or Access', async ({ page }) => {
  const requests = await visit(page, 'milwaukee-river-thiensville-badger-meter');
  await page.waitForTimeout(1700);
  await accessButton(page).click();
  await expect(page.getByRole('button', { name: /^Select Put-in, currently / })).toBeVisible();
  expect(requests()).toBe(0);
});
