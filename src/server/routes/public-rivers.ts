import type { ServerResponse } from 'node:http';
import type { ApiRequest } from '../http';
import { sendJson } from '../http';
import { riverDataDeadline, RiverDataTimeoutError } from '../server-runtime';
import { scoreRiverCondition } from '../../lib/scoring';
import {
  serializeDetailResult,
  serializeRiverGroupResult,
  serializePlanningRoute,
  serializeRiverHistoryResult,
  serializeSummaryResult,
  serializeWeekendSummaryResult,
} from '../../lib/api-contract';
import { DAILY_HISTORY_SUMMARY_MODE, getRiverHistory } from '../../lib/history';
import {
  getCachedRiverDetailFallback,
  getStoredRiverDetailSnapshot,
  getStoredRiverGroupSnapshot,
  getStoredRiverSummarySnapshot,
  getStoredWeekendSummarySnapshot,
} from '../../lib/river-snapshots';
import { getUpstreamTelemetry } from '../../lib/http';
import { getAllRiverScores, getRiverBySlug, getRiverGroupById, getRiverGroupScores, getRiverScore, getRiverWeather, listRivers } from '../../lib/rivers';
import { getCacheStats } from '../../lib/server-cache';
import { parseQueryNumber } from '../request-parsers';
import { resolveStaticFile } from '../static-route';
import { createExploreCatalogBuilder } from '../../lib/explore-catalog';
import { getJsonResponseStats } from '../json-response';
import { getGeometryCacheStats } from './river-geometry';
import { mobileRouteMatches, mobileScopeMetadata, parseMobileScope } from '../../lib/mobile-discovery';
import { apiBuildRevision } from '../build-revision';
import { DETAIL_BATCH_FORMAT } from '../../lib/snapshot-detail-batches';
import { HISTORY_BUCKET_LAYOUT } from '../../lib/history-buckets';

const LIVE_SUMMARY_CACHE_CONTROL = 'public, max-age=60, s-maxage=180, stale-while-revalidate=600';
const ROUTE_DETAIL_CACHE_CONTROL = 'public, max-age=120, s-maxage=600, stale-while-revalidate=1800';
const ROUTE_HISTORY_CACHE_CONTROL = 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600';
let exploreBuilder: ReturnType<typeof createExploreCatalogBuilder> | undefined;
let catalogRivers: Array<{ river: Pick<ReturnType<typeof listRivers>[number], 'slug' | 'riverId' | 'name' | 'state' | 'region'> }> | undefined;
const EMPTY_SCORES: Parameters<ReturnType<typeof createExploreCatalogBuilder>>[0] = [];

export function handleHealth(
  response: ServerResponse,
  requestId: string,
  includeBody: boolean,
  args: { staticDir: string | null; startedAt: number }
) {
  return sendJson(response, 200, {
    requestId,
    ok: true,
    buildRevision: apiBuildRevision,
    snapshotDetailFormats: ['legacy', DETAIL_BATCH_FORMAT],
    historySummaryModes: ['legacy', DAILY_HISTORY_SUMMARY_MODE],
    historyStorageLayouts: ['legacy', HISTORY_BUCKET_LAYOUT],
    mode: args.staticDir ? 'one-origin' : 'api-only',
    uptimeSeconds: Math.round((Date.now() - args.startedAt) / 1000),
    startedAt: new Date(args.startedAt).toISOString(),
    riverCount: listRivers().length,
    cache: getCacheStats(),
    upstream: getUpstreamTelemetry(),
    jsonResponses: getJsonResponseStats(),
    geometryCache: getGeometryCacheStats(),
  }, includeBody, 'no-store');
}

export function handleReady(
  response: ServerResponse,
  requestId: string,
  includeBody: boolean,
  staticDir: string | null
) {
  const indexFile = staticDir ? resolveStaticFile('/', staticDir) : null;
  const ready = staticDir ? Boolean(indexFile) : true;

  return sendJson(response, ready ? 200 : 503, {
    requestId,
    ok: ready,
    buildRevision: apiBuildRevision,
    mode: staticDir ? 'one-origin' : 'api-only',
    staticDir: staticDir ?? null,
    staticIndexReady: staticDir ? ready : null,
    riverCount: listRivers().length,
    cache: getCacheStats(),
    upstream: getUpstreamTelemetry(),
  }, includeBody, 'no-store');
}

