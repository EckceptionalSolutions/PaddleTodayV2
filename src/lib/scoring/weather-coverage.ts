import type { WeatherSnapshot } from '../types';

// Review screen, not a heat index or an asserted local warning.
export const HEAT_REVIEW_F = 100;
export const heatReview = 'High heat. Check local heat guidance, exposure and trip duration before launch.';

export function missingWeatherInputs(weather: WeatherSnapshot | null) {
  if (!weather) return 'Weather coverage is unavailable.';
  const missing: string[] = [];
  if (!Number.isFinite(weather.temperatureF)) missing.push('air temperature');
  if (!Number.isFinite(weather.next12hWindMphMax)) missing.push('sustained wind');
  if (!validRainChance(weather.next12hPrecipProbabilityMax)) missing.push('rain chance');
  if (typeof weather.next12hStormRisk !== 'boolean') missing.push('storm risk');
  return missing.length ? 'Weather data unavailable for ' + missing.join(', ') + '. Verify before launch.' : '';
}

export function validRainChance(value: number | null) {
  return value != null && Number.isFinite(value) && value >= 0 && value <= 100;
}

export function highHeat(weather: WeatherSnapshot | null) {
  return Math.max(weather?.temperatureF ?? -Infinity, weather?.next12hTemperatureHighF ?? -Infinity) >= HEAT_REVIEW_F;
}

export function scoringWeather(weather: WeatherSnapshot, now: number) {
  const todayHourly = Array.isArray(weather.todayHourly)
    ? weather.todayHourly.filter(point => point && Number.isFinite(Date.parse(point.time)))
    : [];
  const hour = 3_600_000;
  const inWindow = (time: number) => time + hour > now && time < now + 12 * hour;
  const hourly = todayHourly.filter(point => inWindow(Date.parse(point.time)));
  const hourlyAir = Array.isArray(weather.hourlyAir?.values) ? weather.hourlyAir : undefined;
  const start = Date.parse(hourlyAir?.start ?? '');
  const compact = hourlyAir?.values.filter((_, index) => inWindow(start + index * hour)) ?? [];
  const temperatures = [weather.next12hTemperatureHighF, ...hourly.map(p => p.temperatureF), ...compact]
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return {
    ...weather, todayHourly, hourlyAir,
    temperatureF: Number.isFinite(weather.temperatureF) ? weather.temperatureF : null,
    ...(temperatures.length ? { next12hTemperatureHighF: Math.max(...temperatures) } : {}),
    next12hPrecipProbabilityMax: validRainChance(weather.next12hPrecipProbabilityMax) ? weather.next12hPrecipProbabilityMax : null,
  };
}
