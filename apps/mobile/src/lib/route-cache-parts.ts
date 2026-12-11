import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { transformCatalogEndpoints } from './catalog-endpoints';
import { catalogCacheKey } from './query-cache';
import { isCatalogQuery, MAX_CACHE_BYTES, MAX_CACHED_QUERIES, shouldPersistRouteQuery, utf8Bytes, type SerializedCatalog } from './query-cache-serializer';

type Reference = { slot: 0 | 1; generation: string; positions: number[]; bytes?: number; asOf?: number; search?: { index: number; bytes: number } };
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
export function createRouteCacheParts(io: CacheIO, key: string, splitSearch = false) {
  let lastCatalog: SerializedCatalog | undefined;
  let lastRef: Reference | undefined;
  let restored: { generation: string; rows: RouteQuery[] } | undefined;
  let pending: { ref: Reference; budget: number; expires: number; buster: string; searchRow?: RouteQuery } | undefined;

  async function readSearch(ref: Reference, budget: number): Promise<RouteQuery> {
    const search = ref.search!;
    if (!Number.isInteger(search.index) || search.index < 0 || search.index >= ref.positions.length ||
        !Number.isSafeInteger(search.bytes) || search.bytes <= 0 || search.bytes > budget) {
      throw Error('Invalid search checkpoint reference.');
    }
    const data = await io.read(catalogCacheKey(key, ref.slot) + '.search', search.bytes);
    const part = data?.bytes === search.bytes && JSON.parse(data.text);
    if (part?.generation !== ref.generation || part.query?.queryKey?.[0] !== 'mobile-search-index' ||
        !shouldPersistRouteQuery(part.query)) throw Error('Search checkpoint is unavailable.');
    return part.query;
  }
  async function readRows(ref: Reference, budget: number, searchRow?: RouteQuery): Promise<RouteQuery[]> {
    const search = ref.search ? searchRow ?? await readSearch(ref, budget) : undefined;
    const data = await io.read(catalogCacheKey(key, ref.slot), budget - (ref.search?.bytes ?? 0));
    const part = data && JSON.parse(data.text);
    const rows = part?.queries ?? part?.packedQueries;
    if (!part || part.generation !== ref.generation || !Array.isArray(rows) ||
        rows.length + Number(Boolean(search)) !== ref.positions.length ||
        !rows.every((q: RouteQuery) => isCatalogQuery(q) && shouldPersistRouteQuery(q))) {
      throw Error('Route catalog checkpoint is unavailable.');
    }
    const queries = part.queries ? rows : transformCatalogEndpoints(rows, true);
    if (ref.search && search) queries.splice(ref.search.index, 0, search);
    restored = { generation: ref.generation, rows: queries };
    return queries;
  }
  function reset() { lastRef = undefined; lastCatalog = undefined; pending = undefined; restored = undefined; }
  return {
    reset,
    get deferred() { return Boolean(pending); },
    async takeCatalog(report: (error: unknown) => void, buster?: string, searchOnly = false) {
      const saved = pending;
      if (!saved) return [];
      if (Date.now() > saved.expires || (buster !== undefined && saved.buster !== buster)) {
        pending = undefined;
        return [];
      }
      try {
        if (searchOnly && saved.ref.search) {
          saved.searchRow ??= await readSearch(saved.ref, saved.budget);
          return [saved.searchRow];
        }
        pending = undefined;
        return await readRows(saved.ref, saved.budget, saved.searchRow);
      }
      catch (error) { report(error); return []; }
    },
    // Conditions may change during a Home-only visit. Carry forward the unopened
    // catalog if it fits. If limits compete, let the normal serializer rank all rows.
    async writeKeepingCatalog(main: string, dynamicCount: number, buster: string, mainBytes: number, catalog?: SerializedCatalog) {
      if (!pending || pending.buster !== buster || Date.now() > pending.expires) return false;
      if (catalog) {
        const row = catalog.queries[0];
        if (catalog.queries.length !== 1 || !pending.searchRow || row.state.data !== pending.searchRow.state.data ||
            queryEnvelope(row) !== queryEnvelope(pending.searchRow)) return false;
      }
      const ref = pending.ref;
      const catalogBytes = ref.bytes ?? await io.size(catalogCacheKey(key, ref.slot));
      const bytes = ref.bytes ?? (catalogBytes === undefined ? undefined : catalogBytes + (ref.search?.bytes ?? 0));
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
          next = { ...previous, positions };
        } else {
          const slot = previous?.slot === 0 ? 1 : 0;
          const generation = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
          const index = splitSearch && catalog.queries.length > 1
            ? catalog.queries.findIndex(query => query.queryKey[0] === 'mobile-search-index') : -1;
          let search: Reference['search'];
          if (index >= 0) {
            const value = JSON.stringify({ generation, query: catalog.queries[index] });
            search = { index, bytes: utf8Bytes(value) };
            await io.write(catalogCacheKey(key, slot) + '.search', value);
          }
          const rows = search ? catalog.queries.filter((_, i) => i !== index) : catalog.queries;
          const packed = transformCatalogEndpoints(rows, false);
          const value = packed === catalog.queries
            ? '{"generation":' + JSON.stringify(generation) + ',"queries":' + catalog.json + '}'
            : JSON.stringify({ generation, packedQueries: packed });
          await io.write(catalogCacheKey(key, slot), value);
          next = { slot, generation, positions, search };
        }
      }
      await io.write(key, next ? withReference(main, next) : main);
      restored = undefined;
      lastCatalog = catalog;
      lastRef = next;
      pending = undefined;
      if (previous && previous.slot !== next?.slot) {
        const path = catalogCacheKey(key, previous.slot);
        await io.remove(path);
        if (previous.search) await io.remove(path + '.search');
      }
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
