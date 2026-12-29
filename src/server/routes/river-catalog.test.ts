import type { ServerResponse } from 'node:http';
import { expect, it, vi } from 'vitest';
import { handleRiverCatalog, handleRiverDetail } from './public-rivers';
import * as rivers from '../../lib/rivers';
import * as snapshots from '../../lib/river-snapshots';
import { serializeDetailResult, serializeSummaryResult } from '../../lib/api-contract';
import { forgetCache, remember } from '../../lib/server-cache';
import { scoreRiverCondition } from '../../lib/scoring';
import { listScoredRivers, listRivers } from '../../lib/rivers';

it.each(['summary', 'expired', 'cold', 'snapshot-only'] as const)(
  'bounds a stalled detail read without inventing fresh conditions (%s)', async mode => {
    vi.useFakeTimers();
    forgetCache('snapshot:summary');
    try {
      const river = listScoredRivers()[0];
      const generatedAt = new Date(Date.now() - 3 * 3_600_000).toISOString();
      if (mode !== 'cold') {
        const row = serializeSummaryResult(scoreRiverCondition({ river, gauge: null, weather: null }));
        await remember({
          namespace: 'snapshot', key: 'snapshot:summary', ttlMs: mode === 'expired' ? 1_000 : 45_000,
          load: async () => ({ generatedAt, rivers: [{ ...row, generatedAt }] }),
        });
      }
      vi.spyOn(snapshots, 'getStoredRiverDetailSnapshot').mockReturnValue(new Promise(() => {}));
      const live = vi.spyOn(rivers, 'getRiverScore').mockReturnValue(new Promise(() => {}));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const response = { writeHead: vi.fn(), end: vi.fn() };
      const pending = handleRiverDetail(response as unknown as ServerResponse, 'slow-store', true,
        river.slug, mode === 'snapshot-only').catch(error => error);
      await vi.advanceTimersByTimeAsync(9_000);
      expect(await pending).not.toBeInstanceOf(Error);
      expect(live).not.toHaveBeenCalled();
      expect(response.writeHead).toHaveBeenCalledWith(mode === 'snapshot-only' ? 503 : 200,
        expect.objectContaining({ 'cache-control': 'no-store' }));
      const body = JSON.parse(response.end.mock.calls[0][0].toString());
      if (mode === 'snapshot-only') {
        expect(body.error).toBe('snapshot_unavailable');
      } else if (mode === 'summary') {
        expect(body).toMatchObject({ generatedAt, snapshotStatus: 'stale', snapshotAgeSeconds: 10_809,
          result: { generatedAt, river: { slug: river.slug } } });
      } else {
        expect(body.snapshotStatus).toBeUndefined();
        expect(body.result).toMatchObject({ river: { slug: river.slug }, liveData: { overall: 'offline' }, rating: 'No-go' });
        expect(body.result.readiness.status).not.toBe('ready');
      }
    } finally {
      forgetCache('snapshot:summary');
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  },
);

it('returns the stored offline detail when live scoring uses the remaining request time', async () => {
  vi.useFakeTimers();
  try {
    const river = listScoredRivers()[0];
    const result = serializeDetailResult(scoreRiverCondition({ river, gauge: null, weather: null }));
    vi.spyOn(snapshots, 'getStoredRiverDetailSnapshot').mockImplementation(async () => {
      await new Promise(resolve => setTimeout(resolve, 3_000));
      return { result, generatedAt: result.generatedAt, snapshotStatus: 'fresh' as const, snapshotAgeSeconds: 30 };
    });
    const live = vi.spyOn(rivers, 'getRiverScore').mockReturnValue(new Promise(() => {}));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const response = { writeHead: vi.fn(), end: vi.fn() };
    const pending = handleRiverDetail(response as unknown as ServerResponse, 'slow-live', true, river.slug);
    await vi.advanceTimersByTimeAsync(8_999);
    expect(live).toHaveBeenCalledOnce();
    expect(response.end).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(JSON.parse(response.end.mock.calls[0][0].toString())).toMatchObject({
      snapshotAgeSeconds: 30, result: { liveData: { overall: 'offline' } },
    });
  } finally {
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});

it('lists every public route, including New York and planning routes, without presenting conditions', () => {
  const response = { writeHead: vi.fn(), end: vi.fn() };
  handleRiverCatalog(response as unknown as ServerResponse, 'catalog-test', true);
  const payload = JSON.parse(response.end.mock.calls[0][0].toString());
  expect(payload.rivers.map((item: { river: { slug: string } }) => item.river.slug)).toEqual(listRivers().map(route => route.slug));
  expect(payload.rivers.some((item: { river: { state: string } }) => item.river.state === 'New York')).toBe(true);
  const planning = listRivers().find(route => route.scoreEligibility === 'planning')!;
  expect(payload.rivers.some((item: { river: { slug: string } }) => item.river.slug === planning.slug)).toBe(true);
  expect(payload.rivers.every((item: object) => !('score' in item) && !('rating' in item))).toBe(true);
});

it('includes the public sibling count in a stored detail response', async () => {
  const routes = listRivers();
  const river = listScoredRivers().find(row => routes.some(other => other.riverId === row.riverId && other.slug !== row.slug))!;
  const result = serializeDetailResult(scoreRiverCondition({ river, gauge: null, weather: null }));
  const stored = vi.spyOn(snapshots, 'getStoredRiverDetailSnapshot').mockResolvedValue({
    result, generatedAt: result.generatedAt, snapshotStatus: 'fresh', snapshotAgeSeconds: 0,
  });
  try {
    const response = { writeHead: vi.fn(), end: vi.fn() };
    await handleRiverDetail(response as unknown as ServerResponse, 'sibling-test', true, river.slug, true);
    const payload = JSON.parse(response.end.mock.calls[0][0].toString());
    expect(payload.groupCounts).toEqual({ [river.riverId]: routes.filter(row => row.riverId === river.riverId).length });
  } finally {
    stored.mockRestore();
  }
});

it.each(['rio-grande-ute-mountain', 'colorado-river-hoover-dam-cottonwood-cove'])(
  'serves the fresh withheld snapshot without retrying a known gauge gap for %s', async slug => {
    const river = listScoredRivers().find(r => r.slug === slug)!;
    const result = serializeDetailResult(scoreRiverCondition({ river, gauge: null, weather: null }));
    try {
      vi.spyOn(snapshots, 'getStoredRiverDetailSnapshot').mockResolvedValue({
        result, generatedAt: result.generatedAt, snapshotStatus: 'fresh', snapshotAgeSeconds: 30,
      });
      const live = vi.spyOn(rivers, 'getRiverScore').mockRejectedValue(new Error('unexpected retry'));
      const response = { writeHead: vi.fn(), end: vi.fn() };
      await handleRiverDetail(response as unknown as ServerResponse, 'gauge-gap', true, river.slug);
      expect(live).not.toHaveBeenCalled();
      expect(JSON.parse(response.end.mock.calls[0][0].toString())).toMatchObject({
        snapshotAgeSeconds: 30, result: { liveData: { gauge: { state: 'unavailable' } }, readiness: { status: 'withheld' } },
      });
    } finally {
      vi.restoreAllMocks();
    }
  });

it.each([
  ['north-fork-payette-cabarton-smiths-ferry', 'live', 0],
  ['north-fork-payette-kellys-whitewater-park', 'live', 0],
  ['north-fork-payette-cabarton-smiths-ferry', 'unavailable', 1],
  ['north-fork-payette-kellys-whitewater-park', 'stale', 1],
] as const)('handles missing Cascade discharge on %s with %s weather', async (slug, weather, retries) => {
  const river = listScoredRivers().find(r => r.slug === slug)!;
  const result = serializeDetailResult(scoreRiverCondition({ river, gauge: null, weather: null }));
  result.liveData.weather.state = weather;
  try {
    vi.spyOn(snapshots, 'getStoredRiverDetailSnapshot').mockResolvedValue({
      result, generatedAt: result.generatedAt, snapshotStatus: 'fresh', snapshotAgeSeconds: 30,
    });
    const live = vi.spyOn(rivers, 'getRiverScore').mockResolvedValue(scoreRiverCondition({ river, gauge: null, weather: null }));
    const response = { writeHead: vi.fn(), end: vi.fn() };
    await handleRiverDetail(response as unknown as ServerResponse, 'cascade-gap', true, slug);
    expect(live).toHaveBeenCalledTimes(retries);
    expect(JSON.parse(response.end.mock.calls[0][0].toString()).result).toMatchObject({
      readiness: { status: 'withheld' }, liveData: { gauge: { state: 'unavailable' }, weather: { state: weather } },
    });
  } finally {
    vi.restoreAllMocks();
  }
});

it.each([
  ['reported', 'live', 0],
  ['recent-freeze', 'live', 1],
  [undefined, 'live', 1],
  ['reported', 'unavailable', 1],
] as const)('handles a missing Big Sioux discharge with ice context %s and weather %s', async (iceContext, weather, retries) => {
  const river = listScoredRivers().find(r => r.slug === 'big-sioux-river-carrs-landing-big-sioux-county-park')!;
  const result = serializeDetailResult(scoreRiverCondition({ river, gauge: null, weather: null }));
  result.liveData.weather.state = weather;
  result.winter = { code: 'possible-ice', cap: 74, exclude: true, reason: 'Check the channel.', iceContext };
  try {
    vi.spyOn(snapshots, 'getStoredRiverDetailSnapshot').mockResolvedValue({
      result, generatedAt: result.generatedAt, snapshotStatus: 'fresh', snapshotAgeSeconds: 30,
    });
    const live = vi.spyOn(rivers, 'getRiverScore').mockResolvedValue(scoreRiverCondition({ river, gauge: null, weather: null }));
    const response = { writeHead: vi.fn(), end: vi.fn() };
    await handleRiverDetail(response as unknown as ServerResponse, 'ice-gap', true, river.slug);
    expect(live).toHaveBeenCalledTimes(retries);
    expect(JSON.parse(response.end.mock.calls[0][0].toString())).toMatchObject({
      generatedAt: result.generatedAt, snapshotStatus: 'fresh', snapshotAgeSeconds: 30,
      result: {
        rating: 'No-go', readiness: { status: 'withheld' },
        liveData: { gauge: { state: 'unavailable' }, weather: { state: weather } },
        winter: { code: 'possible-ice', exclude: true },
      },
    });
  } finally {
    vi.restoreAllMocks();
  }
});
