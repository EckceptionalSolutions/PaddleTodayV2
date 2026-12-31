import { test, expect } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

test('route details open planning and start comparison with the current reach', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const { river } = fixture.result;
  const other = { ...fixture.result, river: { ...river, slug: 'other-reach', reach: 'Other reach' } };
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/' + river.slug + '.json', route => route.fulfill({ json: fixture }));
  await page.route('**/api/river-groups/rice-creek.json', route => route.fulfill({ json: {
    generatedAt: new Date().toISOString(), result: {
      group: { riverId: river.riverId, name: river.name, routeCount: 2, stateSummary: 'Minnesota', regions: [] },
      routes: [fixture.result, other],
    },
  } }));
  await page.goto('/river/' + river.slug);
  await page.getByRole('button', { name: 'More route actions' }).click();
  await page.getByRole('button', { name: 'Plan this route', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByLabel('Check-in date and time', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close prepare trip' }).click();
  await page.getByRole('button', { name: 'Compare 2 routes on ' + river.name }).click();
  await expect(page.getByRole('button', { name: 'Compare 1 selected routes' })).toBeDisabled();
  await page.getByRole('button', { name: 'Add to comparison: Other reach' }).click();
  await page.getByRole('button', { name: 'Compare 2 selected routes' }).click();
  await expect(sheet.getByText(river.reach, { exact: true }).first()).toBeVisible();
  await expect(sheet.getByText('Other reach', { exact: true }).first()).toBeVisible();
});

test('a mixed snapshot only hides calls for expired routes in the comparison', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  const generatedAt = new Date().toISOString();
  const routes = [1, 2, 3].map(n => ({
    ...fixture.result, generatedAt, score: 95, rating: 'Strong',
    winterValidUntil: n === 3 ? generatedAt : new Date(Date.now() + 600000).toISOString(),
    readiness: { status: 'ready', label: 'Ready', reason: 'Current reason ' + n },
    river: { ...fixture.result.river, slug: 'mixed-' + n, reach: 'Reach ' + n },
  }));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/river-groups/rice-creek.json', route => route.fulfill({ json: { generatedAt, result: {
    group: { riverId: 'rice-creek', name: 'Rice Creek', routeCount: routes.length, stateSummary: 'Minnesota', regions: ['Twin Cities'] }, routes,
  } } }));
  await page.goto('/river-hub/rice-creek');
  await expect(page.getByText('Saved conditions · update needed', { exact: true })).toHaveCount(1);
  const details = page.getByRole('button', { name: 'Score details: Reach 3', exact: true });
  await details.click();
  await expect(page.getByText(/The saved calculation started/)).toHaveCount(1);
  await expect(page.getByText(/Weather shifts it to .* today/)).toHaveCount(0);
  await details.click();
  const choose = (n: number) => page.getByRole('button', { name: 'Add to comparison: Reach ' + n, exact: true }).click();
  const compare = (n: number) => page.getByRole('button', { name: 'Compare ' + n + ' selected routes', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await choose(1);
  await choose(2);
  await compare(2);
  await expect(sheet.getByText('Current reason 1', { exact: true })).toBeVisible();
  await expect(sheet.getByText('Current reason 2', { exact: true })).toBeVisible();
  await expect(sheet.getByText(/Update needed|Saved conditions need an update/)).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Close comparison' }).click();
  await choose(3);
  await compare(3);
  await expect(sheet.getByText('Update needed', { exact: true })).toHaveCount(1);
  await expect(sheet.getByText(/Refresh routes marked/)).toBeVisible();
  await expect(sheet.getByText('Current reason 3', { exact: true })).toHaveCount(0);
  await expect(sheet.getByText(/^Current reason [12]$/)).toHaveCount(2);
});

