import AsyncStorage from '@react-native-async-storage/async-storage';
import { TRIP_RETURN_KEY } from './onboarding';
import { randomUUID } from 'expo-crypto';
import { isTripId, isTripPlan, type TripPlan } from '@paddletoday/api-contract';
import type { TripRepository } from '@paddletoday/api-client';
import { tripDeviceStorage } from './trip-device-storage';

const queueKey = 'paddletoday:guest-trip-plans:v1';
const legacyKey = 'paddletoday:trip-guest-draft';
type Draft = { id: string; plan: TripPlan; ownerUid?: string };

// Serialize the full read-modify-write, including account changes during import.
let tail = Promise.resolve();
function serialize(action: () => Promise<void>) {
  const work = tail.then(action);
  tail = work.catch(() => {});
  return work;
}

function valid(draft: Draft) {
  return isTripId(draft?.id) && isTripPlan(draft.plan)
    && (draft.ownerUid === undefined || (typeof draft.ownerUid === 'string' && !!draft.ownerUid));
}

async function readQueue(): Promise<Draft[]> {
  const raw = await tripDeviceStorage.getItem(queueKey);
  const drafts = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(drafts) || !drafts.every(valid)) {
    throw new Error('Pending trip plans could not be read. Nothing was replaced.');
  }
  return drafts;
}

export function queueGuestTrip(plan: TripPlan) {
  return serialize(async () => {
    if (!isTripPlan(plan)) throw new Error('Check your trip details before saving.');
    const drafts = await readQueue();
    drafts.push({ id: randomUUID(), plan });
    await tripDeviceStorage.setItem(queueKey, JSON.stringify(drafts));
  });
}

// Once the queue write succeeds the editor must close. A failed return hint
// requires navigation help, never another save with a fresh trip ID.
export async function saveGuestTripForSignIn(plan: TripPlan, target: string) {
  await queueGuestTrip(plan);
  try {
    await AsyncStorage.setItem(TRIP_RETURN_KEY, target);
    return true;
  } catch { return false; }
}

export function importGuestTrips(repo: TripRepository, active: () => boolean) {
  return serialize(async () => {
    const drafts = await readQueue();
    const raw = await tripDeviceStorage.getItem(legacyKey);
    if (raw !== null) {
      const legacy = JSON.parse(raw);
      if (!valid(legacy)) throw new Error('The previous trip plan could not be read. Nothing was replaced.');
      if (!drafts.some(d => d.id === legacy.id)) drafts.push(legacy);
    }
    if (!drafts.length) return active() ? repo.finishGuestImports() : undefined;
    // Bind the entire batch before the first save. A restart under a different
    // account must not claim partially imported plans or a leftover legacy copy.
    if (raw !== null || drafts.some(d => !d.ownerUid)) {
      for (const draft of drafts) draft.ownerUid ??= repo.uid;
      await tripDeviceStorage.setItem(queueKey, JSON.stringify(drafts));
      if (raw !== null) await tripDeviceStorage.removeItem(legacyKey);
    }
    const batch = drafts.filter(d => d.ownerUid === repo.uid);
    for (const { id, plan } of batch) {
      if (!active()) return;
      await repo.importGuestPlan(id, plan);
    }
    if (!active()) return;
    await removeClaimed(drafts, repo.uid);
    if (active()) await repo.finishGuestImports();
  });
}

async function removeClaimed(drafts: Draft[], uid: string, imported?: ReadonlySet<string>) {
  const remaining = drafts.filter(d => d.ownerUid !== uid || (imported && !imported.has(d.id)));
  if (remaining.length === drafts.length) return;
  if (remaining.length) await tripDeviceStorage.setItem(queueKey, JSON.stringify(remaining));
  else await tripDeviceStorage.removeItem(queueKey);
}

// Sign-out keeps unfinished claims for this same account. Account deletion
// passes no imported IDs and removes all claims belonging to that account.
export function clearClaimedGuestTrips(uid: string, imported?: ReadonlySet<string>) {
  return serialize(async () => {
    const drafts = await readQueue();
    // If legacy cleanup was interrupted, remove that copy before its owner marker.
    const raw = await tripDeviceStorage.getItem(legacyKey);
    if (raw !== null) {
      const legacy = JSON.parse(raw);
      if (drafts.some(d => d.ownerUid === uid && d.id === legacy?.id)) {
        await tripDeviceStorage.removeItem(legacyKey);
      }
    }
    await removeClaimed(drafts, uid, imported);
  });
}
