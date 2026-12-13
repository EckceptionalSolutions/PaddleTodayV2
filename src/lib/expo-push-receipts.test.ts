import { expect, it, vi } from 'vitest';
import { reconcileExpoPushReceipts } from './expo-push-receipts';

it('looks up receipts at both window boundaries in batches of at most 1,000', async () => {
  const now = new Date('2026-07-26T12:00:00Z');
  function ticket(id: string, ageMs: number) {
    return { id, deliveryId: id, provider: 'expo', deliveryStatus: 'accepted', sentAt: new Date(+now - ageMs).toISOString() };
  }
  const minAge = 15 * 60_000;
  const maxAge = 24 * 60 * 60_000;
  const ready = Array.from({ length: 1000 }, (_, i) => ticket(String(i), minAge));
  const events = [...ready, ticket('last', maxAge), ticket('young', minAge - 1), ticket('old', maxAge + 1)];
  const requests: string[][] = [];
  const settle = vi.fn(async changes => changes);
  const stats = await reconcileExpoPushReceipts(async () => events, {
    now,
    fetchImpl: async (_url, options) => {
      requests.push(JSON.parse(String(options?.body)).ids);
      return Response.json({ data: {} });
    },
  }, { settle, invalidate: vi.fn(), lookupError: 'Lookup failed' });

  expect(requests).toEqual([ready.map(event => event.id), ['last']]);
  expect(stats).toMatchObject({ pending: 1003, missing: 1001, expired: 1, failed: 0 });
  expect(settle).toHaveBeenCalledTimes(1);
  expect(settle).toHaveBeenCalledWith([{ event: events.at(-1), patch: {
    deliveryStatus: 'unresolved', deliveryUpdatedAt: now.toISOString(), deliveryError: 'receipt_expired',
  } }]);
});
