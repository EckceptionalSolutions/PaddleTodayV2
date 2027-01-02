import type { WeekendDay } from '@paddletoday/api-contract';

export function dayWeather(days: WeekendDay[] | undefined, weekday: 6 | 0) {
  const day = days?.find(d => new Date(d.date + 'T12:00:00Z').getUTCDay() === weekday);
  if (!day || !day.hours) return 'No hourly forecast';
  const label = [
    day.storm && 'Storm risk',
    day.rain != null && Math.round(day.rain) + '% rain',
    day.wind != null && Math.round(day.wind) + ' mph wind',
    day.gust != null && Math.round(day.gust) + ' mph gusts',
  ].filter(Boolean).join(' · ');
  if (!label) return 'No weather details';
  return label + (day.hours < 23 ? ' · Partial day' : '');
}

// These are weather differences. The route call still covers the whole weekend.
export function dayDifference(days?: WeekendDay[], start?: string | null, end?: string | null) {
  if (days?.length !== 2) return null;
  const sat = days.find(d => new Date(d.date + 'T12:00:00Z').getUTCDay() === 6);
  const sun = days.find(d => new Date(d.date + 'T12:00:00Z').getUTCDay() === 0);
  // Feed windows can end on Sunday or at Monday's exclusive boundary.
  const dayMs = 86_400_000;
  if (!sat || !sun || (start && sat.date !== start) ||
    (end && sun.date !== end && Date.parse(end) - Date.parse(sun.date) !== dayMs) ||
    Date.parse(sun.date) - Date.parse(sat.date) !== dayMs) return null;
  if (days.some(d => !Number.isInteger(d.hours) || d.hours <= 0 || d.hours > 25)) return null;
  const coverage = days.some(d => d.hours < 23) ? `Partial forecast · Sat ${sat.hours}h, Sun ${sun.hours}h` : '';
  if (sat.storm || sun.storm) return ['Storm risk · ' + (sat.storm && sun.storm ? 'Both days' : sat.storm ? 'Saturday' : 'Sunday'),
    coverage].filter(Boolean).join('\n');
  if (coverage) return coverage;
  const differences: string[][] = [[], []];
  for (const key of ['rain', 'wind', 'gust'] as const) {
    const a = sat[key], b = sun[key];
    if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || Math.min(a, b) < 0 ||
      (key === 'rain' && Math.max(a, b) > 100)) return null;
    const gap = Math.round(b) - Math.round(a);
    if (!gap) continue;
    differences[gap > 0 ? 0 : 1].push(key === 'rain' ? 'lower rain chance' : key === 'wind' ? 'lighter wind' : 'lower gusts');
  }
  const [a, b] = differences;
  if (!a.length && !b.length) return 'Similar rain and wind forecasts';
  function line(day: string, items: string[]) {
    return day + ' · ' + (items.length === 3 ? 'less wind and lower rain chance' : items.join(' and '));
  }
  return [a.length && line('Sat', a), b.length && line('Sun', b)].filter(Boolean).join('\n');
}

export function weekendDays(days?: WeekendDay[]) {
  if (!days?.length) return 'Sat & Sun · Weekend forecast only';
  return 'Sat · ' + dayWeather(days, 6) + '\nSun · ' + dayWeather(days, 0);
}
