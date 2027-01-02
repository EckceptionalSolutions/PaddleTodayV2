import { test, expect, type Route } from '@playwright/test';
import fixture from './fixtures/route-detail.json' with { type: 'json' };

for (const outcome of ['cancel', 'close']) {
  test(`pending float-plan sharing handles ${outcome} without duplicate actions or stale feedback`, async ({ page }) => {
    await page.addInitScript((outcome) => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      Object.defineProperty(navigator, 'share', { configurable: true, value: () => new Promise((_resolve, reject) => {
        localStorage.setItem('qa:share-count', String(Number(localStorage.getItem('qa:share-count')) + 1));
        Object.defineProperty(window, 'qaRejectShare', { configurable: true, value: () => reject(
          outcome === 'cancel' ? new DOMException('Cancelled', 'AbortError') : new Error('QA unavailable')
        ) });
      }) });
    }, outcome);
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
    await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
    await page.goto('/river/rice-creek-peltier-to-long-lake');
    await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
    const prepare = page.getByRole('button', { name: 'Plan this route', exact: true });
    await page.getByRole('button', { name: 'More route actions' }).click();
    await prepare.click();
    const dialog = page.getByRole('dialog');
    const share = dialog.getByRole('button', { name: 'Share full float plan', exact: true });
    const note = dialog.getByRole('textbox', { name: 'Note for your group (optional)', exact: true });
    await note.fill('Keep this trip draft.');
    await share.click();
    await expect(share).toBeDisabled();
    await expect(share).toHaveAttribute('aria-busy', 'true');
    await expect(note).toHaveAttribute('readonly', '');
    await share.dispatchEvent('click');
    expect(await page.evaluate(() => localStorage.getItem('qa:share-count'))).toBe('1');
    if (outcome === 'close') {
      await dialog.getByRole('button', { name: 'Close prepare trip', exact: true }).click();
      await expect(dialog).toBeHidden();
      await page.getByRole('button', { name: 'More route actions' }).click();
      await prepare.click();
    }
    await page.evaluate(() => (window as unknown as { qaRejectShare: () => void }).qaRejectShare());
    await expect(share).toBeEnabled();
    await expect(note).toBeEditable();
    await expect(note).toHaveValue('Keep this trip draft.');
    await expect(dialog.getByRole('textbox', { name: 'Float plan to copy' })).toBeHidden();
    if (outcome === 'cancel') await expect(dialog.getByText('Sharing cancelled.', { exact: true })).toBeVisible();
    else await expect(dialog.getByText(/Sharing is unavailable/)).toBeHidden();
  });
}

test('unavailable float-plan sharing offers a complete copyable plan and recovers on retry', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {
      if (localStorage.getItem('qa:share-success')) return;
      throw new Error('QA share unavailable');
    } });
  });
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await page.getByRole('button', { name: 'Plan this route', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const note = dialog.getByRole('textbox', { name: 'Note for your group (optional)', exact: true });
  await note.fill('Meet at the put-in with three kayaks.');
  const share = dialog.getByRole('button', { name: 'Share full float plan', exact: true });
  await share.click();
  const copy = dialog.getByRole('textbox', { name: 'Float plan to copy', exact: true });
  await expect(copy).toBeVisible();
  await expect(copy).toHaveValue(/Meet at the put-in with three kayaks/);
  await expect(copy).toHaveValue(/rice-creek-peltier-to-long-lake/);
  await expect(copy).toHaveAttribute('readonly', '');
  await expect(copy).toBeFocused();
  await expect(share).toBeEnabled();
  await note.fill('Updated meeting point.');
  await expect(copy).toBeHidden();
  await page.evaluate(() => localStorage.setItem('qa:share-success', '1'));
  await share.click();
  await expect(dialog.getByText('Float plan ready to share.', { exact: true })).toBeVisible();
  await expect(copy).toBeHidden();
  await expect(note).toHaveValue('Updated meeting point.');
});

