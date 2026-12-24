import { afterEach, expect, it, vi } from 'vitest';
import { rivers } from '../data/rivers';
import { fetchGaugeReading } from './gauges';
import { gaugeAuthority } from './gauge-compatibility';

const river = rivers.find(r => r.slug === 'rio-grande-ute-mountain')!;
const source = river.gaugeSource;
const station = {
  abbrev: 'RIOLOBCO', usgsStationId: '08251500', dataSourceAbbrev: 'DWR',
  stationStatus: 'Active', parameter: 'DISCHRG', units: 'CFS', measValue: 749,
  measDateTime: '2026-12-13T23:45:00-07:00', flagA: 'O', flagB: null,
};
const now = Date.parse('2026-12-14T07:00:00Z');
function respond(...rows: unknown[]) {
  vi.spyOn(Date, 'now').mockReturnValue(now);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ResultCount: rows.length, ResultList: rows })));
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('uses the direct Lobatos discharge, preserves the observation instant and reports no inferred trend', async () => {
  respond(station);
  const gauge = await fetchGaugeReading(source);
  expect(gauge).toMatchObject({
    sourceId: 'co-dwr-RIOLOBCO', gaugeSource: 'Colorado DWR', observedAt: '2026-12-14T06:45:00.000Z',
    current: 749, dischargeNow: 749, unit: 'cfs', trend: 'unknown', delta24h: null, recentSamples: [],
  });
  expect(gaugeAuthority(river, gauge!, now).state).toBe('comparable');
  expect(gaugeAuthority(river, gauge!, now + 3 * 3600000).state).toBe('stale');
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('https://dwr.state.co.us/Rest/GET/api/v2/telemetrystations/telemetrystation/?format=json&abbrev=RIOLOBCO');
  expect(await fetchGaugeReading({ ...source, siteId: 'other' })).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('withholds ice-affected, ambiguous, mismatched and malformed reports', async () => {
  for (const patch of [
    { flagB: 'Ice', measValue: 2470 }, { flagA: 'Ice' }, { flagB: 'unknown' }, { flagB: undefined },
    { abbrev: 'other' }, { usgsStationId: 'other' }, { stationStatus: 'Inactive' },
    { units: 'ft' }, { parameter: 'GAGE_HT' }, { measValue: -999 }, { measValue: '300' },
    { measDateTime: '2026-12-14T06:50:00' }, { measDateTime: '2026-12-14T07:15:00Z' },
  ]) {
    respond({ ...station, ...patch });
    expect(await fetchGaugeReading(source)).toBeNull();
  }
  respond(station, station);
  expect(await fetchGaugeReading(source)).toBeNull();
});
