import { fetchJson } from './http';
import { gaugeHistory } from './scoring/recent-gauge';
import { readingSourceLabelForProvider } from './source-adapters';
import type { GaugeReading, RiverGaugeSource } from './types';

// This response has no station identifier. Pin both the location and the observed (never forecast) series.
const observations = 'https://api.water.noaa.gov/nwps/v1/gauges/TELT2/stageflow/observed';

export async function fetchJohnsonRanch(source: RiverGaugeSource): Promise<GaugeReading | null> {
  if (source.id !== 'nwps-TELT2' || source.siteId !== 'TELT2' || source.provider !== 'nwps' ||
      source.metric !== 'discharge_cfs' || source.unit !== 'cfs') return null;
  const series = await fetchJson<{
    pedts: string; primaryName: string; primaryUnits: string; secondaryName: string; secondaryUnits: string;
    data: { validTime: string; primary: number | null; secondary: number | null }[];
  }>(observations, { timeoutMs: 9000, retries: 2 });
  if (series?.pedts !== 'HGIRG' || series.primaryName !== 'Stage' || series.primaryUnits !== 'ft' ||
      series.secondaryName !== 'Flow' || series.secondaryUnits !== 'kcfs' || !Array.isArray(series.data)) return null;

  const now = Date.now();
  const readings = new Map<number, typeof series.data[number]>();
  for (const point of series.data) {
    if (typeof point?.validTime !== 'string' || !point.validTime.endsWith('Z')) return null;
    const time = Date.parse(point.validTime);
    if (!Number.isFinite(time) || time > now) return null;
    if (time < now - 7 * 86400000) continue;
    const previous = readings.get(time);
    if (previous && (previous.secondary !== point.secondary || previous.primary !== point.primary)) return null;
    readings.set(time, point);
  }
  const samples = [];
  let stage: number | null = null;
  for (const [time, point] of [...readings].sort(([a], [b]) => a - b)) {
    const flow = point.secondary;
    if (flow == null || !Number.isFinite(flow) || flow < 0) {
      // Do not fall back to an older flow or compute a trend across missing data.
      samples.length = 0;
      continue;
    }
    samples.push({ observedAt: new Date(time).toISOString(), value: Number((flow * 1000).toFixed(6)) });
    stage = Number.isFinite(point.primary) ? point.primary : null;
  }
  const latest = samples.at(-1);
  if (!latest) return null;
  return {
    ...gaugeHistory(source.metric, samples, latest),
    sourceId: source.id,
    unit: source.unit,
    gaugeHeightNow: stage,
    dischargeNow: latest.value,
    gaugeSource: readingSourceLabelForProvider(source.provider),
    waterTempF: null,
    waterTempObservedAt: null,
    waterTempSource: null,
  };
}
