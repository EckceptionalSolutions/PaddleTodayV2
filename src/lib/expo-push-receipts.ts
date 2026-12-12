const EXPO_PUSH_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const DEFAULT_RECEIPT_MIN_AGE_MS = 15 * 60 * 1000;
const DEFAULT_RECEIPT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_RECEIPTS_PER_REQUEST = 1_000;

interface ExpoPushReceipt {
  status?: 'ok' | 'error';
  details?: { error?: string };
}

export class ReceiptLookupError extends Error {
  constructor(readonly category: 'rate_limited' | 'authorization' | 'network' | 'response', label: string) {
    super(label);
  }
}

export interface ReceiptLookupOptions {
  now?: Date;
  fetchImpl?: typeof fetch;
  minAgeMs?: number;
  maxAgeMs?: number;
}

export interface ReceiptEvent {
  id: string;
  sentAt: string;
  provider?: string;
  deliveryId?: string | null;
  deliveryStatus?: string;
  deliveryError?: string | null;
  invalidationPending?: boolean;
}

export interface Settlement<Event> {
  event: Event;
  patch: {
    deliveryStatus: 'delivered' | 'failed' | 'unresolved';
    deliveryUpdatedAt: string;
    deliveryError: string | null;
  };
}

interface ReceiptHandlers<Event> {
  settle: (changes: Settlement<Event>[]) => Promise<Settlement<Event>[]>;
  invalidate: (events: Event[], updatedAt: string) => Promise<number>;
  lookupError: string;
}

export async function reconcileExpoPushReceipts<Event extends ReceiptEvent>(
  listEvents: () => Promise<Event[]>,
  options: ReceiptLookupOptions,
  handlers: ReceiptHandlers<Event>,
) {
  const now = options.now ?? new Date();
  const updatedAt = now.toISOString();
  const fetchImpl = options.fetchImpl ?? fetch;
  const minAgeMs = options.minAgeMs ?? DEFAULT_RECEIPT_MIN_AGE_MS;
  const maxAgeMs = options.maxAgeMs ?? DEFAULT_RECEIPT_MAX_AGE_MS;
  const events = await listEvents();
  const accepted = events.filter(event => event.provider === 'expo' && event.deliveryStatus === 'accepted');
  const stats = {
    pending: accepted.length, checked: 0, delivered: 0, failed: 0, missing: 0, expired: 0, deactivated: 0, configurationFailures: 0,
  };
  const unfinished = events.filter(event => event.provider === 'expo' && event.deliveryStatus === 'failed'
    && event.deliveryError === 'DeviceNotRegistered' && event.invalidationPending);
  if (unfinished.length) stats.deactivated += await handlers.invalidate(unfinished, updatedAt);

  async function commit(changes: Settlement<Event>[]) {
    if (!changes.length) return;
    const invalid: Event[] = [];
    for (const { event, patch } of await handlers.settle(changes)) {
      if (patch.deliveryStatus === 'unresolved') {
        stats.expired++;
        continue;
      }
      stats.checked++;
      stats[patch.deliveryStatus]++;
      if (patch.deliveryError === 'InvalidCredentials') stats.configurationFailures++;
      if (patch.deliveryError === 'DeviceNotRegistered') invalid.push(event);
    }
    if (invalid.length) stats.deactivated += await handlers.invalidate(invalid, updatedAt);
  }

  const ready: Event[] = [];
  const expired: Settlement<Event>[] = [];
  for (const event of accepted) {
    const sentAt = Date.parse(event.sentAt);
    const ageMs = now.getTime() - sentAt;
    if (!Number.isFinite(sentAt) || ageMs > maxAgeMs) {
      expired.push({ event, patch: {
        deliveryStatus: 'unresolved', deliveryUpdatedAt: updatedAt, deliveryError: 'receipt_expired',
      } });
    } else if (ageMs >= minAgeMs) {
      if (event.deliveryId?.trim()) ready.push(event);
      else stats.missing++;
    }
  }
  await commit(expired);

  for (let offset = 0; offset < ready.length; offset += MAX_RECEIPTS_PER_REQUEST) {
    const batch = ready.slice(offset, offset + MAX_RECEIPTS_PER_REQUEST);
    const ids = batch.map(event => event.deliveryId);
    const response = await fetchImpl(EXPO_PUSH_RECEIPTS_URL, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ ids }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => { throw new ReceiptLookupError('network', handlers.lookupError); });
    const payload = await response.json().catch(() => null) as { data?: Record<string, ExpoPushReceipt> } | null;
    const data = payload?.data;
    if (!response.ok || !data || typeof data !== 'object' || Array.isArray(data)) {
      const category = response.status === 429 ? 'rate_limited'
        : [401, 403].includes(response.status) ? 'authorization' : 'response';
      throw new ReceiptLookupError(category, handlers.lookupError);
    }

    const changes: Settlement<Event>[] = [];
    for (const event of batch) {
      const receipt = data[event.deliveryId!];
      const code = receipt?.details?.error;
      if ((receipt?.status !== 'ok' && receipt?.status !== 'error') ||
        (receipt.status === 'ok' && code !== undefined)) {
        stats.missing++;
        continue;
      }
      const error = code && ['DeviceNotRegistered', 'InvalidCredentials', 'MessageTooBig', 'MessageRateExceeded'].includes(code)
        ? code : 'push_delivery_failed';
      changes.push({ event, patch: {
        deliveryStatus: receipt.status === 'ok' ? 'delivered' : 'failed',
        deliveryUpdatedAt: updatedAt,
        deliveryError: receipt.status === 'ok' ? null : error,
      } });
    }
    await commit(changes);
  }

  return stats;
}
