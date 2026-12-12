import type { RiverDetailApiResult, RiverHistoryDaySummary, RiverHistorySnapshot } from '@paddletoday/api-contract';
import {
  cleanBlobPath as cleanPathSegment,
  createJsonStorage,
  mutateJson,
  withJsonStorageLock,
  type JsonStorage,
} from './blob-storage';
import { mapWithConcurrency } from './async-concurrency';
import { isArrayOf, isNullableNumber, isNullableString, isNumber, isOneOf, isRecord, isString } from './json-guards';
import type { RiverScoreResult } from './types';
import { forgetCache } from './server-cache';
import { historyDatesThrough, isHistoryDate, previousHistoryDate } from './history-calendar';
import { isHistoryCaptureLease, withHistoryCaptureLease } from './history-capture-lease';
import { historyBucketForSlug, historyBucketName, historyStorageControlName, type HourlyHistoryBucket,
  HISTORY_BUCKET_LAYOUT, isHistoryBucket, isHistoryStorageControl, mergeHistoryDays, type HistoryStorageSelection } from './history-buckets';
import { drainHistoryWork, openHistoryRepository } from './history-storage';

const DEFAULT_HISTORY_DIR = '.local';
const HISTORY_TIME_ZONE = process.env.HISTORY_TIME_ZONE || 'America/Chicago';
export const DAILY_HISTORY_SUMMARY_MODE = 'daily-finalize-v1';
type HistorySummaryMode = 'legacy' | typeof DAILY_HISTORY_SUMMARY_MODE;
type FinalizationCheckpoint = {
  format: 'history-daily-finalization-v1';
  latestCaptureDate: string;
  knownRoutes: string[];
  pending: Record<string, string[]>;
};

function isFinalizationCheckpoint(value: unknown): value is FinalizationCheckpoint {
  if (!isRecord(value) || value.format !== 'history-daily-finalization-v1' || !isHistoryDate(value.latestCaptureDate)
    || !isArrayOf(value.knownRoutes, isString) || !isRecord(value.pending)) return false;
  const known = new Set(value.knownRoutes);
  return known.size === value.knownRoutes.length && Object.entries(value.pending).every(([date, slugs]) =>
    isHistoryDate(date) && isArrayOf(slugs, isString) && new Set(slugs).size === slugs.length && slugs.every(slug => known.has(slug)))
    && Buffer.byteLength(JSON.stringify(value)) <= 4 * 1024 * 1024;
}

export type { RiverHistoryDaySummary, RiverHistorySnapshot } from '@paddletoday/api-contract';

export interface RiverHistoryResult {
  slug: string;
  days: RiverHistoryDaySummary[];
  todayHourly: RiverHistorySnapshot[];
  latestSnapshotAt: string | null;
}

function isRiverHistorySnapshot(value: unknown): value is RiverHistorySnapshot {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isString(value.slug) &&
    isString(value.capturedAt) &&
    isString(value.localDate) &&
    isString(value.localHour) &&
    isNumber(value.score) &&
    isOneOf(value.rating, ['Strong', 'Good', 'Fair', 'No-go'] as const) &&
    isNumber(value.riverQuality) &&
    isNumber(value.windAdjustment) &&
    isNumber(value.temperatureAdjustment) &&
    isNumber(value.rainAdjustment) &&
    isNumber(value.comfortAdjustment) &&
    isString(value.gaugeBandLabel) &&
    isNullableString(value.gaugeNow) &&
    isNullableNumber(value.temperatureF) &&
    isNullableNumber(value.windMph) &&
    isNullableNumber(value.rainChance)
  );
}

function isRiverHistoryDaySummary(value: unknown): value is RiverHistoryDaySummary {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isString(value.date) &&
    isNumber(value.avgScore) &&
    isNumber(value.minScore) &&
    isNumber(value.maxScore) &&
    isNumber(value.latestScore) &&
    isOneOf(value.latestRating, ['Strong', 'Good', 'Fair', 'No-go'] as const) &&
    isNumber(value.sampleCount) &&
    isNullableNumber(value.morningScore) &&
    isNullableNumber(value.afternoonScore)
  );
}

function isRiverHistorySnapshotArray(value: unknown): value is RiverHistorySnapshot[] {
  return isArrayOf(value, isRiverHistorySnapshot);
}

function isRiverHistoryDaySummaryArray(value: unknown): value is RiverHistoryDaySummary[] {
  return isArrayOf(value, isRiverHistoryDaySummary);
}

