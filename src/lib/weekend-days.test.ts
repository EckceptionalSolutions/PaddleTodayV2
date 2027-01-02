import { describe, expect, it } from 'vitest';
import { buildWeekendWindow } from './nws';

describe('local weekend days', () => {
  const split = (periods: Parameters<typeof buildWeekendWindow>[0]) =>
    buildWeekendWindow(periods, '2027-01-01T18:00:00-06:00', 'America/Chicago', []);
  const evening = { startTime: '2027-01-03T02:00:00Z', windSpeed: '12 mph', probabilityOfPrecipitation: { value: 10 } };
  const morning = { startTime: '2027-01-03T14:00:00Z', shortForecast: 'Thunderstorms', probabilityOfPrecipitation: { value: 80 } };
  it('uses local day boundaries and preserves the original weekend maxima', () => {
    const weekend = split([evening, morning]);
    expect(weekend).toMatchObject({ precipProbabilityMax: 80, windMphMax: 12, stormRisk: true });
    expect(weekend?.days).toEqual([
      { date: '2027-01-02', hours: 1, rain: 10, wind: 12, gust: null, storm: false },
      { date: '2027-01-03', hours: 1, rain: 80, wind: null, gust: null, storm: true },
    ]);
  });
  it('leaves absent periods unknown', () => {
    expect(split([morning])?.days?.[0]).toMatchObject({ hours: 0, rain: null, wind: null });
    expect(split([])).toBeNull();
  });
});
