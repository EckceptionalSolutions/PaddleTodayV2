import { fetchRecentRainTotals } from './noaa-precip';
import { fetchNwsWeatherSnapshot } from './nws';
import type { WeatherSnapshot } from './types';
import { reportWeatherFailure } from './weather-error-logging';

export type WeatherRetry = () => Promise<WeatherSnapshot | null>;

export async function fetchWeatherSnapshot(
  latitude: number, longitude: number, winter = false, rainAttemptMs?: number,
  defer?: (retry: WeatherRetry) => void,
): Promise<WeatherSnapshot | null> {
  const locationLabel = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  let transient = false;
  const [weather, rain] = await Promise.all([
    fetchNwsWeatherSnapshot(latitude, longitude, winter).catch((error) => {
      transient = error?.name === 'AbortError' || /^HTTP 5\d\d$/.test(error?.message);
      reportWeatherFailure('nws-fetch', locationLabel, error);
      return null;
    }),
    fetchRecentRainTotals(latitude, longitude, rainAttemptMs).catch((error) => {
      reportWeatherFailure('noaa-precip', locationLabel, error);
      return {
        recentRain24hIn: null,
        recentRain72hIn: null,
        rainfallSource: null,
      };
    }),
  ]);

  if (!weather) {
    reportWeatherFailure('unavailable', locationLabel);
    if (transient) defer?.(async () => {
      const forecast = await fetchNwsWeatherSnapshot(latitude, longitude, winter);
      return forecast && { ...forecast, ...rain };
    });
    return null;
  }

  return {
    ...weather,
    recentRain24hIn: rain.recentRain24hIn,
    recentRain72hIn: rain.recentRain72hIn,
    rainfallSource: rain.rainfallSource,
  };
}
