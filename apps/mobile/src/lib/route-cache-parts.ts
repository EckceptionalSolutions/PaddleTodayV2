import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { transformCatalogEndpoints } from './catalog-endpoints';
import { catalogCacheKey } from './query-cache';
import { isCatalogQuery, MAX_CACHE_BYTES, MAX_CACHED_QUERIES, shouldPersistRouteQuery, utf8Bytes, type SerializedCatalog } from './query-cache-serializer';

type Reference = { slot: 0 | 1; generation: string; positions: number[]; bytes?: number; asOf?: number };
type StoredClient = PersistedClient & { catalog?: Reference };
export type RouteQuery = PersistedClient['clientState']['queries'][number];
type CacheIO = {
  read(key: string, budget: number): Promise<{ text: string; bytes: number } | undefined>;
  size(key: string): Promise<number | undefined>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};
export type RestorePolicy = { buster: string; maxAge: number; deferCatalog: boolean };

function queryEnvelope(query: RouteQuery) {
  // For successful disk queries, dataUpdatedAt determines hydration precedence.
  // TanStack stamps each dehydrate() call even if the query never changed.
  return JSON.stringify([query.queryHash, query.queryKey, query.meta, { ...query.state, data: undefined }]);
}
function reference(client?: StoredClient) {
  const ref = client?.catalog;
  return ref && (ref.slot === 0 || ref.slot === 1) && typeof ref.generation === 'string' && Array.isArray(ref.positions) ? ref : undefined;
}
function withReference(main: string, ref: Reference) {
  return main.slice(0, -1) + ',"catalog":' + JSON.stringify(ref) + '}';
}