type HistoryInput = Pick<RiverScoreResult, 'score' | 'rating' | 'riverQuality' | 'scoreBreakdown' |
  'gaugeBandLabel' | 'gauge' | 'weather'> & { river: { slug: string } };

export async function captureHistorySnapshotForResults(args: {
  results: RiverScoreResult[];
  now?: Date;
  dailySummaryMode?: HistorySummaryMode;
  storageLayout?: HistoryStorageSelection;
}) {
  return captureHistory(args, historyStorage(), historyPrefix());
}

async function captureHistory(args: {
  results: HistoryInput[];
  now?: Date;
  dailySummaryMode?: HistorySummaryMode;
  storageLayout?: HistoryStorageSelection;
}, storage: JsonStorage, prefix: string): Promise<{ routeCount: number; date: string; hour: string; storage: 'local' | 'blob'; dailySummaryMode: HistorySummaryMode;
  dailySummaryWrites: number; finalizedDays: number; storageLayout: HistoryStorageSelection;
  hourlyBlobWrites: number; dailyBlobWrites: number; layoutControlBlobWrites: number; bucketReadbacks: number }> {
  const now = args.now ?? new Date();
  const date = localDateKey(now);
  const hour = localHourKey(now);
  const writeConcurrency = positiveInteger(process.env.RIVER_HISTORY_WRITE_CONCURRENCY, 8);
  const mode = args.dailySummaryMode ?? process.env.RIVER_HISTORY_DAILY_SUMMARY_MODE ?? 'legacy';
  if (mode !== 'legacy' && mode !== DAILY_HISTORY_SUMMARY_MODE) throw new Error('Invalid RIVER_HISTORY_DAILY_SUMMARY_MODE.');
  const selection = args.storageLayout ?? process.env.RIVER_HISTORY_STORAGE_LAYOUT ?? 'auto';
  if (selection !== 'auto' && selection !== 'legacy' && selection !== HISTORY_BUCKET_LAYOUT) throw new Error('Invalid RIVER_HISTORY_STORAGE_LAYOUT.');
  const slugs = args.results.map(result => result.river.slug).sort();
  if (new Set(slugs).size !== slugs.length) throw new Error('Duplicate history route.');
  let dailySummaryWrites = 0, finalizedDays = 0;
  let storageLayout: HistoryStorageSelection = selection;
  let writes = { hourlyBlobWrites: 0, dailyBlobWrites: 0, layoutControlBlobWrites: 0, bucketReadbacks: 0 };
  if (!args.results.length) return { routeCount: 0, date, hour, storage: storage.kind, dailySummaryMode: mode,
    dailySummaryWrites, finalizedDays, storageLayout, ...writes };

  await withJsonStorageLock(`history-capture:${prefix}`, () => withHistoryCaptureLease(storage,
    `${prefix}/_capture-lease.json`, async assertOwned => {
      const original = await storage.readJsonWithEtag<FinalizationCheckpoint>(checkpointBlobName(prefix));
      if (original.value !== null && !isFinalizationCheckpoint(original.value)) throw new Error('Invalid history finalization journal.');
      const repository = await openHistoryRepository({ storage, prefix, validateBucket: validHistoryBucket,
        concurrency: writeConcurrency, writer: { selection, assertOwned, now } });
      storageLayout = repository.layout;
      // Register possible hourly objects before announcing the capture journal.
      await repository.prepareHourlyDate(date);
      const known = new Set(original.value?.knownRoutes ?? []);
      const pending = new Map(Object.entries(original.value?.pending ?? {}).map(([day, routes]) => [day, new Set(routes)]));
      const addPending = (day: string, slug: string) => {
        const routes = pending.get(day) ?? new Set<string>();
        routes.add(slug); pending.set(day, routes);
      };
      // Bootstrap each route once, preserving legacy summaries and repairing the
      // last known partial/missed-day boundary from retained hourly files.
      await drainHistoryWork(slugs.filter(slug => !known.has(slug)), writeConcurrency, async slug => {
        assertOwned();
        const daily = await repository.readDaily(slug, { days: 1, beforeDate: date });
        const latest = daily?.map(day => day.date).filter(day => day < date).sort().at(-1) ?? previousHistoryDate(date);
        for (const day of historyDatesThrough(latest, previousHistoryDate(date))) addPending(day, slug);
        known.add(slug);
      });
      for (const slug of slugs) addPending(date, slug);
      const checkpoint: FinalizationCheckpoint = {
        format: 'history-daily-finalization-v1',
        latestCaptureDate: original.value && original.value.latestCaptureDate > date ? original.value.latestCaptureDate : date,
        knownRoutes: [...known].sort(),
        pending: Object.fromEntries([...pending].sort(([a], [b]) => a.localeCompare(b)).map(([day, routes]) => [day, [...routes].sort()])),
      };
      if (!isFinalizationCheckpoint(checkpoint)) throw new Error('History finalization journal is invalid or exceeds 4 MiB.');
      // Announce possible writes before issuing them. Failed/partial captures
      // remain discoverable to readers and retries, including removed routes.
      assertOwned();
      if (JSON.stringify(checkpoint) !== JSON.stringify(original.value)) {
        await storage.writeJson(checkpointBlobName(prefix), checkpoint, original.etag ? { ifMatch: original.etag } : { ifNoneMatch: '*' });
      }
      await drainHistoryWork(args.results, writeConcurrency, async result => {
        assertOwned();
        const snapshot = buildSnapshot(result, now, date, hour);
        await repository.appendHourly(snapshot);
      });
      await repository.flush('hourly');
      const work = new Map<string, Set<string>>();
      const addWork = (slug: string, day: string) => {
        const dates = work.get(slug) ?? new Set<string>(); dates.add(day); work.set(slug, dates);
      };
      for (const [day, routes] of pending) {
        if (day < checkpoint.latestCaptureDate) for (const slug of routes) addWork(slug, day);
      }
      if (mode === 'legacy') for (const slug of slugs) addWork(slug, date);
      await drainHistoryWork([...work], writeConcurrency, async ([slug, dates]) => {
        assertOwned();
        const summaries: RiverHistoryDaySummary[] = [];
        for (const day of [...dates].sort()) {
          assertOwned();
          const samples = await repository.readHourly(slug, day);
          if (samples?.length) {
            summaries.push(summarizeSnapshots(samples, day));
            if (day < checkpoint.latestCaptureDate) finalizedDays++;
          }
        }
        if (await repository.upsertDaily(slug, summaries)) dailySummaryWrites++;
      });
      await repository.flush('daily');
      // Publish completion only after all daily arrays are durable. Empty dates
      // remove an announced-but-never-written attempt without inventing samples.
      for (const [slug, dates] of work) for (const day of dates) pending.get(day)?.delete(slug);
      const completed = { ...checkpoint, pending: Object.fromEntries([...pending].filter(([, routes]) => routes.size)
        .sort(([a], [b]) => a.localeCompare(b)).map(([day, routes]) => [day, [...routes].sort()])) };
      if (JSON.stringify(completed) !== JSON.stringify(checkpoint)) {
        await mutateJson<FinalizationCheckpoint>({ storage, blobName: checkpointBlobName(prefix), initial: checkpoint,
          mutate: () => { assertOwned(); return completed; } });
      }
      writes = { ...repository.stats };
  }));
  forgetCache('history:', { prefix: true });

  return {
    routeCount: args.results.length,
    date,
    hour,
    storage: storage.kind,
    dailySummaryMode: mode,
    dailySummaryWrites,
    finalizedDays,
    storageLayout,
    ...writes,
  };
}

