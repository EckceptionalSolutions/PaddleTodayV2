import { PaddleTodayApiError } from '@paddletoday/api-client';
import { mobileSearchEntry } from '@paddletoday/api-contract';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { prepareHomeSearch, homeSearchSlugs } from '../lib/home-search';
import { apiClient } from './client';
import { catalogOptions } from './mobile-discovery';
import { exploreCatalogQueryOptions, useExploreCatalogQuery } from './queries';

export function useHomeSearch(open: boolean, input: string, knownStates?: string[]) {
  const client = useQueryClient();
  const query = input.trim();
  const [settled, setSettled] = useState('');
  useEffect(() => {
    if (!open || !query) { setSettled(''); return; }
    const timer = setTimeout(() => setSettled(query), 150);
    return () => clearTimeout(timer);
  }, [open, query]);
  const states = useQuery({ ...catalogOptions({ slugs: [] }), enabled: open && !query && !knownStates?.length });
  const index = useQuery({
    queryKey: ['mobile-search-index'],
    enabled: open && Boolean(query),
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
  const prepared = useMemo(() => prepareHomeSearch(index.data?.entries ?? []), [index.data?.entries]);
  const slugs = useMemo(() => homeSearchSlugs(prepared, settled), [prepared, settled]);
  const ready = open && Boolean(query) && settled === query;
  const matches = useExploreCatalogQuery(ready && slugs.length > 0, { slugs });
  const results = useMemo(() => {
    const bySlug = new Map(matches.data?.rivers.map(row => [row.river.slug, row]));
    return slugs.flatMap(slug => bySlug.get(slug) ?? []);
  }, [matches.data, slugs]);
  const counts = useMemo(() => new Map(Object.entries(matches.data?.groupCounts ?? {})), [matches.data]);
  const needsIndex = Boolean(query);
  const needsStates = !query && !knownStates?.length;
  const needsMatches = ready && slugs.length > 0;
  const active = needsStates ? states : index.isError || !index.data ? index : matches;
  return {
    states: knownStates?.length ? knownStates : states.data?.states ?? [],
    results: ready ? results : [],
    counts,
    loading: (needsStates && states.isPending) || (needsIndex && (!ready || index.isPending))
      || (needsMatches && matches.isPending),
    error: (needsStates && states.isError) || (needsIndex && index.isError) || (needsMatches && matches.isError),
    retry: () => active.refetch(),
  };
}
