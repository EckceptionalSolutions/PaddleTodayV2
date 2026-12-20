import { describe, expect, it } from 'vitest';
import { assessWinterConditions, winterSuggestionAllowed, winterDayWindow, type WinterNotice } from './winter-conditions';
import type { WeatherSnapshot } from './index';

const now = Date.parse('2026-12-10T16:00:00Z');
const window = winterDayWindow('2026-12-10', 'America/Chicago');
const HOUR = 3_600_000;
const water = (value: number | null, age = 0) => ({ waterTempF: value, waterTempObservedAt: new Date(now - age * HOUR).toISOString(), waterTempSource: 'Test station' });
const weather = { todayHourly: [], hourlyAir: { start: new Date(now).toISOString(), values: [60, 60, 60, 60, 60, 60] } } as unknown as WeatherSnapshot;
const base = { slug: 'reach', accessIds: ['end'], notices: [], water: water(66), representative: true, weather, now, window, forecastFresh: true };
const assess = (extra: Partial<Parameters<typeof assessWinterConditions>[0]> = {}) => assessWinterConditions({ ...base, ...extra });

describe('winter ratings', () => {
  it('distinguishes thaw, freeze and gauge evidence without changing either suggestion restriction', () => {
    const at = (age: number) => new Date(now - age * HOUR).toISOString();
    const mild = { ...weather, lastObservedFreezeAt: at(26), sustainedThawAt: at(0),
      stationTemperature: { time: at(1), value: 46 } };
    const flow = { unit: 'cfs' as const, current: 300, changePercent24h: 25, observedAt: at(2) };
    const trip = { water: null, representative: false, weather: mild, flow };
    const thaw = assess(trip);
    expect(thaw).toMatchObject({ iceContext: 'recent-freeze', reason: expect.stringMatching(/^Recent freeze.*temperature unknown/) });
    const ice = assess({ ...trip, iceObservedAt: at(2) });
    expect(ice).toMatchObject({ iceContext: 'reported', reason: expect.stringMatching(/^Ice reported at the gauge/) });
    for (const change of [{ flow: null }, { flow: { ...flow, observedAt: at(2.1) } },
      { flow: { ...flow, changePercent24h: -26 } }, { weather: { ...mild, sustainedThawAt: undefined } },
      { weather: { ...mild, lastObservedFreezeAt: at(23) } }, { forecastFresh: false },
      { weather: { ...mild, hourlyAir: { start: at(0), values: [60, 39, 60, 60, 60, 60] } } },
      { water: water(50) }, { waterUnavailable: true as const }]) {
      const fallback = assess({ ...trip, ...change });
      expect(fallback?.reason).toMatch(/^Possible ice/);
      expect(fallback?.iceContext).toBeUndefined();
    }
    for (const warning of [ice, thaw]) {
      expect(warning).toMatchObject({ code: 'possible-ice', cap: 74, exclude: true });
      expect(winterSuggestionAllowed(warning)).toBe(false);
      expect(winterSuggestionAllowed(warning, true)).toBe(false);
    }
  });
  it.each([[59.99, 74], [60, 74], [64.99, 74], [65, undefined]])('applies the raw water cutoff at %s', (value, cap) => {
    expect(assess({ water: water(value!) })?.cap).toBe(cap);
  });
  it('only changes trip suggestions for reviewed cold water with sufficient evidence', () => {
    for (const [value, casual, optedIn] of [[40, false, false], [40.01, false, true],
      [59.99, false, true], [60, true, true], [65, true, true]] as const) {
      const warning = assess({ water: water(value) });
      expect(winterSuggestionAllowed(warning)).toBe(casual);
      expect(winterSuggestionAllowed(warning, true)).toBe(optedIn);
    }
    for (const warning of [
      assess({ water: water(54), forecastFresh: false }),
      assess({ water: water(54), iceObservedAt: new Date(now).toISOString() }),
      assess({ water: water(54), notices: [{ routes: ['reach'], location: 'take-out', sourceUrl: 'notice', effectiveAt: new Date(now).toISOString() }] }),
      assess({ water: water(null), weather: { ...weather, hourlyAir: { start: new Date(now).toISOString(), values: Array(6).fill(32) } } }),
    ]) expect(winterSuggestionAllowed(warning, true)).toBe(false);
    expect(assess({ water: water(40.01) })?.reason).toContain('above 40°F');
    expect(assess({ water: water(54), iceObservedAt: new Date(now).toISOString() })?.reason).toContain('54°F');
  });
  it.each([38, 54, 66])('keeps an ice flag that overlaps launch, including with %s°F water', value => {
    const iceObservedAt = new Date(now - 21 * HOUR).toISOString();
    const input = { iceObservedAt, water: water(value) };
    for (const offset of [0, 3 * HOUR - 1, 3 * HOUR]) {
      const warning = assess({ ...input, window: { ...window, start: now + offset } });
      expect(warning?.code).toBe('possible-ice');
      expect(winterSuggestionAllowed(warning)).toBe(false);
      expect(winterSuggestionAllowed(warning, true)).toBe(false);
    }
    expect(assess({ ...input, window: { ...window, start: now + 3 * HOUR + 1 } })?.code).not.toBe('possible-ice');
    expect(assess({ ...input, iceObservedAt: new Date(now + 1).toISOString() })?.code).not.toBe('possible-ice');
  });

  it('retains cold water without weather and ignores invalid or unreviewed observations', () => {
    expect(assessWinterConditions({ ...base, weather: null, water: water(40) })?.code).toBe('water');
    for (const observation of [water(-99999), water(NaN), water(40, -1), water(null)]) expect(assess({ water: observation })).toBeNull();
    expect(assess({ water: water(40), representative: false })).toBeNull();
    expect(assess({ water: water(40, 18) })?.code).toBe('water');
    expect(assess({ water: water(40, 18.1) })?.code).toBe('stale-water');
    expect(assess({ water: water(40, 169) })).toBeNull();
  });
  it('matches freezing and incomplete hours to the trip, including partial hours', () => {
    const limited = { ...weather, hourlyAir: { start: new Date(now - HOUR).toISOString(), values: [27, 60, null, 32, 60, 60, 60] } };
    expect(assess({ weather: limited })?.code).toBe('air');
    expect(assess({ weather: limited, window: { start: now, end: now + HOUR } })).toBeNull();
    expect(assess({ weather: limited, window: { start: now, end: now + 2 * HOUR } })?.code).toBe('coverage');
    expect(assess({ weather: limited, window: { start: now + 2.9 * HOUR, end: now + 4 * HOUR } })?.code).toBe('air');
    expect(assess({ weather: limited, forecastFresh: false })?.code).toBe('coverage');
  });
  it('checks point readings against launch, separately from overlapping forecast hours', () => {
    const time = new Date(now + 5 * 60_000).toISOString();
    const latest = { ...weather, stationTemperature: { time, value: 32 } };
    const launch = now + 46 * 60_000;
    const active = { now: launch, weather: latest, window: { start: launch, end: window.end } };
    expect(assess(active)).toBeNull();
    expect(assess({ ...active, water: null })?.code).toBe('possible-ice');
    expect(assess({ ...active, weather: { ...latest, hourlyAir: { ...weather.hourlyAir!, values: [31, 60, 60, 60, 60, 60] } } })?.reason).toContain('Forecast low');
    const during = { weather: latest, window: { start: Date.parse(time), end: window.end } };
    expect(assess({ ...during, now: Date.parse(time) + HOUR })).toMatchObject({ code: 'air', evidenceAt: time });
    expect(assess({ ...during, now: Date.parse(time) + HOUR + 1 })).toBeNull();
    expect(assess({ ...during, now, water: null })?.code).not.toBe('possible-ice');
    expect(assess({ ...during, now: launch, weather: { ...weather, stationTemperature: { time, value: -Infinity } } })).toBeNull();
  });

  it('uses previous freezes only for unresolved water and scopes closures to required access', () => {
    const history = { ...weather, lastObservedFreezeAt: new Date(now - HOUR).toISOString() };
    expect(assess({ weather: history })).toBeNull();
    expect(assess({ weather: history, water: water(null) })?.code).toBe('possible-ice');
    const notice: WinterNotice = { routes: ['reach'], accessIds: ['end'], location: 'Oak Landing', sourceUrl: 'https://example.org/notice', effectiveAt: new Date(now).toISOString() };
    expect(assessWinterConditions({ ...base, notices: [notice] })).toMatchObject({
      code: 'ice', cap: 49, exclude: true, reason: expect.stringContaining('Ice reported at Oak Landing. Passage blocked.'),
    });
    const closure: WinterNotice = { ...notice, kind: 'closure' };
    expect(assess({ notices: [closure], water: water(54) })).toMatchObject({ code: 'closure', cap: 49, exclude: true });
    expect(assess({ notices: [closure], accessIds: ['other'] })).toBeNull();
    expect(assess({ notices: [{ ...closure, endsAt: new Date(now).toISOString() }] })).toBeNull();
    expect(assessWinterConditions({ ...base, accessIds: ['other'], notices: [notice] })).toBeNull();
    expect(assessWinterConditions({ ...base, notices: [{ ...notice, reviewAt: new Date(now).toISOString() }] })?.code).toBe('possible-ice');
    expect(assessWinterConditions({ ...base, notices: [{ ...notice, endsAt: new Date(now).toISOString() }] })).toBeNull();
  });
  it('uses the route-local daytime window across both clock changes', () => {
    expect(new Date(winterDayWindow('2026-03-08', 'America/Chicago').start).toISOString()).toBe('2026-03-08T15:00:00.000Z');
    expect(new Date(winterDayWindow('2026-11-01', 'America/Chicago').start).toISOString()).toBe('2026-11-01T16:00:00.000Z');
  });
});


