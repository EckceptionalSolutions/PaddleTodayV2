import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchJson } from './http';
import { forgetCache } from './server-cache';
import { airStudyEvidence, fetchNwsWeatherSnapshot, trackStationHistory, weatherAtScoring } from './nws';
import { airCheck } from './winter-air-study';
import { assessWinterDay } from './winter-rating';
import type { RiverScoreResult } from './types';

vi.mock('./http', () => ({ fetchJson: vi.fn() }));

const now = new Date('2026-10-23T00:15:00Z');
const hourlyUrl = 'https://api.weather.gov/gridpoints/TEST/1,1/forecast/hourly';
const gridUrl = 'https://api.weather.gov/gridpoints/TEST/1,1';
const stationsUrl = `${gridUrl}/stations`;

describe('NWS weather fallback', () => {
  let observation: Record<string, unknown>;
  let history: Record<string, unknown>[] | undefined;
  let gridFails: boolean;
  let gridAvailable: boolean;
  let forecastOffsetHours: number;
  let hours: number[];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    observation = {
      timestamp: '2026-10-22T23:55:00Z',
      temperature: { value: 10, unitCode: 'wmoUnit:degC' },
      windSpeed: { value: 0, unitCode: 'wmoUnit:km_h-1' },
      windGust: { value: 16, unitCode: 'wmoUnit:km_h-1' },
      textDescription: 'Clear',
    };
    history = undefined;
    vi.mocked(fetchJson).mockClear();
    gridFails = false;
    gridAvailable = true;
    forecastOffsetHours = 0;
    hours = [-1, 0, 1, 2];
    vi.mocked(fetchJson).mockImplementation(async (url) => {
      if (url.includes('/points/')) return { properties: {
        forecastHourly: hourlyUrl,
        forecastGridData: gridAvailable ? gridUrl : undefined,
        observationStations: stationsUrl,
        timeZone: 'America/Chicago',
      } };
      if (url === hourlyUrl) return { properties: { periods: hours.map((hour) => ({
        startTime: new Date(Date.parse('2026-10-23T00:00:00Z') + (hour + forecastOffsetHours) * 3_600_000).toISOString(),
        endTime: new Date(Date.parse('2026-10-23T00:00:00Z') + (hour + forecastOffsetHours + 1) * 3_600_000).toISOString(),
        temperature: hour === -1 ? 99 : 68,
        temperatureUnit: 'F',
        windSpeed: '5 mph',
        shortForecast: hour === 2 ? 'Rain' : 'Cloudy',
        probabilityOfPrecipitation: { value: hour === 2 ? 70 : 0 },
      })) } };
      if (url === gridUrl) {
        if (gridFails) throw new Error('HTTP 403');
        return { properties: { windGust: { values: [
          { validTime: '2026-10-23T00:00:00Z/PT10H', value: 20 },
          { validTime: '2026-10-23T10:00:00Z/PT2H', value: 60 },
        ] } } };
      }
      if (url === stationsUrl) return { features: [{ properties: { stationIdentifier: 'TEST' } }] };
      if (url.includes('/observations?') && history) return { features: history.map(properties => ({ properties })) };
      if (url.includes('/observations?')) return { features: [{ properties: observation },
        { properties: { timestamp: '2026-10-22T06:00:00Z', temperature: { value: -2, unitCode: 'wmoUnit:degC' } } }] };
      if (url.includes('/observations/latest')) return { properties: observation };
      throw new Error(`Unexpected URL: ${url}`);
    });
  });

  afterEach(() => {
    forgetCache('https://api.weather.gov/', { prefix: true });
    forgetCache('TEST');
    trackStationHistory(false);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shares forecast and station requests across two routes in the same grid', async () => {
    vi.mocked(fetchJson).mockClear();
    await Promise.all([fetchNwsWeatherSnapshot(44, -90), fetchNwsWeatherSnapshot(44.00101, -90.00002)]);
    expect(vi.mocked(fetchJson).mock.calls.map(([url]) => url).sort()).toEqual([
      'https://api.weather.gov/points/44,-90', 'https://api.weather.gov/points/44.001,-90',
      hourlyUrl, gridUrl, stationsUrl, 'https://api.weather.gov/stations/TEST/observations/latest',
    ].sort());
  });

  it('keeps a measured overnight freeze apart from the daytime forecast', async () => {
    const result = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(result?.stationTemperature?.value).toBe(50);
    expect(result?.lastObservedFreezeAt).toBe('2026-10-22T06:00:00Z');
    expect(result?.hourlyAir?.values).toEqual([68, 68, 68]);
    expect(vi.mocked(fetchJson).mock.calls.some(([url]) => url.endsWith('/latest'))).toBe(false);
  });

  const reading = (age: number, value: number | null, unitCode = 'wmoUnit:degC') => ({
    timestamp: new Date(+now - age * 3_600_000).toISOString(), temperature: { value, unitCode },
  });

  it.each(['complete', 'gap', 'cold', 'recent', 'long', 'partial'])('summarizes %s thaw history conservatively', async kind => {
    history = Array.from({ length: kind === 'partial' ? 30 : 48 }, (_, i) =>
      reading(i, i === 27 ? -1 : 7));
    if (kind === 'gap') history.splice(11, 2);
    if (kind === 'cold') history.push(reading(29, -3));
    if (kind === 'recent') history.push(reading(23, 3));
    if (kind === 'long') history.push(...Array.from({ length: 7 }, (_, i) => reading(i + 30, -1)));
    history.reverse();
    const result = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(result?.sustainedThawAt).toBe(kind === 'complete' ? now.toISOString() : undefined);
    expect(result?.lastObservedFreezeAt).toBe(reading(27, -1).timestamp);
  });

  it.each([
    [120, true, true], [121, false, true], [135, false, true], [135.01, false, false],
  ] as const)('keeps the %i-minute grace comparison private', async (minutes, live, grace) => {
    trackStationHistory(true);
    history = [reading(minutes / 60, 8), ...Array.from({ length: 45 }, (_, i) =>
      reading(i + 3, i === 25 ? -1 : 8))];
    const weather = (await fetchNwsWeatherSnapshot(44, -90, true))!;
    expect(!!weather.sustainedThawAt).toBe(live);
    expect(!!airStudyEvidence(weather)?.graceThawAt).toBe(grace);
    expect(JSON.stringify(weather)).not.toMatch(/graceThawAt|stationId|study/);
    // Local 15:15, with an hour of usable forecast remaining.
    weather.timeZone = 'Etc/GMT+9';
    const river = { slug: 'test' } as RiverScoreResult['river'];
    const evidence = { notices: [], representative: false, water: null };
    for (const [flowAge, change] of [[120, 25], [121, 25], [120, 26]]) {
      const gauge = { unit: 'cfs', current: 200, changePercent24h: change,
        observedAt: reading(flowAge / 60, 8).timestamp } as RiverScoreResult['gauge'];
      const winter = assessWinterDay({ now: +now, weather, gauge, river, evidence });
      const validFlow = change <= 25 && flowAge <= 120;
      expect(winter).toMatchObject({ code: 'possible-ice', cap: 74, exclude: true });
      expect(winter?.iceContext === 'recent-freeze').toBe(live && validFlow);
      const result = { generatedAt: now.toISOString(), weather: { ...weather }, river, gauge,
        winter, winterTrip: evidence } as RiverScoreResult;
      const original = JSON.stringify(result);
      expect(airCheck(result)).toMatchObject({ station: 'TEST', grace: grace && validFlow });
      expect(JSON.stringify(result)).toBe(original);
    }
  });

  it.each([
    // The Llano freeze crossed seven UTC hours, even though it lasted under six hours.
    ['08:51', '14:15', false],
    // Multiple reports in the same UTC hour count once, even at the six-hour cutoff.
    ['09:05', '14:35', true],
  ] as const)('counts fixed UTC hours from %s to %s regardless of refresh minute', async (first, last, qualifies) => {
    trackStationHistory(true);
    const freeze = (time: string) => ({
      timestamp: '2026-10-21T' + time + ':00Z', temperature: { value: -1, unitCode: 'wmoUnit:degC' },
    });
    history = [
      ...Array.from({ length: 47 }, (_, i) => reading(i + 1, 8)),
      ...[first, '09:51', '10:25', '11:35', '12:45', '13:30', last, last].map(freeze),
    ];
    for (const minute of [12, 42]) {
      forgetCache('TEST');
      vi.setSystemTime(Date.parse('2026-10-23T00:00:00Z') + minute * 60_000);
      const weather = await fetchNwsWeatherSnapshot(44, -90, true);
      expect(weather?.lastObservedFreezeAt).toBe(freeze(last).timestamp);
      expect(Boolean(weather?.sustainedThawAt)).toBe(qualifies);
      expect(Boolean(airStudyEvidence(weather)?.graceThawAt)).toBe(qualifies);
    }
  });

  it('does not grant grace to an internal gap, even when the newest report is current', async () => {
    trackStationHistory(true);
    history = [reading(0, 8), reading(2.1, 8), ...Array.from({ length: 45 }, (_, i) =>
      reading(i + 3, i === 25 ? -1 : 8))];
    const weather = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(airStudyEvidence(weather)).toEqual({ stationId: 'TEST', graceThawAt: undefined });
  });

  it.each([8, 48])('retains a %i-hour freeze from latest without replacing live conditions', async age => {
    history = [];
    observation = reading(age, -2);
    const result = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(result?.lastObservedFreezeAt).toBe(observation.timestamp);
    expect(result?.stationTemperature).toBeUndefined();
    expect(result?.temperatureF).toBe(68);
    expect(result?.observedAt).toBe('2026-10-23T00:00:00.000Z');
  });

  it.each([reading(49, -2), reading(-0.01, -2), reading(2, null), reading(2, -2, 'unknown'), reading(1, 3)])(
    'rejects unsupported fallback evidence %#', async row => {
      history = [];
      observation = row;
      expect((await fetchNwsWeatherSnapshot(44, -90, true))?.lastObservedFreezeAt).toBeUndefined();
    });

  it('uses a newer warm report without losing a freeze from delayed history', async () => {
    history = [reading(12, -3)];
    const result = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(result?.lastObservedFreezeAt).toBe(history[0].timestamp);
    expect(result?.stationTemperature?.value).toBe(50);
  });

  it.each([reading(12, 5), reading(0.2, null)])('recovers from incomplete station history %#', async row => {
    history = [row];
    observation = reading(0.5, -2);
    const result = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(result?.lastObservedFreezeAt).toBe(observation.timestamp);
    expect(result?.stationTemperature?.value).toBeCloseTo(28.4);
  });

  it('ages out a cached freeze without discarding the current station report', async () => {
    history = [reading(0.1, 10), reading(48, -2)];
    expect((await fetchNwsWeatherSnapshot(44, -90, true))?.lastObservedFreezeAt).toBe(history[1].timestamp);
    vi.setSystemTime(+now + 1);
    const result = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(result?.lastObservedFreezeAt).toBeUndefined();
    expect(result?.stationTemperature?.value).toBe(50);
    expect(vi.mocked(fetchJson).mock.calls.filter(([url]) => url.includes('/observations'))).toHaveLength(1);
  });

  it.each([true, false])('keeps the colder temperature for conflicting reports with the same timestamp (%s)', async reverse => {
    history = [reading(1, 12), reading(1, -2)];
    if (reverse) history.reverse();
    const result = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(result?.stationTemperature?.value).toBeCloseTo(28.4);
    expect(result?.lastObservedFreezeAt).toBe(history[0].timestamp);
  });

  it('keeps newer wind when the most recent usable thermometer is in a different report', async () => {
    history = [{ ...reading(0.1, null), windSpeed: { value: 80, unitCode: 'wmoUnit:km_h-1' } }, reading(0.4, -3)];
    observation = reading(0.5, 15);
    const result = await fetchNwsWeatherSnapshot(44, -90, true);
    expect(result?.windMph).toBeCloseTo(49.71);
    expect(result?.stationTemperature).toEqual({ time: history[1].timestamp, value: 26.6 });
    expect(result?.temperatureF).toBeCloseTo(26.6);
    expect(result?.lastObservedFreezeAt).toBe(history[1].timestamp);
  });

  it('retains a tenth-hour gust outside the chart without replacing the observation', async () => {
    hours = Array.from({ length: 12 }, (_, hour) => hour);
    const result = await fetchNwsWeatherSnapshot(44, -90);
    expect(result?.gustMph).toBeCloseTo(9.94);
    expect(result?.next12hGustMphMax).toBeCloseTo(37.28);
    expect(result?.next12hTemperatureHighF).toBe(68);
    // The fixture starts at 7 p.m. local time, so the later gust also affects tomorrow.
    expect(result?.tomorrow?.gustMphMax).toBeCloseTo(37.28);
    expect(result?.todayHourly).toHaveLength(8);
    expect(result?.todayHourly.every(point => (point.windGustMph ?? 0) < 13)).toBe(true);
  });

  it('keeps recent station observations, including calm wind', async () => {
    const result = await fetchNwsWeatherSnapshot(44, -90);
    expect(result).toMatchObject({
      observedAt: '2026-10-22T23:55:00Z', temperatureF: 50, windMph: 0,
      conditionLabel: 'Clear', weatherSource: 'NWS forecast + station observation',
    });
  });

  it.each([
    '2026-10-22T13:15:00Z', // The production incident: an 11-hour-old observation.
    '2026-10-22T21:14:59Z', // Older than the three-hour freshness limit.
    'invalid',
    undefined,
    '2026-10-23T01:15:00Z', // A bad future timestamp must not look fresh.
  ])('uses current forecast values when the station timestamp is %s', async (timestamp) => {
    observation.timestamp = timestamp;
    const result = await fetchNwsWeatherSnapshot(44, -90);
    expect(result).toMatchObject({
      observedAt: '2026-10-23T00:00:00.000Z', temperatureF: 68, windMph: 5,
      conditionLabel: 'Cloudy', weatherSource: 'NWS forecast',
      next12hPrecipStartsInHours: 2,
    });
    expect(result?.gustMph).toBeCloseTo(20 * 0.621371);
    expect(result?.todayHourly[0]?.time).toBe('2026-10-23T00:00:00.000Z');
  });

  it('uses the actual forecast hour if a station expires during collection, retaining freeze evidence', async () => {
    observation = { ...observation, ...reading(3, -2) };
    const weather = (await fetchNwsWeatherSnapshot(44, -90, true))!;
    expect(weatherAtScoring(weather, +now)).toBe(weather);
    const calls = vi.mocked(fetchJson).mock.calls.length;
    const published = weatherAtScoring({ ...weather, recentRain24hIn: 1 }, +now + 60_000);
    expect(published).toMatchObject({
      observedAt: '2026-10-23T00:00:00.000Z', weatherSource: 'NWS forecast',
      temperatureF: 68, windMph: 5, conditionLabel: 'Cloudy', recentRain24hIn: 1,
      lastObservedFreezeAt: observation.timestamp,
    });
    expect(published?.stationTemperature).toBeUndefined();
    expect(published?.gustMph).toBeCloseTo(20 * 0.621371);
    expect(weather.observedAt).toBe(observation.timestamp);
    expect(fetchJson).toHaveBeenCalledTimes(calls);
  });

  it('keeps the newer station wind when only its thermometer expires', async () => {
    history = [{ ...reading(0.1, null), windSpeed: { value: 80, unitCode: 'wmoUnit:km_h-1' } }, reading(3, -3)];
    const weather = await fetchNwsWeatherSnapshot(44, -90, true);
    const published = weatherAtScoring(weather, +now + 60_000);
    expect(published?.temperatureF).toBe(68);
    expect(published?.stationTemperature).toBeUndefined();
    expect(published?.windMph).toBeCloseTo(49.71);
    expect(published?.observedAt).toBe(history[0].timestamp);
    expect(published?.lastObservedFreezeAt).toBe(history[1].timestamp);
  });

  it('leaves stale data visibly stale across a gap in forecast hours', async () => {
    observation.timestamp = reading(3, 10).timestamp;
    hours = [-1, 1];
    const weather = await fetchNwsWeatherSnapshot(44, -90);
    expect(weatherAtScoring(weather, +now + 60_000)).toBe(weather);
  });

  it('accepts a station observation at the freshness limit', async () => {
    observation.timestamp = '2026-10-22T21:15:00Z';
    expect(await fetchNwsWeatherSnapshot(44, -90)).toMatchObject({ temperatureF: 50, weatherSource: 'NWS forecast + station observation' });
  });

  it('measures upcoming rain from now instead of the station observation time', async () => {
    observation.timestamp = '2026-10-22T22:00:00Z';
    expect(await fetchNwsWeatherSnapshot(44, -90)).toMatchObject({ next12hPrecipStartsInHours: 2 });
  });

  it.each(['missing', 'failed'])('keeps hourly weather when supplemental grid data is %s', async (state) => {
    observation.timestamp = '2026-10-22T13:15:00Z';
    gridAvailable = state !== 'missing';
    gridFails = state === 'failed';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await fetchNwsWeatherSnapshot(44, -90)).toMatchObject({
      temperatureF: 68, windMph: 5, gustMph: null,
      next12hPrecipitationIn: null, next12hPrecipProbabilityMax: 70,
    });
  });

  it('preserves the old forecast timestamp when neither source is current', async () => {
    observation = {};
    forecastOffsetHours = -12;
    const result = await fetchNwsWeatherSnapshot(44, -90);
    expect(Date.parse(result!.observedAt!)).toBeLessThan(now.getTime() - 3 * 3_600_000);
    expect(result?.weatherSource).toBe('NWS forecast');
  });
});