// Local replay only. Reuse the same hourly repository and finalization logic,
// without a second round of gauge or weather reads or any live history target.
export async function captureLocalPublicationHistory(
  storage: JsonStorage, details: RiverDetailApiResult[], published: number,
) {
  if (storage.kind !== 'local' || !details.length || !Number.isSafeInteger(published)) {
    throw new Error('Invalid local history capture');
  }
  const { now, results, expected } = localHistoryInputs(details, published);
  const saved = await captureHistory({
    results, now, dailySummaryMode: DAILY_HISTORY_SUMMARY_MODE, storageLayout: HISTORY_BUCKET_LAYOUT,
  }, storage, localHistoryPrefix);
  await checkStoredSamples(storage, expected);
  return saved;
}

const localHistoryPrefix = 'shadow/history-data';
type HistoryReader = Pick<JsonStorage, 'kind' | 'readJson'>;

function localHistoryInputs(details: RiverDetailApiResult[], published: number) {
  const now = new Date(published);
  const date = localDateKey(now);
  const hour = localHourKey(now);
  const results = details.map(result => ({ ...result, riverQuality: result.scoreBreakdown.riverQuality }));
  const expected = results.map(row => buildSnapshot(row, now, date, hour));
  if (!isRiverHistorySnapshotArray(expected)) throw new Error('Incomplete history inputs');
  return { now, results, expected };
}

