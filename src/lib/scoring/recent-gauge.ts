import type { GaugeMetric, GaugeSample, TrendDirection } from '../types';

/** Never infer a rate between observations or use an ice-affected trough. */
export function recentLow(samples: GaugeSample[], observedAt: string) {
  const end = Date.parse(observedAt);
  let low: GaugeSample | undefined;
  for (const sample of samples) {
    const age = end - Date.parse(sample?.observedAt);
    if (!(age > 0 && age <= 3 * 3600000) || sample.iceAffected || !Number.isFinite(sample.value)) continue;
    if (!low || sample.value < low.value) low = sample;
  }
  return low;
}

const HOUR = 3_600_000;

export function gaugeHistory(metric: GaugeMetric, samples: GaugeSample[], latest: GaugeSample) {
  const target = Date.parse(latest.observedAt) - 24 * HOUR;
  // Keep the original at-or-before baseline for regularly reporting gauges,
  // but don't treat a recent startup or a multi-hour gap as 24-hour change.
  const baseline = samples.findLast((sample) => Date.parse(sample.observedAt) <= target);
  const comparison = baseline && Date.parse(baseline.observedAt) >= target - HOUR ? baseline : null;
  const delta24h = comparison ? latest.value - comparison.value : null;
  return {
    observedAt: latest.observedAt,
    current: latest.value,
    iceObservedAt: latest.iceAffected ? latest.observedAt : undefined,
    trend: delta24h === null ? 'unknown' : classifyTrend(metric, delta24h, latest.value),
    delta24h,
    changePercent24h: comparison && comparison.value !== 0 ? ((latest.value - comparison.value) / comparison.value) * 100 : null,
    recentLow: recentLow(samples, latest.observedAt),
    recentSamples: sampleSeries(samples, 56),
  };
}

function classifyTrend(metric: GaugeMetric, delta24h: number, current: number): TrendDirection {
  if (!Number.isFinite(delta24h) || !Number.isFinite(current)) {
    return 'unknown';
  }

  if (metric === 'gage_height_ft') {
    if (delta24h >= 0.18) return 'rising';
    if (delta24h <= -0.18) return 'falling';
    return 'steady';
  }

  const threshold = Math.max(30, current * 0.08);
  if (delta24h >= threshold) return 'rising';
  if (delta24h <= -threshold) return 'falling';
  return 'steady';
}

function sampleSeries(samples: GaugeSample[], maxSamples: number): GaugeSample[] {
  if (samples.length <= maxSamples) {
    return samples;
  }

  const sampled: GaugeSample[] = [];
  const step = (samples.length - 1) / Math.max(maxSamples - 1, 1);

  for (let index = 0; index < maxSamples; index += 1) {
    sampled.push(samples[Math.round(index * step)]);
  }

  return sampled.filter((sample, index) => index === 0 || sample !== sampled[index - 1]);
}
