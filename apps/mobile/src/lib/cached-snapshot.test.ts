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
  it('separates assessment expiry from publication age and source coverage', () => {
    const response = summary();
    const row = response.rivers[0];
    row.winterValidUntil = response.generatedAt;
    row.gaugeObservedAt = response.generatedAt;
    row.weatherObservedAt = new Date(capturedAt - 180 * 60000).toISOString();
    const projected = currentSummarySnapshot(response, capturedAt);
    expect(projected.snapshotStatus).not.toBe('stale');
    expect(comparisonNeedsUpdate(projected, row.river.slug)).toBe(true);
    expect(projected.rivers[0]).toMatchObject({ readiness: { status: 'withheld' },
      liveData: { gaugeState: 'live', weatherState: 'live' } });
    expect(currentSummarySnapshot(response, capturedAt + 1).rivers[0].liveData.weatherState).toBe('stale');
    expect(row.readiness.status).toBe('ready');
    const source = detail();
    source.result.winterValidUntil = source.generatedAt;
    const result = currentDetailSnapshot(source, capturedAt).result;
    expect(result.readiness.status).toBe('withheld');
    expect(result.outlooks.every(o => o.score === null)).toBe(true);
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
  it('rechecks Idaho access on cached and offline routes without rewriting the saved observations', () => {
    const now = Date.parse('2027-08-15T06:00:00Z');
    const slug = 'salmon-river-stanley-sunbeam';
    const source = detail();
    source.result.river = { ...source.result.river, slug };
    const card = summary();
    card.rivers[0].river = { ...card.rivers[0].river, slug };
    source.generatedAt = source.result.generatedAt = card.generatedAt = card.rivers[0].generatedAt = new Date(now - 60000).toISOString();
    for (const online of [true, false]) {
      const current = currentDetailSnapshot(source, now, online).result;
      expect(current.readiness.status).toBe('skip');
      expect(current.checklist[0].detail).toContain('Mormon Bend');
      expect(currentSummarySnapshot(card, now, online).rivers[0].summary.cardText).toContain('Mormon Bend');
      expect(current.gauge).toBe(source.result.gauge);
    }
    expect(source.result.rating).toBe('Strong');
    expect(card.rivers[0].readiness.status).toBe('ready');
  });

  it('overrides cached positive Rockton decisions even offline without mutating the download', () => {
    const now = Date.parse('2026-12-12T18:00:00Z');
    const slug = 'kickapoo-river-rockton-la-farge';
    const source = detail();
    source.result.river = { ...source.result.river, slug };
    const card = summary();
    card.rivers[0].river = { ...card.rivers[0].river, slug };
    const generatedAt = new Date(now - 60000).toISOString();
    source.generatedAt = source.result.generatedAt = card.generatedAt = card.rivers[0].generatedAt = generatedAt;
    const weekend = { requestId: 'sample', generatedAt, riverCount: 1, withheldCount: 0, label: 'Weekend',
      rivers: [{ river: card.rivers[0].river, generatedAt, current: { score: 95, rating: 'Strong' },
        liveData: card.rivers[0].liveData, weekend: { score: 80, rating: 'Good', label: 'Weekend' } }] } as WeekendSummaryResponse;
    for (const online of [true, false]) {
      const current = currentDetailSnapshot(source, now, online).result;
      expect(current.readiness.status).toBe('skip');
      expect(current.checklist[0].detail).toContain('Bridge 19 and Landing 20');
      const projected = currentSummarySnapshot(card, now, online).rivers[0];
      expect(projected.summary.primaryFactor).toBe('Reported blockage');
      expect(projected.summary.cardText).toContain('Bridge 19 and Landing 20');
      expect(currentWeekendSnapshot(weekend, now, online)).toMatchObject({ riverCount: 0, withheldCount: 1 });
    }
    expect(source.result.rating).toBe('Strong');
    expect(card.rivers[0].readiness.status).toBe('ready');
    expect(weekend.rivers).toHaveLength(1);
  });

  it('drops a restricted weekend without marking the other rows stale', () => {
    const row = { river: summary().rivers[0].river, generatedAt: new Date(capturedAt).toISOString(),
      current: { score: 95, rating: 'Strong' }, liveData: summary().rivers[0].liveData,
      weekend: { score: 80, rating: 'Good', label: 'Weekend', forecastStartDate: '2030-08-14', forecastEndDate: '2030-08-15' } };
    const source = { requestId: 'test', generatedAt: row.generatedAt, riverCount: 2, label: 'Weekend', withheldCount: 3,
      rivers: [row, { ...row, river: { ...row.river, slug: 'salmon-river-stanley-sunbeam' } }] } as WeekendSummaryResponse;
    const projected = currentWeekendSnapshot(source, capturedAt);
    expect(projected).toMatchObject({ riverCount: 1, withheldCount: 4 });
    expect(projected.rivers[0]).toBe(row);
    expect(source.rivers).toHaveLength(2);
  });

  it.each([true, false])('withdraws only expired winter forecasts from Weekend, online=%s', online => {
    const row = { river: summary().rivers[0].river, generatedAt: new Date(capturedAt).toISOString(),
      current: { score: 95, rating: 'Strong' }, liveData: summary().rivers[0].liveData,
      weekend: { score: 80, rating: 'Good', label: 'Weekend' } };
    const first = { ...row, winterValidUntil: new Date(capturedAt + 5000).toISOString() };
    const second = { ...row, river: { ...row.river, slug: 'other' }, winterValidUntil: new Date(capturedAt + 40000).toISOString() };
    const source = { requestId: 'test', generatedAt: row.generatedAt, riverCount: 2, label: 'Weekend', withheldCount: 3,
      snapshotStatus: 'fresh', rivers: [first, second] } as WeekendSummaryResponse;
    expect(currentWeekendSnapshot(source, capturedAt + 4999, online).riverCount).toBe(2);
    const at = currentWeekendSnapshot(source, capturedAt + 5000, online);
    expect(at).toMatchObject({ riverCount: 1, withheldCount: 4, snapshotStatus: online ? 'fresh' : 'stale' });
    expect(at.rivers[0].river.slug).toBe('other');
    expect(currentWeekendSnapshot(source, capturedAt + 40000, online)).toMatchObject({ riverCount: 0, withheldCount: 5 });
    expect(source.rivers).toHaveLength(2);
    expect(source.withheldCount).toBe(3);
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

it.each([true, false])('preserves independent access holds while withholding expired live calls, online=%s', online => {
  const now = Date.parse('2026-12-13T16:30:00Z');
  const slug = 'kickapoo-river-rockton-la-farge';
  const old = detail();
  old.generatedAt = old.result.generatedAt = '2026-12-12T15:30:00Z';
  old.result.river = { ...old.result.river, slug };
  const group = currentGroupSnapshot({ generatedAt: old.generatedAt, result: { routes: [old.result] } } as RiverGroupResponse, now, online);
  const board = summary();
  board.generatedAt = board.rivers[0].generatedAt = old.generatedAt;
  board.rivers[0].river = { ...board.rivers[0].river, slug };
  const saved = currentSummarySnapshot(board, now, online);
  for (const [snapshot, item] of [[group, group.result.routes[0]], [saved, saved.rivers[0]]] as const) {
    const decision = comparisonDecision(item, comparisonNeedsUpdate(snapshot, slug), now);
    expect(decision).toMatchObject({ stored: true, call: 'skip', label: 'Skip today', score: null });
    expect(decision.reason).toMatch(/Bridge 19 and Landing 20/);
    expect(decision.reason).not.toContain('Current evidence');
  }
});
