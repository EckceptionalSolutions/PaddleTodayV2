import { statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { expect, test } from '@playwright/test';

test('keeps water evidence and dates visible on narrow routes with large text', async ({ page }) => {
  const root = resolve('dist');
  const origin = new URL(test.info().project.use.baseURL!).origin;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const path = resolve(root, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (url.origin !== origin || !path.startsWith(root + sep) || !statSync(path, { throwIfNoEntry: false })?.isFile()) {
      return route.abort();
    }
    return route.fulfill({ path });
  });
  await page.goto('/rivers/rice-creek-peltier-to-long-lake/', { waitUntil: 'load' });
  const field = page.locator('[data-field="weather-water-temp"]');
  await field.evaluate(node => {
    for (let el: Element | null = node; el; el = el.parentElement) {
      if (el instanceof HTMLDetailsElement) el.open = true;
    }
  });
  for (const width of [320, 390, 600]) {
    await page.setViewportSize({ width, height: 844 });
    const sizes = await field.evaluate(node => {
      document.documentElement.style.fontSize = '125%';
      node.textContent = 'Station only · Last measured 38°F on 2026-12-12 UTC';
      const table = node.closest('table')!;
      return { overflow: table.scrollWidth - table.clientWidth, right: node.getBoundingClientRect().right };
    });
    expect(sizes.overflow).toBeLessThanOrEqual(1);
    expect(sizes.right).toBeLessThanOrEqual(width);
  }
});
