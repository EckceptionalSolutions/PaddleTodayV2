import { stageLimits, additionalDischarge, suwanneeLeg, flowPolicy, flowCheckExpired, applyRouteAccessDetail, applyRouteAccessSummary, applyRouteAccessWeekend, hasRouteAccessRules } from '@paddletoday/api-contract';
import { routeInventory } from '../data/rivers';
import { winterEvidenceExpired } from './winter-rating';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  cleanBlobPath as cleanPathSegment,
  createJsonStorage,
  parseContainerSas,
  type JsonStorage,
} from './blob-storage';
import {
  isArrayOf,
  isNumber,
  isOptionalString,
  isRecord,
  isString,
} from './json-guards';
import {
  serializeSnapshotRow,
  difficultyOptionsForRoutes,
  distanceRangeForLabels,
  type RiverDetailApiResult,
  type RiverGroupApiResult,
  type RiverSummaryApiItem,
  type WeekendSummaryApiItem,
} from './api-contract';
import { expireSummaryAssessment, expireDetailAssessment, todayBoardConfidenceWeight, snapshotFreshnessMetadata, staleSnapshotReadiness as markReadinessStale } from '@paddletoday/api-contract';
import { getRiverGroupHeroPhoto } from '../data/river-group-hero';
import { getAllRiverScores, getRiverBySlug, getRiverGroupById, listRiverGroups, listRivers, listScoredRivers } from './rivers';
import { prepareSnapshotGauges } from './usgs';
import { logSnapshotWrite } from './alert-run-timing';
import { beginPublication, planPublication, type PublicationJournal } from './snapshot-publication';
import { assertSnapshotQuality } from './snapshot-quality';
import { alertCatalog, readAlertCommit, readAreaAlertBoards } from './alert-publication';
import { assertScoredCatalogCoverage, catalogRevision } from './catalog-coverage';
import { gaugeDisplayForSource } from './source-adapters';
import { conditionZoneIdForRiver } from './condition-zones';
import { isScoreEligible } from '../data/route-publication';
import { corridorForSlug } from '../data/route-corridors';
import { prepareSnapshotWriter, publishDetails } from './snapshot-order';
import { forgetCache, peekCachedOnError, remember } from './server-cache';
import { detailFromSummaryItem, normalizeSummarySnapshotItem, winneboujouAccess } from './snapshot-summary-fallback';
import type { RiverScoreResult } from './types';
import { buildDetailBatches, detailBucketForSlug, isRiverDetailBatch, DETAIL_BATCH_FORMAT,
  type RiverDetailBatch } from './snapshot-detail-batches';

const DEFAULT_SNAPSHOT_DIR = '.local';
// Full score-eligible catalog snapshots now exceed the former 4 MiB limit.
const MAX_SUMMARY_SNAPSHOT_BYTES = 16 * 1024 * 1024;
const DEFAULT_SNAPSHOT_READ_CACHE_TTL_MS = 45_000;
const SNAPSHOT_READ_CACHE_MAX_ENTRIES = 96;

function isRiverSummaryApiItem(value: unknown): value is RiverSummaryApiItem {
  if (!isRecord(value) || !isRecord(value.river)) {
    return false;
  }

  return (
    isString(value.river.slug) &&
    isOptionalString(value.river.estimatedPaddleTime) &&
    isOptionalString(value.river.difficulty)
  );
}

function isRiverDetailApiResult(value: unknown): value is RiverDetailApiResult {
  if (!isRecord(value) || !isRecord(value.river)) {
    return false;
  }

  return isString(value.river.slug) && isOptionalString(value.river.estimatedPaddleTime);
}

function isWeekendSummaryApiItem(value: unknown): value is WeekendSummaryApiItem {
  if (!isRecord(value) || !isRecord(value.river) || !isRecord(value.weekend) || !isRecord(value.current)) {
    return false;
  }

  return (
    isString(value.river.slug) &&
    isOptionalString(value.river.estimatedPaddleTime) &&
    isOptionalString(value.river.difficulty) &&
    isString(value.weekend.label) &&
    isNumber(value.weekend.score) &&
    isString(value.weekend.confidence) &&
    isNumber(value.current.score)
  );
}

function isRiverGroupApiResult(value: unknown): value is RiverGroupApiResult {
  return isRecord(value) && isRecord(value.group) && isString(value.group.riverId) && isArrayOf(value.routes, isRiverDetailApiResult);
}

