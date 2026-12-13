import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('an older favorable Upper Salmon response shows seasonal access above the closed details', async ({ page }) => {
  const slug = 'salmon-river-stanley-sunbeam';
  const generatedAt = '2027-08-15T05:59:00Z';
  await page.clock.setFixedTime(new Date('2027-08-15T06:00:00Z'));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/' + slug + '.json**', route => route.fulfill({ json: {
    ...fixture, generatedAt, result: {
      ...fixture.result, generatedAt, rating: 'Good', score: 82,
      river: { ...fixture.result.river, slug, name: 'Salmon River', reach: 'Stanley to Sunbeam', state: 'Idaho' },
      readiness: { status: 'ready', label: 'Ready', reason: 'Favorable before midnight.' },
      gauge: { ...fixture.result.gauge, observedAt: generatedAt }, weather: { ...fixture.result.weather, observedAt: generatedAt },
    },
  } }));
  await page.goto('/river/' + slug);
  const summary = page.getByTestId('route-decision-summary');
  await expect(summary.getByRole('heading', { name: 'Why this call?', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(summary.getByText(/Mormon Bend.*0414-04-164/)).toBeInViewport({ ratio: 1 });
  await expect(summary.getByText('Favorable before midnight.')).toHaveCount(0);
  await expect(summary.getByRole('button', { name: 'Show call details' })).toHaveAttribute('aria-expanded', 'false');
  await page.screenshot({ path: 'tmp/sawtooth-skip-320.png' });
});
