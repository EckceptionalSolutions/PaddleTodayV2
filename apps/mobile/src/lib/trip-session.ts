import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { createTripsClient, TripRepository } from '@paddletoday/api-client';
import { resolveApiBaseUrl } from './api-base-url';
import { clearClaimedGuestTrips, importGuestTrips } from './guest-trip-plans';
import { tripDeviceStorage } from './trip-device-storage';

export type TripUser = { uid: string; getIdToken(): Promise<string> };
let current: TripRepository | null = null, owner: string | null = null, loading: Promise<void> | null = null;
let activation = 0;
const listeners = new Set<() => void>();
export const tripSession = () => current;
export const subscribeTripSession = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export async function activateTripSession(user: TripUser | null) {
  if (owner === (user?.uid ?? null)) {
    if (!user) return null;
    if (loading) {
      const started = activation;
      await loading;
      return activation === started ? current : null;
    }
    if (current) {
      const repo = current;
      await importGuestTrips(repo, () => current === repo);
      return current === repo ? repo : null;
    }
  }
  const started = ++activation;
  const previous = current;
  current?.dispose(); current = null; owner = user?.uid ?? null;
  listeners.forEach(fn => fn());
  if (previous && !user) {
    await previous.settle();
    const keys = (await AsyncStorage.getAllKeys()).filter(key => key === previous.storageKey || key.startsWith(previous.storageKey + ':'));
    for (const key of keys) await tripDeviceStorage.removeItem(key);
    await tripDeviceStorage.clearAccountFiles(previous.storageKey);
    const { trips, pending, guestImports } = previous.getSnapshot();
    const imported = new Set([...(guestImports ?? []), ...Object.keys(trips), ...pending.filter(p => p.kind === 'trip').map(p => p.id)]);
    await clearClaimedGuestTrips(previous.uid, imported);
  }
  if (!user) return null;
  const captured = user;
  const client = createTripsClient(resolveApiBaseUrl(), async () => {
    if (activation !== started || owner !== captured.uid) throw new Error('This account session has ended.');
    return captured.getIdToken();
  });
  const next = new TripRepository(user.uid, client, tripDeviceStorage, Crypto.randomUUID);
  const attempt = (async () => {
    await next.load();
    if (activation !== started || owner !== captured.uid) { next.dispose(); return; }
    current = next; listeners.forEach(fn => fn());
    await importGuestTrips(next, () => current === next);
  })();
  loading = attempt;
  try {
    await attempt;
    return current === next ? next : null;
  } finally {
    if (loading === attempt) loading = null;
  }
}
export { TRIP_RETURN_KEY } from './onboarding';
export async function syncTrips() { await current?.sync(); }
export function hasPendingTrips() { return Boolean(current?.getSnapshot().pending.length); }