test('trip drafts survive reopening and invalid timing focuses the field to correct', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  const prepare = page.getByRole('button', { name: 'Plan this route', exact: true });
  await page.getByRole('button', { name: 'More route actions' }).click();
  await prepare.click();
  const dialog = page.getByRole('dialog');
  const launch = dialog.getByRole('textbox', { name: 'Launch (YYYY-MM-DD HH:MM)', exact: true });
  const expected = dialog.getByRole('textbox', { name: 'Expected take-out (YYYY-MM-DD HH:MM)', exact: true });
  const checkIn = dialog.getByRole('textbox', { name: 'Check-in time (optional)', exact: true });
  const group = dialog.getByRole('textbox', { name: 'Group size (optional)', exact: true });
  const note = dialog.getByRole('textbox', { name: 'Note for your group (optional)', exact: true });
  const enterTimesManually = async () => {
    for (const label of ['launch', 'expected take-out', 'check-in time']) {
      await dialog.getByRole('button', { name: `Enter manually: ${label}`, exact: true }).click();
    }
  };
  await enterTimesManually();
  await launch.fill('2030-06-15 09:00');
  await expected.fill('2030-06-15 12:00');
  await checkIn.fill('2030-06-15 13:00');
  await group.fill('3');
  await note.fill('Meet at the put-in.');
  await dialog.getByRole('button', { name: 'Close prepare trip', exact: true }).click();
  // Wait for the sheet to unmount so we exercise a fresh form, including its default pickers.
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'More route actions' }).click();
  await prepare.click();
  await expect(dialog.getByText(/Draft saved on this device/)).toBeVisible();
  await enterTimesManually();
  await expect(launch).toHaveValue('2030-06-15 09:00');
  await expect(expected).toHaveValue('2030-06-15 12:00');
  await expect(checkIn).toHaveValue('2030-06-15 13:00');
  await expect(group).toHaveValue('3');
  await expect(note).toHaveValue('Meet at the put-in.');
  const calendar = dialog.getByRole('button', { name: 'Add to calendar', exact: true });
  await launch.fill('2030-02-30 09:00');
  await calendar.click();
  await expect(launch).toBeFocused();
  await expect(dialog.getByText('Enter launch as YYYY-MM-DD HH:MM.', { exact: true })).toBeVisible();
  await expect(launch).toHaveAttribute('aria-invalid', 'true');
  await launch.fill('2030-06-15 09:00');
  await expect(launch).toHaveAttribute('aria-invalid', 'false');
  await expect(dialog.getByText('Enter launch as YYYY-MM-DD HH:MM.', { exact: true })).toHaveCount(0);
  await expected.fill('2030-06-15 08:00');
  await calendar.click();
  await expect(expected).toBeFocused();
  await expect(expected).toHaveAttribute('aria-invalid', 'true');
  await page.screenshot({ path: `tmp/trip-validation-${page.viewportSize()!.width}.png` });
  await expected.fill('2030-06-15 12:00');
  await expect(dialog.getByText('Expected take-out must be after launch.', { exact: true })).toHaveCount(0);
  await checkIn.fill('later');
  await dialog.getByRole('button', { name: 'Share full float plan', exact: true }).click();
  await expect(checkIn).toBeFocused();
  await expect(dialog.getByText('Enter check-in as YYYY-MM-DD HH:MM, or leave it blank.', { exact: true })).toBeVisible();
  await checkIn.fill('');
  await group.fill('1.5');
  await calendar.click();
  await expect(group).toBeFocused();
  await expect(dialog.getByText('Group size must be a whole number from 1 to 100.', { exact: true })).toBeVisible();
  await group.fill('3');
  await expect(group).toHaveAttribute('aria-invalid', 'false');
  await expect(dialog.getByText('Group size must be a whole number from 1 to 100.', { exact: true })).toHaveCount(0);
  await calendar.click();
  const exportError = dialog.getByText('Calendar export is temporarily unavailable. Please try again shortly.', { exact: true });
  await expect(exportError).toBeVisible();
  await dialog.getByRole('button', { name: 'Close prepare trip', exact: true }).click();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await prepare.click();
  await expect(group).toHaveValue('3');
  await expect(exportError).toHaveCount(0);
});

