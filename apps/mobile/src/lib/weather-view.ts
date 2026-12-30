import type { WeatherSnapshot } from '@paddletoday/api-contract';

const HOUR = 60 * 60 * 1000;
export function currentWeatherView(weather: WeatherSnapshot | null, sourceUnavailable: boolean, now = Date.now()) {
  const hours = weather?.todayHourly ?? [];
  const upcoming = hours.filter(point => {
    const time = Date.parse(point.time);
    return Number.isFinite(time) && time + HOUR > now;
  }).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const first = upcoming[0] ? Date.parse(upcoming[0].time) : NaN;
  const reference = sourceUnavailable || (hours.length > 0 && (!Number.isFinite(first) || first > now));
  return { reference, now, weather: weather && !reference ? { ...weather,
    todayHourly: upcoming.map(point => ({ ...point, label: weatherHourLabel(point.time, false, now) })) } : weather };
}

export function weatherHourLabel(time: string, reference: boolean, now: number) {
  const date = new Date(time);
  if (!Number.isFinite(date.getTime())) return 'Time unavailable';
  if (reference) return date.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  if (date.getTime() <= now && date.getTime() + HOUR > now) return 'This hour';
  return date.toLocaleString(undefined, { ...(date.toDateString() === new Date(now).toDateString() ? {} : { weekday: 'short' as const }), hour: 'numeric', minute: '2-digit' });
}

// Compare actual hourly values. Missing readings and archived hours cannot
// establish a change, and an intermediate peak can matter more than the end.
export function weatherChanges(view: ReturnType<typeof currentWeatherView>) {
  const hours = view.weather?.todayHourly?.slice(0, 8) ?? [];
  if (view.reference || hours.length < 2) return '';
  const lines: string[] = [];
  for (const field of ['precipProbability', 'windMph'] as const) {
    const first = hours[0][field];
    if (first == null || !Number.isFinite(first)) continue;
    let peak = Math.round(first);
    let time = '';
    for (const hour of hours.slice(1)) {
      const value = hour[field];
      if (value == null || !Number.isFinite(value) || Math.round(value) <= peak) continue;
      peak = Math.round(value);
      time = weatherHourLabel(hour.time, false, view.now);
    }
    if (time && time !== 'This hour') lines.push(field === 'precipProbability'
      ? 'Precipitation chance rises to ' + peak + '% at ' + time + '.'
      : 'Wind reaches ' + peak + ' mph at ' + time + '.');
  }
  return lines.join(' ');
}

// Share an axis across the strip, with a minimum range so a single degree
// does not look like a dramatic change. Never bridge an absent hour.
export function temperatureTrace(points: readonly { time: string; temperatureF?: number | null }[]) {
  const temps = points.map(p => p.temperatureF).filter((t): t is number => t != null && Number.isFinite(t));
  if (temps.length < 2) return [];
  const low = Math.min(...temps);
  const high = Math.max(...temps);
  const scale = 18 / Math.max(8, high - low);
  const y = points.map(({ temperatureF: t }) => t == null || !Number.isFinite(t)
    ? null : 13 - (t - (low + high) / 2) * scale);
  function between(index: number) {
    const a = y[index], b = y[index + 1];
    if (a == null || b == null || Date.parse(points[index + 1].time) - Date.parse(points[index].time) !== HOUR) return null;
    return (a + b) / 2;
  }
  return y.map((value, i) => ({ y: value, left: between(i - 1), right: between(i) }));
}
