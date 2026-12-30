import { describe, expect, it } from 'vitest';
import type { WeatherSnapshot } from '@paddletoday/api-contract';
import fixture from '../../../../tests/mobile-web/fixtures/route-detail.json';
import { temperatureTrace, currentWeatherView, weatherChanges, weatherHourLabel } from './weather-view';
const now = Date.parse('2030-06-15T12:30:00Z');
function weather(times: string[]): WeatherSnapshot {
  return { ...fixture.result.weather, todayHourly: times.map(time => ({ ...fixture.result.weather.todayHourly[0], time })) } as WeatherSnapshot;
}
describe('weather presentation time boundaries', () => {
  it('drops elapsed hours and only labels the current forecast hour', () => {
    const source = weather(['2030-06-15T11:00:00Z', '2030-06-15T12:00:00Z', '2030-06-15T13:00:00Z']);
    const view = currentWeatherView(source, false, now);
    expect(view.reference).toBe(false);
    expect(view.weather?.todayHourly).toHaveLength(2);
    expect(source.todayHourly).toHaveLength(3);
    expect(view.weather!.todayHourly[0].label).toBe('This hour');
    expect(weatherHourLabel(view.weather!.todayHourly[0].time, false, now)).toBe('This hour');
    expect(weatherHourLabel(view.weather!.todayHourly[1].time, false, now)).not.toBe('This hour');
  });
  it('keeps old or unavailable data as dated reference even with a fresh outer response', () => {
    for (const [time, unavailable] of [['2020-06-15T12:00:00Z', false], ['2030-06-15T12:00:00Z', true], ['invalid', false], ['2030-06-15T13:00:00Z', false]] as const) {
      const view = currentWeatherView(weather([time]), unavailable, now);
      expect(view.reference).toBe(true);
      expect(weatherHourLabel(time, true, now)).not.toBe('This hour');
    }
    expect(weatherHourLabel('invalid', true, now)).toBe('Time unavailable');
  });
  it('does not fabricate hourly weather when no points are available', () => {
    expect(currentWeatherView(null, true, now).weather).toBeNull();
    expect(currentWeatherView(weather([]), false, now).weather?.todayHourly).toEqual([]);
  });
});

it('uses the forecast hour of each increase and ignores missing or reference readings', () => {
  const data = weather(['2030-06-15T12:00:00Z', '2030-06-15T13:00:00Z', '2030-06-15T14:00:00Z']);
  const [start, middle, end] = data.todayHourly!;
  Object.assign(start, { precipProbability: 0, windMph: 3 });
  Object.assign(middle, { precipProbability: 60, windMph: 5 });
  Object.assign(end, { precipProbability: 30, windMph: 11 });
  const changes = weatherChanges(currentWeatherView(data, false, now));
  expect(changes).toContain('60% at ' + weatherHourLabel(middle.time, false, now));
  expect(changes).toContain('11 mph at ' + weatherHourLabel(end.time, false, now));
  expect(weatherChanges(currentWeatherView(data, true, now))).toBe('');
  Object.assign(start, { precipProbability: null, windMph: 12 });
  expect(weatherChanges(currentWeatherView(data, false, now))).toBe('');
});

describe('hourly temperature trace', () => {
  const hour = (h: number, temperatureF: number | null) => ({
    time: new Date(Date.UTC(2026, 11, 31, h)).toISOString(), temperatureF,
  });

  it('uses a shared scale, connected midpoints and a modest slope for small changes', () => {
    const [a, b, c] = temperatureTrace([hour(0, -2), hour(1, -1), hour(2, -1)]);
    expect(a.y).toBeGreaterThan(b.y!);
    expect(a.y! - b.y!).toBeLessThan(3);
    expect(a.right).toBe(b.left);
    expect(b.y).toBe(c.y);
  });

  it('breaks at missing measurements and skipped hours', () => {
    const points = temperatureTrace([hour(0, 5), hour(1, null), hour(2, 9), hour(4, 21)]);
    expect(points[1].y).toBeNull();
    expect(points.every(p => p.left == null && p.right == null)).toBe(true);
    expect(temperatureTrace([hour(0, NaN), hour(1, 10)])).toEqual([]);
  });
});
