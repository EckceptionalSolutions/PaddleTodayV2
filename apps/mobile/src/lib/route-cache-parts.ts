import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { catalogCacheKey } from './query-cache';
import { isCatalogQuery, MAX_CACHE_BYTES, shouldPersistRouteQuery, type SerializedCatalog } from './query-cache-serializer';

type Reference = { slot: 0 | 1; generation: string; positions: number[] };
type StoredClient = PersistedClient & { catalog?: Reference };
type RouteQuery = PersistedClient['clientState']['queries'][number];
type CacheIO = {
  read(key: string, budget: number): Promise<{ text: string; bytes: number } | undefined>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

function reference(client?: StoredClient) {
  const ref = client?.catalog;
  return ref && (ref.slot === 0 || ref.slot === 1) && typeof ref.generation === 'string' && Array.isArray(ref.positions) ? ref : undefined;
}

/** Calls are serialized by the persister, including across supported browser tabs. */
export function createRouteCacheParts(io: CacheIO, key: string) {
  let lastCatalog: SerializedCatalog | undefined;
  let lastRef: Reference | undefined;
  return {
    async write(main: string, catalog: SerializedCatalog | undefined, positions: number[], knownHead: boolean) {
      // A fresh writer (or another browser tab) must find the committed slot.
      let previous = lastRef;
      if (!knownHead) {
        const prior = await io.read(key, MAX_CACHE_BYTES);
        try { previous = prior ? reference(JSON.parse(prior.text)) : undefined; }
        catch { previous = undefined; }
      }
      let next: Reference | undefined;
      if (catalog) {
        if (catalog === lastCatalog && previous && previous.generation === lastRef?.generation) next = { ...previous, positions };
        else {
          const slot = previous?.slot === 0 ? 1 : 0;
          const generation = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
          await io.write(catalogCacheKey(key, slot), '{"generation":' + JSON.stringify(generation) + ',"queries":' + catalog.json + '}');
          next = { slot, generation, positions };
        }
      }
      const value = next ? main.slice(0, -1) + ',"catalog":' + JSON.stringify(next) + '}' : main;
      await io.write(key, value);
      lastCatalog = catalog;
      lastRef = next;
      if (previous && previous.slot !== next?.slot) await io.remove(catalogCacheKey(key, previous.slot));
    },

    async restore(report: (error: unknown) => void) {
      const main = await io.read(key, MAX_CACHE_BYTES);
      if (!main) { lastRef = undefined; lastCatalog = undefined; return; }
      const client = JSON.parse(main.text) as StoredClient;
      if (!Number.isFinite(client.timestamp) || typeof client.buster !== 'string' || !Array.isArray(client.clientState?.queries)) {
        throw Error('Route cache is invalid.');
      }
      const queries = [...client.clientState.queries];
      const ref = reference(client);
      if (ref) {
        try {
          const data = await io.read(catalogCacheKey(key, ref.slot), MAX_CACHE_BYTES - main.bytes);
          const part = data && JSON.parse(data.text) as { generation: string; queries: RouteQuery[] };
          if (!part || part.generation !== ref.generation || !Array.isArray(part.queries) ||
            part.queries.length !== ref.positions.length || !part.queries.every(q => isCatalogQuery(q) && shouldPersistRouteQuery(q)) ||
            !ref.positions.every((p, i, all) => Number.isInteger(p) && p >= i && p <= queries.length + i && (!i || p > all[i - 1]))) {
            throw Error('Route catalog checkpoint is unavailable.');
          }
          ref.positions.forEach((position, i) => queries.splice(position, 0, part.queries[i]));
        } catch (error) { lastCatalog = undefined; report(error); }
      }
      if (ref?.generation !== lastRef?.generation) lastCatalog = undefined;
      lastRef = ref;
      return { buster: client.buster, timestamp: client.timestamp, clientState: { mutations: [], queries: queries.filter(shouldPersistRouteQuery) } };
    },
  };
}
