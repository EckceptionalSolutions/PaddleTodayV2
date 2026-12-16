import { expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluatePerformance, limits } from './performance-budgets';
import { measureBrowserBundles } from './browser-bundles.mjs';

it('allows equality and flags every over-budget byte count independently', () => {
  expect(evaluatePerformance(limits).failed).toBe(false);
  for (const [metric, limit] of Object.entries(limits)) {
    const report = evaluatePerformance({ ...limits, [metric]: limit + 1 });
    expect(report.failed).toBe(metric !== 'refreshMedianMs');
    expect(report.rows.filter(row => row.status !== 'pass')).toEqual([
      { metric, value: limit + 1, limit, status: metric === 'refreshMedianMs' ? 'warn' : 'fail' },
    ]);
    expect(report.summary).toContain('| ' + metric + ' | ' + (limit + 1) + ' |');
  }
});

it('fails closed if any measurement is missing or invalid', () => {
  for (const value of [0, -1, NaN, Infinity, undefined]) {
    expect(evaluatePerformance({ ...limits, refreshMedianMs: value as number }).failed).toBe(true);
    expect(evaluatePerformance({ ...limits, catalogGzipBytes: value as number }).failed).toBe(true);
  }
});

it('counts shared and cyclic chunks once per page and rejects incomplete builds', async () => {
  const root = await mkdtemp(join(tmpdir(), 'paddle-bundles-'));
  try {
    await mkdir(join(root, '_astro'));
    await mkdir(join(root, 'weekend'));
    const entry = '<script type="module" src="/_astro/main.js"></script>';
    await writeFile(join(root, 'index.html'), entry + entry);
    await writeFile(join(root, 'weekend/index.html'), "<script src='/_astro/main.js?v=2'></script>");
    await writeFile(join(root, '_astro/main.js'), 'import "./shared.js";');
    await expect(measureBrowserBundles(root)).rejects.toThrow('Missing Astro script');
    await writeFile(join(root, '_astro/shared.js'), 'import( "/_astro/main.js");');
    await writeFile(join(root, '_astro/unused.js'), 'console.log(1)');
    const { pages } = await measureBrowserBundles(root);
    expect(pages['index.html'].files).toEqual(['main.js', 'shared.js']);
    expect(pages['weekend/index.html']).toEqual(pages['index.html']);
    await writeFile(join(root, 'index.html'), '<h1>Empty</h1>');
    await expect(measureBrowserBundles(root)).rejects.toThrow('No Astro scripts');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