function isRiverSummarySnapshot(value: unknown): value is RiverSummarySnapshot {
  return isRecord(value) && isString(value.generatedAt) && isNumber(value.riverCount) && isArrayOf(value.rivers, isRiverSummaryApiItem);
}

function isRiverDetailSnapshot(value: unknown): value is RiverDetailSnapshot {
  return isRecord(value) && isString(value.generatedAt) && isRiverDetailApiResult(value.result);
}

function isWeekendSummarySnapshot(value: unknown): value is WeekendSummarySnapshot {
  return (
    isRecord(value) &&
    isString(value.generatedAt) &&
    isString(value.label) &&
    isNumber(value.riverCount) &&
    isNumber(value.withheldCount) &&
    isArrayOf(value.rivers, isWeekendSummaryApiItem)
  );
}

function isRiverGroupSnapshot(value: unknown): value is RiverGroupSnapshot {
  return isRecord(value) && isString(value.generatedAt) && isRiverGroupApiResult(value.result);
}

export interface RiverSummarySnapshot {
  detailLayout?: typeof DETAIL_BATCH_FORMAT;
  catalog?: { revision: string; sourceRevision: string | null; publicRoutes: number; scoredRoutes: number };
  generatedAt: string;
  riverCount: number;
  rivers: RiverSummaryApiItem[];
}

export interface RiverDetailSnapshot {
  generatedAt: string;
  result: RiverDetailApiResult;
}

export interface WeekendSummarySnapshot {
  generatedAt: string;
  label: string;
  riverCount: number;
  withheldCount: number;
  rivers: WeekendSummaryApiItem[];
}

export interface RiverGroupSnapshot {
  generatedAt: string;
  result: RiverGroupApiResult;
}

export type StoredSnapshotStatus = 'fresh' | 'stale';

export interface StoredSnapshotMetadata {
  snapshotStatus: StoredSnapshotStatus;
  snapshotAgeSeconds: number;
}

export interface StoredSnapshotReadOptions {
  allowStale?: boolean;
}

type StoredSnapshot<T> = T & StoredSnapshotMetadata;
const normalizedSummaries = new WeakMap<RiverSummarySnapshot, Partial<Record<StoredSnapshotStatus, RiverSummaryApiItem[]>>>();
const projectedSummaries = new WeakMap<RiverSummaryApiItem[], RiverSummaryApiItem[]>();
const normalizedWeekends = new WeakMap<WeekendSummarySnapshot, Partial<Record<StoredSnapshotStatus, WeekendSummaryApiItem[]>>>();

export async function scoreRoutesForSnapshot(concurrency: number, options?: { recoverWeather?: boolean }) {
  const routes = listScoredRivers();
  const upstream = routes.flatMap(({ slug }) => [
    ...(suwanneeLeg(slug)?.stations.map(s => s.siteId) ?? []),
    ...stageLimits(slug).map(s => s.siteId),
    flowPolicy(slug)?.upstream, additionalDischarge(slug)?.siteId,
  ].filter((id): id is string => !!id));
  await prepareSnapshotGauges(routes.map(route => route.gaugeSource), upstream);
  const results = await getAllRiverScores({ concurrency, failOnGaugeDeferral: true, recoverWeather: options?.recoverWeather });
  assertScoredCatalogCoverage(routes.map(route => route.slug), results.map(result => result.river.slug));
  assertSnapshotQuality(results);
  return results;
}

