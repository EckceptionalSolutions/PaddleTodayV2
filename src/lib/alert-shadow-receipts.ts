import { checkpointKey, type ShadowCheckpoint } from './alert-shadow';
import { mutateJson, type JsonStorage } from './blob-storage';
import { ReceiptLookupError, reconcileExpoPushReceipts } from './expo-push-receipts';

// Exercise the actual receipt parser and expiry rules with synthetic tickets.
// Each ordinal represents one pending acceptance in the immutable checkpoint.
// No subscription, token, provider ID, network implementation or send callback.
type Result = 'ok' | 'missing' | 'DeviceNotRegistered' | 'InvalidCredentials';
type Settlement = 'accepted' | 'delivered' | 'failed' | 'unresolved';
type Ledger = {
  checked: number;
  statuses: Settlement[];
  invalidDevices: number;
  configurationFailures: number;
  polls: number;
  lookupFailures: number;
  lastPoll: number | null;
};

export async function simulateReceiptPoll(
  storage: JsonStorage, published: number, now: number,
  response: 'unavailable' | ((ordinal: number) => Result),
) {
  if (storage.kind !== 'local') throw new Error('Receipt simulation requires local storage');
  const record = await storage.readJson<ShadowCheckpoint>(checkpointKey(published));
  if (!record || record.published !== published || record.state !== 'checked'
    || record.checked === undefined || !Number.isFinite(record.checked) || !Number.isFinite(now)
    || record.checked < published || now < record.checked || record.receipts + record.unresolved !== record.accepted) {
    throw new Error('Missing or inconsistent acceptance checkpoint');
  }
  const checked = record.checked;
  const ledger = await mutateJson<Ledger>({
    storage, blobName: 'shadow/receipts/' + published + '.json', skipUnchanged: true,
    initial: {
      checked, statuses: Array<Settlement>(record.unresolved).fill('accepted'), invalidDevices: 0,
      configurationFailures: 0, polls: 0, lookupFailures: 0, lastPoll: null,
    },
    mutate: async current => {
      if (current.checked !== checked || current.statuses.length !== record.unresolved) {
        throw new Error('Receipt ledger does not match immutable generation');
      }
      if ((current.lastPoll !== null && current.lastPoll >= now) || !current.statuses.includes('accepted')) return current;
      const sentAt = new Date(checked).toISOString();
      const events = current.statuses.map((deliveryStatus, index) => ({
        sentAt, deliveryStatus, provider: 'expo', id: String(index), deliveryId: String(index),
      }));
      let polled = false;
      try {
        const stats = await reconcileExpoPushReceipts(async () => events, {
          now: new Date(now),
          fetchImpl: async (_url, options) => {
            polled = true;
            if (response === 'unavailable') return new Response(null, { status: 429 });
            const { ids } = JSON.parse(String(options?.body)) as { ids: string[] };
            const data: Record<string, unknown> = {};
            for (const id of ids) {
              const result = response(Number(id));
              if (result === 'missing') continue;
              data[id] = result === 'ok' ? { status: 'ok' } : { status: 'error', details: { error: result } };
            }
            return Response.json({ data });
          },
        }, {
          settle: async changes => {
            for (const { event, patch } of changes) {
              current.statuses[Number(event.id)] = patch.deliveryStatus;
              if (patch.deliveryError === 'InvalidCredentials') current.configurationFailures++;
            }
            return { applied: changes, conflicts: 0 };
          },
          invalidate: async invalid => invalid.length, // Count simulated invalidations only.
          lookupError: 'shadow_lookup',
        });
        current.invalidDevices += stats.deactivated;
      } catch (error) {
        if (!(error instanceof ReceiptLookupError) || error.category !== 'rate_limited') throw error;
        current.lookupFailures++;
      }
      if (polled) current.polls++;
      current.lastPoll = now;
      return current;
    },
  });
  const count = (status: Settlement) => ledger.statuses.filter(value => value === status).length;
  return {
    accepted: record.accepted, receiptOK: record.receipts + count('delivered'), receiptFailed: count('failed'),
    pending: count('accepted'), expiredUnknown: count('unresolved'),
    configurationFailures: ledger.configurationFailures, invalidDevices: ledger.invalidDevices,
    polls: ledger.polls, lookupFailures: ledger.lookupFailures,
    // A receipt does not report presentation or user interaction.
    deviceConfirmed: null,
  };
}
