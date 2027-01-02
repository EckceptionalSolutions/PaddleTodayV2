import { installMobileBoardFixtures } from './mobile-board-fixtures';
import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('Full day excludes minute-based and mixed-unit short routes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const examples = [
    ['minute-route', 'Minute Creek', '30 to 90 minutes'],
    ['mixed-route', 'Mixed Creek', '2 hr 30 min to 4 hr'],
    ['day-route', 'Day Creek', '5 to 7 hours'],
  ];
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', (route) => fulfillMobile(route, { json: { rivers: examples.map(([slug, name, estimatedPaddleTime]) => ({
    ...fixture.result, score: 80, rating: 'Good',
    river: { ...fixture.result.river, slug, riverId: slug, name, estimatedPaddleTime, difficulty: 'easy', logistics: { campingClassification: 'none' } },
    summary: { gaugeNow: 'Check source', shortExplanation: 'QA fixture.' },
    liveData: { overall: 'stale', summary: 'Check current conditions.' },
  })) } }));
  await page.goto('/explore?intent=full-day');
  await expect(page.getByRole('button', { name: /^Day Creek,.*Call unavailable/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Minute Creek,/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Mixed Creek,/ })).toHaveCount(0);
});

test('Time away keeps a short candidate, excludes longer reaches and flags an unknown shuttle', async ({ page }) => {
  await page.addInitScript(river => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({
      latitude: river.latitude + 0.2, longitude: river.longitude, label: 'QA location', source: 'search',
    }));
  }, fixture.result.river);
  const examples = [
    ['minute-route', 'Minute Creek', '30 to 90 minutes'],
    ['mixed-route', 'Mixed Creek', '2 hr 30 min to 4 hr'],
    ['day-route', 'Day Creek', '5 to 7 hours'],
  ];
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  await page.route('**/api/mobile/{summary,explore}.json**', (route) => fulfillMobile(route, { json: { rivers: examples.map(([slug, name, estimatedPaddleTime]) => ({
    ...fixture.result, score: 80, rating: 'Good',
    river: { ...fixture.result.river, slug, riverId: slug, name, estimatedPaddleTime, difficulty: 'easy', logistics: { campingClassification: 'none' } },
    summary: { gaugeNow: 'Check source', shortExplanation: 'QA fixture.' },
    liveData: { overall: 'stale', summary: 'Check current conditions.' },
  })) } }));
  await page.goto('/explore?intent=time-budget');
  await expect(page.getByText('Drive each way', { exact: true })).toBeVisible();
  await expect(page.getByText('Total time away', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show 1 route', exact: true }).click();
  await expect(page.getByText(/left for shuttle, setup and breaks/)).toBeVisible();
  await expect(page.getByText('Minute Creek', { exact: true })).toBeVisible();
  await expect(page.getByText('Mixed Creek', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Day Creek', { exact: true })).toHaveCount(0);
});

test('First paddle keeps a reviewed short route and excludes a restricted landing and a Skip', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  const fulfillMobile = await installMobileBoardFixtures(page);
  const rivers = ['Park Creek', 'Private Creek', 'Skip Creek'].map((name, i) => ({
    ...fixture.result, generatedAt: new Date().toISOString(), winter: undefined,
    score: i === 2 ? 33 : 90, rating: i === 2 ? 'No-go' : 'Strong',
    confidence: { label: 'High', score: 90 }, readiness: { status: i === 2 ? 'skip' : 'ready' },
    river: { ...fixture.result.river, name, slug: 'route-' + i, riverId: 'route-' + i,
      difficulty: 'easy', routeType: 'recreational', estimatedPaddleTime: '1 to 2 hours',
      safetyProfile: { riskLevel: 'standard', hazards: [], reviewStatus: 'reviewed' },
      putIn: { name: 'City Park', latitude: 44, longitude: -93 },
      takeOut: { name: i === 1 ? 'Private ramp' : 'Bridge', latitude: 44.1, longitude: -93 } },
    liveData: { ...fixture.result.liveData, overall: 'live' }, summary: { gaugeNow: 'Test', shortExplanation: 'Test' },
  }));
  await page.route('**/api/mobile/{summary,explore}.json**', route => fulfillMobile(route, { json: { generatedAt: rivers[0].generatedAt, rivers } }));
  await page.goto('/explore?intent=first-paddle');
  await page.getByRole('button', { name: /Before you go · 4 checks/ }).click();
  await expect(page.getByText(/confirm permission at both landings/)).toBeVisible();
  await expect(page.getByText('Park Creek', { exact: true })).toBeVisible();
  await expect(page.getByText('Private Creek', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Skip Creek', { exact: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Search routes' }).fill('Skip Creek');
  await expect(page.getByText('No beginner matches today')).toBeVisible();
  await expect(page.getByText(/Skip Creek · Skip/)).toHaveCount(0);
  await page.getByRole('button', { name: 'See routes for another day' }).click();
  await expect(page.getByText(/Skip Creek · Skip/)).toBeVisible();
  await expect(page.getByText('0 routes', { exact: true })).toBeVisible();
});
