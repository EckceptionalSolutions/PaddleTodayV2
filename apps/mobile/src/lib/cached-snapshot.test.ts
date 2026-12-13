import { describe, expect, it } from 'vitest';
import { SNAPSHOT_MAX_AGE_MS, type RiverDetailResponse, type RiverGroupResponse, type RiverSummaryResponse, type WeekendSummaryResponse } from '@paddletoday/api-contract';
import fixture from '../../../../tests/mobile-web/fixtures/route-detail.json';
import { comparisonNeedsUpdate, currentDetailSnapshot, currentExploreSnapshot, currentGroupSnapshot, currentSummarySnapshot, currentWeekendSnapshot } from './cached-snapshot';
import type { ExploreCatalogResponse } from '@paddletoday/api-contract';
import { comparisonDecision } from './route-comparison';

const capturedAt = Date.parse('2030-06-15T12:00:00Z');
function detail(): RiverDetailResponse {
  return { ...fixture, requestId: 'test', generatedAt: new Date(capturedAt).toISOString(), result: { ...fixture.result, liveData: { ...fixture.result.liveData },
    generatedAt: new Date(capturedAt).toISOString(), score: 95, rating: 'Strong',
    readiness: { status: 'ready', label: 'Ready', reason: 'Current evidence.' },
  } } as unknown as RiverDetailResponse;
}
function summary(): RiverSummaryResponse {
  const source = detail();
  return { requestId: 'test', generatedAt: source.generatedAt, riverCount: 1, rivers: [{ ...source.result,
    summary: { gaugeNow: 'Current', shortExplanation: 'Current evidence' },
    liveData: { overall: 'live', summary: 'Current', gaugeState: 'live', weatherState: 'live', gaugeDetail: 'Current gauge', weatherDetail: 'Current weather' },
  }] } as unknown as RiverSummaryResponse;
}