for (const format of ['GPX', 'calendar'] as const) for (const outcome of ['close', 'timeout']) {
  test(`${format} checks recover after ${outcome} without opening a stale export`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      window.open = () => {
        localStorage.setItem('qa:unexpected-export', '1');
        return null;
      };
    });
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
    await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
    let pending: Route | null = null;
    let requests = 0;
    await page.route(`**/trip.${format === 'GPX' ? 'gpx' : 'ics'}?*`, (route) => { requests++; pending = route; });
    await page.goto('/river/rice-creek-peltier-to-long-lake');
    await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
    const prepare = page.getByRole('button', { name: 'Plan this route', exact: true });
    await page.getByRole('button', { name: 'More route actions' }).click();
    await prepare.click();
    const dialog = page.getByRole('dialog');
    const exportButton = dialog.getByRole('button', { name: format === 'GPX' ? 'Check GPX availability' : 'Add to calendar', exact: true });
    await exportButton.click();
    await expect.poll(() => pending !== null).toBe(true);
    await expect(exportButton).toBeDisabled();
    await expect(exportButton).toHaveAttribute('aria-busy', 'true');
    await expect(exportButton).toContainText(`Checking ${format}…`);
    await exportButton.dispatchEvent('click');
    expect(requests).toBe(1);
    if (outcome === 'close') {
      await dialog.getByRole('button', { name: 'Close prepare trip', exact: true }).click();
      await expect(dialog).toBeHidden();
      await pending!.fulfill({ status: 200, body: '' });
      await page.getByRole('button', { name: 'More route actions' }).click();
      await prepare.click();
    } else {
      await expect(dialog.getByText(`The ${format} check timed out. Please try again.`, { exact: true })).toBeVisible({ timeout: 20_000 });
      await pending!.fulfill({ status: 200, body: '' });
    }
    await expect(exportButton).toBeEnabled();
    pending = null;
    await exportButton.click();
    await expect.poll(() => pending !== null).toBe(true);
    expect(requests).toBe(2);
    await pending!.fulfill({ status: 503, body: '' });
    await expect(exportButton).toBeEnabled();
    await expect(dialog.getByText(`${format === 'GPX' ? 'GPX' : 'Calendar'} export is temporarily unavailable. Please try again shortly.`, { exact: true })).toBeVisible();
    pending = null;
    await exportButton.click();
    await expect.poll(() => pending !== null).toBe(true);
    await pending!.fulfill({ status: 400, body: '' });
    await expect(exportButton).toBeEnabled();
    await expect(dialog.getByText(format === 'GPX' ? 'These access points are no longer available. Refresh the route and choose your put-in and take-out again.' : 'The calendar could not be prepared. Review your access points and trip times, then try again.', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('qa:unexpected-export'))).toBeNull();
  });
}


test('full-route planning uses known distance when access mileage is unavailable', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: {
    ...fixture, result: { ...fixture.result, river: { ...fixture.result.river, accessPoints: [], segmentEdges: [] } },
  } }));
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await page.getByRole('button', { name: 'Plan this route', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/15.2 mi/)).toBeVisible();
  await expect(dialog.getByText('Planning estimate: 300–420 minutes on the water, before shuttle or staging time.', { exact: true })).toBeVisible();
  for (const label of ['launch', 'expected take-out']) {
    await dialog.getByRole('button', { name: `Enter manually: ${label}`, exact: true }).click();
  }
  const launch = await dialog.getByRole('textbox', { name: 'Launch (YYYY-MM-DD HH:MM)', exact: true }).inputValue();
  const expected = await dialog.getByRole('textbox', { name: 'Expected take-out (YYYY-MM-DD HH:MM)', exact: true }).inputValue();
  expect((Date.parse(expected.replace(' ', 'T')) - Date.parse(launch.replace(' ', 'T'))) / 60_000).toBe(480);
});


test('calendar opening blocks duplicate activation and keeps a failed draft retryable', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paddletoday:welcome-completed:v1', '1');
    window.open = (url) => {
      localStorage.setItem('qa:calendar-calls', String(Number(localStorage.getItem('qa:calendar-calls')) + 1));
      localStorage.setItem('qa:calendar-url', String(url));
      if (!localStorage.getItem('qa:calendar-success')) throw new Error('Cannot open calendar');
      return null;
    };
  });
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', (route) => route.fulfill({ json: fixture }));
  await page.route('**/trip.ics?*', route => route.fulfill({ status: 200, body: '' }));
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await page.getByRole('button', { name: 'Plan this route', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const launch = dialog.getByRole('textbox', { name: 'Launch (YYYY-MM-DD HH:MM)', exact: true });
  await dialog.getByRole('button', { name: 'Enter manually: launch', exact: true }).click();
  const original = await launch.inputValue();
  const calendar = dialog.getByRole('button', { name: 'Add to calendar', exact: true });
  await calendar.evaluate((element: HTMLElement) => { element.click(); element.click(); });
  const failure = dialog.getByText('The calendar file could not be opened. Please try again.', { exact: true });
  await expect(failure).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('qa:calendar-calls'))).toBe('1');
  await expect(calendar).toBeEnabled();
  await expect(calendar).toHaveAttribute('aria-busy', 'false');
  await expect(launch).toHaveValue(original);
  await page.evaluate(() => localStorage.setItem('qa:calendar-success', '1'));
  await calendar.press('Space');
  await expect(failure).toBeHidden();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('qa:calendar-calls'))).toBe('2');
  const url = new URL((await page.evaluate(() => localStorage.getItem('qa:calendar-url')))!);
  expect(url.pathname).toContain('/trip.ics');
  expect(url.searchParams.get('start')).toBeTruthy();
  expect(url.searchParams.get('end')).toBeTruthy();
});

