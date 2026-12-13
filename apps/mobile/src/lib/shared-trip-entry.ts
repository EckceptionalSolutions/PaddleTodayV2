import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { isTripId, isTripToken } from '@paddletoday/api-contract';
import { createContext } from 'react';

export const LaunchReadyContext = createContext(false);
export type SharedEntry = { handle: string; id: string; mode: 'view' | 'invite'; token: string; expires: number };
const key = 'paddletoday.pending-share.v1';
const lifetime = 15 * 60_000;
let memory: SharedEntry | null = null;
let writes = Promise.resolve();

export function safeTripReturn(value: string | null) {
  return value && /^\/trips(?:\?(?:shared=(?:invalid|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})|id=[a-zA-Z0-9_-]{16,80}))?$/.test(value) ? value : null;
}

async function persist(value: SharedEntry | null) {
  if (Platform.OS === 'web') {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } else if (value) {
    await SecureStore.setItemAsync(key, JSON.stringify(value), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  } else await SecureStore.deleteItemAsync(key);
}

// Newer input replaces the old record even if the new link is malformed.
// Only the opaque local handle may enter navigation, preferences or returnTo.
export async function stageSharedTrip(target: string, now = Date.now()) {
  const url = new URL(target, 'https://paddletoday.com');
  const id = url.searchParams.get('id');
  const mode = url.searchParams.has('invite') ? 'invite' : 'view';
  const token = url.searchParams.get(mode);
  const valid = url.origin === 'https://paddletoday.com' && url.pathname === '/trips'
    && url.searchParams.getAll('id').length === 1
    && url.searchParams.getAll('invite').length + url.searchParams.getAll('view').length === 1
    && isTripId(id) && isTripToken(token);
  const entry: SharedEntry | null = valid ? { handle: randomUUID(), mode, id, token, expires: now + lifetime } : null;
  memory = entry;
  writes = writes.then(() => persist(entry)).catch(() => { /* In-memory handoff still works. */ });
  await writes;
  return '/trips?shared=' + (memory?.handle ?? 'invalid');
}

export async function readSharedTrip(handle: string, now = Date.now()): Promise<SharedEntry | null> {
  if (!isTripId(handle)) return null;
  await writes;
  try {
    const entry: SharedEntry | null = memory ?? JSON.parse((Platform.OS === 'web'
      ? sessionStorage.getItem(key) : await SecureStore.getItemAsync(key)) ?? 'null');
    if (!entry || entry.handle !== handle || !isTripId(entry.id) || !isTripToken(entry.token)
        || !['invite', 'view'].includes(entry.mode)) return null;
    if (!Number.isFinite(entry.expires) || entry.expires <= now || entry.expires > now + lifetime) {
      await discardSharedTrip(handle);
      return null;
    }
    return entry;
  } catch { return null; }
}

export async function discardSharedTrip(handle: string) {
  if (memory && memory.handle !== handle) return;
  memory = null;
  writes = writes.then(() => persist(null)).catch(() => {});
  await writes;
}
