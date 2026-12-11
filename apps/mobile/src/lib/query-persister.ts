import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import * as Files from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { HOME_CACHE_FILE_NAME, QUERY_CACHE_FILE_NAME, QUERY_CACHE_STORAGE_KEY } from './query-cache';
import { captureAppException } from './observability';

import { createRouteCacheSerializer, isHomeBoard, MAX_CACHE_BYTES, MAX_HOME_CACHE_BYTES, shouldPersistRouteQuery } from './query-cache-serializer';
export { createRouteCacheSerializer, serializeRouteCache, shouldPersistRouteQuery } from './query-cache-serializer';

async function replaceFile(file: string, value: string) {
  const temporary = file + '.tmp';
  await Files.writeAsStringAsync(temporary, value);
  await Files.moveAsync({ from: temporary, to: file });
}

export function createRouteQueryPersister(): Persister & {
  restoreHome(buster: string, maxAge: number): Promise<PersistedClient | undefined>;
} {
  const serialize = createRouteCacheSerializer();
  const file = Files.cacheDirectory ? Files.cacheDirectory + QUERY_CACHE_FILE_NAME : null;
  const homeFile = Files.cacheDirectory ? Files.cacheDirectory + HOME_CACHE_FILE_NAME : null;
  let queue: Promise<unknown> = Promise.resolve();
  let reportedFailure = false;
  let pending: PersistedClient | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  function serial<T>(action: () => Promise<T>): Promise<T> {
    const work = queue.catch(() => {}).then(action);
    queue = work;
    return work;
  }
  function report(error: unknown) {
    if (!reportedFailure) captureAppException(error, { name: 'route_cache_storage_error' });
    reportedFailure = true;
  }
  async function write(client: PersistedClient) {
    try {
      let home: string | undefined;
      const value = serialize(client, Platform.OS === 'web' ? undefined : value => { home = value; });
      if (Platform.OS === 'web') await AsyncStorage.setItem(QUERY_CACHE_STORAGE_KEY, value);
      else {
        if (!file) throw new Error('Route cache directory is unavailable.');
        await replaceFile(file, value);
        if (homeFile) {
          if (home) await replaceFile(homeFile, home);
          else await Files.deleteAsync(homeFile, { idempotent: true });
        }
      }
      reportedFailure = false;
    } catch (error) { report(error); }
  }
  return {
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
          let raw: string | null = null;
          if (Platform.OS === 'web') raw = await AsyncStorage.getItem(QUERY_CACHE_STORAGE_KEY);
          else if (file) {
            const info = await Files.getInfoAsync(file);
            if (info.exists && info.size <= MAX_CACHE_BYTES) raw = await Files.readAsStringAsync(file);
            else if (info.exists) await Files.deleteAsync(file, { idempotent: true });
          }
          if (!raw) return undefined;
          const client = JSON.parse(raw) as PersistedClient;
          if (!Number.isFinite(client.timestamp) || typeof client.buster !== 'string'
            || !Array.isArray(client.clientState?.queries)) throw new Error('Route cache is invalid.');
          return { ...client, clientState: { mutations: [], queries: client.clientState.queries.filter(shouldPersistRouteQuery) } };
        } catch (error) { report(error); return undefined; }
      });
    },
    removeClient() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
      return serial(async () => {
        try {
          if (Platform.OS === 'web') await AsyncStorage.removeItem(QUERY_CACHE_STORAGE_KEY);
          else if (file && homeFile) {
            await Promise.all([file, file + '.tmp', homeFile, homeFile + '.tmp'].map(path =>
              Files.deleteAsync(path, { idempotent: true })));
          }
        } catch (error) { report(error); }
      });
    },
  };
}
