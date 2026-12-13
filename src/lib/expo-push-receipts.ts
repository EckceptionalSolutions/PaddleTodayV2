const EXPO_PUSH_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const DEFAULT_RECEIPT_MIN_AGE_MS = 15 * 60 * 1000;
const DEFAULT_RECEIPT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_RECEIPTS_PER_REQUEST = 1_000;

interface ExpoPushReceipt {
  status?: 'ok' | 'error';
  message?: string;
  details?: {
    error?: string;
  };
}

interface ExpoPushReceiptsResponse {
  data?: Record<string, ExpoPushReceipt>;
  errors?: Array<{ message?: string }>;
}

export interface ReceiptLookupOptions {
  now?: Date;
  fetchImpl?: typeof fetch;
  minAgeMs?: number;
  maxAgeMs?: number;
}

interface ReceiptEvent {
  id: string;
  sentAt: string;
  provider?: string;
  deliveryId?: string | null;
  deliveryStatus?: string;
}

interface ReceiptHandlers<Event> {
  updateEvent: (id: string, patch: {
    deliveryStatus: 'delivered' | 'failed' | 'unresolved';
    deliveryUpdatedAt: string;
    deliveryError: string | null;
  }) => Promise<unknown>;
  deactivate: (event: Event, updatedAt: string) => Promise<boolean>;
  formatError: (error: string) => string;
  lookupError: string;
}

export async function reconcileExpoPushReceipts<Event extends ReceiptEvent>(
  listEvents: () => Promise<Event[]>,
  options: ReceiptLookupOptions,
  handlers: ReceiptHandlers<Event>,
) {
  const now = options.now ?? new Date();
  const fetchImpl = options.fetchImpl ?? fetch;
  const minAgeMs = options.minAgeMs ?? DEFAULT_RECEIPT_MIN_AGE_MS;
  const maxAgeMs = options.maxAgeMs ?? DEFAULT_RECEIPT_MAX_AGE_MS;
  const events = await listEvents();
  const accepted = events.filter(
    (event): event is Event & { deliveryId: string } =>
      event.provider === 'expo' && event.deliveryStatus === 'accepted' && Boolean(event.deliveryId)
  );
  const stats = {
    pending: accepted.length,
    checked: 0,
    delivered: 0,
    failed: 0,
    missing: 0,
    expired: 0,
    deactivated: 0,
  };
  const ready = [];

  for (const event of accepted) {
    const sentAt = Date.parse(event.sentAt);
    const ageMs = now.getTime() - sentAt;
    if (!Number.isFinite(sentAt) || ageMs > maxAgeMs) {
      await handlers.updateEvent(event.id, {
        deliveryStatus: 'unresolved',
        deliveryUpdatedAt: now.toISOString(),
        deliveryError: 'receipt_expired',
      });
      stats.expired += 1;
      continue;
    }
    if (ageMs >= minAgeMs) {
      ready.push(event);
    }
  }

  for (let offset = 0; offset < ready.length; offset += MAX_RECEIPTS_PER_REQUEST) {
    const batch = ready.slice(offset, offset + MAX_RECEIPTS_PER_REQUEST);
    const ids = batch.map((event) => event.deliveryId);
    const response = await fetchImpl(EXPO_PUSH_RECEIPTS_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ ids }),
    });
    const payload = (await response.json().catch(() => null)) as ExpoPushReceiptsResponse | null;
    if (!response.ok || !payload?.data) {
      throw new Error(`${handlers.lookupError}: HTTP ${response.status}`);
    }

    for (const event of batch) {
      const receipt = payload.data[event.deliveryId];
      if (!receipt) {
        stats.missing += 1;
        continue;
      }

      stats.checked += 1;
      if (receipt.status === 'ok') {
        await handlers.updateEvent(event.id, {
          deliveryStatus: 'delivered',
          deliveryUpdatedAt: now.toISOString(),
          deliveryError: null,
        });
        stats.delivered += 1;
        continue;
      }

      const code = receipt.details?.error;
      const error = code && ['DeviceNotRegistered', 'InvalidCredentials', 'MessageTooBig', 'MessageRateExceeded'].includes(code)
        ? code : 'push_delivery_failed';
      await handlers.updateEvent(event.id, {
        deliveryStatus: 'failed',
        deliveryUpdatedAt: now.toISOString(),
        deliveryError: handlers.formatError(error),
      });
      stats.failed += 1;
      if (receipt.details?.error === 'DeviceNotRegistered' && await handlers.deactivate(event, now.toISOString())) {
        stats.deactivated += 1;
      }
    }
  }

  return stats;
}
