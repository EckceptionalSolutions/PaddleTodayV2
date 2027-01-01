import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

for (const routeCount of [1, 2]) {
  test(`compact preview keeps navigation and warnings visible for ${routeCount} routes`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
    const reason = 'Coverage is limited. Check current sources and access conditions before planning this paddle.';
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    const fulfillMobile = await installMobileBoardFixtures(page);
    await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: Array.from({ length: routeCount }, (_, index) => ({ ...fixture.result,
      river: { ...fixture.result.river, slug: `qa-route-${index}`, difficulty: 'easy' },
      readiness: { status: 'withheld', label: 'Withheld', reason },
      summary: { gaugeNow: 'QA', shortExplanation: reason }, liveData: { overall: 'stale', summary: reason },
    })) } }));
    await page.goto('/explore?intent=no-call');
    const search = page.getByRole('textbox', { name: 'Search routes', exact: true });
    await expect(search).toBeVisible();
    expect((await search.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ }).first().press('Enter');
    const summary = page.getByText(reason);
    await expect(summary).toBeVisible();
    const tabs = page.getByRole('tablist').filter({ has: page.getByRole('tab', { name: 'Today', exact: true }) });
    expect((await summary.boundingBox())!.y + (await summary.boundingBox())!.height).toBeLessThanOrEqual((await tabs.boundingBox())!.y);
    const selected = page.getByRole('button', { name: 'Center selected route' });
    await expect(selected).toBeVisible();
    await expect(page.getByRole('button', { name: /^Open route: Rice Creek,/ })).toBeInViewport({ ratio: 1 });
    if (routeCount === 2) await expect(page.getByRole('button', { name: 'See all 2 Rice Creek routes' })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `tmp/explore-peek-${routeCount}.png` });
    await expect(page.getByRole('button', { name: 'Expand route drawer' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Next route' })).toHaveCount(routeCount === 2 ? 1 : 0);
    const close = page.getByRole('button', { name: 'Close route preview' });
    const box = (await close.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole('button', { name: /^Rice Creek, Selected/ }).first()).toBeVisible();
    await page.screenshot({ path: `tmp/explore-drawer-${routeCount}-routes-${page.viewportSize()!.width}.png` });
    if (routeCount === 2) await expect(page.getByText('See all 2 routes', { exact: false })).toBeVisible();
    await close.click();
    await page.getByRole('tab', { name: 'list view' }).click();
    const card = page.getByRole('button', { name: routeCount === 2 ? /^See all 2 routes: Rice Creek/ : /^Open route: Rice Creek/ });
    await expect(card).toContainText(reason);
    await expect(card.getByText('See all 2 routes', { exact: true })).toHaveCount(routeCount === 2 ? 1 : 0);
    if (routeCount === 2) {
      await card.click();
      await expect(page).toHaveURL(/\/river-hub\//);
    }
  });
}

test('Explore preview keeps actions and route facts reachable on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 320 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { rivers: [{ ...fixture.result,
    river: { ...fixture.result.river, difficulty: 'easy' },
    summary: { gaugeNow: 'QA', shortExplanation: 'QA fixture' }, liveData: { overall: 'stale', summary: 'QA' },
  }] } }));
  await page.goto('/explore?intent=no-call');
  await page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ }).press('Enter');
  await page.screenshot({ path: `tmp/explore-short-${page.viewportSize()!.width}.png` });
  const open = page.getByRole('button', { name: /^Open route: Rice Creek/ });
  await expect(open).toBeInViewport({ ratio: 1 });
  const tabs = page.getByRole('tablist').filter({ has: page.getByRole('tab', { name: 'Today', exact: true }) });
  expect((await open.boundingBox())!.y + (await open.boundingBox())!.height).toBeLessThanOrEqual((await tabs.boundingBox())!.y);
  const reach = page.getByText(fixture.result.river.reach, { exact: true }).last();
  await reach.scrollIntoViewIfNeeded();
  await expect(reach).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Close route preview', exact: true }).click();
  await expect(open).toBeHidden();
});

test('a stale map keeps refresh available on a selected route until conditions recover', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  let stale = true;
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: {
    generatedAt: new Date().toISOString(), snapshotStatus: stale ? 'stale' : 'fresh',
    rivers: [{ ...fixture.result, generatedAt: new Date().toISOString(), river: { ...fixture.result.river, difficulty: 'easy' },
      readiness: { status: 'withheld', label: 'Withheld', reason: 'Coverage is limited.' },
      summary: { gaugeNow: 'QA', shortExplanation: 'QA fixture' }, liveData: { overall: 'stale', summary: 'QA' } }],
  } }));
  await page.goto('/explore?intent=no-call');
  await expect(page.getByText('Update needed', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ }).first().press('Enter');
  const refresh = page.getByRole('button', { name: 'Update needed · Refresh' });
  await expect(refresh).toBeInViewport({ ratio: 1 });
  stale = false;
  await refresh.click();
  await expect(refresh).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Close route preview' })).toBeVisible();
});
