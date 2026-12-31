import { createHash } from 'node:crypto';
import { isScoreEligible } from '../../data/route-publication';
import type { ServerResponse } from 'node:http';
import { isCleanWeekendRoute, mobileSearchEntry, packMobileConditions } from '@paddletoday/api-contract';
import type { MobileSearchEntry, MobileRouteScope, RiverSummaryApiItem } from '@paddletoday/api-contract';
import { isHubOverviewOnlyRoute, routePageConsolidationTarget } from '../../data/route-page-consolidations';
import { getAllRiverScores, listRivers, WITHHELD_ROUTE_SLUGS } from '../../lib/rivers';
import { serializeSummaryRiver, serializeSummaryResult, serializeWeekendSummaryResult } from '../../lib/api-contract';
import { createExploreCatalogBuilder } from '../../lib/explore-catalog';
import { catalogTransfer, compactMobileBoardCondition, compactMobileCondition, mobileCatalogMetadata, mobileDistanceMiles, mobileRouteMatches, mobileScopeMetadata, parseMobileScope } from '../../lib/mobile-discovery';
import { getStoredRiverSummarySnapshot, getStoredWeekendSummarySnapshot } from '../../lib/river-snapshots';
import { sendJson } from '../http';
import { riverDataDeadline } from '../server-runtime';

let catalog: ReturnType<typeof createMobileCatalog> | undefined;
let exploreBuilder: ReturnType<typeof createExploreCatalogBuilder> | undefined;
let searchIndex: { source: RiverSummaryApiItem[]; entries: MobileSearchEntry[] } | undefined;
const eligibleByDiscovery = new WeakMap<RiverSummaryApiItem[], RiverSummaryApiItem[]>();
const EMPTY_SCORES: RiverSummaryApiItem[] = [];
const CONDITIONS_CACHE = 'public, max-age=60, s-maxage=180, stale-while-revalidate=600';

async function liveSummaryFallback(read: ReturnType<typeof riverDataDeadline>) {
  const generatedAt = new Date().toISOString();
  const scores = await read(() => getAllRiverScores(), 'mobile summary scoring');
  const rivers = scores.map(result => serializeSummaryResult({ ...result, generatedAt }));
  return { generatedAt, snapshotStatus: 'live' as const, snapshotAgeSeconds: 0, rivers };
}

async function liveWeekendFallback(read: ReturnType<typeof riverDataDeadline>) {
  const generatedAt = new Date().toISOString();
  const scores = await read(() => getAllRiverScores(), 'mobile weekend scoring');
  const rivers = scores.map(result => serializeWeekendSummaryResult({ ...result, generatedAt }))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  return { generatedAt, snapshotStatus: 'live' as const, snapshotAgeSeconds: 0,
    label: rivers[0]?.weekend.label ?? 'Weekend', withheldCount: scores.length - rivers.length, rivers };
}

function createMobileCatalog() {
  const routes = listRivers();
  const rivers = routes.map(route => ({
    ...serializeSummaryRiver(route),
    scoreEligibility: isScoreEligible(route) ? 'scored' as const : 'planning' as const,
    safetyProfile: route.safetyProfile,
  }));
  return { rivers, hubs: new Set(rivers.map(route => route.riverId)), bySlug: new Map(rivers.map((river, index) => [river.slug, index])),
    scoredSlugs: new Set(rivers.filter(river => river.scoreEligibility !== 'planning').map(river => river.slug)),
    ...mobileCatalogMetadata(rivers) };
}

