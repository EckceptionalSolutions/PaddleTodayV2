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
  const settle = vi.fn(async changes => ({ applied: changes, conflicts: 0 }));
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

it('checks ownership across batches, younger and settled tickets before any lookup', async () => {
  const now = new Date('2026-07-26T12:30:00Z');
  const event = (id: string, deliveryId = id) => ({
    id, deliveryId, provider: 'expo', sentAt: '2026-07-26T12:00:00Z', deliveryStatus: 'accepted',
  });
  const ready = Array.from({ length: 1001 }, (_, i) => event(String(i)));
  const events = [
    event('first', 'shared'), ...ready, event('last', 'shared'), event('old'), event('young'),
    { ...event('oldest', 'old'), deliveryStatus: 'delivered' },
    { ...event('youngest', 'young'), sentAt: now.toISOString() },
  ];
  const requests: string[][] = [];
  const stats = await reconcileExpoPushReceipts(async () => events, {
    now,
    fetchImpl: async (_url, options) => {
      const ids: string[] = JSON.parse(String(options?.body)).ids;
      requests.push(ids);
      return Response.json({ data: Object.fromEntries(ids.map(id => [id, { status: 'ok' }])) });
    },
  }, {
    settle: async changes => ({ applied: changes, conflicts: 0 }), invalidate: vi.fn(), lookupError: 'Lookup failed',
  });
  expect(requests.map(ids => ids.length)).toEqual([1000, 1]);
  expect(requests.flat()).toEqual(ready.map(row => row.id));
  expect(stats).toMatchObject({ pending: 1006, missing: 4, ambiguous: 4, checked: 1001, delivered: 1001 });
});

it('keeps an ambiguous interrupted invalidation pending for review', async () => {
  const event = { id: 'original', provider: 'expo', deliveryId: 'ticket', sentAt: '2026-07-26T12:00:00Z',
    deliveryStatus: 'failed', deliveryError: 'DeviceNotRegistered', invalidationPending: true };
  const invalidate = vi.fn();
  const fetchImpl = vi.fn();
  const stats = await reconcileExpoPushReceipts(async () => [event], { fetchImpl }, {
    otherEvents: [{ ...event, id: 'different', deliveryStatus: 'accepted' }],
    settle: vi.fn(), invalidate, lookupError: 'Lookup failed',
  });
  expect(stats).toMatchObject({ ambiguous: 1, missing: 1, deactivated: 0 });
  expect(invalidate).not.toHaveBeenCalled();
  expect(fetchImpl).not.toHaveBeenCalled();
});

it('stops before lookup if copies of the same event disagree', async () => {
  const event = { id: 'event', deliveryId: 'first', provider: 'expo', deliveryStatus: 'accepted', sentAt: '2026-07-26T12:00:00Z' };
  const fetchImpl = vi.fn();
  await expect(reconcileExpoPushReceipts(async () => [event, { ...event, deliveryId: 'second' }], { fetchImpl }, {
    settle: vi.fn(), invalidate: vi.fn(), lookupError: 'Lookup failed',
  })).rejects.toThrow('Conflicting push event identity');
  expect(fetchImpl).not.toHaveBeenCalled();
});
