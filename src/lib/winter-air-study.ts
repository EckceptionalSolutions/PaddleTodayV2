import { winterAirCoverage, winterDayWindow } from '@paddletoday/api-contract';
import { BlobPreconditionError, createJsonStorage, type JsonStorage } from './blob-storage';
import { forecastDateKey } from './forecast-time';
import { airStudyEvidence, trackStationHistory } from './nws';
import type { RiverScoreResult } from './types';
import { assessWinterDay } from './winter-rating';
import { WEATHER_STALE_MINUTES } from './weather-freshness';

const minute = 60_000;
const day = 1440 * minute;
export const duration = 30 * day;
export const prefix = 'experiments/winter-air-202612/';
const startKey = prefix + 'start.json';
const earliest = Date.parse('2026-12-20T22:00:00Z');
const latestStart = Date.parse('2026-12-24T00:00:00Z');

export function beginAirStudy(now: number) {
  trackStationHistory(now >= earliest && now < latestStart + duration);
}

function age(now: number, time?: string | null) {
  const ms = now - Date.parse(time ?? '');
  return Number.isFinite(ms) ? ms : null;
}

export function airCheck(result: RiverScoreResult) {
  const { weather, gauge, winter, winterTrip, river } = result;
  if (winter?.code !== 'possible-ice') return;
  const now = Date.parse(result.generatedAt);
  const study = airStudyEvidence(weather);
  const air = weather?.stationTemperature;
  const airMs = age(now, air?.time);
  const flowMs = age(now, gauge?.observedAt);
  const context = winter.iceContext ?? (winter.source ? 'notice' : 'possible-ice');
  const blockers: string[] = [];
  if (!study) blockers.push('no-station-history');
  if (!air || airMs == null || airMs < 0 || !Number.isFinite(air.value)) blockers.push('missing-air');
  else {
    if (airMs > 120 * minute) blockers.push('air-age');
    if (air.value < 40) blockers.push('cold-air');
  }
  if (!weather?.sustainedThawAt && !study?.graceThawAt) blockers.push('insufficient-thaw');
  if (flowMs == null || flowMs < 0 || flowMs > 120 * minute) blockers.push('flow-age');
  if (gauge?.unit !== 'cfs' || !(gauge.current > 0) || gauge.changePercent24h == null ||
    !(Math.abs(gauge.changePercent24h) <= 25)) blockers.push('flow');
  if (!winterTrip || winterTrip.water?.waterTempF != null || winterTrip.waterUnavailable ||
    winterTrip.waterUnverified) blockers.push('water');
  if ((age(now, weather?.lastObservedFreezeAt) ?? -1) < day) blockers.push('freeze-age');
  const observed = age(now, weather?.observedAt);
  const zone = weather?.timeZone;
  const date = zone && forecastDateKey(result.generatedAt, zone);
  if (!date || !zone || observed == null || observed < -5 * minute || observed > WEATHER_STALE_MINUTES * minute) {
    blockers.push('forecast-coverage');
  } else {
    const window = winterDayWindow(date, zone);
    const coverage = winterAirCoverage(weather, { ...window, start: Math.max(window.start, now) });
    if (!coverage.complete || coverage.minimum < 40) blockers.push('forecast');
  }

  // Only an independent replay can award a difference. Diagnostics above
  // are descriptive and cannot override the production assessment.
  let grace = context === 'recent-freeze';
  if (context === 'possible-ice' && weather && air && winterTrip && study?.graceThawAt &&
    airMs != null && airMs >= 0 && airMs <= 135 * minute) {
    const inputs = { now, river, gauge, evidence: winterTrip };
    const baseline = assessWinterDay({ ...inputs, weather });
    if (baseline?.reason !== winter.reason) blockers.push('replay-mismatch');
    else {
      // For a warm reading only the age predicate uses this timestamp.
      // Apply the 15 minutes on a private copy. Keep forecast age, gauge,
      // freeze time and the time of the original history check unchanged.
      const trial = assessWinterDay({ ...inputs, weather: {
        ...weather, sustainedThawAt: study.graceThawAt,
        stationTemperature: { ...air, time: new Date(now - Math.min(airMs, 120 * minute)).toISOString() },
      } });
      grace = trial?.iceContext === 'recent-freeze';
    }
  }
  return { slug: river.slug, context, station: study?.stationId ?? null, airMs, flowMs,
    airAt: air?.time, freezeAt: weather?.lastObservedFreezeAt, blockers, grace };
}

export type AirCheck = NonNullable<ReturnType<typeof airCheck>>;
// Records written before the UTC fix use hours relative to the refresh.
export type AirRun = { generatedAt: string; routes: number; checks: AirCheck[]; freezeHours?: 'utc' };
type Store = Pick<JsonStorage, 'readJson' | 'writeJson'>;

async function startTime(store: Store, at: number) {
  const existing = await store.readJson<number>(startKey);
  if (existing != null || at >= latestStart) return existing;
  try {
    await store.writeJson(startKey, at, { ifNoneMatch: '*' });
    return at;
  } catch (error) {
    if (!(error instanceof BlobPreconditionError)) throw error;
    return store.readJson<number>(startKey);
  }
}

export async function recordAirStudy(results: RiverScoreResult[], generatedAt: string, storage?: Store) {
  const at = Date.parse(generatedAt);
  if (!(at >= earliest && at < latestStart + duration)) return;
  const store = storage ?? createJsonStorage({
    containerSasUrl: process.env.RIVER_SNAPSHOT_CONTAINER_SAS_URL, requireBlobContainer: true,
    localDirectory: '', validate: value => typeof value === 'number' && value >= earliest && value < latestStart,
    label: 'winter-air', timeoutMs: 3000, retries: 1, space: 0, accessTier: 'Hot',
  });
  const start = await startTime(store, at);
  if (start == null || at < start || at >= start + duration) return;
  const checks = results.map(airCheck).filter((row): row is AirCheck => !!row);
  const run: AirRun = { generatedAt, routes: results.length, checks, freezeHours: 'utc' };
  try {
    await store.writeJson(prefix + at + '.json', run, { ifNoneMatch: '*' });
  } catch (error) {
    if (error instanceof BlobPreconditionError) return;
    throw error;
  }
  console.log('[winter-air]', generatedAt, 'checks', checks.length,
    'grace-only', checks.filter(c => c.grace && c.context === 'possible-ice').length,
    'ends', new Date(start + duration).toISOString());
}
