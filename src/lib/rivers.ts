import { qualifyRouteEstimate } from './route-estimate-review';
import { gaugeAuthority, gaugeCacheKey } from './gauge-compatibility';
import { distanceMiles } from '@paddletoday/api-contract';
import { publicRivers, routeInventory } from '../data/rivers';
import { hasQualifyingGauge, isScoreEligible } from '../data/route-publication';
import { riverTripDetails } from '../data/river-trip-details';
import { classifyCamping } from './camping-classification';
import { scoreRiverCondition } from './scoring';
import { remember } from './server-cache';
import { upstreamCacheLimit } from './upstream-cache-policy';
import { UsgsQuotaDeferred } from './usgs-quota';
import { isReviewedWaterStation, winterEnabled } from './winter-rating';
import { westFork, additionalDischarge, flowPolicy, suwanneeLeg, stagePolicies } from '@paddletoday/api-contract';
import { fetchStageHistory, fetchStageSample, fetchFlowHistory, fetchUsgsWinterEvidence } from './usgs';
import { fetchGaugeReading } from './gauges';
import { weatherAtScoring } from './nws';
import { fetchWeatherSnapshot, type WeatherRetry } from './weather';
import { mapWithConcurrency } from './async-concurrency';
import type { River, RiverAccessPoint, RiverScoreResult } from './types';
import { corridorForSlug } from '../data/route-corridors';
import { coordinateWithheldRouteSlugs } from '../data/generated/withheld-route-slugs';
import { riverGroupName } from './river-group-name';

const GAUGE_CACHE_TTL_MS = 5 * 60 * 1000;
const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const PLANNING_WEATHER_RETRY_MS = 60_000;
// Two rain attempts plus backoff take 6.25s of the nine-second route deadline.
const ROUTE_RAIN_ATTEMPT_MS = 3_000;
const STALE_WHILE_ERROR_MS = 30 * 60 * 1000;
const INFERRED_RIVER_SPLIT_DISTANCE_MILES = 150;
const ALL_RIVER_SCORE_CONCURRENCY = 12;

// Generated from the current coordinate verification queue. Routes stay
// private until every failed or cross-route-conflicting access is resolved.
export const WITHHELD_ROUTE_SLUGS = new Set<string>(coordinateWithheldRouteSlugs);

const inferredRiverIdsBySlug = buildInferredRiverIds();
let routeIndexes: RouteIndexes | null = null;
let upstreamCacheLimits: { gauge: number; weather: number } | null = null;

export function getUpstreamCacheLimits() {
  if (!upstreamCacheLimits) {
    const routes = listRivers();
    upstreamCacheLimits = {
      gauge: upstreamCacheLimit(new Set(routes.filter(isScoreEligible).map(gaugeCacheKey)).size, process.env.CANOE_GAUGE_CACHE_MAX_ENTRIES),
      weather: upstreamCacheLimit(new Set(routes.map(weatherCacheKey)).size, process.env.CANOE_WEATHER_CACHE_MAX_ENTRIES),
    };
  }
  return upstreamCacheLimits;
}

export interface RiverGroup {
  riverId: string;
  name: string;
  routeCount: number;
  states: string[];
  regions: string[];
  routes: River[];
}

export interface RiverStateGroup {
  slug: string;
  name: string;
  routeCount: number;
  riverCount: number;
  regions: string[];
  routes: River[];
}

interface RouteIndexes {
  routes: River[];
  bySlug: Map<string, River>;
  routesByRiverId: Map<string, River[]>;
  riverGroups: RiverGroup[];
  riverGroupById: Map<string, RiverGroup>;
  stateGroups: RiverStateGroup[];
  stateGroupBySlug: Map<string, RiverStateGroup>;
}

export function listRivers(): River[] {
  return [...getRouteIndexes().routes];
}

export function listScoredRivers(): River[] {
  return [...getRouteIndexes().routes].filter(isScoreEligible);
}

// Internal audit tooling needs every source route, including routes withheld
// from public pages while coordinate verification is incomplete.
export function listAllRiversForAudit(): River[] {
  return routeInventory.map(enrichRiver);
}

export function getRiverBySlug(slug: string): River | undefined {
  return getRouteIndexes().bySlug.get(slug);
}

export async function getRiverScore(slug: string): Promise<RiverScoreResult | null> {
  const river = getRiverBySlug(slug);
  if (!river || !isScoreEligible(river)) {
    return null;
  }

  return scoreRiver(river);
}