export function handleRiverCatalog(response: ServerResponse, requestId: string, includeBody: boolean) {
  const rivers = catalogRivers ??= listRivers().map(({ slug, riverId, name, state, region }) => ({
    river: { slug, riverId, name, state, region },
  }));
  return sendJson(response, 200, { requestId, rivers }, includeBody, ROUTE_DETAIL_CACHE_CONTROL, {}, { immutableFields: ['rivers'] });
}

export async function handleExploreCatalog(response: ServerResponse, requestId: string, includeBody: boolean) {
  const read = riverDataDeadline();
  const snapshot = await read(() => getStoredRiverSummarySnapshot({ allowStale: true }), 'getStoredRiverSummarySnapshot').catch(() => null);
  exploreBuilder ??= createExploreCatalogBuilder(listRivers());
  const catalog = exploreBuilder(snapshot?.rivers ?? EMPTY_SCORES);
  return sendJson(response, 200, {
    requestId,
    generatedAt: snapshot?.generatedAt ?? null,
    snapshotStatus: snapshot?.snapshotStatus ?? 'unavailable',
    riverCount: catalog.rivers.length,
    snapshotCatalog: snapshot?.catalog ?? null,
    ...catalog,
  }, includeBody, LIVE_SUMMARY_CACHE_CONTROL, {}, { immutableFields: ['rivers', 'coverage'] });
}

export async function handleRiverSummary(response: ServerResponse, requestId: string, includeBody: boolean, params = new URLSearchParams()) {
  const read = riverDataDeadline();
  let nearby;
  if (params.has('latitude') || params.has('longitude') || params.has('radiusMiles')) {
    try { nearby = parseMobileScope(params); }
    catch { return sendJson(response, 400, { requestId, error: 'invalid_scope' }, includeBody, 'no-store'); }
  }
  const snapshot = await read(() => getStoredRiverSummarySnapshot({ allowStale: true }), 'getStoredRiverSummarySnapshot').catch(() => null);
  const generatedAt = snapshot?.generatedAt ?? new Date().toISOString();
  const allRivers = snapshot?.rivers ?? (await read(() => getAllRiverScores(), 'river summary scoring')).map((result) => serializeSummaryResult({
    ...result,
    generatedAt,
  }));
  const rivers = nearby ? allRivers.filter(item => mobileRouteMatches(item.river, nearby)) : allRivers;
  return sendJson(response, 200, {
    requestId,
    generatedAt,
    snapshotStatus: snapshot?.snapshotStatus ?? 'live',
    snapshotAgeSeconds: snapshot?.snapshotAgeSeconds ?? 0,
    ...(nearby ? { scope: mobileScopeMetadata(nearby, rivers.length, allRivers.length) } : {}),
    riverCount: rivers.length,
    rivers,
  }, includeBody, nearby ? 'private, max-age=60' : LIVE_SUMMARY_CACHE_CONTROL, {},
  snapshot && !nearby ? { immutableFields: ['rivers'] } : {});
}

export async function handleWeekendSummary(response: ServerResponse, requestId: string, includeBody: boolean) {
  const read = riverDataDeadline();
  const snapshot = await read(() => getStoredWeekendSummarySnapshot({ allowStale: true }), 'getStoredWeekendSummarySnapshot').catch(() => null);
  if (snapshot) {
    return sendJson(response, 200, {
      requestId,
      generatedAt: snapshot.generatedAt,
      snapshotStatus: snapshot.snapshotStatus,
      snapshotAgeSeconds: snapshot.snapshotAgeSeconds,
      label: snapshot.label,
      riverCount: snapshot.riverCount,
      withheldCount: snapshot.withheldCount,
      rivers: snapshot.rivers,
    }, includeBody, LIVE_SUMMARY_CACHE_CONTROL, {}, { immutableFields: ['rivers'] });
  }

  const generatedAt = new Date().toISOString();
  const results = await read(() => getAllRiverScores(), 'weekend summary scoring');
  const rivers = results
    .map((result) => serializeWeekendSummaryResult({
      ...result,
      generatedAt,
    }))
    .filter(Boolean);

  return sendJson(response, 200, {
    requestId,
    generatedAt,
    snapshotStatus: 'live',
    snapshotAgeSeconds: 0,
    label: rivers[0]?.weekend.label ?? 'Weekend',
    riverCount: rivers.length,
    withheldCount: Math.max(0, results.length - rivers.length),
    rivers,
  }, includeBody, LIVE_SUMMARY_CACHE_CONTROL);
}

