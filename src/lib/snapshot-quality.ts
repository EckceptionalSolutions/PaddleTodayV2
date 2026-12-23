import type { RiverScoreResult, WeatherSnapshot } from './types';
import { WEATHER_STALE_MINUTES } from './weather-freshness';

type QualityInput = Pick<RiverScoreResult, 'liveData'> & {
  weather: Pick<WeatherSnapshot, 'observedAt'> | null;
};

export function assertSnapshotQuality(results: QualityInput[]) {
  if (results.length === 0) {
    throw new Error('Snapshot capture returned no river scores.');
  }

  const gaugeUsable = results.filter((result) => result.liveData.gauge.state !== 'unavailable').length;
  // Early observations can expire while the rest of the catalog is scoring.
  const cutoff = Date.now() - WEATHER_STALE_MINUTES * 60_000;
  const weatherFresh = results.filter(({ liveData, weather }) =>
    liveData.weather.state === 'live' && weather?.observedAt && Date.parse(weather.observedAt) >= cutoff
  ).length;
  const gaugeRatio = gaugeUsable / results.length;
  const weatherRatio = weatherFresh / results.length;

  console.log(
    `[snapshots] quality gauge=${gaugeUsable}/${results.length} (${percent(gaugeRatio)}) freshWeather=${weatherFresh}/${results.length} (${percent(weatherRatio)})`,
  );

  if (gaugeRatio < 0.75 || weatherRatio < 0.85) {
    throw new Error(
      `Snapshot quality gate failed: usable gauge ${percent(gaugeRatio)}, fresh weather ${percent(weatherRatio)}. Existing production snapshots were preserved.`,
    );
  }
}

function percent(value: number) {
  return `${Math.round(value * 1000) / 10}%`;
}
