import { describe, expect, it, vi } from 'vitest';
import { createRouteCacheParts, type RouteQuery } from './route-cache-parts';
import { createRouteCacheSerializer, type SerializedCatalog } from './query-cache-serializer';
import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query';

const policy = { buster: 'build', maxAge: 60_000, deferCatalog: true };
function fixture(withSearch = false) {
  const disk = new Map<string, string>();
  const io = {
    read: vi.fn(async (key: string, limit: number) => {
      const text = disk.get(key);
      if (text && Buffer.byteLength(text) <= limit) return { text, bytes: Buffer.byteLength(text) };
    }),
    size: async (key: string) => Buffer.byteLength(disk.get(key)!),
    write: vi.fn(async (key: string, text: string) => { disk.set(key, text); }),
    remove: async (key: string) => { disk.delete(key); },
  };
  const make = () => createRouteCacheParts(io, 'board', withSearch);
  const writer = make();
  const cache = new QueryClient();
  const point = { name: 'Landing', latitude: 40, longitude: -92 };
  const access = { ...point, id: 'end', note: 'Public landing' };
  const rivers = [{ accessPoints: [access], putIn: point, takeOut: { ...point, note: 'other metadata' } }];
  cache.setQueryData(['mobile-route-catalog'], { rivers });
  cache.setQueryData(['river-summary'], { score: 65 });
  if (withSearch) cache.setQueryData(['mobile-search-index'], { entries: [{ name: 'Rivière' }] });
  const serialize = createRouteCacheSerializer();
  function envelope(source: QueryClient) {
    let catalog: SerializedCatalog | undefined;
    let positions: number[] = [];
    const main = serialize({ timestamp: Date.now(), buster: 'build', clientState: dehydrate(source) }, undefined,
      (part, indices) => { catalog = part; positions = indices; });
    return { main, catalog, positions };
  }
  const seed = envelope(cache);
  return { disk, io, make, cache, rivers, envelope, seed: () => writer.write(seed.main, seed.catalog, seed.positions, false) };
}
const report = (e: unknown) => { throw e; };

