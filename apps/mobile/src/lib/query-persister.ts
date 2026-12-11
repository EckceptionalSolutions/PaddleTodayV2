import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import * as Files from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { catalogCacheKey, HOME_CACHE_FILE_NAME, QUERY_CACHE_FILE_NAME, QUERY_CACHE_STORAGE_KEY } from './query-cache';
import { captureAppException } from './observability';

import { createRouteCacheSerializer, isHomeBoard, MAX_HOME_CACHE_BYTES, shouldPersistRouteQuery, utf8Bytes, type SerializedCatalog } from './query-cache-serializer';
import { createRouteCacheParts, type RestorePolicy, type RouteQuery } from './route-cache-parts';
export { createRouteCacheSerializer, serializeRouteCache, shouldPersistRouteQuery } from './query-cache-serializer';

async function replaceFile(file: string, value: string) {
  const temporary = file + '.tmp';
  await Files.writeAsStringAsync(temporary, value);
  await Files.moveAsync({ from: temporary, to: file });
}

// A provider can remount while a previous write is settling.
let storageQueue: Promise<unknown> = Promise.resolve();
let storageRevision = 0;

export function createRouteQueryPersister(policy?: RestorePolicy, onCatalog?: (rows: RouteQuery[]) => void): Persister & {
  restoreCatalog(searchOnly?: boolean): Promise<RouteQuery[]>;
  restoreHome(buster: string, maxAge: number): Promise<PersistedClient | undefined>;
} {
  const serialize = createRouteCacheSerializer();
  const file = Files.cacheDirectory ? Files.cacheDirectory + QUERY_CACHE_FILE_NAME : null;
  const homeFile = Files.cacheDirectory ? Files.cacheDirectory + HOME_CACHE_FILE_NAME : null;
  const web = Platform.OS === 'web';
  const key = web ? QUERY_CACHE_STORAGE_KEY : file;
  const locks = web && typeof navigator !== 'undefined' ? navigator.locks : undefined;
  const split = !web || Boolean(locks);
  let knownRevision = -1;
  const parts = key && createRouteCacheParts({
    async read(path, budget) {
      if (web) {
        const text = await AsyncStorage.getItem(path);
        if (text === null) return;
        const bytes = utf8Bytes(text);
        return bytes <= budget ? { text, bytes } : undefined;
      }
      const info = await Files.getInfoAsync(path);
      if (!info?.exists) return;
      if (info.size > budget) {
        if (path === key) await Files.deleteAsync(path, { idempotent: true });
        return;
      }
      return { text: await Files.readAsStringAsync(path), bytes: info.size };
    },
    async size(path) {
      const info = await Files.getInfoAsync(path);
      return info.exists ? info.size : undefined;
    },
    write: (path, value) => web ? AsyncStorage.setItem(path, value) : replaceFile(path, value),
    remove: path => web ? AsyncStorage.removeItem(path) : Files.deleteAsync(path, { idempotent: true }),
  }, key, !web);
  let reportedFailure = false;
  let pending: PersistedClient | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  function serial<T>(action: () => Promise<T>): Promise<T> {
    const work = storageQueue.catch(() => {}).then(async (): Promise<T> => {
      if (locks) return await locks.request(QUERY_CACHE_STORAGE_KEY, action);
      return action();
    });
    storageQueue = work;
    return work;
  }
  function report(error: unknown) {
    if (!reportedFailure) captureAppException(error, { name: 'route_cache_storage_error' });
    reportedFailure = true;
  }
  async function write(client: PersistedClient) {
    try {
      let home: string | undefined;
      let catalog: SerializedCatalog | undefined;
      let positions: number[] = [];
      if (parts && policy && parts.deferred && knownRevision !== storageRevision) await parts.restore(report, policy);
      let mainCount = 0, mainBytes = 0;
      const serializeCurrent = () => {
        home = undefined;
        catalog = undefined;
        positions = [];
        return serialize(client, web ? undefined : value => { home = value; },
          split ? (value, indices) => { catalog = value; positions = indices; } : undefined,
          (count, bytes) => { mainCount = count; mainBytes = bytes; });
      };
      let main = serializeCurrent();
      const known = !web && knownRevision === storageRevision;
      storageRevision++;
      if (!parts) throw new Error('Route cache directory is unavailable.');
      let kept = false;
      if (parts.deferred) {
        kept = await parts.writeKeepingCatalog(main, mainCount, client.buster, mainBytes, catalog);
        if (!kept) {
          const previous = await parts.takeCatalog(report, client.buster);
          if (previous.length) onCatalog?.(previous);
          const current = new Set(client.clientState.queries.map(q => q.queryHash));
          client = { ...client, clientState: { ...client.clientState, queries: [
            ...client.clientState.queries, ...previous.filter(q => !current.has(q.queryHash)),
          ] } };
          main = serializeCurrent();
        }
      }
      if (!kept) {
        if (split) await parts.write(main, catalog, positions, known);
        else await AsyncStorage.setItem(QUERY_CACHE_STORAGE_KEY, main);
      }
      knownRevision = storageRevision;
      if (!web && homeFile) {
        if (home) await replaceFile(homeFile, home);
        else await Files.deleteAsync(homeFile, { idempotent: true });
      }
      reportedFailure = false;
    } catch (error) { report(error); }
  }
  return {
    restoreCatalog(searchOnly = false) {
      return serial(async () => {
        if (!parts) return [];
        if (parts.deferred && knownRevision !== storageRevision) await parts.restore(report, policy);
        const rows = await parts.takeCatalog(report, undefined, searchOnly);
        if (rows.length) onCatalog?.(rows);
        return rows;
      }).catch(error => { report(error); return []; });
    },
    async restoreHome(buster, maxAge) {
      if (!homeFile || Platform.OS === 'web') return;
      try {
        const info = await Files.getInfoAsync(homeFile);
        if (!info.exists || info.size > MAX_HOME_CACHE_BYTES) return;
        const client: PersistedClient = JSON.parse(await Files.readAsStringAsync(homeFile));
        const query = client.clientState?.queries?.[0];
        if (client.buster === buster && Number.isFinite(client.timestamp) && Date.now() - client.timestamp <= maxAge
          && client.clientState.queries.length === 1 && query && isHomeBoard(query) && shouldPersistRouteQuery(query)) {
          return { ...client, clientState: { mutations: [], queries: [query] } };
        }
      } catch (error) { report(error); }
    },
    persistClient(client) {
      pending = client;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        const latest = pending;
        pending = null;
        if (latest) void serial(() => write(latest));
      }, 1000);
    },
    restoreClient() {
      return serial(async () => {
        try {
          // Remove only the obsolete, expendable query-cache row. It can fill
          // AsyncStorage's Android database or exceed its readable row limit.
          // Saved routes, drafts, offline packets, and account keys are kept.
          if (Platform.OS !== 'web') await AsyncStorage.removeItem(QUERY_CACHE_STORAGE_KEY);
          const restored = parts ? await parts.restore(report, policy) : undefined;
          knownRevision = storageRevision;
          return restored;
        } catch (error) { report(error); return undefined; }
      });
    },
    removeClient() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
      return serial(async () => {
        try {
          storageRevision++;
          knownRevision = -1;
          if (parts) parts.reset();
          if (key) {
            const keys = [key, catalogCacheKey(key, 0), catalogCacheKey(key, 1)];
            if (web) await AsyncStorage.multiRemove(keys);
            else if (homeFile) await Promise.all([...keys, ...keys.slice(1).map(path => path + '.search'), homeFile].flatMap(path => [path, path + '.tmp'])
              .map(path => Files.deleteAsync(path, { idempotent: true })));
          }
        } catch (error) { report(error); }
      });
    },
  };
}