/** Calls are serialized by the persister, including across supported browser tabs. */
export function createRouteCacheParts(io: CacheIO, key: string) {
  let lastCatalog: SerializedCatalog | undefined;
  let lastRef: Reference | undefined;
  let restored: { generation: string; rows: RouteQuery[] } | undefined;
  let pending: { ref: Reference; budget: number; expires: number; buster: string } | undefined;

  async function readRows(ref: Reference, budget: number): Promise<RouteQuery[]> {
    const data = await io.read(catalogCacheKey(key, ref.slot), budget);
    const part = data && JSON.parse(data.text);
    const rows = part?.queries ?? part?.packedQueries;
    if (!part || part.generation !== ref.generation || !Array.isArray(rows) ||
        rows.length !== ref.positions.length || !rows.every((q: RouteQuery) => isCatalogQuery(q) && shouldPersistRouteQuery(q))) {
      throw Error('Route catalog checkpoint is unavailable.');
    }
    const queries = part.queries ? rows : transformCatalogEndpoints(rows, true);
    restored = { generation: ref.generation, rows: queries };
    return queries;
  }
  function reset() { lastRef = undefined; lastCatalog = undefined; pending = undefined; restored = undefined; }
  return {
    reset,
    get deferred() { return Boolean(pending); },
    async takeCatalog(report: (error: unknown) => void, buster?: string) {
      const saved = pending;
      pending = undefined;
      if (!saved || Date.now() > saved.expires || (buster !== undefined && saved.buster !== buster)) return [];
      try { return await readRows(saved.ref, saved.budget); }
      catch (error) { report(error); return []; }
    },
    // Conditions may change during a Home-only visit. Carry forward the unopened
    // catalog if it fits. If limits compete, let the normal serializer rank all rows.
    async writeKeepingCatalog(main: string, dynamicCount: number, buster: string, mainBytes: number) {
      if (!pending || pending.buster !== buster || Date.now() > pending.expires) return false;
      const ref = pending.ref;
      const bytes = ref.bytes ?? await io.size(catalogCacheKey(key, ref.slot));
      if (bytes === undefined || !Number.isSafeInteger(bytes) || bytes <= 0 || dynamicCount + ref.positions.length > MAX_CACHED_QUERIES) return false;
      const positions = ref.positions.map((position, i) => Math.min(position, dynamicCount + i));
      const next = { ...ref, bytes, positions };
      const value = withReference(main, next);
      const headBytes = mainBytes + utf8Bytes(value.slice(main.length - 1)) - 1;
      if (bytes + headBytes > MAX_CACHE_BYTES) return false;
      await io.write(key, value);
      pending.ref = lastRef = next;
      pending.budget = MAX_CACHE_BYTES - headBytes;
      return true;
    },
    async write(main: string, catalog: SerializedCatalog | undefined, positions: number[], knownHead: boolean) {
      let previous = lastRef;
      if (!knownHead) {
        const prior = await io.read(key, MAX_CACHE_BYTES);
        try { previous = prior ? reference(JSON.parse(prior.text)) : undefined; }
        catch { previous = undefined; }
      }
      let next: Reference | undefined;
      if (catalog) {
        const sameRestore = restored && restored.generation === previous?.generation &&
          catalog.queries.length === restored.rows.length && catalog.queries.every((query, i) => {
            const row = restored!.rows[i];
            return query.state.data === row.state.data && queryEnvelope(query) === queryEnvelope(row);
          });
        if (previous && ((catalog === lastCatalog && previous.generation === lastRef?.generation) || sameRestore)) {
          next = { slot: previous.slot, generation: previous.generation, bytes: previous.bytes, positions };
        } else {
          const slot = previous?.slot === 0 ? 1 : 0;
          const generation = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
          const packed = transformCatalogEndpoints(catalog.queries, false);
          const value = packed === catalog.queries
            ? '{"generation":' + JSON.stringify(generation) + ',"queries":' + catalog.json + '}'
            : JSON.stringify({ generation, packedQueries: packed });
          await io.write(catalogCacheKey(key, slot), value);
          next = { slot, generation, positions };
        }
      }
      await io.write(key, next ? withReference(main, next) : main);
      restored = undefined;
      lastCatalog = catalog;
      lastRef = next;
      pending = undefined;
      if (previous && previous.slot !== next?.slot) await io.remove(catalogCacheKey(key, previous.slot));
    },

    async restore(report: (error: unknown) => void, policy?: RestorePolicy) {
      const main = await io.read(key, MAX_CACHE_BYTES);
      pending = undefined;
      if (!main) { reset(); return; }
      const client = JSON.parse(main.text) as StoredClient;
      if (!Number.isFinite(client.timestamp) || typeof client.buster !== 'string' || !Array.isArray(client.clientState?.queries)) {
        throw Error('Route cache is invalid.');
      }
      const ref = reference(client);
      if (ref?.generation !== lastRef?.generation) lastCatalog = undefined;
      lastRef = ref;
      // TanStack uses this envelope to remove expired or incompatible caches.
      if (policy && (client.buster !== policy.buster || !client.timestamp || Date.now() - client.timestamp > policy.maxAge)) {
        return { buster: client.buster, timestamp: client.timestamp, clientState: { mutations: [], queries: [] } };
      }
      const queries = [...client.clientState.queries];
      if (ref) {
        try {
          if (!ref.positions.every((p, i, all) => Number.isInteger(p) && p >= i && p <= queries.length + i && (!i || p > all[i - 1]))) {
            throw Error('Invalid catalog positions.');
          }
          const budget = MAX_CACHE_BYTES - main.bytes;
          const asOf = Math.min(ref.asOf ?? client.timestamp, client.timestamp);
          if (policy && (!Number.isFinite(asOf) || asOf + policy.maxAge < Date.now())) {
            lastRef = undefined;
          } else if (policy?.deferCatalog) {
            pending = { ref: { ...ref, asOf }, budget, expires: asOf + policy.maxAge, buster: client.buster };
          } else {
            const rows = await readRows(ref, budget);
            ref.positions.forEach((position, i) => queries.splice(position, 0, rows[i]));
          }
        } catch (error) { lastCatalog = undefined; report(error); }
      }
      return { buster: client.buster, timestamp: client.timestamp, clientState: { mutations: [], queries: queries.filter(shouldPersistRouteQuery) } };
    },
  };
}
