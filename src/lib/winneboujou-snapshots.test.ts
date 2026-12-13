import { afterEach, expect, it, vi } from 'vitest';
import { serializeDetailResult, serializeSummaryResult } from './api-contract';
import * as blobStorage from './blob-storage';
import { getStoredRiverDetailSnapshot, getStoredRiverGroupSnapshot, getStoredRiverSummarySnapshot,
  getStoredWeekendSummarySnapshot } from './river-snapshots';
import { getRiverBySlug } from './rivers';
import { scoreRiverCondition } from './scoring';
import { forgetCache } from './server-cache';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  forgetCache('snapshot:', { prefix: true });
});

it.each([
  ['bois-brule-river-stones-winneboujou', 'takeOut'],
  ['bois-brule-river-winneboujou-bois-brule', 'putIn'],
] as const)('keeps stored conditions but uses current Winneboujou access on %s', async (slug, side) => {
  const river = getRiverBySlug(slug)!;
  const old = structuredClone(river);
  const rapids = { latitude: 46.5133, longitude: -91.6022 };
  Object.assign(old[side]!, rapids);
  if (side === 'putIn') {
    Object.assign(old, rapids);
    Object.assign(old.accessPoints![0], rapids, { note: 'Old access' });
  }
  old.logistics = { ...old.logistics!, shuttle: 'Old shuttle' };
  vi.useFakeTimers({ toFake: ['Date'] });
  const generatedAt = new Date().toISOString();
  const score = { ...scoreRiverCondition({ river: old, gauge: null, weather: null }), generatedAt };
  const item = serializeSummaryResult(score);
  const result = serializeDetailResult(score);
  result.readiness = { status: 'ready', label: 'Ready', reason: 'Test decision' };
  const weekend = { river: item.river, current: { score: 42 }, weekend: { label: 'Weekend', score: 47, confidence: 'Low' },
    winterValidUntil: new Date(Date.now() + 60_000).toISOString() };
  const createStorage = blobStorage.createJsonStorage;
  vi.spyOn(blobStorage, 'createJsonStorage').mockImplementation(options => ({
    ...createStorage(options),
    async readJson<T>(name: string) {
      if (name.endsWith('/summary.json')) return { generatedAt, rivers: [item], riverCount: 1 } as T;
      if (name.endsWith('/weekend-summary.json')) return { generatedAt, rivers: [weekend], riverCount: 1, withheldCount: 0, label: 'Weekend' } as T;
      if (name.endsWith('/details/' + slug + '.json')) return { generatedAt, result } as T;
      return null;
    },
  }));
  const summary = await getStoredRiverSummarySnapshot();
  const forecast = await getStoredWeekendSummarySnapshot();
  const detail = await getStoredRiverDetailSnapshot(slug);
  const group = await getStoredRiverGroupSnapshot(river.riverId!);
  expect(summary?.rivers[0]).toMatchObject({ generatedAt, score: item.score });
  expect(forecast?.rivers[0].weekend.score).toBe(47);
  for (const row of [summary?.rivers[0], forecast?.rivers[0], detail?.result, group?.result.routes[0]]) {
    expect(row?.river[side]).toMatchObject({ latitude: 46.51654, longitude: -91.60344 });
    expect(row?.river.latitude).toBe(river.latitude);
    expect(row?.river.longitude).toBe(river.longitude);
    expect(row?.river.accessPoints).toEqual(river.accessPoints);
  }
  expect(detail?.result.river.logistics).toEqual(river.logistics);
  expect(item.river[side]).toMatchObject(rapids);
  expect(result.river[side]).toMatchObject(rapids);
  vi.setSystemTime(Date.now() + 3 * 60 * 60_000);
  expect(await getStoredRiverDetailSnapshot(slug)).toBeNull();
  const stale = await getStoredRiverDetailSnapshot(slug, { allowStale: true });
  expect(stale).toMatchObject({ generatedAt, snapshotStatus: 'stale', result: { readiness: { status: 'withheld' } } });
  expect(stale?.result.river[side]).toEqual(river[side]);
  expect(result.readiness.status).toBe('ready');
});
