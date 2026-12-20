import type { WeatherSnapshot } from './index';

function maximum(values: (number | null | undefined)[]) {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  return valid.length ? Math.max(...valid) : null;
}

/** Include the current observation and retained hours, including on older snapshots without a gust maximum. */
export function windPeaks(weather: WeatherSnapshot, now = Date.parse(weather.observedAt ?? '')) {
  const hour = 3_600_000;
  const hours = (Array.isArray(weather.todayHourly) ? weather.todayHourly : []).filter(point => {
    if (!point || typeof point.time !== 'string') return false;
    const start = Date.parse(point.time);
    return start + hour > now && start < now + 12 * hour;
  });
  return {
    wind: maximum([weather.windMph, weather.next12hWindMphMax, ...hours.map(point => point.windMph)]),
    gust: maximum([weather.gustMph, weather.next12hGustMphMax, ...hours.map(point => point.windGustMph)]),
  };
}

export function isSkipWind(wind: number | null, gust: number | null) {
  return (wind ?? 0) >= 20 || (gust ?? 0) >= 30;
}
