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

const loaders = new WeakMap<QueryClient, ReturnType<typeof catalogLoader>>();
export function registerRouteCatalog(client: QueryClient, restore: () => Promise<void>) {
  loaders.set(client, catalogLoader(restore));
}
export function loadRouteCatalog(client: QueryClient) {
  return loaders.get(client)?.load();
}
const alreadyReady = () => true;
const noSubscription = () => () => {};

/** Observers must also request disk data when TanStack pauses offline fetches. */
export function useRouteCatalogReady(enabled: boolean) {
  const client = useQueryClient();
  const restoring = useIsRestoring();
  const loader = loaders.get(client);
  const ready = useSyncExternalStore(loader?.subscribe ?? noSubscription, loader?.ready ?? alreadyReady, alreadyReady);
  useEffect(() => { if (enabled && !restoring && !ready) void loader?.load(); }, [enabled, restoring, ready, loader]);
  return ready;
}
