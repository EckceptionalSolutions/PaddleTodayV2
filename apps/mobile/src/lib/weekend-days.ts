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

export function weekendDays(days?: WeekendDay[]) {
  if (!days?.length) return 'Sat & Sun · Weekend forecast only';
  return 'Sat · ' + dayWeather(days, 6) + '\nSun · ' + dayWeather(days, 0);
}
