import { test, expect } from '@playwright/test';

for (const [routeSlug, title, withdrawn] of [
  ['saco-river-fryeburg-dayton', 'Route withdrawn', true],
  ['east-canada-creek-powley-place-out-and-back', 'Navigation landmark only', true],
  ['penobscot-river-winn-lincoln', 'Route details changed', true],
  ['bois-brule-river-stones-winneboujou', 'Route details changed', true],
  ['bois-brule-river-winneboujou-bois-brule', 'Route details changed', true],
  ['potomac-river-edwards-violettes', 'Unverified access pair', true],
  ['russian-river-cloverdale-del-rio', 'Distance and paddle time under review', false],
] as const) {
  test('offline upgrade preserves private edits for ' + routeSlug, async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.route('**/api/**', route => route.abort());
    await page.addInitScript(slug => {
      localStorage.setItem('paddletoday:welcome-completed:v1', '1');
      const savedAt = '2026-09-01T12:00:00.000Z';
      const takeOutId = slug.startsWith('east-canada') ? slug + '-turnaround' : 'to';
      const target = { routeSlug: slug, putInId: 'from', takeOutId };
      const key = JSON.stringify([slug, 'from', takeOutId]);
      const revision = 'paddletoday:offline-trip-data:v1:' + key + ':old';
      const draft = { launch: '2027-05-01 09:30', expected: '', checkIn: '', groupSize: '', boat: '', vehicle: '', note: 'Meet at nine' };
      const rapids = { name: 'Winneboujou Landing', latitude: 46.5133, longitude: -91.6022 };
      const packet = { version: 2, target, savedAt, draft, name: 'Old trip', reach: 'Old reach', referenceGeneratedAt: savedAt,
        missing: ['Route geometry'], geometry: null,
        putIn: { id: 'from', ...(slug === 'bois-brule-river-winneboujou-bois-brule'
          ? rapids : { name: 'Upstream', latitude: 45.1, longitude: -93.1 }) },
        takeOut: { id: takeOutId, ...(slug === 'bois-brule-river-stones-winneboujou'
          ? rapids : { name: 'Downstream', latitude: 45, longitude: -93 }) },
        facts: [{ label: 'Full route distance', text: '12 miles' }, { label: 'Full route paddle time', text: '2 hours' },
          { label: 'Safety notes', text: 'Saved hazard note' }],
        segment: { distanceMiles: 12, estimatedPaddleMinutes: { min: 120, max: 120 }, geometry: null, missing: [] } };
      if (slug === 'penobscot-river-winn-lincoln') {
        Object.assign(packet.putIn, { name: 'Winn Boat Launch', latitude: 45.46761, longitude: -68.39326 });
        Object.assign(packet.takeOut, { name: 'Lincoln Boat Launch', latitude: 45.34172, longitude: -68.56991 });
        packet.segment.distanceMiles = 11;
        packet.facts[0].text = 'About 11 river miles';
      }
      localStorage.setItem(revision, JSON.stringify(packet));
      localStorage.setItem('paddletoday:offline-trip:v1:' + key, JSON.stringify({ revision, summary: {
        target, savedAt, draft, name: packet.name, missing: packet.missing, bytes: 740,
        putIn: { name: 'Upstream' }, takeOut: { name: 'Downstream' },
      } }));
    }, routeSlug);
    await page.goto('/saved');
    await page.getByRole('tab', { name: 'Offline', exact: true }).click();
    await page.context().setOffline(true);
    await expect(page.getByText(title, { exact: false })).toBeVisible();
    await expect(page.getByText(/Ready for offline reference/)).toHaveCount(0);
    const retry = page.getByRole('button', { name: 'Retry geometry download' });
    await expect(retry).toHaveCount(withdrawn ? 0 : 1);
    await page.getByRole('button', { name: /Open offline trip for Old trip/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(title, { exact: true })).toBeVisible();
    await expect(dialog.getByText('Meet at nine')).toBeVisible();
    await expect(dialog.getByText('2027-05-01 09:30')).toBeVisible();
    await expect(dialog.getByText(/12 miles|11 river miles|2 hours|Planning estimate/)).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Directions to/ })).toHaveCount(withdrawn ? 0 : 2);
    await expect(dialog.getByRole('button', { name: 'Share saved float plan' })).toHaveCount(withdrawn ? 0 : 1);
    await expect(dialog.getByText('Saved hazard note')).toHaveCount(withdrawn ? 0 : 1);
    if (withdrawn) await expect(dialog.getByText('45.100000, -93.100000')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('offline-review.png') });
    await dialog.getByRole('button', { name: 'Close offline trip' }).click();
    await page.getByRole('button', { name: /Remove offline trip for Old trip/ }).click();
    await page.getByRole('button', { name: 'Remove offline copy' }).click();
    await expect(page.getByRole('button', { name: /Open offline trip for Old trip/ })).toHaveCount(0);
  });
}
