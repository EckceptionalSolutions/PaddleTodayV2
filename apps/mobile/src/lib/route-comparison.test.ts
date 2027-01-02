import { describe, expect, it } from 'vitest';
import type { RiverDetailApiResult, RiverSummaryApiItem } from '@paddletoday/api-contract';
import fixture from '../../../../tests/mobile-web/fixtures/route-detail.json';
import type { OfflineReview } from './offline-trip-review';
import { comparisonHighlights, comparisonDecision, comparisonDownloads, comparisonKeyNames, routeComparisonFacts, toggleRouteComparison } from './route-comparison';

describe('route shortlist', () => {
  it('uses distinct river names or unambiguous reach labels in the scrolling key', () => {
    const river = (reach: string, name = 'Birch') => ({ name, reach });
    expect(comparisonKeyNames([river('Park to Mill'), river('Park to Mill', 'Pine')])).toEqual(['Birch', 'Pine']);
    expect(comparisonKeyNames([river('Park to Mill'), river('Lake to Mill')])).toEqual(['Park', 'Lake']);
    expect(comparisonKeyNames([river('Park to Mill'), river('Park to Lake')])).toEqual(['Mill', 'Lake']);
    expect(comparisonKeyNames([river('Park to Mill'), river('Park to Lake'), river('Lake to Mill')]))
      .toEqual(['Park to Mill', 'Park to Lake', 'Lake to Mill']);
  });
  it('compares complete estimates and suppresses ties, stale data and unusable routes', () => {
    const route = (latitude: number, estimatedPaddleTime: string) => ({
      ...fixture.result, rating: 'Strong', score: 95, readiness: { status: 'ready' },
      river: { ...fixture.result.river, latitude, longitude: -93, estimatedPaddleTime },
    } as unknown as RiverDetailApiResult);
    const here = { latitude: 45, longitude: -93, label: 'Home', source: 'search' as const };
    const a = route(45, '3-4 hours'), b = route(45.2, '1-2 hours');
    const labels = (rows: RiverDetailApiResult[], stale = false) =>
      comparisonHighlights(rows, here, [false, stale]).map(line => [line.label, line.index]);
    expect(labels([a, b])).toEqual([['Shortest drive', 0], ['Least time', 1]]);
    expect(labels([a, a])).toEqual([]);
    expect(labels([a, b], true)).toEqual([]);
    expect(labels([a, route(45.2, '2 hours or more')])).toEqual([['Shortest drive', 0]]);
    expect(comparisonHighlights([a, b], null, []).map(line => line.label)).toEqual(['Shortest paddle estimate']);
    b.readiness.status = 'skip';
    expect(labels([a, b])).toEqual([]);
  });
  it('caps selection at three while allowing removal and replacing a vanished route', () => {
    expect(toggleRouteComparison(['a', 'b', 'c'], 'd', ['a', 'b', 'c', 'd'])).toEqual(['a', 'b', 'c']);
    expect(toggleRouteComparison(['a', 'b', 'c'], 'b', ['a', 'b', 'c'])).toEqual(['a', 'c']);
    expect(toggleRouteComparison(['a', 'a', 'gone'], 'b', ['a', 'b'])).toEqual(['a', 'b']);
    expect(toggleRouteComparison(['a'], 'unknown', ['a', 'b'])).toEqual(['a']);
  });
  it('compares shared route facts and withholds current score/confidence for unavailable or old calls', () => {
    const route = { ...fixture.result, score: 95, readiness: { status: 'ready', label: 'Ready', reason: 'QA' } } as unknown as RiverDetailApiResult;
    const facts = (stale: boolean) => Object.fromEntries(routeComparisonFacts(route, null, stale).map(fact => [fact.label, fact.value]));
    expect(facts(false)).toMatchObject({ Score: '95', 'Paddle time': route.river.estimatedPaddleTime, 'Put-in': route.river.putIn!.name, 'Approx. drive': 'No drive estimate' });
    expect(facts(true)).toMatchObject({ Score: 'Current score unavailable', Confidence: 'Current confidence unavailable' });
    route.readiness.status = 'withheld';
    expect(facts(false).Score).toBe('Current score unavailable');
    expect(facts(false)['Current call']).toBe('Call unavailable');
  });
  it('compares saved summary routes without requiring detail-only profile data', () => {
    const river = { ...fixture.result.river, difficulty: 'moderate' };
    delete (river as { profile?: unknown }).profile;
    const route = { ...fixture.result, river,
      readiness: { status: 'ready', label: 'Ready', reason: 'QA' },
    } as unknown as RiverSummaryApiItem;
    const facts = Object.fromEntries(routeComparisonFacts(route, null, false).map(fact => [fact.label, fact.value]));
    expect(facts.Difficulty).toBe('Moderate');
    expect(facts['Put-in']).toBe(route.river.putIn!.name);
    const missingDifficulty = { ...route, river: { ...route.river } };
    delete (missingDifficulty.river as { difficulty?: unknown }).difficulty;
    expect(Object.fromEntries(routeComparisonFacts(missingDifficulty, null, false).map(fact => [fact.label, fact.value])).Difficulty).toBe('Not listed');
    const planning = { ...route, river: { ...route.river, scoreEligibility: 'planning' as const } };
    expect(comparisonDecision(planning, true)).toMatchObject({ label: 'Planning only', score: null });
    expect(comparisonDecision(planning, true).reason).not.toContain('Refresh');
    expect(Object.fromEntries(routeComparisonFacts(planning, null, false).map(fact => [fact.label, fact.value])).Score).toBe('Current score unavailable');
  });
  it('separates readings, observations, actual hazards and offline state from snapshot creation', () => {
    const route = { ...fixture.result, generatedAt: '2026-12-12T08:00:00Z',
      gaugeContext: { current: 890, unit: 'cfs', observedAt: '2026-12-12T06:00:00Z', reason: 'incompatible' },
      liveData: { overall: 'offline' }, readiness: { status: 'ready', reason: 'Old recommendation' },
    } as unknown as RiverDetailApiResult;
    const facts = Object.fromEntries(routeComparisonFacts(route, null, false, '1 trip saved').map(f => [f.id, f.value]));
    expect(facts).toMatchObject({ call: 'Update needed', score: 'Current score unavailable', offline: '1 trip saved',
      gauge: 'Stored · 890 cfs (context only)', hazards: 'Mandatory takeout · Strainers' });
    expect(facts.observed).not.toEqual(facts.captured);
    expect(facts.reason).not.toContain('Old recommendation');
  });
  it('does not fabricate missing access, capture time or invalid drive estimates', () => {
    const route = { ...fixture.result, generatedAt: 'invalid', river: { ...fixture.result.river, putIn: undefined, takeOut: undefined, latitude: NaN } } as unknown as RiverDetailApiResult;
    const facts = Object.fromEntries(routeComparisonFacts(route, { latitude: 45, longitude: -93, label: 'QA', source: 'search' }, false).map(fact => [fact.label, fact.value]));
    expect(facts).toMatchObject({ 'Put-in': 'Not listed', 'Take-out': 'Not listed', 'Conditions captured': 'Time unavailable', 'Approx. drive': 'No drive estimate' });
  });
});