export async function handleRiverDetail(
  response: ServerResponse,
  requestId: string,
  includeBody: boolean,
  slug: string,
  snapshotOnly = false,
) {
  const read = riverDataDeadline();
  const publicRiver = getRiverBySlug(slug);
  if (!publicRiver) {
    return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody);
  }

  const group = publicRiver.riverId ? getRiverGroupById(publicRiver.riverId) : undefined;
  const groupCounts = group && { [group.riverId]: group.routeCount };

  if (publicRiver.scoreEligibility === 'planning') {
    const weather = await read(() => getRiverWeather(slug), `planning route weather for ${slug}`).catch(() => null);
    // A late forecast can still populate the weather cache for the next request.
    return sendJson(response, 200, {
      requestId,
      groupCounts,
      generatedAt: new Date().toISOString(),
      snapshotStatus: 'live',
      snapshotAgeSeconds: 0,
      result: serializePlanningRoute(publicRiver, weather),
    }, includeBody, weather ? ROUTE_DETAIL_CACHE_CONTROL : 'no-store');
  }

  let snapshot: Awaited<ReturnType<typeof getStoredRiverDetailSnapshot>> = null;
  try {
    snapshot = await read(() => getStoredRiverDetailSnapshot(slug, { allowStale: true }), 'getStoredRiverDetailSnapshot');
  } catch (error) {
    console.error('[snapshots] detail read failed', {
      requestId,
      slug,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  // The worker rechecks discharge each run. For ice-related gaps, wait for
  // that refresh only with a gauge report and live weather. A forecast or
  // recent freeze alone should not suppress the live retry.
  const source = publicRiver.gaugeSource;
  const reportedIce = source.kind === 'direct' && snapshot?.result.winter?.iceContext === 'reported';
  // USGS 13245000 at Cascade last published continuous discharge in April 2001.
  // Keep retrying for weather gaps and let the worker detect any resumed flow feed.
  const waitWithLiveWeather = snapshot?.result.liveData.weather.state === 'live' &&
    (source.siteId === '13245000' || reportedIce);
  const waitForGaugeRefresh = snapshot?.result.liveData.gauge.state === 'unavailable' &&
    (source.provider === 'co_dwr' ||
      (source.provider === 'usgs' && source.metric === 'discharge_cfs' &&
        (source.siteId === '09421500' || waitWithLiveWeather)));
  if (snapshot && (snapshotOnly || snapshot.snapshotStatus === 'stale' || waitForGaugeRefresh ||
      snapshot.result.liveData.overall !== 'offline')) {
    return sendJson(response, 200, {
      requestId,
      groupCounts,
      generatedAt: snapshot.generatedAt,
      snapshotStatus: snapshot.snapshotStatus,
      snapshotAgeSeconds: snapshot.snapshotAgeSeconds,
      result: snapshot.result,
    }, includeBody, ROUTE_DETAIL_CACHE_CONTROL);
  }

  if (snapshotOnly) {
    return sendJson(
      response,
      503,
      {
        requestId,
        error: 'snapshot_unavailable',
        message: 'A stored river snapshot is not available.',
      },
      includeBody,
      'no-store',
    );
  }

  let result: Awaited<ReturnType<typeof getRiverScore>>;
  try {
    result = await read(() => getRiverScore(slug), `river detail scoring for ${slug}`);
  } catch (error) {
    if (snapshot) {
      console.warn('[snapshots] live retry failed; serving stored offline detail', {
        requestId,
        slug,
        error: error instanceof Error ? error.message : String(error),
      });
      return sendJson(response, 200, {
        requestId,
        groupCounts,
        generatedAt: snapshot.generatedAt,
        snapshotStatus: snapshot.snapshotStatus,
        snapshotAgeSeconds: snapshot.snapshotAgeSeconds,
        result: snapshot.result,
      }, includeBody, ROUTE_DETAIL_CACHE_CONTROL);
    }
    if (error instanceof RiverDataTimeoutError) {
      // No further I/O. The original read can still fill the cache for a retry.
      const cached = getCachedRiverDetailFallback(slug);
      console.warn('[snapshots] detail deadline fallback', { source: cached ? 'summary' : 'offline' });
      if (cached) {
        return sendJson(response, 200, { requestId, groupCounts, ...cached }, includeBody, 'no-store');
      }
      const offline = scoreRiverCondition({ river: publicRiver, gauge: null, weather: null });
      return sendJson(response, 200, {
        requestId,
        groupCounts,
        generatedAt: offline.generatedAt,
        result: serializeDetailResult(offline),
      }, includeBody, 'no-store');
    }
    throw error;
  }

  if (!result) {
    return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody);
  }

  if (snapshot && result.liveData.overall === 'offline') {
    return sendJson(response, 200, {
      requestId,
      groupCounts,
      generatedAt: snapshot.generatedAt,
      snapshotStatus: snapshot.snapshotStatus,
      snapshotAgeSeconds: snapshot.snapshotAgeSeconds,
      result: snapshot.result,
    }, includeBody, ROUTE_DETAIL_CACHE_CONTROL);
  }

  const generatedAt = new Date().toISOString();
  return sendJson(response, 200, {
    requestId,
    groupCounts,
    generatedAt,
    snapshotStatus: 'live',
    snapshotAgeSeconds: 0,
    result: serializeDetailResult({ ...result, generatedAt }),
  }, includeBody, ROUTE_DETAIL_CACHE_CONTROL);
}

export async function handleRiverHistory(
  requestUrl: URL,
  _request: ApiRequest,
  response: ServerResponse,
  requestId: string,
  includeBody: boolean,
  slug: string
) {
  const river = getRiverBySlug(slug);
  if (!river) {
    return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody);
  }

  const days = parseQueryNumber(requestUrl.searchParams.get('days'), 7);
  const history = await getRiverHistory({ slug, days });

  return sendJson(response, 200, {
    requestId,
    generatedAt: new Date().toISOString(),
    result: serializeRiverHistoryResult({ river, history }),
  }, includeBody, ROUTE_HISTORY_CACHE_CONTROL);
}