describe('display freshness of cached snapshots', () => {
  it('reuses a fresh Explore catalog with already-withheld planning routes across clock ticks', () => {
    const source = summary();
    const planning = { ...source.rivers[0], river: { ...source.rivers[0].river, scoreEligibility: 'planning' as const },
      readiness: { status: 'withheld' as const, label: 'Withheld' as const, reason: 'Check local sources.' } };
    const catalog = { ...source, snapshotStatus: 'fresh', rivers: [...source.rivers, planning],
      coverage: { catalogRevision: 'test', publicRoutes: 2, scoredRoutes: 1, planningRoutes: 1, missingScores: 0, missingScoreStates: [] } } as ExploreCatalogResponse;
    expect(currentExploreSnapshot(catalog, capturedAt)).toBe(catalog);
    expect(currentExploreSnapshot(catalog, capturedAt + 60_000)).toBe(catalog);
    const offline = currentExploreSnapshot(catalog, capturedAt, false);
    expect(offline).not.toBe(catalog);
    expect(offline.rivers[0].readiness.status).toBe('withheld');
    expect(offline.rivers[1].liveData.overall).toBe('offline');
    expect(currentExploreSnapshot(catalog, capturedAt + SNAPSHOT_MAX_AGE_MS + 1).snapshotStatus).toBe('stale');
    expect(currentExploreSnapshot(catalog, capturedAt)).toBe(catalog);
  });
  it('immediately marks a fresh cached route offline without changing its stored response', () => {
    const source = detail();
    const result = currentDetailSnapshot(source, capturedAt, false);
    expect(result.result.liveData.overall).toBe('offline');
    expect(result.result.readiness.status).toBe('withheld');
    expect(result.result.liveData.summary).toContain('You are offline');
    expect(source.result.readiness.status).toBe('ready');
  });
  it('recomputes observation age as time passes without fetching another snapshot', () => {
    const source = detail();
    source.result.gauge = { ...source.result.gauge!, observedAt: new Date(capturedAt - 77 * 60_000).toISOString() };
    source.result.liveData = { ...source.result.liveData, gauge: { ...source.result.liveData.gauge, state: 'live', ageMinutes: 23, detail: 'Gauge reading is 23m old.' } };
    const first = currentDetailSnapshot(source, capturedAt);
    const later = currentDetailSnapshot(source, capturedAt + 60_000);
    expect(first.result.liveData.gauge.ageMinutes).toBe(77);
    expect(first.result.liveData.gauge.detail).toContain('1h 17m old');
    expect(later.result.liveData.gauge.ageMinutes).toBe(78);
    expect(source.result.liveData.gauge.ageMinutes).toBe(23);
  });
  it('keeps planning discovery available without inventing fresh conditions when the score snapshot is missing', () => {
    const scored = summary().rivers[0];
    const planning = { ...scored, river: { ...scored.river, scoreEligibility: 'planning' as const },
      readiness: { status: 'withheld' as const, label: 'Withheld' as const, reason: 'Planning only; check local sources.' } };
    const catalog: ExploreCatalogResponse = { requestId: 'test', generatedAt: null, snapshotStatus: 'unavailable', riverCount: 2,
      rivers: [scored, planning], coverage: { catalogRevision: 'test', publicRoutes: 2, scoredRoutes: 1, planningRoutes: 1, missingScores: 1, missingScoreStates: [] } };
    const result = currentExploreSnapshot(catalog, capturedAt);
    expect(result.rivers).toHaveLength(2);
    expect(result.generatedAt).toBeNull();
    expect(result.snapshotStatus).toBe('unavailable');
    expect(result.rivers[0].readiness.status).toBe('withheld');
    expect(result.rivers[1]).toEqual(planning);
    expect(scored.readiness.status).toBe('ready');
  });
  it('withholds planning-only summary calls without marking fresh data old or mutating the response', () => {
    const original = summary();
    original.rivers[0].river = { ...original.rivers[0].river, scoreEligibility: 'planning' };
    const projected = currentSummarySnapshot(original, capturedAt);
    expect(projected.rivers[0].readiness.status).toBe('withheld');
    expect(projected.snapshotStatus).not.toBe('stale');
    expect(projected.rivers[0].liveData.overall).toBe('live');
    expect(original.rivers[0].readiness.status).toBe('ready');
  });
  it('retains an existing caution when gating a planning-only summary', () => {
    const original = summary();
    original.rivers[0].river = { ...original.rivers[0].river, scoreEligibility: 'planning' };
    original.rivers[0].readiness = { status: 'skip', label: 'Skip', reason: 'A route closure needs review.' };
    const projected = currentSummarySnapshot(original, capturedAt);
    expect(projected.rivers[0].readiness.status).toBe('withheld');
    expect(projected.rivers[0].readiness.reason).toBe('A route closure needs review.');
  });
  it('keeps fresh identity and applies the shared two-hour boundary without mutating stored data', () => {
    const original = summary();
    expect(currentSummarySnapshot(original, capturedAt + SNAPSHOT_MAX_AGE_MS)).toBe(original);
    const expired = currentSummarySnapshot(original, capturedAt + SNAPSHOT_MAX_AGE_MS + 1);
    expect(expired.snapshotStatus).toBe('stale');
    expect(expired.rivers[0].readiness.status).toBe('withheld');
    expect(expired.rivers[0].score).toBe(95);
    expect(original.rivers[0].readiness.status).toBe('ready');
    expect(original.rivers[0].liveData.overall).toBe('live');
    expect(currentSummarySnapshot(original, capturedAt)).toBe(original);
  });
  it('preserves stronger existing gates and offline status', () => {
    for (const status of ['verify', 'withheld', 'skip'] as const) {
      const source = detail();
      source.result.readiness.status = status;
      source.result.liveData.overall = 'offline';
      const projected = currentDetailSnapshot(source, capturedAt + SNAPSHOT_MAX_AGE_MS + 1);
      expect(projected.result.readiness.status).toBe(status);
      expect(projected.result.liveData.overall).toBe('offline');
    }
  });
  it('does not refresh an old route merely because its surrounding response is new', () => {
    const source = detail();
    source.generatedAt = new Date(capturedAt + SNAPSHOT_MAX_AGE_MS + 1).toISOString();
    expect(currentDetailSnapshot(source, capturedAt + SNAPSHOT_MAX_AGE_MS + 1).result.readiness.status).toBe('withheld');
    const group = { requestId: 'test', generatedAt: source.generatedAt, result: { group: {}, routes: [source.result] } } as RiverGroupResponse;
    expect(currentGroupSnapshot(group, capturedAt + SNAPSHOT_MAX_AGE_MS + 1).result.routes[0].readiness.status).toBe('withheld');
  });
  it('does not treat invalid or implausibly future capture times as current', () => {
    for (const generatedAt of ['invalid', new Date(capturedAt + 6 * 60 * 1000).toISOString()]) {
      const source = detail(); source.generatedAt = generatedAt;
      expect(currentDetailSnapshot(source, capturedAt).result.readiness.status).toBe('withheld');
    }
  });
  it('retains forecast fields while marking an expired weekend snapshot degraded', () => {
    const source = { requestId: 'test', generatedAt: new Date(capturedAt).toISOString(), riverCount: 1, label: 'Weekend', withheldCount: 0,
      rivers: [{ river: summary().rivers[0].river, generatedAt: new Date(capturedAt).toISOString(), current: { score: 95, rating: 'Strong' },
        weekend: { score: 80, rating: 'Good', label: 'Weekend' }, liveData: summary().rivers[0].liveData }] } as WeekendSummaryResponse;
    const projected = currentWeekendSnapshot(source, capturedAt + SNAPSHOT_MAX_AGE_MS + 1);
    expect(projected.rivers[0].liveData.overall).toBe('degraded');
    expect(projected.rivers[0].weekend).toBe(source.rivers[0].weekend);
    expect(projected.rivers[0]).not.toHaveProperty('readiness');
  });
});

