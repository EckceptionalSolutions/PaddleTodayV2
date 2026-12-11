import { PaddleTodayApiError } from '@paddletoday/api-client';
import { mobileSearchEntry, type MobileSearchEntry, type RiverSummaryApiItem } from '@paddletoday/api-contract';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { prepareHomeSearch, rankRouteSearch } from '../lib/home-search';
import { apiClient } from './client';
import { catalogOptions } from './mobile-discovery';
import { exploreCatalogQueryOptions, useExploreCatalogQuery } from './queries';

export type RouteSearchResult = {
  entry: MobileSearchEntry;
  details?: RiverSummaryApiItem;
  routeCount: number;
};

export function useRouteSearch(open: boolean, input: string, mode: 'home' | 'trips', knownStates?: string[]) {
  const client = useQueryClient();
  const query = input.trim();
  const [settled, setSettled] = useState('');
  useEffect(() => {
    if (!open || !query) { setSettled(''); return; }
    const timer = setTimeout(() => setSettled(query), 150);
    return () => clearTimeout(timer);
  }, [open, query]);
  const browseStates = open && !query && !knownStates?.length;
  const states = useQuery({ ...catalogOptions({ slugs: [] }), enabled: browseStates, subscribed: browseStates });
  const index = useQuery({
    queryKey: ['mobile-search-index'],
    enabled: open && Boolean(query),
    subscribed: open && Boolean(query),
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
  const entries = open && query ? index.data?.entries : undefined;
  const prepared = useMemo(() => entries ? prepareHomeSearch(entries) : [], [entries]);
  const ranked = useMemo(() => rankRouteSearch(prepared, query, mode), [mode, prepared, query]);
  const slugs = useMemo(() => ranked.map(entry => entry.slug), [ranked]);
  const ready = open && Boolean(query) && settled === query;
  const matches = useExploreCatalogQuery(ready && slugs.length > 0, { slugs });
  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries ?? []) counts.set(entry.group, (counts.get(entry.group) ?? 0) + 1);
    return counts;
  }, [entries]);
  const results = useMemo((): RouteSearchResult[] => {
    const bySlug = new Map(matches.data?.rivers.map(row => [row.river.slug, row]));
    return ranked.map(entry => {
      const details = bySlug.get(entry.slug);
      const group = details?.river.riverId ?? entry.group;
      return { entry, details, routeCount: matches.data?.groupCounts?.[group] ?? groupCounts.get(group) ?? 1 };
    });
  }, [ranked, matches.data, groupCounts]);
  const needsIndex = Boolean(query);
  const needsStates = !query && !knownStates?.length;
  const needsMatches = ready && slugs.length > 0;
  const active = needsStates ? states : index.isError || !index.data ? index : matches;
  return {
    states: knownStates?.length ? knownStates : states.data?.states ?? [],
    results,
    loading: (needsStates && states.isPending) || (needsIndex && index.isPending),
    loadingDetails: !ready || matches.isFetching,
    error: (needsStates && states.isError) || (needsIndex && index.isError) || (needsMatches && matches.isError),
    retry: () => active.refetch(),
  };
}
