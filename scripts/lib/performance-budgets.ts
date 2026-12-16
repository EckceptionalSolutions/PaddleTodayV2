// Byte budgets are deterministic merge checks. Timing is advisory on shared runners.
export const limits = {
  homeGzipBytes: 105_000,
  weekendGzipBytes: 150_000,
  catalogGzipBytes: 1_100_000,
  refreshGzipBytes: 8_000,
  conditionsBytes: 120_000,
  conditionsGzipBytes: 7_000,
  refreshMedianMs: 100,
};

export function evaluatePerformance(measurements: Record<keyof typeof limits, number>) {
  const rows = (Object.keys(limits) as (keyof typeof limits)[]).map(metric => {
    const value = measurements[metric];
    const limit = limits[metric];
    const status = !Number.isFinite(value) || value <= 0 ? 'invalid'
      : value <= limit ? 'pass' : metric === 'refreshMedianMs' ? 'warn' : 'fail';
    return { metric, value, limit, status };
  });
  const summary = ['## Production performance', '', '| Metric | Measured | Limit | Result |',
    '| --- | ---: | ---: | --- |',
    ...rows.map(r => `| ${r.metric} | ${r.value} | ${r.limit} | ${r.status} |`), '',
    'Conditions use 420 routes with unavailable readings. Catalog timing excludes network, gzip and client work.', '',
  ].join('\n');
  return { rows, summary, failed: rows.some(r => r.status === 'fail' || r.status === 'invalid') };
}