for (const stale of [false, true]) {
  test(`${stale ? 'stored' : 'current'} hub shortlist retains selections through filters and supports removal`, async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 600 });
    await page.addInitScript(stale => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      if (!stale) localStorage.setItem('paddletoday:user-location', JSON.stringify({ latitude: 46.78, longitude: -92.1, label: 'Duluth', source: 'search' }));
    }, stale);
    const generatedAt = stale ? '2020-01-01T00:00:00Z' : new Date().toISOString();
    const routes = [1, 2, 3, 4].map(number => ({ ...fixture.result, generatedAt, score: 95, rating: 'Strong',
      readiness: number === 2
        ? { status: 'verify', label: 'Verify', reason: 'Wind is picking up near the landing.' }
        : { status: 'ready', label: 'Ready', reason: 'The gauge is inside the target range.' },
      gauge: { ...fixture.result.gauge, observedAt: generatedAt, unit: number === 2 ? 'cfs' : 'ft', current: number === 2 ? 340 : 6.31 },
      river: { ...fixture.result.river, slug: `comparison-${number}`, reach: `Reach ${number} with a descriptive access name`, distanceLabel: `${number * 3} mi`,
        putIn: { ...fixture.result.river.putIn, name: number === 1 ? 'Long public landing name with seasonal parking restrictions and a carry down the hillside to the water. '.repeat(5) : 'Short launch' } },
    }));
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    await page.route('**/api/river-groups/rice-creek.json', route => route.fulfill({ json: { generatedAt, result: {
      group: { riverId: 'rice-creek', name: 'Rice Creek', routeCount: 4, stateSummary: 'Minnesota', regions: ['Twin Cities'] }, routes,
    } } }));
    await page.route('**/api/rivers/comparison-1.json', route => route.fulfill({ json: { ...fixture, generatedAt, result: routes[0] } }));
    await page.goto('/river-hub/rice-creek');
    const add = (number: number) => page.getByRole('button', { name: `Add to comparison: Reach ${number} with a descriptive access name`, exact: true });
    await add(1).click();
    await expect(page.getByRole('button', { name: 'Compare 1 selected routes', exact: true })).toBeDisabled();
    await add(2).press('Enter');
    if (!stale) {
      // Reproduce Escape arriving before the new selection count has rendered.
      await page.getByRole('button', { name: 'Compare 2 selected routes', exact: true }).click();
      const dialog = page.getByRole('dialog');
      if (page.viewportSize()!.width < 720) await dialog.getByRole('button', { name: 'Edit comparison' }).click();
      const remove = dialog.getByRole('button', { name: /Remove from comparison: Rice Creek: Reach 2/ });
      await remove.focus();
      await dialog.getByRole('button', { name: 'Close comparison' }).evaluate(button => {
        button.addEventListener('focus', () => {
          button.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));
        }, { once: true });
      });
      await remove.press('Enter');
      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId('hub-route-selection')).toBeFocused();
      await add(2).press('Enter');
    }
    await add(3).click();
    await expect(add(4)).toBeDisabled();
    await page.getByRole('button', { name: 'More river filters' }).click();
    await page.getByRole('button', { name: 'Under 5 mi', exact: true }).click();
    await expect(page.getByText('Showing 1 of 4 routes', { exact: false })).toBeVisible();
    const compare = page.getByRole('button', { name: 'Compare 3 selected routes', exact: true });
    await expect(compare).toContainText('Compare 3 routes');
    await expect(compare).toBeInViewport({ ratio: 1 });
    await compare.click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toHaveAccessibleName('Your route comparison');
    await expect(sheet).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('heading', { name: 'Your route comparison', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reach 2 with a descriptive access name', exact: true })).toBeAttached();
    const phone = page.viewportSize()!;
    if (phone.width < 720) {
      const cards = sheet.getByTestId('route-comparison-cards');
      const first = cards.getByTestId('comparison-header-0');
      await expect(cards.getByText('Calls and hazards', { exact: true })).toBeInViewport();
      await expect(cards.getByText(/Mandatory takeout.*Strainers/)).toBeInViewport();
      await expect(cards.getByTestId('comparison-header-2')).toBeInViewport({ ratio: 1 });
      await expect(cards.getByRole('button', { name: /^Remove from comparison/ })).toHaveCount(0);
      await expect(first.getByText(stale ? 'Update needed' : 'Paddle today', { exact: true })).toBeVisible();
      if (stale) await expect(cards.getByText('Paddle today', { exact: true })).toHaveCount(0);
      else await expect(cards.getByText('Watch closely', { exact: true })).toHaveCount(1);
      await expect(cards.getByTestId('comparison-gauge-0')).toContainText('6.31 ft');
      await expect(cards.getByTestId('comparison-gauge-1')).toContainText('340 cfs');
      await expect(cards.getByText('Shuttle · All three routes', { exact: true })).toHaveCount(1);
      const distances = cards.getByTestId(/^comparison-distance-[012]$/);
      await expect(distances).toHaveCount(3);
      const cells = await distances.evaluateAll(elements => elements.map(el => {
        const { x, y } = el.getBoundingClientRect();
        return { x, y, value: el.textContent };
      }));
      expect(cells.map(cell => cell.value)).toEqual(['3 mi', '6 mi', '9 mi']);
      expect(cells[0].x).toBeLessThan(cells[1].x);
      expect(cells[1].x).toBeLessThan(cells[2].x);
      expect(new Set(cells.map(cell => cell.y)).size).toBe(1);
      const matches = cards.getByRole('button', { name: /^Same on all three/ });
      await expect(matches).toHaveAttribute('aria-expanded', 'false');
      await matches.click();
      await expect(cards.getByText('Offline trip: No saved trip', { exact: true })).toBeVisible();
      await matches.click();
      const back = sheet.getByRole('button', { name: 'Back to route names and scores' });
      await expect(back).toContainText('C · Reach 3');
      await back.click();
      await expect(first).toBeInViewport({ ratio: 1 });
      await sheet.getByRole('button', { name: 'Edit comparison' }).click();
      await expect(cards.getByRole('button', { name: /^Remove from comparison/ })).toHaveCount(3);
      await sheet.getByRole('button', { name: 'Done editing comparison' }).click();
      await expect(cards.getByRole('button', { name: /^Remove from comparison/ })).toHaveCount(0);
      await expect(stale ? cards.getByText('Current score unavailable', { exact: true }) : cards.getByLabel('Score 95 out of 100', { exact: true })).toHaveCount(3);
      await expect(cards.getByTestId('comparison-put-in-0').getByText(/^Long public landing name/)).toBeVisible();
      expect((await cards.boundingBox())!.width).toBeLessThanOrEqual(phone.width);
      if (!stale) {
        await page.setViewportSize({ width: 320, height: 680 });
        const scale = await page.addStyleTag({ content: '[role=dialog] [dir=auto] { font-size: 22px !important; line-height: 30px !important; }' });
        expect(await cards.getByText('Calls and hazards', { exact: true }).evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(22);
        expect(await cards.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await page.screenshot({ path: 'tmp/route-comparison-large-text-320.png' });
        await scale.evaluate(el => el.remove());
      }
      await page.setViewportSize({ width: 800, height: phone.height });
    }
    const comparison = sheet.getByRole('table', { name: 'Route comparison', exact: true });
    const headers = comparison.getByRole('columnheader');
    const gaugeRow = comparison.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Gauge Differs', exact: true }) });
    const assertColumns = async (count: number) => {
      await expect(headers).toHaveCount(count + 1);
      await expect(headers.first()).toHaveText('Detail');
      await expect(gaugeRow.getByRole('cell')).toHaveCount(count);
      for (let i = 1; i <= count; i++) {
        await expect(headers.nth(i)).toHaveAccessibleName(`Rice Creek: Reach ${i} with a descriptive access name`);
        const gauge = i === 2 ? '340 cfs' : '6.31 ft';
        await expect(gaugeRow.getByRole('cell').nth(i - 1)).toHaveAccessibleName(stale ? 'Stored · ' + gauge : gauge);
      }
      for (const name of ['Conditions', 'Trip effort', 'Access']) {
        const group = comparison.getByRole('cell', { name, exact: true });
        await expect(group).toHaveAttribute('aria-colspan', String(count + 1));
      }
    };
    await assertColumns(3);
    const table = await sheet.getByTestId('route-comparison-table').boundingBox();
    expect(table!.width).toBeLessThanOrEqual(685);
    const cells = await Promise.all([0, 1, 2].map(index => sheet.getByTestId(`comparison-put-in-${index}`).boundingBox()));
    for (const [index, cell] of cells.entries()) {
      const header = await sheet.getByTestId(`comparison-header-${index}`).boundingBox();
      expect(cell!.width).toBeCloseTo(190, 0);
      expect(cell!.x).toBeCloseTo(header!.x, 0);
      expect(cell!.y).toBeCloseTo(cells[0]!.y, 0);
      expect(cell!.height).toBeCloseTo(cells[0]!.height, 0);
    }
    expect(cells[0]!.height).toBeGreaterThan(100);
    if (stale) await expect(page.getByText('Set a planning location on Today to include approximate drive estimates.', { exact: true })).toBeVisible();
    else {
      await expect(sheet.getByText(/^Drive estimates from Duluth/)).toBeVisible();
      await expect(sheet.getByText('No drive estimate', { exact: true })).toHaveCount(0);
    }
    if (stale) {
      await expect(page.getByText('Current score unavailable', { exact: true })).toHaveCount(3);
      await expect(page.getByText('Saved conditions need an update. These stored calls are not a current recommendation.', { exact: true })).toBeVisible();
    } else await expect(sheet.getByText('95', { exact: true })).toHaveCount(3);
    if (phone.width < 720) {
      await page.setViewportSize(phone);
      await expect(sheet.getByTestId('route-comparison-cards')).toBeVisible();
    }
    await page.screenshot({ path: `tmp/route-comparison-${stale ? 'stored' : 'current'}-${page.viewportSize()!.width}.png` });
    if (phone.width < 720) await sheet.getByRole('button', { name: 'Edit comparison' }).click();
    await page.getByRole('button', { name: 'Remove from comparison: Rice Creek: Reach 3 with a descriptive access name', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reach 3 with a descriptive access name', exact: true })).toHaveCount(0);
    if (phone.width >= 720) await assertColumns(2);
    else {
      await expect(sheet.getByRole('table')).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: /^Same on both/ })).toBeVisible();
    }
    await expect(sheet.getByRole('button', { name: 'Close comparison' })).toBeFocused();
    if (stale) await page.keyboard.press('Escape');
    else await page.getByRole('button', { name: 'Close comparison', exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Compare 2 selected routes', exact: true })).toBeFocused();
    if (!stale) {
      await page.getByRole('button', { name: 'Compare 2 selected routes', exact: true }).click();
      await page.getByRole('button', { name: 'Open compared route: Rice Creek: Reach 1 with a descriptive access name', exact: true }).click();
      await expect(page).toHaveURL('/river/comparison-1?source=river-hub');
      await expect(page.getByRole('heading', { name: 'Why this call?', exact: true })).toBeVisible();
      await page.goBack();
      // The previous sheet can still be animating out after a fast round trip.
      await expect(sheet).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Compare 2 selected routes', exact: true })).toBeVisible();
      await expect(page.getByText('Showing 1 of 4 routes', { exact: false })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Compare 2 selected routes', exact: true }).press('Enter');
    if (phone.width < 720) await sheet.getByRole('button', { name: 'Edit comparison' }).press('Enter');
    await sheet.getByRole('button', { name: /Remove from comparison: Rice Creek: Reach 2/ }).press('Enter');
    await expect(sheet.getByRole('button', { name: 'Close comparison' })).toBeFocused();
    if (stale) await sheet.getByRole('button', { name: /Remove from comparison: Rice Creek: Reach 1/ }).press('Enter');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByTestId('hub-route-selection')).toBeFocused();
    if (!stale) await page.getByRole('button', { name: 'Clear comparison', exact: true }).click();
    await expect(page.getByRole('button', { name: /Compare \d selected routes/ })).toHaveCount(0);
  });
}