// Confirmations attest to the original write. Recheck retained samples against
// the first immutable publication before crediting an hour or accepting a replay.
export function localHistoryVerifier(reader: HistoryReader) {
  // Reuse a single day of validated buckets within an immutable audit export.
  // Writers and individual retries always start with an empty cache.
  const buckets = new Map<string, HourlyHistoryBucket>();
  let previousDate: string | undefined;
  return async (details: RiverDetailApiResult[], published: number) => {
    if (reader.kind !== 'local' || !details.length || !Number.isSafeInteger(published)) throw new Error('Invalid history audit');
    const { expected } = localHistoryInputs(details, published);
    const date = expected[0].localDate;
    if (date !== previousDate) buckets.clear();
    previousDate = date;
    await checkStoredSamples(reader, expected, buckets);
  };
}

async function checkStoredSamples(
  reader: HistoryReader, expected: RiverHistorySnapshot[], buckets = new Map<string, HourlyHistoryBucket>(),
) {
  const date = expected[0].localDate;
  const control = await reader.readJson(historyStorageControlName(localHistoryPrefix));
  if (!isHistoryStorageControl(control) || control.activeLayout !== HISTORY_BUCKET_LAYOUT ||
      !control.hourlyDates.includes(date)) throw new Error('Missing local history layout');
  for (const snapshot of expected) {
    const index = historyBucketForSlug(snapshot.slug);
    const name = historyBucketName(localHistoryPrefix, control.generation, 'hourly', date, index);
    let bucket = buckets.get(name);
    if (!bucket) {
      const data = await reader.readJson(name);
      if (!isHistoryBucket(data, isRiverHistorySnapshotArray, isRiverHistoryDaySummaryArray) ||
          data.kind !== 'hourly' || data.period !== date || data.bucket !== index) throw new Error('Invalid hourly history');
      bucket = data;
      buckets.set(name, bucket);
    }
    const rows = bucket.routes[snapshot.slug];
    if (!rows?.some(row => JSON.stringify(row) === JSON.stringify(snapshot))) throw new Error('History readback mismatch');
  }
}

export async function getRiverHistory(args: {
  slug: string;
  days?: number;
  now?: Date;
}): Promise<RiverHistoryResult> {
  const now = args.now ?? new Date();
  const storage = historyStorage();
  const date = localDateKey(now);
  // Read the publication checkpoint before daily arrays. A newer checkpoint
  // therefore cannot hide daily writes that were still pending when read began.
  const checkpoint = await storage.readJson<FinalizationCheckpoint>(checkpointBlobName());
  if (checkpoint !== null && !isFinalizationCheckpoint(checkpoint)) throw new Error('Invalid history finalization journal.');
  // Load the storage manifest after the finalization journal and without a
  // control cache: completed daily writes must never be hidden by old month metadata.
  const repository = await openHistoryRepository({ storage, prefix: historyPrefix(), validateBucket: validHistoryBucket });
  const daily = await repository.readDaily(args.slug, { days: args.days ?? 7 });
  const pendingDates = [...new Set([date, ...(checkpoint ? Object.entries(checkpoint.pending)
    .filter(([day, routes]) => day <= date && routes.includes(args.slug)).map(([day]) => day)
    : daily.at(-1)?.date && daily.at(-1)!.date < date ? [daily.at(-1)!.date] : [])])].sort();
  const pending = await mapWithConcurrency(pendingDates, 6, async day => ({ day,
    samples: await repository.readHourly(args.slug, day) }));
  const derivedDaily = pending.filter(item => item.samples.length)
    .reduce((days, item) => upsertDailySummary(days, summarizeSnapshots(item.samples, item.day)), daily);
  const limitedDays = derivedDaily.slice(-Math.max(1, args.days ?? 7));
  const todayHourly = (pending.find(item => item.day === date)?.samples ?? []).sort((left, right) => left.capturedAt.localeCompare(right.capturedAt));

  return {
    slug: args.slug,
    days: limitedDays,
    todayHourly,
    latestSnapshotAt: todayHourly.at(-1)?.capturedAt ?? limitedDays.at(-1)?.date ?? null,
  };
}