export async function captureRiverSnapshots(args: {
  results: RiverScoreResult[];
  generatedAt?: string;
  writeConcurrency?: number;
  publication?: PublicationJournal;
  detailLayout?: 'legacy' | typeof DETAIL_BATCH_FORMAT;
}): Promise<{
  generatedAt: string;
  routeCount: number;
  groupCount: number;
  storage: 'local' | 'blob';
  detailBlobCount: number;
  detailLayout: 'legacy' | typeof DETAIL_BATCH_FORMAT;
}> {
  const generatedAt = args.generatedAt ?? new Date().toISOString();
  const storage = snapshotStorage();
  const rows = args.results.map(result => serializeSnapshotRow(result, generatedAt));
  const summary = buildSummarySnapshot(rows, generatedAt);
  const weekendSummary = buildWeekendSummarySnapshot(rows, generatedAt);
  const groupCount = listRiverGroups().length;

  const layout = args.detailLayout ?? process.env.RIVER_SNAPSHOT_DETAIL_LAYOUT ?? 'legacy';
  if (layout !== 'legacy' && layout !== DETAIL_BATCH_FORMAT) throw new Error('Invalid RIVER_SNAPSHOT_DETAIL_LAYOUT.');
  const routeBlobs: Array<{ name: string; payload: RiverDetailSnapshot | RiverDetailBatch }> = layout === DETAIL_BATCH_FORMAT
    ? buildDetailBatches(rows.map(row => row.detail), generatedAt)
      .map(payload => ({ name: detailBatchBlobName(payload.bucket), payload }))
    : rows.map(({ detail }) => ({ name: detailBlobName(detail.river.slug), payload: { generatedAt, result: detail } }));
  if (layout === DETAIL_BATCH_FORMAT) summary.detailLayout = DETAIL_BATCH_FORMAT;
  assertSnapshotSize(summaryBlobName(), summary, MAX_SUMMARY_SNAPSHOT_BYTES);

  // Keep upstream/storage fan-out bounded so a refresh cannot starve normal API
  // traffic. Group responses are derived from the summary instead of writing a
  // duplicate collection for every river family. Publish summaries last.
  const plan = args.publication && planPublication(args.publication, summary, storage, snapshotPrefix(),
    routeBlobs, alertCatalog(listRivers()));
  const write = await prepareSnapshotWriter(storage, summaryBlobName(), generatedAt);
  const confirmation = plan && await beginPublication(plan);
  await publishDetails(routeBlobs, args.writeConcurrency ?? 12, write);
  await write(weekendSummaryBlobName(), weekendSummary);
  const writeStarted = args.publication?.clock();
  const startedMs = Date.now();
  await write(summaryBlobName(), summary);
  if (storage.kind === 'blob') logSnapshotWrite(generatedAt, startedMs);
  // The worker may share a process with an API in local/dev deployments. Never
  // let a just-published generation remain hidden behind a read cache.
  forgetCache('snapshot:', { prefix: true });
  if (confirmation) {
    try { await confirmation(writeStarted!); }
    catch { throw new Error('Summary committed but publication evidence is incomplete'); }
  }

  return {
    generatedAt,
    routeCount: args.results.length,
    groupCount,
    storage: storage.kind,
    detailBlobCount: routeBlobs.length,
    detailLayout: layout,
  };
}

export async function getStoredRiverSummarySnapshot(
  options: StoredSnapshotReadOptions = {},
): Promise<StoredSnapshot<RiverSummarySnapshot> | null> {
  const snapshot = await readStoredOrLocalSummary();
  const metadata = snapshot ? storedSnapshotMetadata(snapshot) : null;
  if (!snapshot || !metadata || (metadata.snapshotStatus === 'stale' && !options.allowStale)) {
    return null;
  }

  const versions = normalizedSummaries.get(snapshot) ?? {};
  const rivers = versions[metadata.snapshotStatus] ??= snapshot.rivers
    .filter((item) => isCurrentScoreSnapshot(item.river))
    .map(normalizeSummarySnapshotItem)
    .map((item) => metadata.snapshotStatus === 'stale' ? markSummarySnapshotItemStale(item) : item);
  normalizedSummaries.set(snapshot, versions);
  // The river's calendar can change while this generation remains fresh.
  const now = Date.now();
  const current = rivers.map(item => {
    const expired = metadata.snapshotStatus !== 'stale' && evidenceExpired(item);
    return applyRouteAccessSummary(expired ? expireSummaryAssessment(item, now) : item, now);
  });
  if (rivers.length === 0) return null;

  // Expiry and access checks can create equivalent rows on every read. Reuse the
  // last array only after rechecking all rows so the JSON cache can hit safely.
  const previous = projectedSummaries.get(rivers) ?? rivers;
  const result = current.every((item, i) => item === previous[i] || isDeepStrictEqual(item, previous[i]))
    ? previous : current;
  projectedSummaries.set(rivers, result);

  return {
    ...snapshot,
    ...metadata,
    riverCount: rivers.length,
    rivers: result,
  };
}

async function readStoredOrLocalSummary(): Promise<RiverSummarySnapshot | null> {
  return readCachedSnapshot('summary', async () => (
    (await snapshotStorage().readJson<RiverSummarySnapshot>(summaryBlobName())) ??
    (await readLocalSummaryFallback())
  ));
}

