import { kountze, needsFlowHistory } from '@paddletoday/api-contract';
import { recentLow } from './scoring/recent-gauge';
import { fetchJson, UpstreamRateLimitError } from './http';
import { UsgsQuotaDeferred, usgsRetryDelayMs } from './usgs-quota';
import { remember } from './server-cache';
import { readingSourceLabelForProvider } from './source-adapters';
import type { GaugeMetric, GaugeReading, GaugeSample, RiverGaugeSource, TrendDirection } from './types';

const CONTINUOUS = new URL('https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items');
const HOUR = 3_600_000;
const MAX_PAGES = 4;
const RESPONSE_LIMIT = '10000';
const SITES_PER_REQUEST = 3;
type PendingSite = { resolve: (reading: SiteReadings) => void; reject: (error: unknown) => void };
const pendingSites = new Map<string, PendingSite[]>();
let flushScheduled = false;

function queueSiteReadings(siteId: string): Promise<SiteReadings> {
  return new Promise((resolve, reject) => {
    const waiting = pendingSites.get(siteId) ?? [];
    pendingSites.set(siteId, [...waiting, { resolve, reject }]);
    if (flushScheduled) return;
    flushScheduled = true;
    // Coalesce the concurrent per-route loads issued by the snapshot worker.
    setTimeout(flushPendingSites, 15);
  });
}

function flushPendingSites() {
  flushScheduled = false;
  const queued = [...pendingSites];
  pendingSites.clear();
  for (let index = 0; index < queued.length; index += SITES_PER_REQUEST) {
    const batch = queued.slice(index, index + SITES_PER_REQUEST);
    void loadSiteReadings(batch.map(([siteId]) => siteId)).then(
      (readings) => {
        for (const [siteId, waiters] of batch) {
          const reading = readings.get(siteId) ?? { '00060': null, '00065': null };
          for (const waiter of waiters) waiter.resolve(reading);
        }
      },
      (error) => {
        for (const [, waiters] of batch) for (const waiter of waiters) waiter.reject(error);
      },
    );
  }
}

const EXPECTED_UNITS = { '00065': 'ft', '00060': 'ft^3/s', '00010': 'degC' } as const;
type ParameterCode = keyof typeof EXPECTED_UNITS;
type ObservationPage = {
  numberReturned?: number;
  features: Array<{ properties?: Record<string, unknown> }>;
  links?: Array<{ rel?: string; href?: string }>;
};
export async function fetchStageSample(siteId: string) {
  const reading = (await getSiteReadings(siteId))['00065'];
  if (!reading || reading.iceObservedAt) return;
  return { siteId, value: reading.current, observedAt: reading.observedAt };
}

export async function fetchFlowHistory(siteId: string) {
  const data = await getSiteReadings(siteId);
  return { siteId, samples: data.history ?? [] };
}

// Retain the original stage timestamps, independent of the discharge sensor.
export async function fetchKountzeStages() {
  const data = await getSiteReadings(kountze.siteId);
  return data.kountzeStages?.map(({ value, observedAt }) => ({ siteId: kountze.siteId, value, observedAt }));
}

type SiteReadings = { kountzeStages?: GaugeSample[]; history?: GaugeSample[] } & Record<'00060' | '00065', Omit<GaugeReading, 'sourceId' | 'unit' | 'gaugeSource'> | null> & { water?: import('@paddletoday/api-contract').WinterWater; iceTime?: Partial<Record<'00060' | '00065', string>> };

function getSiteReadings(siteId: string) {
  return remember({
    namespace: 'usgs-scoring-site',
    key: siteId,
    // The one-shot scheduled worker can pause during a provider cooldown.
    // Keep the original observed timestamps when scoring its collected readings.
    ttlMs: (process.env.USGS_SCORING_WORK === 'scheduled' ? 30 : 5) * 60_000,
    staleWhileErrorMs: 0, // The route cache owns stale-on-error fallback.
    maxEntries: 2048,
    load: () => queueSiteReadings(siteId),
  });
}

