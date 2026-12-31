import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };
import { installMobileBoardFixtures } from './mobile-board-fixtures';

test('a saved 50-mile Explore filter makes a 50-mile request on first load', async ({ page }) => {
  const { latitude, longitude } = fixture.result.river;
  await page.addInitScript(({ latitude, longitude }) => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude, longitude, label: 'Test city', source: 'search' }));
    localStorage.setItem('paddletoday:explore-preferences:v4', JSON.stringify({ viewMode: 'list', filters: {
      sort: 'best', query: '', state: '', difficulty: 'any', routeType: 'all', status: 'any',
      rating: 'any', distance: '50', paddleTime: 'any', paddleLength: 'any', camping: 'any',
    } }));
  }, { latitude, longitude });
  const fulfillMobile = await installMobileBoardFixtures(page);
  const scopes: string[] = [];
  await page.route('**/api/mobile/explore.json**', route => {
    scopes.push(new URL(route.request().url()).searchParams.get('radiusMiles') ?? '');
    return fulfillMobile(route, { json: { rivers: [{ ...fixture.result,
      summary: { shortExplanation: 'Local route' }, liveData: { overall: 'stale' } }] } });
  });
  await page.goto('/explore');
  await page.getByRole('button', { name: /^Change planning location/ }).click();
  await expect(page.getByRole('button', { name: 'Within 50 mi · Search nationwide' })).toBeVisible();
  expect(scopes).toEqual(['50']);
});

for (const distance of ['any', '100', 'missing'] as const) {
  test(`nearby discovery and nationwide expansion with ${distance} distance or origin`, async ({ page }) => {
    await page.addInitScript(distance => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      if (distance !== 'missing') localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 45, longitude: -92.8, label: 'Border city', source: 'search' }));
      localStorage.setItem('paddletoday:explore-preferences:v4', JSON.stringify({ viewMode: 'list', filters: {
        sort: 'best', query: '', state: '', difficulty: 'any', routeType: 'all', status: 'any',
        rating: 'any', distance: distance === 'missing' ? '50' : distance, paddleTime: 'any', paddleLength: 'any', camping: 'any',
      } }));
    }, distance);
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    const fulfillMobile = await installMobileBoardFixtures(page);
    const scopes: URLSearchParams[] = [];
    const rivers = [
      ['Minnesota Border', 'Minnesota', 45, -92.9],
      ['Wisconsin Border', 'Wisconsin', 45, -92.7],
      ['Distant Canyon', 'Arizona', 35, -112],
    ].map(([name, state, latitude, longitude], index) => ({ ...fixture.result,
      river: { ...fixture.result.river, slug: `scope-${index}`, riverId: `scope-${index}`, name, state, latitude, longitude, difficulty: 'easy' },
      summary: { gaugeNow: 'QA reading', shortExplanation: 'QA fixture.' },
      liveData: { overall: 'stale', summary: 'Check current conditions.' },
    }));
    await page.route('**/api/mobile/explore.json**', route => {
      scopes.push(new URL(route.request().url()).searchParams);
      return fulfillMobile(route, { json: { rivers } } as Parameters<typeof fulfillMobile>[1]);
    });
    await page.goto('/explore');
    await expect(page.getByRole('button', { name: /^Open route: Minnesota Border,/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Open route: Wisconsin Border,/ })).toBeVisible();
    if (distance === 'missing') {
      await expect(page.getByRole('button', { name: /^Open route: Distant Canyon,/ })).toBeVisible();
      await page.getByRole('button', { name: /^Change planning location/ }).click();
      await expect(page.getByRole('button', { name: 'Use my current location' })).toBeVisible();
      await expect(page.getByText('Within 50 mi')).toHaveCount(0);
      return;
    }
    const miles = distance === 'any' ? '300' : distance;
    await expect(page.getByRole('button', { name: /^Open route: Distant Canyon,/ })).toHaveCount(0);
    expect(scopes[0].get('radiusMiles')).toBe(miles);
    expect(scopes[0].has('state')).toBe(false);
    const search = page.getByRole('textbox', { name: 'Search routes', exact: true });
    await search.fill('Distant Canyon');
    if (distance === '100') {
      await expect(page.getByText('No matching routes')).toBeVisible();
      await page.getByRole('button', { name: /^Change planning location/ }).click();
      await page.getByRole('button', { name: 'Search nationwide', exact: true }).click();
      await expect(page.getByRole('button', { name: /^Open route: Distant Canyon,/ })).toBeVisible();
      await page.getByRole('button', { name: /^Change planning location/ }).click();
      await page.getByRole('button', { name: 'Show nearby routes', exact: true }).click();
      await expect(page.getByText('No matching routes')).toBeVisible();
      await search.fill('');
    } else {
      await expect(page.getByRole('button', { name: /^Open route: Distant Canyon,/ })).toBeVisible();
      expect([...scopes.at(-1)!.keys()].filter(key => key !== 'conditions')).toEqual([]);
      await search.fill('');
    }
    await page.getByRole('button', { name: /^Change planning location/ }).click();
    await page.getByRole('button', { name: `Within ${miles} mi · Search nationwide`, exact: true }).click();
    await expect(page.getByRole('button', { name: /^Open route: Distant Canyon,/ })).toBeVisible();
    await page.getByRole('button', { name: /^Change planning location/ }).click();
    await page.getByRole('button', { name: 'Show nearby routes', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Open route: Distant Canyon,/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Open route: Wisconsin Border,/ })).toBeVisible();
  });
}
