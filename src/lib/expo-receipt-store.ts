import { mutateJson, type JsonStorage } from './blob-storage';
import { receiptInventory, type ReceiptEvent, type Settlement } from './expo-push-receipts';

// Store the receipt and any required invalidation together. A retry can finish
// the invalidation even after the provider's lookup window has closed.
export function receiptStore<Event extends ReceiptEvent>(
  storage: JsonStorage, blobName: string,
  disable: (events: Event[], updatedAt: string) => Promise<number>,
) {
  const edit = (mutate: (events: Event[]) => void) => mutateJson({
    storage, blobName, initial: { events: [] as Event[] }, skipUnchanged: true,
    mutate(store) {
      mutate(store.events);
      return store;
    },
  });

  return {
    async settle(changes: Settlement<Event>[]) {
      const byId = new Map(changes.map(change => [change.event.id, change]));
      const applied: Settlement<Event>[] = [];
      const conflicts = new Set<string>();
      await edit(events => {
        const { ambiguous } = receiptInventory(events);
        conflicts.clear();
        const seen = new Set<string>();
        // A conditional write may lose to another poll. Count and act only on
        // receipts this attempt actually transitioned from accepted.
        applied.length = 0;
        for (const event of events) {
          const change = byId.get(event.id);
          if (!change || event.provider !== 'expo' || event.deliveryStatus !== 'accepted'
            || event.deliveryId !== change.event.deliveryId) continue;
          if (change.patch.deliveryStatus !== 'unresolved' && event.deliveryId && ambiguous.has(event.deliveryId)) {
            conflicts.add(event.id);
            continue;
          }
          Object.assign(event, change.patch);
          if (change.patch.deliveryError === 'DeviceNotRegistered') event.invalidationPending = true;
          if (!seen.has(event.id)) applied.push({ event, patch: change.patch });
          seen.add(event.id);
        }
      });
      return { applied, conflicts: conflicts.size };
    },

    async invalidate(events: Event[], updatedAt: string) {
      const count = await disable(events, updatedAt);
      // A crash before acknowledgement is harmless. Disable compares the
      // registration again and skips inactive, replaced and removed targets.
      const ids = new Set(events.map(event => event.id));
      await edit(current => {
        for (const event of current) {
          if (ids.has(event.id) && event.invalidationPending) delete event.invalidationPending;
        }
      });
      return count;
    },
  };
}

interface Destination {
  id: string;
  registration?: string;
  isActive: boolean;
  updatedAt: string;
}

export async function disableInvalidRegistrations<Store>(
  storage: JsonStorage, blobName: string, initial: Store,
  destinations: (store: Store) => Destination[],
  failures: { id: string; registration?: string }[], updatedAt: string,
) {
  const invalid = new Map<string, Set<string | undefined>>();
  for (const { id, registration } of failures) {
    const versions = invalid.get(id) ?? new Set<string | undefined>();
    versions.add(registration);
    invalid.set(id, versions);
  }
  let count = 0;
  await mutateJson({
    storage, blobName, initial, skipUnchanged: true,
    mutate(store) {
      count = 0;
      for (const row of destinations(store)) {
        if (!row.isActive || !invalid.get(row.id)?.has(row.registration)) continue;
        row.isActive = false;
        row.updatedAt = updatedAt;
        count++;
      }
      return store;
    },
  });
  return count;
}