it('honors the current access window independently of cached advice and hides expired warnings', () => {
  const route = { ...fixture.result, river: { ...fixture.result.river, slug: 'salmon-river-sunbeam-torreys-hole' },
    rating: 'Strong', score: 99, readiness: { status: 'ready', reason: 'Saved positive text' } } as unknown as RiverDetailApiResult;
  const active = comparisonDecision(route, true, Date.parse('2026-09-11T12:00:00Z'));
  expect(active).toMatchObject({ stored: true, call: 'skip', label: 'Skip today', score: null });
  expect(active.reason).toContain('spawning');
  route.readiness = { status: 'skip', label: 'Skip', reason: active.reason };
  const expired = comparisonDecision(route, true, Date.parse('2026-09-23T12:00:00Z'));
  expect(expired).toMatchObject({ call: 'unavailable', label: 'Update needed', score: null });
  expect(expired.reason).not.toContain('spawning');
});

it('labels reviewed downloads separately from unrestricted downloads and unlisted routes', () => {
  const record = (routeSlug: string, review?: OfflineReview) => ({ target: { routeSlug }, review });
  const counts = comparisonDownloads([
    record('a'), record('a', 'withdrawn'), record('a', 'pair'), record('a', 'distance'),
    record('b', 'landing'), record('c', 'waypoint'), record('d', 'section'), record('e'), record('e'),
  ]);
  expect(counts.get('a')).toBe('1 trip saved · 1 needs review · 2 notes-only trips');
  expect(counts.get('b')).toBe('1 notes-only trip');
  expect(counts.get('c')).toBe('1 notes-only trip');
  expect(counts.get('d')).toBe('1 needs review');
  expect(counts.get('e')).toBe('2 trips saved');
  expect(counts.has('z')).toBe(false);
});

