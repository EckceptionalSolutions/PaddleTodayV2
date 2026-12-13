import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { isTripId, isTripToken } from '@paddletoday/api-contract';
import { createContext } from 'react';

export const LaunchReadyContext = createContext(false);
export type SharedEntry = { handle: string; id: string; mode: 'view' | 'invite'; token: string; expires: number };
const key = 'paddletoday.pending-share.v1';
const lifetime = 15 * 60_000;
// Only undefined permits a restore. Null means this session cleared the
// handoff, even if the device could not delete its persisted copy.
let memory: SharedEntry | null | undefined;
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

async function restore() {
  try {
    const raw = Platform.OS === 'web' ? sessionStorage.getItem(key) : await SecureStore.getItemAsync(key);
    // Native storage can finish after a replacement or a discard.
    if (memory === undefined) memory = JSON.parse(raw ?? 'null');
  } catch { /* Leave an unreadable vault retryable. */ }
}

function replace(entry: SharedEntry | null) {
  memory = entry;
  writes = writes.then(async () => {
    try {
      await persist(entry);
    } catch {
      // Keep the new handle usable in memory. Best-effort cleanup must run
      // before any later write so it cannot delete the next invitation.
      if (entry) await persist(null).catch(() => {});
    }
  });
  return writes;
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
  await replace(entry);
  return '/trips?shared=' + (memory?.handle ?? 'invalid');
}

export async function readSharedTrip(handle: string, now?: number): Promise<SharedEntry | null> {
  if (!isTripId(handle)) return null;
  if (memory === undefined) await restore();
  const entry = memory;
  if (!entry || entry.handle !== handle || !isTripId(entry.id) || !isTripToken(entry.token)
      || !['invite', 'view'].includes(entry.mode)) return null;
  const at = now ?? Date.now();
  if (!Number.isFinite(entry.expires) || entry.expires <= at || entry.expires > at + lifetime) {
    await discardSharedTrip(handle);
    return null;
  }
  return entry;
}

export async function discardSharedTrip(handle: string) {
  if (!isTripId(handle)) return;
  if (memory === undefined) await restore();
  if (memory?.handle === handle) await replace(null);
}
