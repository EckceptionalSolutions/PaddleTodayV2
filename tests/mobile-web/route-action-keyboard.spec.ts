import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('gauge evidence and Outlook alerts can be opened by keyboard', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    (window as any).openedEvidence = [];
    window.open = (url) => { (window as any).openedEvidence.push(String(url)); return null; };
  });
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  const source = 'https://example.org/qa-gauge';
  const graph = 'https://example.org/qa-graph';
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', route => route.fulfill({ json: { ...fixture, result: { ...fixture.result,
    river: { ...fixture.result.river, gaugeSource: { ...fixture.result.river.gaugeSource, detailUrl: source, hydrographUrl: graph } },
  } } }));
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  const sourceButton = page.getByRole('button', { name: 'Open gauge source', exact: true });
  const links = page.getByRole('button', { name: /^Gauge links/ });
  await expect(links).toHaveAttribute('aria-expanded', 'false');
  await expect(sourceButton).toHaveCount(0);
  await links.press('Enter');
  await expect(links).toHaveAttribute('aria-expanded', 'true');
  expect((await sourceButton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await sourceButton.press('Space');
  await page.getByRole('button', { name: 'Open gauge graph', exact: true }).press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).openedEvidence)).toEqual([
    source, graph,
  ]);
  await links.press('Space');
  await expect(sourceButton).toHaveCount(0);
  await page.getByRole('button', { name: 'Show Outlook section', exact: true }).first().click();
  await expect(page.getByText('Set a rating alert', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Manage this route’s alerts', exact: true }).press('Space');
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Route alerts', exact: true })).toBeVisible();
});

for (const kind of ['source', 'graph', 'identical'] as const) {
  test(`a single ${kind} destination opens directly with one gauge action`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      window.open = url => { localStorage.setItem('opened', String(url)); return null; };
    });
    const url = 'https://example.org/reading';
    const { river } = fixture.result;
    const gaugeSource = { ...river.gaugeSource, detailUrl: kind === 'graph' ? null : url, hydrographUrl: kind === 'source' ? null : url };
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: {
      ...fixture, result: { ...fixture.result, river: { ...river, gaugeSource } },
    } }));
    await page.goto('/river/' + river.slug);
    await expect(page.getByRole('button', { name: /^Gauge links/ })).toHaveCount(0);
    const action = page.getByRole('button', { name: /^Open gauge (source|graph)$/ });
    await expect(action).toHaveCount(1);
    await action.press('Enter');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('opened'))).toBe(url);
  });
}
