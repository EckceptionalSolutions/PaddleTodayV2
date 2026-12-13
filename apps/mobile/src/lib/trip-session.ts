import * as Crypto from 'expo-crypto';
import { createTripsClient, TripRepository } from '@paddletoday/api-client';
import { resolveApiBaseUrl } from './api-base-url';
import { clearClaimedGuestTrips, importGuestTrips } from './guest-trip-plans';
import { tripDeviceStorage } from './trip-device-storage';

export type TripUser = { uid: string; getIdToken(): Promise<string> };
let current: TripRepository | null = null, account: TripUser | null = null, loading: Promise<void> | null = null;
let activation = 0;
let pendingImport: TripRepository | null = null;
async function restoreGuestTrips(repo: TripRepository) {
  pendingImport = repo;
  await importGuestTrips(repo, () => current === repo);
  if (pendingImport === repo) pendingImport = null;
}
const cleaning = new Map<string, Promise<void>>();
async function clearSignedOutTrips(previous: TripRepository) {
  await previous.settle();
  await tripDeviceStorage.clearAccount(previous.storageKey);
  const { trips, pending, guestImports } = previous.getSnapshot();
  const imported = new Set([...(guestImports ?? []), ...Object.keys(trips), ...pending.filter(p => p.kind === 'trip').map(p => p.id)]);
  await clearClaimedGuestTrips(previous.uid, imported);
}

const listeners = new Set<() => void>();
export const tripSession = () => current;
// A guest editor can leave and return to a null repository during one write.
export function captureTripSession(owner: TripRepository | null) {
  const started = activation;
  return () => started === activation && owner === current;
}
export const subscribeTripSession = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export async function activateTripSession(user: TripUser | null) {
  if (account?.uid === user?.uid) {
    if (!user) return null;
    if (loading) {
      const started = activation;
      await loading;
      return activation === started ? current : null;
    }
    if (current) {
      const repo = current;
      await restoreGuestTrips(repo);
      return current === repo ? repo : null;
    }
  }
  const started = ++activation;
  const previous = current;
  current?.dispose(); current = null; account = user; pendingImport = null; loading = null;
  if (previous && !user) {
    const cleanup = clearSignedOutTrips(previous);
    cleaning.set(previous.uid, cleanup);
    listeners.forEach(fn => fn());
    try { await cleanup; }
    finally { cleaning.delete(previous.uid); }
    return null;
  }
  listeners.forEach(fn => fn());
  if (!user) return null;
  const captured = user;
  const client = createTripsClient(resolveApiBaseUrl(), async () => {
    if (activation !== started || account?.uid !== captured.uid) throw new Error('This account session has ended.');
    return captured.getIdToken();
  });
  const next = new TripRepository(user.uid, client, tripDeviceStorage, Crypto.randomUUID);
  const attempt = (async () => {
    // A rapid sign-in must not load or overwrite a departing session's data.
    const cleanup = cleaning.get(captured.uid);
    if (cleanup) {
      await cleanup;
      if (activation !== started) { next.dispose(); return; }
    }
    await next.load();
    if (activation !== started || account?.uid !== captured.uid) { next.dispose(); return; }
    current = next; listeners.forEach(fn => fn());
    await restoreGuestTrips(next);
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
export async function syncTrips(expectedUid?: string) {
  const user = account;
  const ended = () => new Error('This account session has ended.');
  if (expectedUid && user?.uid !== expectedUid) throw ended();
  if (!user) return;

  // A failed device read can leave a signed-in account without a repository.
  // Retry only the current account. Another auth event may never arrive.
  if (!current && !loading) {
    const restored = await activateTripSession(user);
    if (!restored || restored !== current) throw ended();
  }
  const started = activation;
  if (loading) await loading.catch(() => {});
  const repo = current;
  if (!repo || started !== activation || repo.uid !== user.uid) throw ended();

  let failed = false;
  if (pendingImport === repo) {
    try { await restoreGuestTrips(repo); }
    catch { failed = true; }
  }
  if (current !== repo) throw ended();
  // A damaged guest queue must not prevent an unrelated edit from syncing.
  await repo.sync();
  if (current !== repo) throw ended();
  if (failed || pendingImport === repo) throw new Error('A guest trip could not be restored. Try syncing again before signing out.');
}
export function hasPendingTrips() { return Boolean((account && !current) || loading || pendingImport || current?.getSnapshot().pending.length); }