// Fill the same cache used by route scoring. Form full batches across routes
// instead of relying on gauge loads to coincide with slower weather requests.
export async function prepareSnapshotGauges(sources: RiverGaugeSource[], extraSites: string[] = []) {
  const sites = [...new Set(sources.filter(source => source.provider === 'usgs').map(source => source.siteId).concat(extraSites))];
  const sitesPerWave = 6 * SITES_PER_REQUEST;
  // Always leave the last ten minutes of the job for scoring and publication.
  const waitDeadline = Date.now() + 20 * 60_000;
  const scheduled = process.env.USGS_SCORING_WORK === 'scheduled';
  let waited = false;
  console.log(`[snapshots] preparing ${sites.length} USGS sites (${scheduled ? 'scheduled' : 'optional'})`);
  for (let i = 0; i < sites.length;) {
    const wave = sites.slice(i, i + (i === 0 ? 1 : sitesPerWave));
    let outstanding = wave;
    while (outstanding.length) {
      const results = await Promise.allSettled(outstanding.map(getSiteReadings));
      const limited: string[] = [];
      let longestWait = 0;
      for (const [index, result] of results.entries()) {
        if (result.status !== 'rejected') continue;
        const error = result.reason;
        if (error instanceof UsgsQuotaDeferred) throw error;
        // Route scoring may retry other site-specific errors or use its fallback.
        if (!(error instanceof UpstreamRateLimitError)) continue;
        const delay = usgsRetryDelayMs(error.retryAfter, Date.now());
        if (!scheduled || waited || !delay || Date.now() + delay > waitDeadline) {
          throw new Error(`USGS gauge refresh rate limited after ${i} sites. ${error.message}. Existing snapshots were preserved.`);
        }
        limited.push(outstanding[index]);
        longestWait = Math.max(longestWait, delay);
      }
      if (!limited.length) break;
      console.log(`[snapshots] USGS requested a ${Math.ceil(longestWait / 1000)}s cooldown after ${i} sites; resuming ${limited.length} rate-limited sites`);
      waited = true;
      await new Promise(resolve => setTimeout(resolve, longestWait + 100));
      outstanding = limited;
    }
    i += wave.length;
  }
}

export async function fetchUsgsWinterEvidence(source: RiverGaugeSource) {
  const data = await getSiteReadings(source.siteId);
  const code = source.metric === 'discharge_cfs' ? '00060' : '00065';
  // A later numeric sample does not establish that the reach is clear.
  // Keep the flag's own timestamp. Trip assessment applies the 24-hour limit.
  return {
    water: data.water && { ...data.water, waterTempSource: source.detailUrl ?? data.water.waterTempSource },
    iceObservedAt: data.iceTime?.[code],
  };
}

export async function fetchUsgsGaugeReading(source: RiverGaugeSource): Promise<GaugeReading | null> {
  const readings = await getSiteReadings(source.siteId);
  const code = source.metric === 'discharge_cfs' ? '00060' : '00065';
  const reading = readings[code];
  return reading && {
    ...reading,
    // Keep direct station history on cached reads without relabelling the latest sample.
    iceObservedAt: source.kind === 'direct' ? readings.iceTime?.[code] : reading.iceObservedAt,
    sourceId: source.id,
    unit: source.unit,
    gaugeSource: readingSourceLabelForProvider(source.provider),
  };
}

async function loadSiteReadings(siteIds: string[], now = Date.now()): Promise<Map<string, SiteReadings>> {
  const locations = new Map(siteIds.map(siteId => [`USGS-${siteId}`, siteId]));

  const start = now - 7 * 24 * HOUR;
  const first = new URL(CONTINUOUS);
  first.search = new URLSearchParams({
    monitoring_location_id: [...locations.keys()].join(','),
    parameter_code: '00065,00060,00010',
    statistic_id: '00011',
    datetime: `${new Date(start).toISOString()}/${new Date(now).toISOString()}`,
    f: 'json',
    limit: RESPONSE_LIMIT,
  }).toString();

  // A site can have more than one sensor for a parameter. Never create a
  // hybrid hydrograph or compare today's sensor with yesterday's other sensor.
  type SiteSeries = Map<ParameterCode, Map<string, Map<number, GaugeSample>>>;
  const sites = new Map<string, SiteSeries>();
  const conflicts = new Set<string>();
  let stageConflict = false;
  const latestIce = new Map<string, NonNullable<SiteReadings['iceTime']>>();
  const visited = new Set<string>();
  const deadline = Date.now() + 20_000;
  const key = process.env.USGS_API_KEY?.trim();
  let next: URL | null = first;

  for (let page = 0; next && page < MAX_PAGES; page++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0 || visited.has(next.href)) throw new Error('USGS scoring pagination did not complete');
    visited.add(next.href);
    const attempts = page === 0 && remaining >= 12_000 ? 2 : 1;
    const response: ObservationPage = await fetchJson(next.href, {
      timeoutMs: Math.min(9_000, Math.floor((remaining - (attempts - 1) * 250) / attempts)),
      retries: attempts,
      headers: key ? { 'X-Api-Key': key } : {},
      decoder: decodeObservationPage,
      usgsWork: process.env.USGS_SCORING_WORK === 'scheduled' ? 'scheduled' : 'optional',
    });
    for (const feature of response.features) {
      const properties = feature?.properties;
      if (!properties || typeof properties.monitoring_location_id !== 'string' || properties.statistic_id !== '00011') continue;
      const siteId = locations.get(properties.monitoring_location_id);
      if (!siteId) continue;
      const code = properties.parameter_code as ParameterCode;
      if (!Object.hasOwn(EXPECTED_UNITS, code) || properties.unit_of_measure !== EXPECTED_UNITS[code]) continue;
      const { time, time_series_id: seriesId, value: raw } = properties;
      if (typeof time !== 'string' || typeof seriesId !== 'string' || !seriesId.trim()) continue;
      const timestamp = Date.parse(time);
      if (!Number.isFinite(timestamp) || timestamp < start || timestamp > now) continue;
      const ice = code !== '00010' && String(properties.qualifier ?? '').split(',').some(flag => flag.trim().toLowerCase() === 'ice');
      if (ice) {
        const flags = latestIce.get(siteId) ?? {};
        const observedAt = new Date(timestamp).toISOString();
        if (!flags[code] || flags[code]! < observedAt) flags[code] = observedAt;
        latestIce.set(siteId, flags);
      }
      if (typeof raw !== 'number' && !(typeof raw === 'string' && raw.trim())) continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value <= -9999 || (code === '00010' && (value < -3 || value > 49)) || (code === '00060' && value < 0)) continue;
      const seriesByCode = sites.get(siteId) ?? new Map();
      sites.set(siteId, seriesByCode);
      const series = seriesByCode.get(code) ?? new Map<string, Map<number, GaugeSample>>();
      seriesByCode.set(code, series);
      const samples = series.get(seriesId) ?? new Map<number, GaugeSample>();
      series.set(seriesId, samples);
      const previous = samples.get(timestamp);
      if (siteId === kountze.siteId && code === '00065' && previous &&
          (previous.value !== value || !!previous.iceAffected !== ice)) stageConflict = true;
      if (code === '00060' && previous && (previous.value !== value || !!previous.iceAffected !== ice)) {
        conflicts.add(siteId);
      }
      samples.set(timestamp, {
        observedAt: new Date(timestamp).toISOString(), value,
        ...(ice && { iceAffected: true }),
      });
    }
    const link = response.links?.find((item) => item?.rel === 'next');
    if (link) {
      if (typeof link.href !== 'string' || !link.href) throw new Error('Invalid USGS scoring pagination link');
      const candidate: URL = new URL(link.href, next);
      if (candidate.origin !== CONTINUOUS.origin || candidate.pathname !== CONTINUOUS.pathname ||
          candidate.username || candidate.password) throw new Error('Unexpected USGS scoring pagination URL');
      candidate.hash = '';
      candidate.searchParams.delete('api_key');
      next = candidate;
    } else {
      next = null;
    }
  }
  if (next) throw new Error('USGS scoring observation page limit exceeded');

  return new Map(siteIds.map(siteId => [siteId, {
    ...toSiteReadings(sites.get(siteId) ?? new Map(), needsFlowHistory(siteId) && !conflicts.has(siteId),
      siteId === kountze.siteId && !stageConflict), iceTime: latestIce.get(siteId),
  }]));
}

