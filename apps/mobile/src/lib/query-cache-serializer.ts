import type { PersistedClient } from '@tanstack/react-query-persist-client';

export const MAX_HOME_CACHE_BYTES = 768 * 1024;
export const MAX_CACHE_BYTES = 8 * 1024 * 1024;
export const MAX_CACHED_QUERIES = 20;
const publicQueryKeys = new Set([
  'mobile-route-catalog', 'mobile-summary-catalog', 'mobile-search-index',
  'river-summary', 'weekend-summary', 'river-detail', 'river-group', 'river-explore-catalog',
  'river-geometry', 'river-history', 'river-community',
]);

const catalogKeys = new Set(['mobile-route-catalog', 'mobile-summary-catalog', 'mobile-search-index', 'river-geometry']);
export const isCatalogQuery = (query: { queryKey: readonly unknown[] }) => catalogKeys.has(String(query.queryKey[0]));
type RouteQuery = PersistedClient['clientState']['queries'][number];
export type SerializedCatalog = { json: string; queries: RouteQuery[] };

export function isHomeBoard(query: { queryKey: readonly unknown[] }) {
  const scope = query.queryKey[1];
  return query.queryKey[0] === 'river-summary' && !(scope && typeof scope === 'object' && 'slugs' in scope);
}

export function shouldPersistRouteQuery(query: { queryKey: readonly unknown[]; state: { status: string } }) {
  return query.state.status === 'success' && publicQueryKeys.has(String(query.queryKey[0]));
}

type Candidate = { queryKey: readonly unknown[]; state: Pick<RouteQuery['state'], 'status' | 'data' | 'dataUpdatedAt' | 'error'> };
const recoverable = new Set(['river-summary', 'weekend-summary', 'river-detail', 'river-group', 'river-explore-catalog']);

export function shouldDehydrateRouteQuery(query: Candidate) {
  const { status, data, dataUpdatedAt, error } = query.state;
  // Keep a local Explore view for restart without serializing the national map.
  if (query.queryKey[0] === 'river-explore-catalog' &&
      (!data || typeof data !== 'object' || !('rivers' in data) || !Array.isArray(data.rivers) || data.rivers.length > 400)) return false;
  if (shouldPersistRouteQuery(query)) return true;
  if (status !== 'error' || !recoverable.has(String(query.queryKey[0])) ||
      !(dataUpdatedAt > 0) || !data || typeof data !== 'object' || !('generatedAt' in data) ||
      typeof data.generatedAt !== 'string' || !Number.isFinite(Date.parse(data.generatedAt))) return false;
  const code = error && typeof error === 'object' && 'status' in error ? error.status : undefined;
  return code === undefined ? error instanceof TypeError :
    code === 0 || code === 408 || code === 429 || (typeof code === 'number' && code >= 500 && code < 600);
}

// A failed refresh leaves the last successful response in memory. Persist only
// that response and its original timestamps. Never store exception details.
const staleCopies = new WeakMap<object, object>();
function savedSnapshot(query: RouteQuery): RouteQuery {
  if (query.state.status === 'success') return query;
  const { data, dataUpdatedAt, dataUpdateCount } = query.state;
  // Preserve identity across subsequent cache writes, as for a successful snapshot.
  const source = data as object;
  const stale = staleCopies.get(source) ?? { ...source, snapshotStatus: 'stale' };
  staleCopies.set(source, stale);
  return {
    queryKey: query.queryKey, queryHash: query.queryHash,
    state: {
      data: stale, dataUpdatedAt, dataUpdateCount,
      status: 'success', isInvalidated: true, fetchStatus: 'idle', fetchMeta: null,
      error: null, errorUpdatedAt: 0, errorUpdateCount: 0, fetchFailureReason: null, fetchFailureCount: 0,
    },
  };
}

export function utf8Bytes(value: string) {
  let bytes = 0;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 0x80) bytes++;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && index + 1 < value.length
      && value.charCodeAt(index + 1) >= 0xdc00 && value.charCodeAt(index + 1) <= 0xdfff) {
      bytes += 4; index++;
    } else bytes += 3;
  }
  return bytes;
}

// Retain the latest Today and Weekend boards before other public snapshots.
// Account records, saved routes and trip outboxes use separate storage.
export function serializeRouteCache(client: PersistedClient) {
  return createRouteCacheSerializer()(client);
}