export function summarizeSnapshots(
  snapshots: RiverHistorySnapshot[],
  date: string = snapshots[0]?.localDate ?? ''
): RiverHistoryDaySummary {
  const sorted = [...snapshots].sort((left, right) => left.capturedAt.localeCompare(right.capturedAt));
  const scores = sorted.map((snapshot) => snapshot.score);
  const latest = sorted.at(-1);
  const avgScore =
    scores.length > 0 ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0;
  const morning = sorted.find((snapshot) => snapshot.localHour >= '06:00' && snapshot.localHour < '12:00') ?? null;
  const afternoon =
    [...sorted].reverse().find((snapshot) => snapshot.localHour >= '12:00' && snapshot.localHour < '18:00') ?? null;

  return {
    date,
    avgScore,
    minScore: scores.length > 0 ? Math.min(...scores) : 0,
    maxScore: scores.length > 0 ? Math.max(...scores) : 0,
    latestScore: latest?.score ?? 0,
    latestRating: latest?.rating ?? 'No-go',
    sampleCount: sorted.length,
    morningScore: morning?.score ?? null,
    afternoonScore: afternoon?.score ?? null,
  };
}

function buildSnapshot(result: HistoryInput, now: Date, date: string, hour: string): RiverHistorySnapshot {
  return {
    slug: result.river.slug,
    capturedAt: now.toISOString(),
    localDate: date,
    localHour: hour,
    score: result.score,
    rating: result.rating,
    riverQuality: result.riverQuality,
    windAdjustment: result.scoreBreakdown.windAdjustment,
    temperatureAdjustment: result.scoreBreakdown.temperatureAdjustment,
    rainAdjustment: result.scoreBreakdown.rainAdjustment,
    comfortAdjustment: result.scoreBreakdown.comfortAdjustment,
    gaugeBandLabel: result.gaugeBandLabel,
    gaugeNow: result.gauge
      ? `${result.gauge.current.toFixed(result.gauge.unit === 'ft' ? 2 : 0).replace(/\.00$/, '')} ${result.gauge.unit}`
      : null,
    temperatureF: result.weather?.temperatureF ?? null,
    windMph: result.weather?.windMph ?? null,
    rainChance: result.weather?.next12hPrecipProbabilityMax ?? null,
  };
}

function upsertDailySummary(
  existing: RiverHistoryDaySummary[],
  next: RiverHistoryDaySummary
): RiverHistoryDaySummary[] {
  return mergeHistoryDays(existing, [next]);
}

function checkpointBlobName(prefix = historyPrefix()) { return `${prefix}/_daily-finalization.json`; }

export async function exportHistoryBucketsToLegacy() {
  const storage = historyStorage();
  const result = await withJsonStorageLock(`history-capture:${historyPrefix()}`, () => withHistoryCaptureLease(storage,
    `${historyPrefix()}/_capture-lease.json`, async assertOwned => {
      const repository = await openHistoryRepository({ storage, prefix: historyPrefix(), validateBucket: validHistoryBucket,
        concurrency: positiveInteger(process.env.RIVER_HISTORY_WRITE_CONCURRENCY, 8),
        writer: { selection: 'auto', assertOwned, now: new Date() } });
      return repository.exportLegacy();
    }));
  forgetCache('history:', { prefix: true });
  return result;
}

function validHistoryBucket(value: unknown) { return isHistoryBucket(value, isRiverHistorySnapshotArray, isRiverHistoryDaySummaryArray); }

function historyPrefix() {
  return cleanPathSegment(process.env.RIVER_HISTORY_BLOB_PREFIX || 'river-history');
}

function historyStorage(): JsonStorage {
  return createJsonStorage({
    containerSasUrl: process.env.RIVER_HISTORY_CONTAINER_SAS_URL,
    localDirectory: process.env.RIVER_HISTORY_DIR || DEFAULT_HISTORY_DIR,
    validate: (value) => isRiverHistorySnapshotArray(value) || isRiverHistoryDaySummaryArray(value)
      || isFinalizationCheckpoint(value) || isHistoryCaptureLease(value) || isHistoryStorageControl(value) || validHistoryBucket(value),
    label: 'history',
    accessTier: 'Hot',
  });
}

function localDateKey(date: Date) {
  const parts = zonedParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function localHourKey(date: Date) {
  const parts = zonedParts(date);
  return `${parts.hour}:00`;
}

function zonedParts(date: Date) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: HISTORY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  const map = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour,
  };
}

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