it('shows actual summary observation times and keeps missing or incompatible readings distinct', () => {
  const { gauge, weather, ...summary } = fixture.result;
  const row = { ...summary, generatedAt: '2026-12-13T20:00:00Z', summary: { gaugeNow: '6.3 ft' },
    gaugeObservedAt: '2026-12-13T17:00:00Z', weatherObservedAt: '2026-12-13T18:00:00Z' } as unknown as RiverSummaryApiItem;
  const facts = () => Object.fromEntries(routeComparisonFacts(row, null, false).map(f => [f.id, f.value]));
  const times = facts();
  expect(times.observed).not.toBe('Time unavailable');
  expect(times.weather).not.toBe('Time unavailable');
  expect(new Set([times.observed, times.weather, times.captured]).size).toBe(3);
  row.gaugeContext = { current: 200, unit: 'cfs', observedAt: '2026-12-13T15:00:00Z' } as RiverSummaryApiItem['gaugeContext'];
  expect(facts().observed).not.toBe(times.observed);
  delete row.gaugeContext;
  delete row.gaugeObservedAt;
  row.weatherObservedAt = 'invalid';
  expect(facts()).toMatchObject({ observed: 'Time unavailable', weather: 'Time unavailable' });
});

it('does not present a forecast period as a weather observation', () => {
  const route = { ...fixture.result, weather: { ...fixture.result.weather,
    weatherSource: 'NWS forecast', observedAt: '2026-12-13T18:00:00Z' } } as unknown as RiverDetailApiResult;
  expect(routeComparisonFacts(route, null, false).find(row => row.id === 'weather')?.value).toBe('Time unavailable');
});

it('keeps timing separate from a known score driver without inventing a gauge observation', () => {
  const reason = 'The local paddle window has passed. Check the next outlook.';
  const route = { ...fixture.result, gauge: null, gaugeContext: undefined, gaugeBandLabel: 'Low side of target',
    readiness: { status: 'verify', reason }, checklist: [{ status: 'watch', label: 'Trend', detail: 'Falling quickly.' }],
    winter: { code: 'past', reason, cap: 74 }, score: 68, rating: 'Fair',
  } as unknown as RiverDetailApiResult;
  const facts = Object.fromEntries(routeComparisonFacts(route, null, false).map(f => [f.id, f.value]));
  expect(facts.reason).toBe('Falling quickly.\n' + reason);
  expect(facts.gauge).toBe('No reading supplied · Low side of target');
  expect(facts.observed).toBe('Time unavailable');
  expect(comparisonDecision(route, true).reason).not.toContain('Falling quickly.');
});

it('preserves readings and observation clocks on compact group rows, including older responses', () => {
  const compact = { ...fixture.result, gauge: null, weather: null, gaugeContext: undefined,
    gaugeObservedAt: '2027-01-01T22:00:00Z', weatherObservedAt: '2027-01-01T21:55:00Z',
    summaryGaugeNow: '420 cfs' } as unknown as RiverDetailApiResult;
  const facts = () => Object.fromEntries(routeComparisonFacts(compact, null, false).map(f => [f.id, f.value]));
  expect(facts().gauge).toBe('420 cfs');
  expect(facts().observed).not.toBe('Time unavailable');
  expect(facts().weather).not.toBe('Time unavailable');
  expect(facts().weather).not.toEqual(facts().observed);
  delete compact.summaryGaugeNow;
  expect(facts().gauge).toContain('Open route for details');
});
