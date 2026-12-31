import { loadRouteCatalog } from '../lib/deferred-route-catalog';
import {
  assembleMobileRoutes, assembleMobileWeekend,
  type MobileRouteCatalogResponse, type MobileRouteScope,
} from '@paddletoday/api-contract';
import type { QueryClient } from '@tanstack/react-query';
import { apiClient } from './client';

export function mobileScopeKey(scope: MobileRouteScope = {}) {
  return scope.slugs !== undefined ? { slugs: [...new Set(scope.slugs)].sort() } : scope;
}

export function catalogOptions(scope: MobileRouteScope) {
  return {
    queryKey: ['mobile-route-catalog', mobileScopeKey(scope)],
    queryFn: ({ signal, client, queryKey }: { signal: AbortSignal; client: QueryClient; queryKey: readonly unknown[] }) =>
      apiClient.getMobileCatalog(scope, { signal, previous: client.getQueryData<MobileRouteCatalogResponse>(queryKey) }),
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
  };
}

async function matchingCatalog(client: QueryClient, scope: MobileRouteScope, catalog: MobileRouteCatalogResponse, revision: string) {
  if (catalog.catalogRevision === revision) return catalog;
  // A deployment can correct access points while the long-lived catalog is
  // still cached. Refresh once; the assembler rejects a second mismatch.
  return client.fetchQuery({ ...catalogOptions(scope), staleTime: 0 });
}

export async function loadMobileSummary(client: QueryClient, scope: MobileRouteScope = {}, signal?: AbortSignal) {
  await loadRouteCatalog(client);
  if (scope.slugs && scope.slugs.length > 100) {
    const slugs = [...new Set(scope.slugs)].sort();
    const scopes: MobileRouteScope[] = [];
    for (let index = 0; index < slugs.length; index += 100) scopes.push({ slugs: slugs.slice(index, index + 100) });
    const chunks = [];
    // Each scope can request both catalog and conditions; cap the cold burst at four requests.
    for (let index = 0; index < scopes.length; index += 2) {
      if (signal?.aborted) throw signal.reason ?? new Error('Saved route request cancelled.');
      const pair = scopes.slice(index, index + 2);
      chunks.push(...await Promise.all(pair.map(chunk => loadMobileSummaryChunk(client, chunk, signal))));
    }
    const revisions = new Set(chunks.map(chunk => chunk.catalogRevision));
    if (revisions.size !== 1) throw new Error('Route catalog changed. Refresh your saved routes.');
    const rivers = chunks.flatMap(chunk => chunk.rivers);
    // Keep the oldest envelope so a newer chunk cannot mask expired data.
    const oldest = chunks.reduce((a, b) => Date.parse(a.generatedAt) < Date.parse(b.generatedAt) ? a : b);
    return { ...oldest, riverCount: rivers.length, rivers, unlistedRoutes: chunks.flatMap(chunk => chunk.unlistedRoutes ?? []),
      snapshotStatus: chunks.some(chunk => chunk.snapshotStatus === 'stale') ? 'stale' as const : oldest.snapshotStatus,
      scope: { ...oldest.scope, returnedRoutes: rivers.length } };
  }
  return loadMobileSummaryChunk(client, scope, signal);
}

