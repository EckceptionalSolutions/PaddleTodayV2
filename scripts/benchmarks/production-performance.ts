import assert from 'node:assert/strict';
import { appendFile } from 'node:fs/promises';
import { evaluatePerformance } from '../lib/performance-budgets';
import type { ServerResponse } from 'node:http';
import { gzipSync } from 'node:zlib';
import { packMobileConditions } from '@paddletoday/api-contract';
import { catalogBlockRequest, restoreCatalog } from '../../packages/api-client/src/catalog-transfer';
import { serializeSummaryResult } from '../../src/lib/api-contract';
import { compactMobileBoardCondition } from '../../src/lib/mobile-discovery';
import { handleMobileDiscovery } from '../../src/server/routes/mobile-discovery';
import { listScoredRivers } from '../../src/lib/rivers';
import { scoreRiverCondition } from '../../src/lib/scoring';
import { measureBrowserBundles } from '../lib/browser-bundles.mjs';

// Use the production handler without a socket. The catalog path is entirely
// local. Time only the handler, excluding parsing, gzip and client assembly.
async function catalog(blocks: string) {
  let body: Buffer | undefined;
  const response = {
    writeHead(status: number) { assert.equal(status, 200); },
    end(bytes: Buffer) { body = bytes; },
  };
  const url = new URL('/api/mobile/catalog.json?blocks=' + blocks, 'http://localhost');
  const start = performance.now();
  await handleMobileDiscovery(response as unknown as ServerResponse, 'benchmark', true, url);
  const elapsed = performance.now() - start;
  assert(body?.length);
  return { elapsed, bytes: gzipSync(body, { level: 4 }).length, data: JSON.parse(body.toString()) };
}

const { pages } = await measureBrowserBundles(process.argv[2] ?? 'dist');
const full = await catalog('v1');
const request = catalogBlockRequest(full.data);
assert.notEqual(request, 'v1', 'Missing catalog block hashes');
const refresh = await catalog(request);
assert(Array.isArray(refresh.data.blocksV1) && refresh.data.blocksV1.every((block: unknown) => block === null));
assert.deepEqual(restoreCatalog(refresh.data, full.data)?.rivers, full.data.rivers);
const timings = [];
for (let i = 0; i < 5; i++) timings.push((await catalog(request)).elapsed);

const now = new Date('2026-07-01T18:00:00Z');
const rivers = listScoredRivers().slice(0, 420);
assert.equal(rivers.length, 420);
const rows = rivers.map(river => compactMobileBoardCondition(
  serializeSummaryResult(scoreRiverCondition({ river, gauge: null, weather: null, now })),
));
const summary = Buffer.from(JSON.stringify(packMobileConditions(rows)));
const measurements = {
  homeGzipBytes: pages['index.html'].gzipBytes,
  weekendGzipBytes: pages['weekend/index.html'].gzipBytes,
  catalogGzipBytes: full.bytes,
  refreshGzipBytes: refresh.bytes,
  conditionsBytes: summary.length,
  conditionsGzipBytes: gzipSync(summary, { level: 4 }).length,
  refreshMedianMs: Math.round(timings.sort((a, b) => a - b)[2] * 10) / 10,
};
const report = evaluatePerformance(measurements);
console.log(report.summary);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report.summary);
for (const row of report.rows) {
  if (row.status === 'pass') continue;
  const level = row.status === 'warn' ? 'warning' : 'error';
  console.error(`::${level}::${row.metric} measured ${row.value} with a limit of ${row.limit}. See scripts/benchmarks/README.md.`);
}
if (report.failed) process.exitCode = 1;
