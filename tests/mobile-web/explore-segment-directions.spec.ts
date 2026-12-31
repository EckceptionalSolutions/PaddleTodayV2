import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('shortened Explore preview opens the route with its selected launch and landing', async ({ page }) => {
  const start = { ...fixture.result.river.accessPoints[0], mileFromStart: 0 };
  const launch = { ...fixture.result.river.accessPoints[3], mileFromStart: 10 };
  const end = { ...fixture.result.river.accessPoints.at(-1)!, mileFromStart: 13 };
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
  });
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', (route) => fulfillMobile(route, { json: { rivers: [{
    ...fixture.result,
    score: 80, rating: 'Good',
    river: { ...fixture.result.river, difficulty: 'easy', distanceLabel: '13 mi', estimatedPaddleTime: '6 hours',
      putIn: start, takeOut: end, accessPoints: [start, launch, end],
      segmentEdges: [{ fromId: start.id, toId: launch.id, status: 'verified' }, { fromId: launch.id, toId: end.id, status: 'verified' }],
    },
    summary: { gaugeNow: 'Check source', shortExplanation: 'QA fixture.' },
    liveData: { overall: 'stale', summary: 'Check current conditions.' },
  }] } }));
  await page.goto('/explore?intent=quick-float');
  await page.getByRole('button', { name: /^Rice Creek,.*Call unavailable/ }).press('Enter');
  await expect(page.getByText(launch.name + ' → ' + end.name, { exact: true })).toBeVisible();
  await expect(page.getByText(/^3.0 mi · /)).toBeVisible();
  await expect(page.getByText(/13 mi/)).toHaveCount(0);
  await page.getByRole('button', { name: /^Open route: Rice Creek/ }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('putin')).toBe(launch.id);
  expect(new URL(page.url()).searchParams.get('takeout')).toBe(end.id);
});