export async function handleMobileDiscovery(response: ServerResponse, requestId: string, includeBody: boolean, url: URL) {
  const read = riverDataDeadline();
  const kind = url.pathname.match(/^\/api\/mobile\/(catalog|summary|explore|weekend|search-index)\.json$/)?.[1];
  if (!kind) return sendJson(response, 404, { requestId, error: 'not_found' }, includeBody, 'no-store');
  let scope: MobileRouteScope;
  try { scope = parseMobileScope(url.searchParams); }
  catch (error) {
    return sendJson(response, 400, { requestId, error: 'invalid_scope', message: (error as Error).message }, includeBody, 'no-store');
  }
  const metadata = catalog ??= createMobileCatalog();
  if (url.searchParams.has('revision') && url.searchParams.get('revision') !== metadata.catalogRevision) {
    return sendJson(response, 409, { requestId, error: 'catalog_changed', message: 'Refresh the route catalog.' }, includeBody, 'no-store');
  }
  if (kind === 'search-index') {
    const snapshot = await read(() => getStoredRiverSummarySnapshot({ allowStale: true }), 'getStoredRiverSummarySnapshot').catch(() => null);
    exploreBuilder ??= createExploreCatalogBuilder(listRivers());
    const discovery = exploreBuilder(snapshot?.rivers ?? EMPTY_SCORES);
    if (searchIndex?.source !== discovery.rivers) {
      const aliases = new Map(listRivers().map(route => [route.slug, route.aliases]));
      const entries = discovery.rivers.map(row => mobileSearchEntry(row, aliases.get(row.river.slug)));
      searchIndex = { source: discovery.rivers, entries };
    }
    return sendJson(response, 200, { requestId, catalogRevision: metadata.catalogRevision, entries: searchIndex.entries },
      includeBody, CONDITIONS_CACHE, {}, { immutableFields: ['entries'] });
  }
  const selectedIndexes = scope.slugs?.map(slug => metadata.bySlug.get(slug))
    .filter((index): index is number => index !== undefined).sort((a, b) => a - b);
  const common = {
    requestId, catalogRevision: metadata.catalogRevision,
  };
  function catalogFor(routes: typeof metadata.rivers) {
    return {
      ...common, states: metadata.states,
      groupCounts: Object.fromEntries(routes.map(river => {
        const key = river.riverId || river.slug;
        return [key, metadata.groupCounts[key]];
      })),
      scope: mobileScopeMetadata(scope, routes.length, metadata.rivers.length), rivers: routes,
    };
  }
  function catalogForConditions(known: string | null, rows: { slug: string }[]) {
    if (!known) return {};
    const slugs = rows.map(row => row.slug).sort();
    const key = createHash('sha256').update(JSON.stringify([metadata.catalogRevision, slugs])).digest('hex').slice(0, 24);
    const catalog = known === key || known === 'full-' + metadata.catalogRevision
      ? undefined : catalogFor(slugs.map(slug => metadata.rivers[metadata.bySlug.get(slug)!]));
    return { key, catalog };
  }
  if (kind === 'catalog') {
    const selected = selectedIndexes ? selectedIndexes.map(index => metadata.rivers[index])
      : metadata.rivers.filter(river => mobileRouteMatches(river, scope));
    const blocks = url.searchParams.get('blocks');
    return sendJson(response, 200, catalogTransfer(catalogFor(selected), blocks), includeBody,
      blocks ? 'private, no-cache' : 'public, max-age=300, s-maxage=600, stale-while-revalidate=1800');
  }
  const { scoredSlugs } = metadata;
  if (kind === 'weekend') {
    const stored = await read(() => getStoredWeekendSummarySnapshot({ allowStale: true }), 'getStoredWeekendSummarySnapshot').catch(() => null);
    const snapshot = stored ?? await liveWeekendFallback(read).catch(() => null);
    // Only a stored forecast or freshly evaluated source data can supply calls.
    if (!snapshot) return sendJson(response, 503, { requestId, error: 'snapshot_unavailable' }, includeBody, 'no-store');
    const selectedRoutes: typeof snapshot.rivers = [];
    const nearest: { row: typeof snapshot.rivers[number]; miles: number }[] = [];
    const requested = scope.slugs && new Set(scope.slugs);
    let forecastCount = 0;
    for (const row of snapshot.rivers) {
      if (!scoredSlugs.has(row.river.slug)) continue;
      forecastCount++;
      const river = metadata.rivers[metadata.bySlug.get(row.river.slug)!];
      if (scope.radiusMiles === undefined) {
        if (requested ? requested.has(river.slug) : mobileRouteMatches(river, scope)) selectedRoutes.push(row);
        continue;
      }
      const distance = mobileDistanceMiles(scope, river);
      if (distance <= scope.radiusMiles) {
        selectedRoutes.push(row);
      } else if (isCleanWeekendRoute(row)) {
        // A stored forecast can predate corrected catalog coordinates.
        const miles = row.river.latitude === river.latitude && row.river.longitude === river.longitude
          ? distance : mobileDistanceMiles(scope, row.river);
        if (nearest.length === 4 && miles >= nearest[3].miles) continue;
        const index = nearest.findIndex(candidate => miles < candidate.miles);
        nearest.splice(index < 0 ? nearest.length : index, 0, { row, miles });
        if (nearest.length > 4) nearest.pop();
      }
    }
    const compact = ({ river, ...condition }: typeof snapshot.rivers[number]) => ({ slug: river.slug, ...condition });
    const rivers = selectedRoutes.map(compact);
    const alternatives = nearest.map(({ row }) => compact(row));
    const { key: forecastCatalogKey, catalog: forecastCatalog } = catalogForConditions(
      url.searchParams.get('forecastCatalog'), [...rivers, ...alternatives],
    );
    const alternativeRivers = url.searchParams.get('includeAlternativeCatalog') === '1'
      ? alternatives.map(item => metadata.rivers[metadata.bySlug.get(item.slug)!]) : undefined;
    return sendJson(response, 200, {
      ...common, generatedAt: snapshot.generatedAt, snapshotStatus: snapshot.snapshotStatus,
      snapshotAgeSeconds: snapshot.snapshotAgeSeconds, label: snapshot.label, withheldCount: snapshot.withheldCount,
      riverCount: rivers.length, rivers, alternatives, forecastCatalogKey, forecastCatalog,
      ...(alternativeRivers?.length ? { alternativeCatalog: {
        rivers: alternativeRivers, groupCounts: Object.fromEntries(alternativeRivers.map(river => {
          const key = river.riverId || river.slug;
          return [key, metadata.groupCounts[key]];
        })),
      } } : {}),
      scope: mobileScopeMetadata(scope, rivers.length, forecastCount),
    }, includeBody, CONDITIONS_CACHE);
  }
  const stored = await read(() => getStoredRiverSummarySnapshot({ allowStale: true }), 'getStoredRiverSummarySnapshot').catch(() => null);
  const snapshot = stored ?? (kind === 'summary' ? await liveSummaryFallback(read).catch(() => null) : null);
  if (kind === 'summary' && !snapshot) {
    return sendJson(response, 503, { requestId, error: 'snapshot_unavailable' }, includeBody, 'no-store');
  }
  exploreBuilder ??= createExploreCatalogBuilder(listRivers());
  const discovery = exploreBuilder(snapshot?.rivers ?? EMPTY_SCORES);
  let source: RiverSummaryApiItem[] = discovery.rivers;
  if (kind === 'summary' && !selectedIndexes && snapshot) {
    let eligible = eligibleByDiscovery.get(discovery.rivers);
    if (!eligible) {
      const snapshotSlugs = new Set(snapshot.rivers.map(item => item.river.slug));
      eligible = discovery.rivers.filter(item => scoredSlugs.has(item.river.slug) && snapshotSlugs.has(item.river.slug));
      eligibleByDiscovery.set(discovery.rivers, eligible);
    }
    source = eligible;
  }
  // The discovery builder and catalog both retain listRivers() order.
  const selected = selectedIndexes ? selectedIndexes.map(index => source[index])
    : source.filter(item => mobileRouteMatches(item.river, scope));
  // Saved compares source times. Keep the larger Today and Explore boards compact.
  const saved = kind === 'summary' && scope.slugs !== undefined;
  const unlistedRoutes = saved ? scope.slugs?.filter(slug => !metadata.bySlug.has(slug)).map(slug => {
    if (WITHHELD_ROUTE_SLUGS.has(slug)) return { slug, status: 'review' };
    const target = routePageConsolidationTarget(slug);
    const hub = target?.match(/^\/rivers\/by-river\/([a-z0-9-]+)\//)?.[1];
    // Legacy links can point at a different reach or even the reverse direction.
    // Offer the river's current choices without carrying old landing IDs across.
    const currentSlug = target?.split('#trip-')[1];
    const index = currentSlug ? metadata.bySlug.get(currentSlug) : undefined;
    if (index !== undefined) return { slug, status: 'moved', riverId: metadata.rivers[index].riverId };
    return { slug, status: target || isHubOverviewOnlyRoute(slug) ? 'retired' : 'unlisted',
      riverId: hub && metadata.hubs.has(hub) ? hub : undefined };
  }) : undefined;
  const rivers = selected.map(saved ? compactMobileCondition : compactMobileBoardCondition);
  const summary = kind === 'summary' && scope.latitude !== undefined
    ? catalogForConditions(url.searchParams.get('summaryCatalog'), rivers) : {};
  return sendJson(response, 200, {
    unlistedRoutes: unlistedRoutes?.length ? unlistedRoutes : undefined,
    summaryCatalogKey: summary.key, summaryCatalog: summary.catalog,
    ...common, generatedAt: snapshot?.generatedAt ?? null, snapshotStatus: snapshot?.snapshotStatus ?? 'unavailable',
    snapshotAgeSeconds: snapshot?.snapshotAgeSeconds,
    ...(kind === 'explore' ? { coverage: discovery.coverage } : {}),
    riverCount: rivers.length, scope: mobileScopeMetadata(scope, rivers.length, source.length),
    ...(url.searchParams.get('conditions') === 'v1' ? packMobileConditions(rivers) : { rivers }),
  }, includeBody, CONDITIONS_CACHE);
}