function toSiteReadings(seriesByCode: Map<ParameterCode, Map<string, Map<number, GaugeSample>>>, unambiguous: boolean, keepStage: boolean): SiteReadings {
  const samplesFor = (code: ParameterCode): GaugeSample[] => {
    let selected: GaugeSample[] = [];
    for (const [, samples] of [...(seriesByCode.get(code) ?? [])].sort(([a], [b]) => a.localeCompare(b))) {
      const ordered = [...samples].sort(([a], [b]) => a - b).map(([, sample]) => sample);
      if (!selected.length || ordered.at(-1)!.observedAt > selected.at(-1)!.observedAt) selected = ordered;
    }
    return selected;
  };

  const stage = samplesFor('00065');
  const flow = samplesFor('00060');
  const temperature = samplesFor('00010').at(-1);
  const toReading = (metric: GaugeMetric, samples: GaugeSample[]): SiteReadings['00060'] => {
    const latest = samples.at(-1);
    if (!latest) return null;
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
      gaugeHeightNow: stage.at(-1)?.value ?? null,
      dischargeNow: flow.at(-1)?.value ?? null,
      waterTempF: temperature ? temperature.value * 9 / 5 + 32 : null,
      waterTempObservedAt: temperature?.observedAt ?? null,
      waterTempSource: temperature ? 'USGS Water Data' : null,
    };
  };
  // Keep dense observations inside the site cache only. Chart samples miss short crests.
  // Do not join different stage sensors or bridge invalid observations.
  const kountzeStages = keepStage && seriesByCode.get('00065')?.size === 1
    ? stage.slice(stage.findLastIndex(s => s.iceAffected || s.value < 0) + 1) : undefined;
  return { kountzeStages, history: unambiguous ? flow : undefined,
    '00060': toReading('discharge_cfs', flow), '00065': toReading('gage_height_ft', stage),
    water: temperature && { waterTempF: temperature.value * 9 / 5 + 32,
      waterTempObservedAt: temperature.observedAt, waterTempSource: 'USGS Water Data' } };
}

function decodeObservationPage(body: unknown): ObservationPage {
  const page = body as Partial<ObservationPage> | null;
  if (!Array.isArray(page?.features) || (page.links !== undefined && !Array.isArray(page.links))) {
    throw new Error('Invalid USGS scoring observation response');
  }
  // A partial response can retain a valid flow while dropping the cold-water
  // or ice evidence. Check each raw page before filtering or caching a site.
  if (page.numberReturned !== undefined && page.numberReturned !== page.features.length) {
    throw new Error('USGS scoring observation count mismatch');
  }
  return page as ObservationPage;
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