async function loadMobileSummaryChunk(client: QueryClient, scope: MobileRouteScope, signal?: AbortSignal) {
  if (scope.latitude !== undefined) {
    const cacheKey = ['mobile-summary-catalog', mobileScopeKey(scope)];
    const cached = client.getQueryData<{ key: string; catalog: MobileRouteCatalogResponse }>(cacheKey);
    const full = client.getQueryData<MobileRouteCatalogResponse>(catalogOptions(scope).queryKey);
    const known = cached?.key ?? (full ? 'full-' + full.catalogRevision : 'include');
    const { summaryCatalog, summaryCatalogKey, ...conditions } = await apiClient.getMobileSummary(scope, { signal, summaryCatalog: known });
    const catalog = summaryCatalog ?? (cached && cached.key === summaryCatalogKey ? cached.catalog
      : full?.catalogRevision === conditions.catalogRevision ? full : undefined);
    if (catalog) {
      const board = assembleMobileRoutes(catalog, conditions);
      if (summaryCatalog && summaryCatalogKey) client.setQueryData(cacheKey, { key: summaryCatalogKey, catalog: summaryCatalog });
      return board;
    }
    // Older servers return conditions alone and still expose the scoped catalog.
    const fallback = await client.fetchQuery(catalogOptions(scope));
    return assembleMobileRoutes(await matchingCatalog(client, scope, fallback, conditions.catalogRevision), conditions);
  }
  const [catalog, response] = await Promise.all([
    client.fetchQuery(catalogOptions(scope)), apiClient.getMobileSummary(scope, { signal }),
  ]);
  return assembleMobileRoutes(await matchingCatalog(client, scope, catalog, response.catalogRevision), response);
}

export async function loadMobileExplore(client: QueryClient, scope: MobileRouteScope = {}, signal?: AbortSignal) {
  const [catalog, response] = await Promise.all([
    Promise.resolve(loadRouteCatalog(client)).then(() => client.fetchQuery(catalogOptions(scope))), apiClient.getMobileExplore(scope, { signal }),
  ]);
  return assembleMobileRoutes(await matchingCatalog(client, scope, catalog, response.catalogRevision), response);
}

export async function loadMobileWeekend(client: QueryClient, scope: MobileRouteScope = {}, signal?: AbortSignal) {
  await loadRouteCatalog(client);
  const nationwide = scope.latitude === undefined && !scope.state && scope.slugs === undefined;
  const inline = nationwide || scope.latitude !== undefined;
  const forecastKey = nationwide ? ['mobile-weekend-forecast-catalog'] : ['mobile-weekend-forecast-catalog', mobileScopeKey(scope)];
  const cached = inline ? client.getQueryData<{ key: string; catalog: MobileRouteCatalogResponse }>(forecastKey) : undefined;
  const full = inline ? client.getQueryData<MobileRouteCatalogResponse>(catalogOptions({}).queryKey) : undefined;
  const knownCatalog = cached?.key ?? (full ? 'full-' + full.catalogRevision : 'include');
  const [initialCatalog, { forecastCatalog, forecastCatalogKey, ...response }] = await Promise.all([
    inline ? undefined : client.fetchQuery(catalogOptions(scope)),
    apiClient.getMobileWeekend(scope, { signal, ...(inline ? { forecastCatalog: knownCatalog } : {}) }),
  ]);
  const rivers = [...response.rivers, ...response.alternatives];
  const envelope = { ...response, riverCount: rivers.length, rivers };
  if (inline && forecastCatalogKey) {
    const metadata = forecastCatalog ?? (full?.catalogRevision === response.catalogRevision ? full
      : cached?.key === forecastCatalogKey ? cached.catalog : undefined);
    if (metadata) {
      const weekend = assembleMobileWeekend(metadata, envelope);
      if (forecastCatalog) client.setQueryData(forecastKey, { key: forecastCatalogKey, catalog: forecastCatalog });
      return weekend;
    }
  }
  // Servers predating inline forecast metadata still support the catalog endpoint.
  let catalog = await matchingCatalog(client, scope, initialCatalog ?? await client.fetchQuery(catalogOptions(scope)), response.catalogRevision);
  if (response.alternatives.length) {
    const extraScope = { slugs: response.alternatives.map(item => item.slug) };
    // Older servers provide only alternative slugs.
    const matchingExtras = response.alternativeCatalog ?? await matchingCatalog(client, extraScope,
      await client.fetchQuery(catalogOptions(extraScope)), response.catalogRevision);
    catalog = { ...catalog, groupCounts: { ...catalog.groupCounts, ...matchingExtras.groupCounts },
      rivers: [...catalog.rivers, ...matchingExtras.rivers] };
  }
  return assembleMobileWeekend(catalog, envelope);
}