async function readLocalSummaryFallback(): Promise<RiverSummarySnapshot | null> {
  try {
    const payload = await readFile(resolve(process.cwd(), 'tmp-summary.json'), 'utf8');
    const parsed: unknown = JSON.parse(payload);
    return isRiverSummarySnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function getStoredRiverDetailSnapshot(
  slug: string,
  options: StoredSnapshotReadOptions & { commit?: Pick<Awaited<ReturnType<typeof readAlertCommit>>, 'publication' | 'matches'> } = {},
): Promise<StoredSnapshot<RiverDetailSnapshot> | null> {
  const route = getRiverBySlug(slug);
  if (!route || !isScoreEligible(route)) {
    return null;
  }

  // A worker has already read the authoritative summary. Reuse its layout,
  // isolate the detail cache per commit and never synthesize a missing detail.
  const publication = options.commit?.publication;
  const key = publication ? `alert-detail:${publication.generatedAt}:${slug}` : `detail:${slug}`;
  const snapshot = await readCachedSnapshot(key, async () => {
    const summary = publication ?? await readStoredOrLocalSummary();
    if (summary?.detailLayout === DETAIL_BATCH_FORMAT) {
      const bucket = detailBucketForSlug(slug);
      const batch = await readCachedSnapshot<RiverDetailBatch>(`detail-bucket:${bucket}:${summary.generatedAt}`,
        () => snapshotStorage().readJson<RiverDetailBatch>(detailBatchBlobName(bucket)), true).catch(() => null);
      // A fixed bucket is atomic, just as the former per-route blob was. Accept a
      // newer in-progress refresh; never regress behind the published summary.
      const result = batch?.bucket === bucket && storedSnapshotMetadata(batch)
        && Date.parse(batch.generatedAt) >= Date.parse(summary.generatedAt)
        ? batch.results.find(item => item.river.slug === slug) : null;
      if (batch && result) return { generatedAt: batch.generatedAt, result };
      return publication ? null : readSummaryDetailFallback(slug);
    }
    return (await snapshotStorage().readJson<RiverDetailSnapshot>(detailBlobName(slug)))
      ?? (publication ? null : readSummaryDetailFallback(slug));
  });
  // Compare the stored fields on every read. Expiry can change readiness and
  // live status during projection without invalidating the publication.
  if (snapshot && options.commit && !options.commit.matches(slug, snapshot)) return null;
  return projectDetailSnapshot(snapshot, options);
}

export function getCachedRiverDetailFallback(slug: string) {
  const summary = peekCachedOnError<RiverSummarySnapshot>('snapshot', 'snapshot:summary');
  return projectDetailSnapshot(detailFromStoredSummary(summary, slug), { allowStale: true });
}

function projectDetailSnapshot(snapshot: RiverDetailSnapshot | null, options: StoredSnapshotReadOptions) {
  const metadata = snapshot ? storedSnapshotMetadata(snapshot) : null;
  if (!snapshot || !metadata || !isCurrentScoreSnapshot(snapshot.result.river) || (metadata.snapshotStatus === 'stale' && !options.allowStale)) {
    return null;
  }

  const result = normalizeDetailSnapshotResult(snapshot.result);

  return {
    ...snapshot,
    ...metadata,
    result: projectDetailAvailability(result, metadata.snapshotStatus === 'stale'),
  };
}

export async function getStoredWeekendSummarySnapshot(
  options: StoredSnapshotReadOptions = {},
): Promise<StoredSnapshot<WeekendSummarySnapshot> | null> {
  const snapshot = await readCachedSnapshot('weekend', async () => (
    (await snapshotStorage().readJson<WeekendSummarySnapshot>(weekendSummaryBlobName())) ??
    (await readSummaryWeekendFallback())
  ));
  const metadata = snapshot ? storedSnapshotMetadata(snapshot) : null;
  if (!snapshot || !metadata || (metadata.snapshotStatus === 'stale' && !options.allowStale)) {
    return null;
  }

  // An explicitly withheld board is a completed forecast. Falling through to
  // live scoring here can time out while recomputing the entire catalog.
  if (Array.isArray(snapshot.rivers) && snapshot.rivers.length === 0) {
    if (snapshot.riverCount !== 0 || !Number.isSafeInteger(snapshot.withheldCount)
        || snapshot.withheldCount <= 0 || snapshot.label !== 'Weekend') return null;
    return { ...snapshot, ...metadata };
  }

  const versions = normalizedWeekends.get(snapshot) ?? {};
  const rivers = versions[metadata.snapshotStatus] ??= snapshot.rivers
    .filter((item) => isCurrentScoreSnapshot(item.river))
    .map(normalizeWeekendSnapshotItem)
    .map((item) => metadata.snapshotStatus === 'stale' ? markWeekendSnapshotItemStale(item) : item);
  normalizedWeekends.set(snapshot, versions);
  const now = Date.now();
  const eligible = rivers.map(item => evidenceExpired(item) ? null : applyRouteAccessWeekend(item, now));
  const current = eligible.every((item, i) => item === rivers[i]) ? rivers : eligible.filter(item => item !== null);
  if (rivers.length === 0) return null;

  return {
    ...snapshot,
    ...metadata,
    riverCount: current.length,
    withheldCount: snapshot.withheldCount + rivers.length - current.length,
    rivers: current,
  };
}

export async function getStoredRiverGroupSnapshot(
  riverId: string,
  options: StoredSnapshotReadOptions = {},
): Promise<StoredSnapshot<RiverGroupSnapshot> | null> {
  const snapshot = await readSummaryGroupFallback(riverId);
  const metadata = snapshot ? storedSnapshotMetadata(snapshot) : null;
  if (!snapshot || !metadata || (metadata.snapshotStatus === 'stale' && !options.allowStale)) {
    return null;
  }

  return {
    ...snapshot,
    ...metadata,
    result: {
      ...snapshot.result,
      routes: snapshot.result.routes
        .filter((result) => isCurrentScoreSnapshot(result.river))
        .map(normalizeDetailSnapshotResult)
        .map((result) => projectDetailAvailability(result, metadata.snapshotStatus === 'stale')),
    },
  };
}

async function readSummaryDetailFallback(slug: string): Promise<RiverDetailSnapshot | null> {
  return detailFromStoredSummary(await readStoredOrLocalSummary(), slug);
}

function detailFromStoredSummary(summary: RiverSummarySnapshot | null | undefined, slug: string): RiverDetailSnapshot | null {
  const item = summary?.rivers.find((river) => river.river.slug === slug && isCurrentScoreSnapshot(river.river));
  return summary && item ? { generatedAt: summary.generatedAt, result: detailFromSummaryItem(item) } : null;
}

async function readSummaryWeekendFallback(): Promise<WeekendSummarySnapshot | null> {
  const summary = await readStoredOrLocalSummary();
  if (!summary) {
    return null;
  }

  const rivers = summary.rivers
    .filter((item) => isCurrentScoreSnapshot(item.river))
    .map(normalizeSummarySnapshotItem)
    .filter(item => !item.gaugeContext)
    .map((item) => ({
      river: {
        riverId: item.river.riverId,
        conditionZoneId: item.river.conditionZoneId,
        slug: item.river.slug,
        name: item.river.name,
        reach: item.river.reach,
        state: item.river.state,
        region: item.river.region,
        latitude: item.river.latitude,
        longitude: item.river.longitude,
        distanceLabel: item.river.distanceLabel,
        estimatedPaddleTime: item.river.estimatedPaddleTime,
        difficulty: item.river.difficulty,
        routeType: item.river.routeType,
      },
      current: {
        score: item.score,
        rating: item.rating,
        gaugeBandLabel: item.gaugeBandLabel,
      },
      weekend: {
        label: 'Current board',
        score: item.score,
        rating: item.rating,
        confidence: item.confidence.label,
        explanation: 'Weekend forecast data is unavailable, so this card is using the stored current board.',
        summary: item.summary.shortExplanation || item.explanation,
        signalLine: item.summary.rawSignalLine,
      },
      liveData: {
        overall: item.liveData.overall,
        summary: item.liveData.summary,
        gaugeState: item.liveData.gaugeState,
        gaugeDetail: item.liveData.gaugeDetail,
        weatherState: item.liveData.weatherState,
        weatherDetail: item.liveData.weatherDetail,
      },
      generatedAt: summary.generatedAt,
    }));

  return {
    generatedAt: summary.generatedAt,
    label: 'Current board fallback',
    riverCount: rivers.length,
    withheldCount: 0,
    rivers,
  };
}

async function readSummaryGroupFallback(riverId: string): Promise<RiverGroupSnapshot | null> {
  const summary = await readStoredOrLocalSummary();
  const routes = summary?.rivers
    .filter((item) => item.river.riverId === riverId && isCurrentScoreSnapshot(item.river))
    .map((item) => detailFromSummaryItem(item))
    .sort((left, right) => right.score - left.score);

  if (!summary || !routes?.length) {
    return null;
  }

  const states = [...new Set(routes.map((route) => route.river.state))].sort();
  const regions = [...new Set(routes.map((route) => route.river.region))].sort();

  return {
    generatedAt: summary.generatedAt,
    result: {
      group: {
        riverId,
        name: getRiverGroupById(riverId)?.name ?? routes[0]?.river.name ?? riverId,
        routeCount: routes.length,
        stateSummary: states.join(', '),
        regionSummary: regions.join(', '),
        regions,
        difficultyOptions: difficultyOptionsForRoutes(routes.map((route) => route.river.profile.difficulty)),
        distanceRange: distanceRangeForLabels(routes.map((route) => route.river.distanceLabel)),
        heroPhoto: getRiverGroupHeroPhoto(riverId, routes.map((route) => route.river)),
      },
      routes,
    },
  };
}

/** A timestamp cannot establish which scoring model produced a result.
 * Never relabel an old score with the current model or revive a planning trip.
 */
function isCurrentScoreSnapshot(stored: { slug: string; conditionZoneId?: string }): boolean {
  const route = getRiverBySlug(stored.slug);
  return Boolean(route && isScoreEligible(route)
    && stored.conditionZoneId === conditionZoneIdForRiver(route));
}

export function isStoredSnapshotFresh(snapshot: { generatedAt: string }) {
  return storedSnapshotMetadata(snapshot)?.snapshotStatus === 'fresh';
}

export function storedSnapshotMetadata(snapshot: { generatedAt: string }): StoredSnapshotMetadata | null {
  return snapshotFreshnessMetadata(snapshot);
}

function evidenceExpired(item: { winterValidUntil?: string; river: { slug: string } }) {
  return flowCheckExpired(item, Date.now()) || winterEvidenceExpired(item.river.slug, item.winterValidUntil);
}

function markSummarySnapshotItemStale(item: RiverSummaryApiItem): RiverSummaryApiItem {
  const staleSummary = staleSnapshotMessage(item.generatedAt);
  return {
    ...item,
    readiness: markReadinessStale(item.readiness),
    liveData: {
      ...item.liveData,
      overall: item.liveData.overall === 'offline' ? 'offline' : 'degraded',
      summary: staleSummary,
      gaugeState: item.liveData.gaugeState === 'unavailable' ? 'unavailable' : 'stale',
      gaugeDetail: `${item.liveData.gaugeDetail} ${staleSummary}`,
      weatherState: item.liveData.weatherState === 'unavailable' ? 'unavailable' : 'stale',
      weatherDetail: `${item.liveData.weatherDetail} ${staleSummary}`,
    },
  };
}

function markWeekendSnapshotItemStale(item: WeekendSummaryApiItem): WeekendSummaryApiItem {
  const staleSummary = staleSnapshotMessage(item.generatedAt);
  return {
    ...item,
    liveData: {
      ...item.liveData,
      overall: item.liveData.overall === 'offline' ? 'offline' : 'degraded',
      summary: staleSummary,
      gaugeState: item.liveData.gaugeState === 'unavailable' ? 'unavailable' : 'stale',
      gaugeDetail: `${item.liveData.gaugeDetail} ${staleSummary}`,
      weatherState: item.liveData.weatherState === 'unavailable' ? 'unavailable' : 'stale',
      weatherDetail: `${item.liveData.weatherDetail} ${staleSummary}`,
    },
  };
}

function projectDetailAvailability(result: RiverDetailApiResult, stale: boolean) {
  if (stale) return markDetailSnapshotResultStale(result);
  return evidenceExpired(result) ? expireDetailAssessment(result, Date.now()) : result;
}

function markDetailSnapshotResultStale(result: RiverDetailApiResult): RiverDetailApiResult {
  const staleSummary = staleSnapshotMessage(result.generatedAt);
  return {
    ...result,
    readiness: markReadinessStale(result.readiness),
    liveData: {
      ...result.liveData,
      overall: result.liveData.overall === 'offline' ? 'offline' : 'degraded',
      summary: staleSummary,
      gauge: {
        ...result.liveData.gauge,
        state: result.liveData.gauge.state === 'unavailable' ? 'unavailable' : 'stale',
        detail: `${result.liveData.gauge.detail} ${staleSummary}`,
      },
      weather: {
        ...result.liveData.weather,
        state: result.liveData.weather.state === 'unavailable' ? 'unavailable' : 'stale',
        detail: `${result.liveData.weather.detail} ${staleSummary}`,
      },
    },
  };
}

function staleSnapshotMessage(generatedAt: string) {
  const metadata = storedSnapshotMetadata({ generatedAt });
  const ageMinutes = Math.max(1, Math.round((metadata?.snapshotAgeSeconds ?? 0) / 60));
  const ageLabel = ageMinutes >= 120 ? `${Math.round(ageMinutes / 60)} hours` : `${ageMinutes} minutes`;
  return `The latest successful Paddle Today snapshot is ${ageLabel} old. Treat these conditions as stale and verify before driving or launching.`;
}

function normalizeWeekendSnapshotItem(item: WeekendSummaryApiItem): WeekendSummaryApiItem {
  const river = getRiverBySlug(item.river.slug);
  const { safetyProfile: _safetyProfile, logistics: storedLogistics, ...storedRiver } = item.river;
  return {
    ...item,
    river: {
      ...storedRiver,
      estimatedPaddleTime: item.river.estimatedPaddleTime || river?.logistics?.estimatedPaddleTime || '',
      difficulty: item.river.difficulty || river?.profile.difficulty || 'moderate',
      routeType: item.river.routeType || river?.routeType || 'recreational',
      accessPoints: item.river.accessPoints || river?.accessPoints,
      ...winneboujouAccess(river),
      logistics: {
        campingClassification:
          storedLogistics?.campingClassification
          ?? river?.logistics?.campingClassification
          ?? 'unknown',
      },
    },
  };
}

function winneboujouDetailAccess(river: ReturnType<typeof getRiverBySlug>) {
  const access = winneboujouAccess(river);
  return access && { ...access, logistics: river?.logistics };
}

function normalizeDetailSnapshotResult(result: RiverDetailApiResult): RiverDetailApiResult {
  const river = getRiverBySlug(result.river.slug);
  return applyRouteAccessDetail({
    ...result,
    readiness: result.readiness ?? {
      status: result.liveData.gauge.state !== 'live' ? 'withheld' : result.rating === 'No-go' ? 'skip' : 'verify',
      label: result.liveData.gauge.state !== 'live' ? 'Withheld' : result.rating === 'No-go' ? 'Skip' : 'Verify',
      reason: 'Derived from a stored result created before explicit readiness was available.',
    },
    outlooks: result.outlooks.map((outlook) => ({
      ...outlook,
      direction: outlook.direction ?? 'uncertain',
      scoreRange: outlook.scoreRange && outlook.scoreRange.min < outlook.scoreRange.max ? outlook.scoreRange : null,
      explanation: outlook.score != null && (!outlook.scoreRange || outlook.scoreRange.min === outlook.scoreRange.max)
        ? outlook.explanation + ' No uncertainty range is available for this estimate.' : outlook.explanation,
    })),
    river: {
      ...result.river,
      estimatedPaddleTime: result.river.estimatedPaddleTime || river?.logistics?.estimatedPaddleTime || '',
      routeType: result.river.routeType || river?.routeType || 'recreational',
      safetyProfile: result.river.safetyProfile || river?.safetyProfile,
      accessPoints: result.river.accessPoints || river?.accessPoints,
      logistics: hasRouteAccessRules(result.river.slug) && river?.logistics ? river.logistics : result.river.logistics || river?.logistics,
      gaugeSource:
        river && !result.river.gaugeSource.display
          ? {
              ...result.river.gaugeSource,
              display: gaugeDisplayForSource(river.gaugeSource),
            }
          : result.river.gaugeSource,
      ...winneboujouDetailAccess(river),
    },
  }, Date.now());
}

type SnapshotRow = ReturnType<typeof serializeSnapshotRow>;

function buildSummarySnapshot(results: SnapshotRow[], generatedAt: string): RiverSummarySnapshot {
  return {
    catalog: {
      revision: catalogRevision(listRivers()), sourceRevision: process.env.SOURCE_REVISION || null,
      publicRoutes: listRivers().length, scoredRoutes: listScoredRivers().length,
    },
    generatedAt,
    riverCount: results.length,
    rivers: results.map(row => row.summary),
  };
}

function buildWeekendSummarySnapshot(results: SnapshotRow[], generatedAt: string): WeekendSummarySnapshot {
  const rivers = results
    .map(row => row.weekend)
    .filter((item): item is WeekendSummaryApiItem => Boolean(item))
    .sort((left, right) => {
      if (left.weekend.score !== right.weekend.score) {
        return right.weekend.score - left.weekend.score;
      }

      const leftConfidence = todayBoardConfidenceWeight[left.weekend.confidence] ?? 0;
      const rightConfidence = todayBoardConfidenceWeight[right.weekend.confidence] ?? 0;
      if (leftConfidence !== rightConfidence) {
        return rightConfidence - leftConfidence;
      }

      return right.current.score - left.current.score;
    });

  return {
    generatedAt,
    label: rivers[0]?.weekend.label ?? 'Weekend',
    riverCount: rivers.length,
    withheldCount: Math.max(0, results.length - rivers.length),
    rivers,
  };
}

export function openAlertCommit() {
  return readAlertCommit(snapshotStorage(), summaryBlobName(), alertCatalog(listRivers(), routeInventory));
}

export async function openAreaAlertBoards(includeWeekend: boolean) {
  const boards = await readAreaAlertBoards(snapshotStorage(), summaryBlobName(), weekendSummaryBlobName(),
    alertCatalog(listRivers()), includeWeekend);
  const eligible = (item: RiverSummaryApiItem | WeekendSummaryApiItem) =>
    isCurrentScoreSnapshot(item.river) && !evidenceExpired(item);
  return { ...boards, today: boards.today.filter(eligible), weekend: boards.weekend?.filter(eligible) ?? null };
}

function summaryBlobName() {
  return `${snapshotPrefix()}/summary.json`;
}

function weekendSummaryBlobName() {
  return `${snapshotPrefix()}/weekend-summary.json`;
}

function detailBlobName(slug: string) {
  return `${snapshotPrefix()}/details/${slug}.json`;
}

function detailBatchBlobName(bucket: number) {
  return `${snapshotPrefix()}/detail-buckets-v1/${String(bucket).padStart(2, '0')}.json`;
}

function snapshotPrefix() {
  return cleanPathSegment(process.env.RIVER_SNAPSHOT_BLOB_PREFIX || 'river-snapshots');
}

function snapshotStorage(): JsonStorage {
  const configuredContainerSasUrl = process.env.RIVER_SNAPSHOT_CONTAINER_SAS_URL?.trim() ?? '';
  if (configuredContainerSasUrl && !parseContainerSas(configuredContainerSasUrl)) {
    throw new Error('RIVER_SNAPSHOT_CONTAINER_SAS_URL must be a valid container SAS URL.');
  }

  return createJsonStorage({
    containerSasUrl: configuredContainerSasUrl,
    localDirectory: process.env.RIVER_SNAPSHOT_DIR || DEFAULT_SNAPSHOT_DIR,
    validate: (value) => (
      isRiverSummarySnapshot(value)
      || isRiverDetailSnapshot(value)
      || isWeekendSummarySnapshot(value)
      || isRiverGroupSnapshot(value)
      || isRiverDetailBatch(value)
    ),
    label: 'snapshot',
    space: 0,
    accessTier: 'Hot',
  });
}

async function readCachedSnapshot<T>(key: string, load: () => Promise<T | null>, batch = false): Promise<T | null> {
  const ttlMs = positiveInteger(process.env.RIVER_SNAPSHOT_READ_CACHE_TTL_MS, DEFAULT_SNAPSHOT_READ_CACHE_TTL_MS);
  return remember({
    key: `snapshot:${key}`,
    namespace: batch ? 'snapshot-detail-buckets' : 'snapshot',
    ttlMs,
    staleWhileErrorMs: ttlMs * 3,
    maxEntries: batch ? 8 : SNAPSHOT_READ_CACHE_MAX_ENTRIES,
    maxEntriesPrefix: 'snapshot:',
    load,
  });
}

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function assertSnapshotSize(blobName: string, value: unknown, maxBytes: number) {
  const bytes = Buffer.byteLength(JSON.stringify(value));
  if (bytes > maxBytes) {
    throw new Error(
      `Snapshot ${blobName} is ${bytes} bytes; maximum is ${maxBytes}. `
      + 'Move detail-only fields out of the summary contract.',
    );
  }
}
