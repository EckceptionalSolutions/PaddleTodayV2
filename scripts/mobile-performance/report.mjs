import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

export function summarize(samples) {
  if (!samples.length || samples.some(value => !Number.isFinite(value) || value <= 0)) {
    throw new Error('Expected positive, finite timings');
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const median = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
  return { median, p95: sorted[Math.ceil(sorted.length * 0.95) - 1], samples };
}

export function compare(samples, reference, limits) {
  return Object.fromEntries(Object.entries(limits).map(([key, [factor, margin]]) => {
    const result = summarize(samples[key]);
    const baseline = reference[key]?.median;
    if (!(baseline > 0 && Number.isFinite(baseline))) throw new Error('Missing baseline for ' + key);
    const limit = Math.max(baseline * factor, baseline + margin);
    return [key, { ...result, baseline, limit, regression: result.median > limit }];
  }));
}

export function reportPerformance({ suite, samples, limits, metadata, referencePath, output }) {
  const path = process.env.MOBILE_BENCHMARK_BASELINE || referencePath;
  const previous = path && JSON.parse(readFileSync(path, 'utf8'));
  if (previous && previous.suite !== suite) throw new Error('Incompatible benchmark suite');
  const metrics = previous ? compare(samples, previous.metrics, limits)
    : Object.fromEntries(Object.entries(samples).map(([key, values]) => [key, summarize(values)]));
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify({ suite, revision, metadata, metrics }, null, 2) + '\n');
  const lines = ['## ' + suite, '', '| Metric (ms) | Median | P95 | Baseline | Limit |', '|---|---:|---:|---:|---:|'];
  const failures = [];
  for (const [key, metric] of Object.entries(metrics)) {
    const row = [metric.median, metric.p95, metric.baseline, metric.limit].map(v => v?.toFixed(2) ?? '–');
    lines.push('| ' + key + ' | ' + row.join(' | ') + ' |');
    if (metric.regression) failures.push(key);
  }
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  if (failures.length) throw new Error('Median exceeded the regression limit for ' + failures.join(', '));
}
