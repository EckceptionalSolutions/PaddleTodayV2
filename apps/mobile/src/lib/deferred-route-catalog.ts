import { useEffect, useSyncExternalStore } from 'react';
import { useIsRestoring, useQueryClient, type QueryClient } from '@tanstack/react-query';

function catalogLoader(restore: () => Promise<void>) {
  const listeners = new Set<() => void>();
  let request: Promise<void> | undefined;
  let ready = false;
  return {
    ready: () => ready,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load() {
      return request ??= restore().finally(() => {
        ready = true;
        for (const notify of listeners) notify();
      });
    },
  };
}

type Loader = ReturnType<typeof catalogLoader>;
const loaders = new WeakMap<QueryClient, { catalog: Loader; search: Loader }>();
export function registerRouteCatalog(client: QueryClient, restore: (searchOnly: boolean) => Promise<void>) {
  loaders.set(client, { catalog: catalogLoader(() => restore(false)), search: catalogLoader(() => restore(true)) });
}
export function loadRouteCatalog(client: QueryClient) {
  return loaders.get(client)?.catalog.load();
}
const alreadyReady = () => true;
const noSubscription = () => () => {};

/** Observers must also request disk data when TanStack pauses offline fetches. */
export function useRouteCatalogReady(enabled: boolean, part: 'catalog' | 'search' = 'catalog') {
  const client = useQueryClient();
  const restoring = useIsRestoring();
  const loader = loaders.get(client)?.[part];
  const ready = useSyncExternalStore(loader?.subscribe ?? noSubscription, loader?.ready ?? alreadyReady, alreadyReady);
  useEffect(() => { if (enabled && !restoring && !ready) void loader?.load(); }, [enabled, restoring, ready, loader]);
  return ready;
}