export async function handleRiverGroup(response: ServerResponse, requestId: string, includeBody: boolean, riverId: string) {
  const read = riverDataDeadline();
  const group = getRiverGroupById(riverId);
  if (!group) {
    return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody);
  }
  const planningRoutes = group.routes.filter((route) => route.scoreEligibility === 'planning');
  const snapshot = planningRoutes.length < group.routes.length
    ? await read(() => getStoredRiverGroupSnapshot(riverId, { allowStale: true }), 'getStoredRiverGroupSnapshot').catch(() => null)
    : null;
  let result = snapshot?.result;
  if (result && planningRoutes.length) {
    // The snapshot only contains scored routes. Require one checked detail per
    // scored slug before adding planning routes from the current catalog.
    const remaining = new Map(group.routes.filter(route => route.scoreEligibility !== 'planning')
      .map(route => [route.slug, route]));
    const routes = result.routes.flatMap(storedDetail => {
      const river = remaining.get(storedDetail.river.slug);
      if (!river) return [];
      remaining.delete(river.slug);
      return [{ river, storedDetail }];
    });
    result = remaining.size === 0 && routes.length === result.routes.length
      ? serializeRiverGroupResult({ riverId, routes, planningRoutes })
      : undefined;
  }
  if (snapshot && result) {
    return sendJson(response, 200, {
      requestId,
      generatedAt: snapshot.generatedAt,
      snapshotStatus: snapshot.snapshotStatus,
      snapshotAgeSeconds: snapshot.snapshotAgeSeconds,
      result,
    }, includeBody, ROUTE_DETAIL_CACHE_CONTROL);
  }

  const results = await read(() => getRiverGroupScores(riverId), `river group scoring for ${riverId}`);
  if (!results && planningRoutes.length === 0) {
    return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody);
  }

  const generatedAt = new Date().toISOString();
  return sendJson(response, 200, {
    requestId,
    generatedAt,
    snapshotStatus: 'live',
    snapshotAgeSeconds: 0,
    result: serializeRiverGroupResult({
      riverId,
      routes: (results ?? []).map((route) => ({ ...route, generatedAt })),
      planningRoutes,
    }),
  }, includeBody, ROUTE_DETAIL_CACHE_CONTROL);
}
