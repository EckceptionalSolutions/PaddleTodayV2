import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
});

test('route pages retain every published note and agree on camping and hazard labels', async ({ page }) => {
  const { river } = fixture.result;
  const watchFor = ['Dam', 'Low water', 'Debris', 'Construction', 'Private banks and a low-water crossing.', 'Final hazard.'];
  const accessCaveats = ['Parking', 'Bridge', 'Launch', 'Traffic', 'Check water-quality advisories.', 'Last landing note.'];
  const logistics = { ...river.logistics, watchFor, accessCaveats, campingClassification: 'nearby_basecamp',
    camping: 'No on-route camping is documented. Verify nearby campgrounds separately.' };
  const safetyProfile = { ...river.safetyProfile, riskLevel: 'advanced' };
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...river, logistics, safetyProfile } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText('Advanced hazards', { exact: true })).toBeVisible();
  await expect(page.getByText('Check nearby sites', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(logistics.camping, { exact: true })).toBeVisible();
  for (const note of watchFor) await expect(page.getByText(note, { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  for (const note of accessCaveats) await expect(page.getByText(note, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Check nearby sites', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Camp nearby', { exact: true })).toHaveCount(0);
});

test('a saved route snapshot does not advertise a fresh call', async ({ page }) => {
  const { river } = fixture.result;
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00Z'));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, snapshotStatus: 'stale', result: { ...fixture.result, readiness: {
      status: 'verify', label: 'Verify', reason: 'Last recorded warning.',
    } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText('Last recorded caution: Last recorded warning.', { exact: true })).toBeVisible();
  await expect(page.getByText('Current score unavailable', { exact: true })).toBeVisible();
  await expect(page.getByText(/^(Watch closely|Paddle today|Live readings)$/)).toHaveCount(0);
});

test('a narrow screen offers direct access without losing the reach or the selected section', async ({ page }) => {
  const { river } = fixture.result;
  await page.setViewportSize({ width: 320, height: 640 });
  const name = 'South Fork American River';
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...river, name } },
  } }));
  await page.goto('/river/' + river.slug);
  const jump = page.getByRole('button', { name: 'Jump to route access' });
  await expect(jump).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('route-detail-title')).toHaveText(river.reach);
  const header = await page.getByRole('heading', { name, exact: true }).boundingBox();
  expect(header!.x + header!.width).toBeLessThanOrEqual((await jump.boundingBox())!.x);
  await jump.press('Enter');
  await expect(page.getByRole('heading', { name: 'Route logistics' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Show Access section' }).first()).toHaveAttribute('aria-pressed', 'true');
});

test('planning pages keep proxy limits above actions and weather and sources in Today', async ({ page }) => {
  const { river } = fixture.result;
  const estimatedPaddleTime = 'About 4 hours plus additional time for scouting and portages.';
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...river, scoreEligibility: 'planning', estimatedPaddleTime } },
  } }));
  await page.goto('/river/' + river.slug);
  await expect(page.getByText(/Proxy gauge only.*Verify conditions locally/)).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Set route alert' })).toHaveCount(0);
  await expect(page.getByText(/^Score [0-9]/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open source gauge' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Why proxy routes are not scored' })).toBeVisible();
  await expect(page.getByText('Paddle time: ' + estimatedPaddleTime, { exact: true })).toBeVisible();
});
