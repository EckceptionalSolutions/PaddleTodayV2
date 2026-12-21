import { afterEach, expect, it, vi } from 'vitest';
import { rivers } from '../data/rivers';
import { fetchGaugeReading } from './gauges';

const source = rivers.find(r => r.slug === 'rio-grande-mariscal-canyon-talley-solis')!.gaugeSource;
const latest = { validTime: '2026-05-01T12:00:00Z', generatedTime: '2026-05-01T12:20:00Z', primary: 4.84, secondary: 0.301 };
const series = {
  pedts: 'HGIRG', primaryName: 'Stage', primaryUnits: 'ft', secondaryName: 'Flow', secondaryUnits: 'kcfs',
  data: [latest, { ...latest, validTime: '2026-04-30T12:00:00Z', secondary: 0.216 }],
};
function respond(body: unknown) {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse(latest.generatedTime));
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)));
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('uses observed flow, valid time and same-series history, independent of order', async () => {
  respond(series);
  expect(await fetchGaugeReading(source)).toMatchObject({
    sourceId: 'nwps-TELT2', current: 301, dischargeNow: 301, gaugeHeightNow: 4.84, delta24h: 85,
    observedAt: '2026-05-01T12:00:00.000Z', gaugeSource: 'NOAA NWPS', waterTempF: null,
  });
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('https://api.water.noaa.gov/nwps/v1/gauges/TELT2/stageflow/observed');
  expect(await fetchGaugeReading({ ...source, siteId: 'other' })).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('rejects incompatible units, missing latest flow, conflicting samples and future data', async () => {
  for (const patch of [
    { secondaryUnits: 'cfs' }, { secondaryName: 'Stage' }, { data: [] },
    ...[null, -1, '0.4'].map(secondary => ({ data: [{ ...latest, secondary }, series.data[1]] })),
    { data: [latest, { ...latest, secondary: 0.4 }] },
    { data: [{ ...latest, validTime: '2026-05-01T12:30:00Z' }] },
  ]) {
    respond({ ...series, ...patch });
    expect(await fetchGaugeReading(source)).toBeNull();
  }
});