test('a bookmark opens Saved and saving a guest trip retains the separate plan through sign-in handoff', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', route => route.fulfill({ json: fixture }));
  const path = '/river/rice-creek-peltier-to-long-lake';
  await page.goto(path);
  await page.getByRole('button', { name: /^Bookmark route: Rice Creek/ }).click();
  await page.getByRole('button', { name: 'Open Saved', exact: true }).click();
  await page.getByRole('button', { name: /^Route options: Rice Creek/ }).click();
  await expect(page.getByRole('button', { name: /^Remove saved route: Rice Creek/ })).toBeEnabled();
  await page.getByRole('button', { name: 'Close route options' }).click();
  expect(await page.evaluate(() => localStorage.getItem('paddletoday:guest-trip-plans:v1'))).toBeNull();
  await page.goto(path);
  await page.getByRole('button', { name: 'Show Access section', exact: true }).first().click();
  await page.getByRole('button', { name: 'More route actions' }).click();
  await page.getByRole('button', { name: 'Plan this route', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const save = dialog.getByRole('button', { name: 'Save trip', exact: true });
  await expect(save).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'tmp/save-trip-320.png' });
  for (const label of ['launch', 'expected take-out', 'check-in time']) {
    await dialog.getByRole('button', { name: 'Enter manually: ' + label, exact: true }).click();
  }
  await dialog.getByRole('textbox', { name: 'Launch (YYYY-MM-DD HH:MM)' }).fill('2030-06-15 20:00');
  await dialog.getByRole('textbox', { name: 'Expected take-out (YYYY-MM-DD HH:MM)' }).fill('2030-06-16 01:00');
  await dialog.getByRole('textbox', { name: 'Check-in time (optional)' }).fill('2030-06-16 01:30');
  await dialog.getByRole('textbox', { name: 'Note for your group (optional)' }).fill('Meet at the landing');
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click();
  await expect(page).toHaveURL('/account');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paddletoday:guest-trip-plans:v1')!)[0].plan)).toMatchObject({
    date: '2030-06-15', launch: '20:00', expectedDate: '2030-06-16', expected: '01:00',
    preparation: { note: 'Meet at the landing', checkInLocal: '2030-06-16 01:30' },
  });
  expect(await page.evaluate(() => localStorage.getItem('paddletoday:trip-return'))).toEqual('/trips?');
});

test('preview matches the group plan while the organizer tally stays private', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paddletoday:welcome-completed:v1', '1'));
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/rivers/rice-creek-peltier-to-long-lake.json', route => route.fulfill({ json: fixture }));
  await page.goto('/river/rice-creek-peltier-to-long-lake');
  await page.getByRole('button', { name: 'More route actions' }).click();
  await page.getByRole('button', { name: 'Plan this route', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Group size (optional)', { exact: true }).fill('3');
  await dialog.getByRole('button', { name: 'Meeting, shuttle and replies' }).click();
  await dialog.getByLabel('Meeting place', { exact: true }).fill('North gate');
  await dialog.getByLabel('Shuttle driver', { exact: true }).fill('Jo');
  await dialog.getByRole('button', { name: 'Add reply' }).click();
  await expect(dialog.getByText(/1 of 3 confirmed · Awaiting 2/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Preview full plan' }).click();
  const preview = dialog.getByText(/PaddleToday float plan - not live tracking/);
  await expect(preview).toContainText('Meet at North gate');
  await expect(preview).toContainText('Shuttle driver · Jo');
  await expect(preview).not.toContainText('confirmed');
  await dialog.getByLabel('Shuttle driver', { exact: true }).fill('Sam');
  await expect(preview).toBeHidden();
  await expect(dialog.getByText(/0 of 3 confirmed/)).toBeVisible();
});