describe('on-demand catalog checkpoints', () => {
  it('restores conditions first, preserves the unopened catalog across a write, and decodes exact endpoint projections', async () => {
    const f = fixture();
    await f.seed();
    const original = f.disk.get('board.catalog-0');
    expect(original).toContain('"putIn":0');
    expect(original).toContain('other metadata');
    const reader = f.make();
    f.io.read.mockClear();
    const head = await reader.restore(report, policy);
    expect(head?.clientState.queries.map(q => q.queryKey)).toEqual([['river-summary']]);
    expect(f.io.read.mock.calls.map(([key]) => key)).toEqual(['board']);
    const cache = new QueryClient();
    hydrate(cache, head!.clientState);
    cache.setQueryData(['river-summary'], { score: 75 });
    const dynamic = f.envelope(cache).main;
    expect(await reader.writeKeepingCatalog(dynamic, 1, 'build', Buffer.byteLength(dynamic))).toBe(true);
    expect(f.io.read.mock.calls.map(([key]) => key)).toEqual(['board']);
    const restart = f.make();
    const latest = await restart.restore(report, policy);
    expect(latest?.clientState.queries[0].state.data).toEqual({ score: 75 });
    const rows = await restart.takeCatalog(report);
    expect(rows[0].state.data).toEqual({ rivers: f.rivers });
    expect(await restart.takeCatalog(report)).toEqual([]);
    hydrate(cache, { mutations: [], queries: rows });
    const update = f.envelope(cache);
    f.io.write.mockClear();
    await restart.write(update.main, update.catalog, update.positions, true);
    expect(f.io.write.mock.calls.map(([key]) => key)).toEqual(['board']);
    expect(f.disk.get('board.catalog-0')).toBe(original);
    cache.setQueryData(['mobile-route-catalog'], { rivers: [] });
    const changed = f.envelope(cache);
    await restart.write(changed.main, changed.catalog, changed.positions, true);
    expect(f.disk.has('board.catalog-1')).toBe(true);
  });

  it('reads the index independently, carries it across a save, and restores every row once', async () => {
    const f = fixture(true);
    await f.seed();
    const reader = f.make();
    const head = await reader.restore(report, policy);
    f.io.read.mockClear();
    const index = await reader.takeCatalog(report, undefined, true);
    expect(index.map(row => row.queryKey)).toEqual([['mobile-search-index']]);
    expect(f.io.read.mock.calls.map(([key]) => key)).toEqual(['board.catalog-0.search']);
    const cache = new QueryClient();
    hydrate(cache, head!.clientState);
    hydrate(cache, { mutations: [], queries: index });
    const update = f.envelope(cache);
    expect(await reader.writeKeepingCatalog(update.main, 1, 'build', Buffer.byteLength(update.main), update.catalog)).toBe(true);
    const rows = await reader.takeCatalog(report);
    expect(rows.find(row => row.queryKey[0] === 'mobile-search-index')).toBe(index[0]);
    expect(f.io.read.mock.calls.map(([key]) => key)).toEqual(['board.catalog-0.search', 'board.catalog-0']);
    expect((await f.make().restore(report))?.clientState.queries.map(row => row.queryHash))
      .toEqual((await reader.restore(report))?.clientState.queries.map(row => row.queryHash));
    expect(rows.find(row => row.queryKey[0] === 'mobile-route-catalog')?.state.data).toEqual({ rivers: f.rivers });
    cache.setQueryData(['mobile-search-index'], { entries: [{ name: 'New reach' }] });
    hydrate(cache, { mutations: [], queries: rows });
    const changed = f.envelope(cache);
    await reader.write(changed.main, changed.catalog, changed.positions, true);
    expect(f.disk.has('board.catalog-0.search')).toBe(false);
    expect(f.disk.has('board.catalog-1.search')).toBe(true);
  });

  it('rejects an index from a different generation', async () => {
    const f = fixture(true);
    await f.seed();
    const path = 'board.catalog-0.search';
    const part = JSON.parse(f.disk.get(path)!);
    part.generation = 'x'.repeat(part.generation.length);
    f.disk.set(path, JSON.stringify(part));
    const reader = f.make();
    await reader.restore(report, policy);
    const errors = vi.fn();
    expect(await reader.takeCatalog(errors, undefined, true)).toEqual([]);
    expect(errors).toHaveBeenCalledOnce();
  });

  it.each(['expired', 'different build'])('skips the catalog for a %s head', async reason => {
    const f = fixture(); await f.seed(); f.io.read.mockClear();
    const reader = f.make();
    const head = await reader.restore(report, { ...policy, deferCatalog: false,
      ...(reason === 'expired' ? { maxAge: -1 } : { buster: 'next-build' }) });
    expect(head?.clientState.queries).toEqual([]);
    expect(await reader.takeCatalog(report)).toEqual([]);
    expect(f.io.read.mock.calls.map(([key]) => key)).toEqual(['board']);
  });

  it.each([false, true])('preserves the catalog expiry across a conditions-only save (deferred=%s)', async deferCatalog => {
    const f = fixture();
    await f.seed();
    const head = JSON.parse(f.disk.get('board')!);
    head.catalog.asOf = Date.now() - 2 * policy.maxAge;
    f.disk.set('board', JSON.stringify(head));
    f.io.read.mockClear();
    const reader = f.make();
    const result = await reader.restore(report, { ...policy, deferCatalog });
    expect(result?.clientState.queries.map(q => q.queryKey)).toEqual([['river-summary']]);
    expect(await reader.takeCatalog(report)).toEqual([]);
    expect(f.io.read.mock.calls.map(([key]) => key)).toEqual(['board']);
  });

  it('falls back to ranking the full cache when pending rows compete for the byte or count budget', async () => {
    const f = fixture();
    await f.seed();
    const reader = f.make();
    const head = await reader.restore(report, policy);
    const cache = new QueryClient();
    hydrate(cache, head!.clientState);
    const main = f.envelope(cache).main;
    const saved = f.disk.get('board');
    expect(await reader.writeKeepingCatalog(main, 20, 'build', Buffer.byteLength(main))).toBe(false);
    expect(await reader.writeKeepingCatalog(main, 1, 'build', 8 * 1024 * 1024)).toBe(false);
    expect(f.disk.get('board')).toBe(saved);
    expect((await reader.takeCatalog(report))[0].state.data).toEqual({ rivers: f.rivers });
  });

  it('reads legacy uncompressed sidecars and keeps conditions when a packed reference is invalid', async () => {
    const f = fixture(); await f.seed();
    const key = 'board.catalog-0';
    const value = JSON.parse(f.disk.get(key)!);
    const legacy = { generation: value.generation, queries: value.packedQueries };
    legacy.queries[0].state.data = { rivers: f.rivers };
    f.disk.set(key, JSON.stringify(legacy));
    const restored = await f.make().restore(report);
    expect(restored?.clientState.queries.find((q: RouteQuery) => q.queryKey[0] === 'mobile-route-catalog')?.state.data).toEqual({ rivers: f.rivers });
    value.packedQueries[0].state.data.rivers[0].putIn = 90;
    f.disk.set(key, JSON.stringify(value));
    const errors = vi.fn();
    expect((await f.make().restore(errors))?.clientState.queries).toHaveLength(1);
    expect(errors).toHaveBeenCalledOnce();
  });
});