describe.each(['Saved', 'river hub'])('%s comparison expiry', surface => {
  function project(elapsed: number, online = true, serverStale = false) {
    const source = summary();
    const timed = <T extends { river: { slug: string } }>(item: T) => [5000, 40000, SNAPSHOT_MAX_AGE_MS + 10000].map((ms, i) => ({
      ...item, river: { ...item.river, slug: 'route-' + i }, winterValidUntil: new Date(capturedAt + ms).toISOString(),
    }));
    const base = { ...source, snapshotStatus: serverStale ? 'stale' as const : 'fresh' as const };
    const now = capturedAt + elapsed;
    const routes = timed(detail().result);
    const data = surface === 'Saved'
      ? currentSummarySnapshot({ ...base, riverCount: 3, rivers: timed(source.rivers[0]) }, now, online)
      : currentGroupSnapshot({ generatedAt: base.generatedAt, snapshotStatus: base.snapshotStatus, result: { routes } } as unknown as RiverGroupResponse, now, online);
    const rows = 'rivers' in data ? data.rivers : data.result.routes;
    return rows.map(row => comparisonDecision(row, comparisonNeedsUpdate(data, row.river.slug)));
  }
  it('keeps calls and reasons for selected routes when an unselected route expires', () => {
    const before = project(4999);
    expect(before.map(row => row.stored)).toEqual([false, false, false]);
    const after = project(5000);
    expect(after[0]).toMatchObject({ stored: true, label: 'Update needed' });
    expect(after.slice(1)).toEqual(before.slice(1));
    expect(after[1].reason).toBe('Current evidence.');
    expect(project(40000).map(row => row.stored)).toEqual([true, true, false]);
    expect(project(SNAPSHOT_MAX_AGE_MS).map(row => row.stored)).toEqual([true, true, false]);
  });
  it('preserves offline, server and maximum-age holds', () => {
    for (const result of [project(5000, false), project(5000, true, true), project(SNAPSHOT_MAX_AGE_MS + 1)]) {
      expect(result.every(row => row.stored && row.label === 'Update needed')).toBe(true);
    }
  });
});