export async function getRiverWeather(slug: string) {
  const river = getRiverBySlug(slug);
  if (!river) return null;
  return getCachedWeatherSnapshot(river);
}

type ScoreInputs = Parameters<typeof scoreRiverCondition>[0];

type WeatherRecovery = Map<string, {
  retry: WeatherRetry;
  failedAt: number;
  routes: ScoreInputs[];
}>;

export async function getAllRiverScores(options?: { concurrency?: number; failOnGaugeDeferral?: boolean; recoverWeather?: boolean }): Promise<RiverScoreResult[]> {
  const routes = listScoredRivers();
  const recovery: WeatherRecovery | undefined = options?.recoverWeather ? new Map() : undefined;
  const inputs = await mapWithConcurrency(
    routes,
    options?.concurrency ?? ALL_RIVER_SCORE_CONCURRENCY,
    river => collectRiverInputs(river, { failOnGaugeDeferral: options?.failOnGaugeDeferral, recovery }),
  );
  if (recovery?.size) await recoverSnapshotWeather(recovery);
  // A catalog sweep takes several minutes. Evaluate every freshness and safety
  // rule at the same instant after the last read, using original observation times.
  const now = new Date();
  let expiredReplaced = 0;
  const results = inputs.map(input => {
    const weather = weatherAtScoring(input.weather, now.getTime());
    if (weather !== input.weather) expiredReplaced++;
    return scoreRiverCondition({ ...input, weather, now });
  });
  if (recovery && expiredReplaced) {
    console.log(`[snapshots] expired station fallback routes=${expiredReplaced}`);
  }
  return results;
}

async function recoverSnapshotWeather(recovery: WeatherRecovery) {
  // A single short outage can cover many routes sharing the same put-in.
  // Give NWS a minute to recover. Stop starting work after a minute or four
  // misses. Requests still use the normal pacing, cooldown and timeouts.
  const start = Date.now();
  const eligible = [...recovery.values()].filter(job => job.routes.length && start - job.failedAt >= 60_000);
  let attempted = 0, failed = 0, restored = 0;
  await mapWithConcurrency(eligible, 4, async job => {
    if (Date.now() - start >= 60_000 || failed >= 4) return;
    attempted++;
    const weather = await job.retry().catch(() => null);
    if (!weather) { failed++; return; }
    for (const inputs of job.routes) {
      // Re-evaluate the original evidence at the current time without
      // repeating gauge, history or rainfall requests.
      const score = scoreRiverCondition({ ...inputs, weather });
      if (score.liveData.weather.state === 'live') {
        inputs.weather = weather;
        restored++;
      }
    }
  });
  console.log(`[snapshots] weather recovery locations=${recovery.size} attempted=${attempted} failed=${failed} restoredRoutes=${restored}`);
}

export function getRiversByRiverId(riverId: string): River[] {
  return [...(getRouteIndexes().routesByRiverId.get(riverId) ?? [])];
}

export function findNearestRouteOnAnotherRiver(river: River, radiusMiles: number) {
  // A degree of latitude spans slightly more than 69 miles on our distance model.
  // This conservative bound includes boundary ties and candidates across state lines.
  const maxLatitudeDifference = radiusMiles / 69;
  let nearest: { route: River; distanceMiles: number } | null = null;
  for (const candidate of getRouteIndexes().routes) {
    if (candidate.slug === river.slug || candidate.riverId === river.riverId) continue;
    if (Math.abs(candidate.latitude - river.latitude) > maxLatitudeDifference) continue;
    const miles = distanceMiles(river.latitude, river.longitude, candidate.latitude, candidate.longitude);
    if (miles <= radiusMiles && (nearest === null || miles < nearest.distanceMiles)) {
      nearest = { route: candidate, distanceMiles: miles };
    }
  }
  return nearest;
}

export function listRiverGroups(): RiverGroup[] {
  return [...getRouteIndexes().riverGroups];
}

export function listRiverStateGroups(): RiverStateGroup[] {
  return [...getRouteIndexes().stateGroups];
}

export function getRiverStateGroupBySlug(slug: string): RiverStateGroup | undefined {
  return getRouteIndexes().stateGroupBySlug.get(slug);
}

export function getRiverGroupById(riverId: string): RiverGroup | undefined {
  return getRouteIndexes().riverGroupById.get(riverId);
}

