import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { isTripId, isTripToken } from '@paddletoday/api-contract';
import { createContext } from 'react';

export const LaunchReadyContext = createContext(false);
export type SharedEntry = { handle: string; id: string; mode: 'view' | 'invite'; token: string; expires: number };
const key = 'paddletoday.pending-share.v1';
// Only the newest local UUID (or a cleared marker) belongs in preferences.
// A locked vault can retain an older secret across process restarts.
const handleKey = 'paddletoday.pending-share-handle.v1';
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
    await SecureStore.setItemAsync(key, JSON.stringify({ ...value, paired: true }), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  } else await SecureStore.deleteItemAsync(key);
}

async function restore() {
  let raw: string | null;
  let latest: string | null = null;
  try {
    if (Platform.OS === 'web') raw = sessionStorage.getItem(key);
    else {
      [raw, latest] = await Promise.all([SecureStore.getItemAsync(key), AsyncStorage.getItem(handleKey)]);
    }
  } catch { return; } // A locked store can be retried without clearing the link.
  if (memory !== undefined) return; // A newer input arrived during the read.
  try {
    const saved: (SharedEntry & { paired?: boolean }) | null = JSON.parse(raw ?? 'null');
    // Older releases persisted only the secure entry. New entries require a
    // matching handle even if app preferences were cleared independently.
    memory = saved && (latest === null ? !saved.paired : latest === saved.handle) ? saved : null;
  } catch { memory = null; }
}

function replace(entry: SharedEntry | null) {
  memory = entry;
  writes = writes.then(async () => {
    if (Platform.OS !== 'web') {
      // Retire the previous handle before touching the vault. Still attempt
      // secure replacement or deletion if preferences are unavailable.
      try { await AsyncStorage.setItem(handleKey, entry?.handle ?? 'cleared'); }
      catch { /* A mismatched pair cannot be reopened on restart. */ }
    }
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

// Undefined means storage could not be read. Null is a terminal link failure.
export async function readSharedTrip(handle: string, now?: number): Promise<SharedEntry | null | undefined> {
  if (!isTripId(handle)) return null;
  if (memory === undefined) await restore();
  if (memory === undefined) return undefined;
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
