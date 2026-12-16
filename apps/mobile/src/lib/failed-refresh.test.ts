import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { serializeRouteCache, shouldDehydrateRouteQuery } from './query-cache-serializer';

async function refresh(key: string, error: Error) {
  const client = new QueryClient();
  const queryKey = [key, 'fixture'];
  const value = { snapshotStatus: 'fresh', generatedAt: new Date().toISOString(), rivers: [] };
  const updatedAt = Date.now() - 12_000;
  client.setQueryData(queryKey, value, { updatedAt });
  await client.fetchQuery({ queryKey, queryFn: async () => { throw error; }, retry: false }).catch(() => {});
  const clientState = dehydrate(client, { shouldDehydrateQuery: shouldDehydrateRouteQuery });
  const json = serializeRouteCache({ buster: 'test', timestamp: Date.now(), clientState });
  expect(json).not.toContain('private error');
  expect(client.getQueryData(queryKey)).toEqual(value);
  const restored = new QueryClient();
  hydrate(restored, JSON.parse(json).clientState);
  return { restored, queryKey, value, updatedAt };
}

it.each(['river-summary', 'weekend-summary', 'river-detail', 'river-group', 'river-explore-catalog'])('keeps %s available but invalidated across a restart', async key => {
  const { restored, queryKey, value, updatedAt } = await refresh(key, Object.assign(new Error('private error'), { status: 503 }));
  expect(restored.getQueryState(queryKey)).toMatchObject({
    status: 'success', error: null, isInvalidated: true, dataUpdatedAt: updatedAt,
    data: { ...value, snapshotStatus: 'stale' },
  });
  const fresh = await restored.fetchQuery({ queryKey, staleTime: 300_000, queryFn: async () => value });
  expect(fresh.snapshotStatus).toBe('fresh');
});

it('keeps just the most recent bounded Explore result', () => {
  const client = new QueryClient();
  for (const count of [2, 4, 500]) {
    client.setQueryData(['river-explore-catalog', count], { rivers: Array(count).fill({}) }, { updatedAt: count });
  }
  const clientState = dehydrate(client, { shouldDehydrateQuery: shouldDehydrateRouteQuery });
  const cache = JSON.parse(serializeRouteCache({ buster: 'test', timestamp: Date.now(), clientState }));
  expect(cache.clientState.queries).toHaveLength(1);
  expect(cache.clientState.queries[0].queryKey).toEqual(['river-explore-catalog', 4]);
});

it('retains network failures and excludes revoked, private and permanently unavailable records', async () => {
  for (const code of [0, 408, 429, 401, 403, 404, 410]) {
    const { restored, queryKey } = await refresh('river-detail', Object.assign(new Error('private error'), { status: code }));
    expect(Boolean(restored.getQueryData(queryKey))).toBe([0, 408, 429].includes(code));
  }
  for (const key of ['river-summary', 'account', 'river-community']) {
    const { restored, queryKey } = await refresh(key, new TypeError('private error'));
    expect(Boolean(restored.getQueryData(queryKey))).toBe(key === 'river-summary');
  }
});