function getRouteIndexes(): RouteIndexes {
  if (routeIndexes) return routeIndexes;

  const indexedRoutes = publicRivers.filter((river) => !WITHHELD_ROUTE_SLUGS.has(river.slug)).map(enrichRiver).map(qualifyRouteEstimate);
  const bySlug = new Map(indexedRoutes.map((river) => [river.slug, river]));
  const routesByRiverId = new Map<string, River[]>();
  const routesByState = new Map<string, River[]>();

  for (const river of indexedRoutes) {
    const riverBucket = routesByRiverId.get(river.riverId) ?? [];
    riverBucket.push(river);
    routesByRiverId.set(river.riverId, riverBucket);

    const stateBucket = routesByState.get(river.state) ?? [];
    stateBucket.push(river);
    routesByState.set(river.state, stateBucket);
  }

  const riverGroups = [...routesByRiverId.entries()]
    .map(([riverId, groupedRoutes]) => {
      const sortedRoutes = [...groupedRoutes].sort((left, right) => left.reach.localeCompare(right.reach));
      return {
        riverId,
        name: riverGroupName(riverId, sortedRoutes),
        routeCount: sortedRoutes.length,
        states: [...new Set(sortedRoutes.map((route) => route.state))].sort(),
        regions: [...new Set(sortedRoutes.map((route) => route.region))].sort(),
        routes: sortedRoutes,
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));

  const stateGroups = [...routesByState.entries()]
    .map(([state, groupedRoutes]) => {
      const sortedRoutes = [...groupedRoutes].sort((left, right) => {
        const nameSort = left.name.localeCompare(right.name);
        return nameSort === 0 ? left.reach.localeCompare(right.reach) : nameSort;
      });

      return {
        slug: slugifyState(state),
        name: state,
        routeCount: sortedRoutes.length,
        riverCount: new Set(sortedRoutes.map((route) => route.riverId)).size,
        regions: [...new Set(sortedRoutes.map((route) => route.region))].sort(),
        routes: sortedRoutes,
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));

  routeIndexes = {
    routes: indexedRoutes,
    bySlug,
    routesByRiverId,
    riverGroups,
    riverGroupById: new Map(riverGroups.map((group) => [group.riverId, group])),
    stateGroups,
    stateGroupBySlug: new Map(stateGroups.map((group) => [group.slug, group])),
  };
  return routeIndexes;
}

export async function getRiverGroupScores(riverId: string): Promise<RiverScoreResult[] | null> {
  const routes = getRiversByRiverId(riverId).filter(isScoreEligible);
  if (routes.length === 0) {
    return null;
  }

  const results = await Promise.all(routes.map((river) => scoreRiver(river)));
  return results.sort((left, right) => right.score - left.score);
}

async function scoreRiver(river: River): Promise<RiverScoreResult> {
  return scoreRiverCondition(await collectRiverInputs(river, { interactive: true }));
}

type WeatherRead = { interactive?: boolean; recovery?: WeatherRecovery };

async function collectRiverInputs(
  river: River,
  options: WeatherRead & { failOnGaugeDeferral?: boolean },
): Promise<ScoreInputs> {
  const { failOnGaugeDeferral, recovery } = options;
  const source = river.gaugeSource;
  const winterSource = winterEnabled(river.slug) && source.provider === 'usgs' && source.kind === 'direct';
  const policy = flowPolicy(river.slug);
  const stage = stagePolicies(river.slug);
  const leg = suwanneeLeg(river.slug);
  // Reuse a scored trip's USGS source so both reads use the same gauge cache.
  const extra = additionalDischarge(river.slug);
  const historySites = river.slug === westFork.route ? [westFork.primary, westFork.siteId]
    : policy ? [policy.primary, policy.upstream] : undefined;
  const launch = extra && !historySites && getRouteIndexes().routes.find(r =>
    r.gaugeSource.id === 'usgs-' + extra.siteId && r.gaugeSource.unit === 'cfs' && isScoreEligible(r));
  const [gauge, weather, stationEvidence, flowEvidence, stages, launchGauge] = await Promise.all([
    getCachedGaugeReading(river).catch(error => {
      if (failOnGaugeDeferral && error instanceof UsgsQuotaDeferred) throw error;
      return null;
    }),
    getCachedWeatherSnapshot(river, options).catch(() => null),
    winterSource ? fetchUsgsWinterEvidence(source).catch(() => null) : null,
    historySites ? Promise.all(historySites.map(site => fetchFlowHistory(site).catch(error => {
      if (failOnGaugeDeferral && error instanceof UsgsQuotaDeferred) throw error;
      return { siteId: site, samples: [] };
    }))).then(([primary, secondary]) => ({ primary, secondary })) : undefined,
    stage.length ? Promise.all(stage.map(rule => fetchStageHistory(rule.siteId).catch(error => {
      if (failOnGaugeDeferral && error instanceof UsgsQuotaDeferred) throw error;
      return undefined;
    }))).then(rows => rows.flatMap(row => row ?? [])) : leg ? Promise.all(leg.stations.map(({siteId}) => fetchStageSample(siteId).catch(error => {
      if (failOnGaugeDeferral && error instanceof UsgsQuotaDeferred) throw error;
      return undefined;
    }))) : undefined,
    launch ? getCachedGaugeReading(launch).catch(error => {
      if (failOnGaugeDeferral && error instanceof UsgsQuotaDeferred) throw error;
      return null;
    }) : undefined,
  ]);

  const inputs = {
    launchGauge,
    river,
    gauge,
    weather,
    flowEvidence,
    stageEvidence: stages?.flatMap(sample => sample ? [sample] : []),
    independentWater: isReviewedWaterStation(river, source.id) ? stationEvidence?.water : undefined,
    independentIce: stationEvidence?.iceObservedAt,
  };
  if (!weather) recovery?.get(weatherCacheKey(river))?.routes.push(inputs);
  return inputs;
}

async function getCachedGaugeReading(river: River) {
  return remember({
    key: gaugeCacheKey(river),
    namespace: 'gauge',
    maxEntries: getUpstreamCacheLimits().gauge,
    ttlMs: GAUGE_CACHE_TTL_MS,
    staleWhileErrorMs: river.fallbackGaugeSources?.length ? 0 : STALE_WHILE_ERROR_MS,
    load: () => fetchGaugeReadingWithFallback(river),
  });
}

export async function fetchGaugeReadingWithFallback(river: River, load = fetchGaugeReading, now = Date.now()) {
  let context: Awaited<ReturnType<typeof fetchGaugeReading>> = null;
  const sources = [river.gaugeSource, ...(river.fallbackGaugeSources ?? [])];

  let upstreamError: unknown;
  for (const source of sources) {
    try {
      const reading = await load(source);
      if (!reading || reading.sourceId !== source.id || reading.unit !== source.unit) continue;
      const { state } = gaugeAuthority(river, reading, now);
      if (state === 'comparable') return reading;
      if (state !== 'invalid' && (!context || Date.parse(reading.observedAt) > Date.parse(context.observedAt))) context = reading;
    } catch (error) {
      if (!(upstreamError instanceof UsgsQuotaDeferred)) upstreamError = error;
    }
  }

  if (context && !(upstreamError instanceof UsgsQuotaDeferred)) return context;
  if (upstreamError !== undefined) throw upstreamError;
  return null;
}

function weatherCacheKey(river: River) {
  // Share coordinates only within the same forecast and rain timeout policy.
  const planning = river.scoreEligibility === 'planning';
  return `weather:${river.latitude}:${river.longitude}${winterEnabled(river.slug) ? ':winter' : ''}${planning ? ':planning' : ''}`;
}

async function getCachedWeatherSnapshot(river: River, { interactive, recovery }: WeatherRead = {}) {
  // Separate in-flight requests and cached results for the two rain timeouts.
  const key = weatherCacheKey(river) + (interactive ? ':interactive' : '');
  const planning = river.scoreEligibility === 'planning';
  let ttlMs = WEATHER_CACHE_TTL_MS;
  function onTransientFailure(retry: WeatherRetry) {
    // A later planning request can retry without scheduling background work.
    if (planning) ttlMs = PLANNING_WEATHER_RETRY_MS;
    else recovery?.set(key, { retry, failedAt: Date.now(), routes: [] });
  }
  return remember({
    key,
    namespace: 'weather',
    maxEntries: getUpstreamCacheLimits().weather,
    ttlMs: () => ttlMs,
    staleWhileErrorMs: STALE_WHILE_ERROR_MS,
    load: () => fetchWeatherSnapshot(river.latitude, river.longitude, winterEnabled(river.slug),
      planning || interactive ? ROUTE_RAIN_ATTEMPT_MS : undefined, onTransientFailure),
  });
}

function enrichRiver(river: River): River & { riverId: string } {
  const tripDetails = riverTripDetails[river.id];
  const enriched = tripDetails ? { ...river, ...tripDetails } : river;
  const putInCoordinates = getValidAccessCoordinates(enriched.putIn);
  const logistics = enriched.logistics
    ? {
        ...enriched.logistics,
        campingClassification:
          enriched.logistics.campingClassification ?? classifyCamping(enriched.logistics.camping),
      }
    : undefined;

  const base = {
    ...enriched,
    logistics,
    latitude: putInCoordinates?.latitude ?? enriched.latitude,
    longitude: putInCoordinates?.longitude ?? enriched.longitude,
    riverId: enriched.riverId || inferredRiverIdsBySlug.get(enriched.slug) || deriveRiverId(enriched.name),
    scoreEligibility: enriched.scoreEligibility
      ?? (hasQualifyingGauge(enriched) ? 'scored' as const : 'planning' as const),
    ...(enriched.gaugeSource.kind === 'proxy' ? { scoreEligibilityReason: 'proxy_gauge' as const } : {}),
  };
  const corridor = corridorForSlug(base.slug);
  if (!corridor) return base;
  return {
    ...base,
    corridorId: corridor.corridorId,
    corridorLabel: corridor.label,
    continuityStatus: corridor.continuityStatus,
    ...(corridor.canonicalSlug === base.slug && corridor.segmentEdges ? { segmentEdges: corridor.segmentEdges } : {}),
  };
}

function getValidAccessCoordinates(accessPoint?: RiverAccessPoint) {
  if (!accessPoint) return null;

  return Number.isFinite(accessPoint.latitude) && Number.isFinite(accessPoint.longitude)
    ? {
        latitude: accessPoint.latitude,
        longitude: accessPoint.longitude,
      }
    : null;
}

function deriveRiverId(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function slugifyState(state: string) {
  return state
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildInferredRiverIds() {
  const byBaseId = new Map<string, River[]>();

  for (const river of routeInventory) {
    if (river.riverId) continue;

    const baseId = deriveRiverId(river.name);
    const bucket = byBaseId.get(baseId) ?? [];
    bucket.push(river);
    byBaseId.set(baseId, bucket);
  }

  const inferred = new Map<string, string>();

  for (const [baseId, routes] of byBaseId.entries()) {
    const routeEntries = routes.map((route) => withTripCoordinates(route));
    const components = splitRouteComponents(routeEntries);

    if (components.length === 1) {
      for (const route of routes) {
        inferred.set(route.slug, baseId);
      }
      continue;
    }

    const componentIds = new Map<number, string>();
    const idCounts = new Map<string, number>();

    components.forEach((component, index) => {
      const states = [...new Set(component.map((route) => deriveRiverId(route.state)))].sort();
      const componentId = `${baseId}-${states.join('-')}`;
      componentIds.set(index, componentId);
      idCounts.set(componentId, (idCounts.get(componentId) ?? 0) + 1);
    });

    components.forEach((component, index) => {
      const componentId = componentIds.get(index) ?? baseId;
      const resolvedId =
        (idCounts.get(componentId) ?? 0) > 1
          ? `${componentId}-${[...new Set(component.map((route) => deriveRiverId(route.region)))].sort().join('-')}`
          : componentId;

      for (const route of component) {
        inferred.set(route.slug, resolvedId);
      }
    });
  }

  return inferred;
}

function withTripCoordinates(river: River): River {
  const tripDetails = riverTripDetails[river.id];
  const putInCoordinates = getValidAccessCoordinates(tripDetails?.putIn);

  return {
    ...river,
    latitude: putInCoordinates?.latitude ?? river.latitude,
    longitude: putInCoordinates?.longitude ?? river.longitude,
  };
}

function splitRouteComponents(routes: River[]) {
  const components: River[][] = [];
  const visited = new Set<string>();

  for (const route of routes) {
    if (visited.has(route.slug)) continue;

    const component: River[] = [];
    const queue = [route];
    visited.add(route.slug);

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) continue;

      component.push(current);

      for (const candidate of routes) {
        if (visited.has(candidate.slug)) continue;
        const miles = distanceMiles(current.latitude, current.longitude, candidate.latitude, candidate.longitude);
        if (miles > INFERRED_RIVER_SPLIT_DISTANCE_MILES) continue;

        visited.add(candidate.slug);
        queue.push(candidate);
      }
    }

    components.push(component);
  }

  return components;
}