it('rechecks selected trip hours and required landings from the recorded evidence', async () => {
  const { tripWinterMessage } = await import('./trip-winter-message');
  const trip = { date: '2026-12-10', launch: '10:00', expected: '12:00', timeZone: 'America/Chicago',
    route: { slug: 'reach', putInId: 'start', takeOutId: 'end' } } as import('./trips').TripPlan;
  const detail = { generatedAt: new Date(now).toISOString(), river: { slug: 'reach', accessPoints: [{ id: 'start' }, { id: 'end' }, { id: 'other' }] },
    winterTrip: { water: water(66), representative: true, notices: [] },
    weather: { ...weather, observedAt: new Date(now).toISOString(), hourlyAir: { start: new Date(now).toISOString(), values: [31, 65, 65, 65] } } } as unknown as import('./index').RiverDetailApiResult;
  expect(tripWinterMessage(trip, detail, now)).toContain('Freezing air');
  const thaw = { ...detail, winterTrip: { water: null, representative: false, notices: [] },
    gauge: { unit: 'cfs', current: 300, changePercent24h: 0, observedAt: detail.generatedAt } as import('./index').GaugeReading,
    weather: { ...detail.weather!, stationTemperature: { value: 50, time: detail.generatedAt },
      sustainedThawAt: detail.generatedAt, lastObservedFreezeAt: new Date(now - 27 * HOUR).toISOString() } };
  expect(tripWinterMessage(trip, thaw, now)).toContain('Possible ice');
  expect(tripWinterMessage({ ...trip, launch: '11:00' }, thaw, now)).toContain('Recent freeze');
  const current = now + 46 * 60_000;
  const station = { ...detail, generatedAt: new Date(current).toISOString(), weather: { ...weather,
    observedAt: new Date(current).toISOString(), stationTemperature: { time: new Date(now + 5 * 60_000).toISOString(), value: 31 } } };
  expect(tripWinterMessage({ ...trip, launch: '10:46' }, station, current)).toBeNull();
  expect(tripWinterMessage(trip, station, now + HOUR)).toContain('Freezing air observed');
  expect(tripWinterMessage({ ...trip, launch: '10:06' }, station, current)).toBeNull();
  const later = { ...trip, launch: '11:00' };
  expect(tripWinterMessage(later, detail, now)).toBeNull();
  const uncertain = { ...detail, winterTrip: { ...detail.winterTrip!, waterUnverified: true as const } };
  expect(tripWinterMessage(later, uncertain, now)).toMatch(/unverified/i);
  const outage = { ...detail, winterTrip: { ...detail.winterTrip!, water: null, waterUnavailable: true as const } };
  expect(tripWinterMessage(later, outage, now)).toMatch(/water temperature/i);
  expect(tripWinterMessage(later, outage, now + 3 * HOUR)).toContain('Refresh');
  detail.winterTrip!.notices = [{ routes: ['reach'], accessIds: ['end'], location: 'Oak Landing', sourceUrl: 'https://example.org/notice', effectiveAt: new Date(now).toISOString() }];
  expect(tripWinterMessage(later, detail, now)).toContain('Oak Landing');
  expect(tripWinterMessage(later, { ...detail, winterTrip: { ...outage.winterTrip, notices: detail.winterTrip!.notices } }, now))
    .toMatch(/No-go.*Oak Landing/);
  expect(tripWinterMessage({ ...later, route: { ...later.route, takeOutId: 'other' } }, detail, now)).toBeNull();
  expect(tripWinterMessage(later, detail, now + HOUR * 3)).toContain('Refresh');
});
