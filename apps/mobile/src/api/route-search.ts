import { useRouteCatalogReady } from '../lib/deferred-route-catalog';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { mobileSearchEntry, type MobileSearchEntry, type RiverSummaryApiItem } from '@paddletoday/api-contract';
import { useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { prepareHomeSearch, rankRouteSearch } from '../lib/home-search';
import { apiClient } from './client';
import { catalogOptions, type loadMobileExplore, mobileScopeKey } from './mobile-discovery';
import { EXPLORE_STALE_TIME, exploreCatalogQueryOptions, riverQueryKeys, useExploreCatalogQuery } from './queries';
import { useFreshnessClock, useSnapshotDeadline } from '../hooks/use-freshness-clock';
import { useOnlineStatus } from '../hooks/use-online-status';
import { currentExploreSnapshot } from '../lib/cached-snapshot';

type Cards = Awaited<ReturnType<typeof loadMobileExplore>>;

// Observe original cached queries so reconnects, expiry and offline projections
// retain their original timestamps. Only the uncovered slugs need a new request.
function searchScopes(client: QueryClient, slugs: string[], revision: string | undefined) {
  if (!slugs.length) return [];
  const exact = client.getQueryState([...riverQueryKeys.explore, mobileScopeKey({ slugs })]);
  if (!revision || exact?.data || exact?.fetchStatus === 'fetching') return [slugs];
  const missing = new Set(slugs);
  const scopes: string[][] = [];
  const cached = client.getQueryCache().findAll({ queryKey: riverQueryKeys.explore });
  for (const query of cached.sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)) {
    const scope = query.queryKey[1] as { slugs?: string[] } | undefined;
    const data = query.state.data as Cards | undefined;
    if (!scope?.slugs?.length || scope.slugs.length > 10 || !data || data.catalogRevision !== revision ||
        data.snapshotStatus === 'stale' || query.state.status !== 'success' || query.isStaleByTime(EXPLORE_STALE_TIME)) continue;
    const previousSize = missing.size;
    for (const row of data.rivers) missing.delete(row.river.slug);
    if (missing.size !== previousSize) scopes.push(scope.slugs);
    if (!missing.size) break;
  }
  if (missing.size) scopes.push([...missing]);
  return scopes;
}

export type RouteSearchResult = {
  entry: MobileSearchEntry & { onlyMatch: boolean };
  details?: RiverSummaryApiItem;
  routeCount: number;
};

export function useSearchIndex(enabled: boolean, indexReady: boolean) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['mobile-search-index'],
    enabled: enabled && indexReady,
    subscribed: enabled,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      try { return await apiClient.getMobileSearchIndex({ signal }); }
      catch (error) {
        if (!(error instanceof PaddleTodayApiError && error.status === 404)) throw error;
        // Older API deployments can still serve search during a rolling update.
        const catalog = await client.fetchQuery(exploreCatalogQueryOptions(client));
        return { catalogRevision: catalog.catalogRevision, entries: catalog.rivers.map(row => mobileSearchEntry(row)) };
      }
    },
  });
}

export function useRouteSearch(open: boolean, input: string, mode: 'home' | 'trips', knownStates?: string[],
  nearby?: { rivers: RiverSummaryApiItem[]; groupCounts?: Record<string, number> }) {
  const client = useQueryClient();
  const query = input.trim();
  const [settled, setSettled] = useState('');
  useEffect(() => {
    if (!open || !query) { setSettled(''); return; }
    const timer = setTimeout(() => setSettled(query), 150);
    return () => clearTimeout(timer);
  }, [open, query]);
  const indexReady = useRouteCatalogReady(open, 'search');
  const browseStates = open && !query && !knownStates?.length;
  const stateCatalogReady = useRouteCatalogReady(browseStates && indexReady);
  const states = useQuery({ ...catalogOptions({ slugs: [] }), enabled: browseStates && stateCatalogReady, subscribed: browseStates });
  const index = useSearchIndex(open && Boolean(query), indexReady);
  // Use the same freshness-projected rows as Today until the complete index arrives.
  // Don't fetch condition cards for an incomplete ranking.
  const local = open && query && !index.data ? nearby : undefined;
  const localEntries = useMemo(() => local?.rivers.map(row => mobileSearchEntry(row)), [local]);
  const entries = open && query ? index.data?.entries ?? localEntries : undefined;
  const prepared = useMemo(() => entries ? prepareHomeSearch(entries) : [], [entries]);
  const ranked = useMemo(() => rankRouteSearch(prepared, query, mode), [mode, prepared, query]);
  const slugs = useMemo(() => ranked.map(entry => entry.slug), [ranked]);
  const ready = open && !!index.data && Boolean(query) && settled === query;
  const scopes = useMemo(() => ready ? searchScopes(client, slugs, index.data?.catalogRevision) : [],
    [ready, client, slugs, index.data?.catalogRevision]);
  const now = useFreshnessClock(ready);
  const online = useOnlineStatus(ready);
  const project = useCallback((data: Cards) => currentExploreSnapshot(data, now, online), [now, online]);
  const parts = useQueries({
    queries: scopes.map(part => ({ ...exploreCatalogQueryOptions(client, { slugs: part }), enabled: ready, select: project })),
    subscribed: ready,
  });
  // A catalog deployment during a search can give the missing cards a newer
  // revision. Fetch the exact set together before presenting their details.
  const revisions = new Set(parts.flatMap(part => {
    const data = part.data as Cards | undefined;
    return data ? [data.catalogRevision] : [];
  }));
  const mixed = revisions.size > 1;
  useSnapshotDeadline(parts.map(part => part.data as Cards | undefined), now, ready && !mixed);
  const full = useExploreCatalogQuery(ready && mixed, { slugs: mixed ? slugs : [] });
  const matches = mixed ? [full] : parts;
  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries ?? []) counts.set(entry.group, (counts.get(entry.group) ?? 0) + 1);
    return counts;
  }, [entries]);
  const bySlug = new Map<string, { details: RiverSummaryApiItem; routeCount?: number }>();
  for (const details of local?.rivers ?? []) {
    const { slug, riverId } = details.river;
    bySlug.set(slug, { details, routeCount: local?.groupCounts?.[riverId || slug] });
  }
  for (const part of matches) {
    for (const details of part.data?.rivers ?? []) {
      const { slug, riverId } = details.river;
      if (!bySlug.has(slug)) bySlug.set(slug, { details, routeCount: part.data?.groupCounts?.[riverId || slug] });
    }
  }
  const results: RouteSearchResult[] = ranked.map(entry => {
    const match = bySlug.get(entry.slug);
    const routeCount = match?.routeCount ?? groupCounts.get(entry.group) ?? 1;
    const partialGroup = local && routeCount > (groupCounts.get(entry.group) ?? 0);
    return { entry: partialGroup ? { ...entry, onlyMatch: false } : entry, details: match?.details, routeCount };
  });
  const needsIndex = Boolean(query);
  const needsStates = !query && !knownStates?.length;
  const needsMatches = ready && slugs.length > 0;
  const active = needsStates ? states : index.isError || !index.data ? index : undefined;
  return {
    states: knownStates?.length ? knownStates : states.data?.states ?? [],
    results,
    loading: (needsStates && states.isPending) || (needsIndex && index.isPending),
    loadingDetails: !ready || matches.some(part => part.isFetching),
    error: (needsStates && states.isError) || (needsIndex && index.isError) || (needsMatches && matches.some(part => part.isError)),
    retry: () => active ? active.refetch() : Promise.all(matches.filter(part => part.isError).map(part => part.refetch())),
  };
}
