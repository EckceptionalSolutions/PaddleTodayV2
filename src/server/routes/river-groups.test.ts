import type { ServerResponse } from 'node:http';
import { afterEach, expect, it, vi } from 'vitest';
import { serializeSummaryResult, type RiverGroupApiResult } from '../../lib/api-contract';
import * as storage from '../../lib/blob-storage';
import * as rivers from '../../lib/rivers';
import { scoreRiverCondition } from '../../lib/scoring';
import { forgetCache } from '../../lib/server-cache';
import * as http from '../http';
import { handleRiverGroup } from './public-rivers';

const riverId = 'blackfoot-river-montana';
const now = new Date('2026-12-14T11:45:40Z');
const group = rivers.getRiverGroupById(riverId)!;
const scored = group.routes.filter(route => route.scoreEligibility !== 'planning');
const planning = group.routes.filter(route => route.scoreEligibility === 'planning');

function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const results = scored.map(river => scoreRiverCondition({ river, gauge: null, weather: null, now }));
  const summary = { generatedAt: now.toISOString(), rivers: results.map(result => serializeSummaryResult(result)) };
  const create = storage.createJsonStorage;
  vi.spyOn(storage, 'createJsonStorage').mockImplementation(options => ({
    ...create(options),
    async readJson<T>() { return summary as T; },
  }));
  const response = {} as ServerResponse;
  const json = vi.spyOn(http, 'sendJson').mockReturnValue(response);
  const live = vi.spyOn(rivers, 'getRiverGroupScores').mockImplementation(() => new Promise(() => {}));
  return { summary, results, live, json, request: () => handleRiverGroup(response, 'test', true, riverId) };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  forgetCache('snapshot:', { prefix: true });
});

it.each([1, 86400])('serves mixed groups from a complete snapshot aged %i seconds despite stalled upstreams', async age => {
  const { live, json, request } = setup();
  vi.setSystemTime(+now + age * 1000);
  await Promise.all([request(), vi.advanceTimersByTimeAsync(12_001)]);
  expect(live).not.toHaveBeenCalled();
  const [, code, payload] = json.mock.calls[0];
  expect(code).toBe(200);
  expect(payload).toMatchObject({ generatedAt: now.toISOString(), snapshotStatus: age === 1 ? 'fresh' : 'stale',
    snapshotAgeSeconds: age, result: { group: { routeCount: group.routes.length, scoredRouteCount: scored.length,
      planningRouteCount: planning.length } } });
  const { routes } = (payload as { result: RiverGroupApiResult }).result;
  expect(routes.map(row => row.river.slug).sort()).toEqual(group.routes.map(route => route.slug).sort());
  expect(routes.slice(scored.length).every(row => row.river.scoreEligibility === 'planning')).toBe(true);
  if (age > 1) expect(routes.slice(0, scored.length).every(row => row.readiness.status !== 'ready')).toBe(true);
});

it('falls back to live scoring if the snapshot repeats a row and misses another', async () => {
  const { live, json, request, results, summary } = setup();
  summary.rivers[1] = summary.rivers[0];
  live.mockResolvedValue(results);
  await request();
  expect(live).toHaveBeenCalledWith(riverId);
  expect(json.mock.calls[0][2]).toMatchObject({ snapshotStatus: 'live', result: { group: { routeCount: group.routes.length } } });
});