/** Bound cached JSON as well as the file; unchanged query updates reuse it. */
export function createRouteCacheSerializer() {
  const cached = new Map<string, { data: unknown; json: string; bytes: number }>();
  const skipped = new Map<string, { data: unknown; bytes: number }>();
  let cachedBytes = 0;
  type Entry = { hash: string; prefix: string; data: unknown };
  let previousEntries: Entry[] = [];
  let previousCatalog: SerializedCatalog | undefined;
  return (client: PersistedClient, onHome?: (value: string) => void,
    onCatalog?: (catalog: SerializedCatalog, positions: number[]) => void,
    onMainSize?: (queryCount: number, bytes: number) => void) => {
    const empty = { ...client, clientState: { mutations: [], queries: [] } };
    const envelope = JSON.stringify(empty);
    let mainBytes = utf8Bytes(envelope);
    let remaining = MAX_CACHE_BYTES - mainBytes;
    const catalogQueries: RouteQuery[] = [];
    const entries: Entry[] = [], positions: number[] = [], catalogRows: string[] = [];
    const queries = [...client.clientState.queries]
      .filter(shouldDehydrateRouteQuery)
      .map(savedSnapshot)
      .sort((left, right) => right.state.dataUpdatedAt - left.state.dataUpdatedAt);
    const latestExplore = queries.find(query => query.queryKey[0] === 'river-explore-catalog');
    const latestBoards = new Set([queries.find(isHomeBoard), queries.find(query => query.queryKey[0] === 'weekend-summary')]);
    queries.sort((left, right) => Number(latestBoards.has(right)) - Number(latestBoards.has(left)));
    let homeSelected = false;
    const selected: string[] = [];
    const retained = new Set<string>();
    const skippedThisWrite = new Set<string>();
    for (const query of queries) {
      if (query.queryKey[0] === 'river-explore-catalog' && query !== latestExplore) continue;
      if (selected.length + catalogRows.length >= MAX_CACHED_QUERIES) break;
      const previous = cached.get(query.queryHash);
      const data = query.state.data;
      const catalogRow = Boolean(onCatalog && isCatalogQuery(query));
      const queryEnvelope = JSON.stringify({ ...query, state: undefined,
        dehydratedAt: catalogRow ? undefined : query.dehydratedAt });
      const stateEnvelope = JSON.stringify({ ...query.state, data: undefined });
      const prefix = `${queryEnvelope.slice(0, -1)},"state":${stateEnvelope.slice(0, -1)}`;
      const prefixBytes = utf8Bytes(prefix);
      const tooLarge = skipped.get(query.queryHash);
      if (tooLarge && tooLarge.data === data && prefixBytes + tooLarge.bytes + 11 > remaining) {
        skippedThisWrite.add(query.queryHash);
        continue;
      }
      const serialized = previous?.data === data ? previous : (() => {
        const json = JSON.stringify(data);
        return json === undefined ? undefined : { data, json, bytes: utf8Bytes(json) };
      })();
      // State metadata can change without changing the snapshot. Serialize that
      // small envelope each time, and insert the already serialized data once.
      const value = serialized ? `${prefix},"data":${serialized.json}}}` : `${prefix}}}`;
      const bytes = prefixBytes + (serialized ? 10 + serialized.bytes : 2) + 1;
      // Room for the reference, up to 20 positions, and the static envelope.
      const framing = catalogRow && !entries.length ? 512 : 0;
      if (bytes + framing > remaining) {
        if (serialized) {
          skipped.set(query.queryHash, { data, bytes: serialized.bytes });
          skippedThisWrite.add(query.queryHash);
        }
        continue;
      }
      skipped.delete(query.queryHash);
      remaining -= bytes + framing;
      if (catalogRow) {
        positions.push(selected.length + catalogRows.length);
        entries.push({ hash: query.queryHash, prefix, data });
        catalogRows.push(value);
        catalogQueries.push(query);
      } else {
        mainBytes += selected.length ? bytes : bytes - 1;
        selected.push(value);
      }
      if (onHome && !homeSelected && isHomeBoard(query)) {
        homeSelected = true;
        if (bytes + utf8Bytes(envelope) <= MAX_HOME_CACHE_BYTES) {
          onHome(envelope.replace('"queries":[]', () => `"queries":[${value}]`));
        }
      }
      retained.add(query.queryHash);
      if (serialized && previous !== serialized) {
        if (previous) cachedBytes -= previous.bytes;
        cached.set(query.queryHash, serialized);
        cachedBytes += serialized.bytes;
      }
    }
    for (const [key, value] of cached) {
      if (!retained.has(key) || cachedBytes > MAX_CACHE_BYTES) {
        cached.delete(key);
        cachedBytes -= value.bytes;
      }
    }
    for (const key of skipped.keys()) {
      if (!skippedThisWrite.has(key) || skipped.size > MAX_CACHED_QUERIES) skipped.delete(key);
    }
    if (onCatalog && entries.length) {
      const same = entries.length === previousEntries.length && entries.every((entry, index) => {
        const old = previousEntries[index];
        return entry.hash === old.hash && entry.prefix === old.prefix && entry.data === old.data;
      });
      if (!previousCatalog || !same) previousCatalog = { json: '[' + catalogRows.join(',') + ']', queries: catalogQueries };
      previousEntries = entries;
      onCatalog(previousCatalog, positions);
    } else {
      previousEntries = [];
      previousCatalog = undefined;
    }
    onMainSize?.(selected.length, mainBytes);
    return envelope.replace('"queries":[]', () => `"queries":[${selected.join(',')}]`);
  };
}
