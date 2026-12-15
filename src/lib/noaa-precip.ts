import { fetchJson } from './http';
import { reportWeatherFailure } from './weather-error-logging';

type MrmsSampleResponse = {
  samples?: Array<{
    value?: string;
  }>;
};

const MRMS_IMAGE_SERVER =
  'https://mapservices.weather.noaa.gov/raster/rest/services/obs/mrms_qpe/ImageServer/getSamples';
const MILLIMETERS_PER_INCH = 25.4;

export async function fetchRecentRainTotals(latitude: number, longitude: number, attemptMs = 10_000): Promise<{
  recentRain24hIn: number | null;
  recentRain72hIn: number | null;
  rainfallSource: string | null;
}> {
  const [day, threeDays] = await Promise.allSettled([
    sampleMrmsTotal(latitude, longitude, 'conus_QPE_24H', attemptMs),
    sampleMrmsTotal(latitude, longitude, 'conus_QPE_72H', attemptMs),
  ]);

  const recentRain24hIn = day.status === 'fulfilled' ? day.value : null;
  const recentRain72hIn = threeDays.status === 'fulfilled' ? threeDays.value : null;
  const hasRainData = recentRain24hIn !== null || recentRain72hIn !== null;
  const failure = [day, threeDays].find(result => result.status === 'rejected');
  if (failure) {
    // Let the weather caller report a complete failure once per location.
    if (!hasRainData) throw failure.reason;
    reportWeatherFailure('noaa-precip-partial', '', failure.reason);
  }

  return {
    recentRain24hIn,
    recentRain72hIn,
    rainfallSource: hasRainData ? 'NOAA MRMS QPE' : null,
  };
}

async function sampleMrmsTotal(
  latitude: number,
  longitude: number,
  layerName: string,
  timeoutMs: number,
): Promise<number | null> {
  const url = new URL(MRMS_IMAGE_SERVER);
  url.searchParams.set('f', 'json');
  url.searchParams.set(
    'geometry',
    JSON.stringify({
      x: longitude,
      y: latitude,
      spatialReference: { wkid: 4326 },
    })
  );
  url.searchParams.set('geometryType', 'esriGeometryPoint');
  url.searchParams.set('returnFirstValueOnly', 'true');
  url.searchParams.set(
    'mosaicRule',
    JSON.stringify({
      where: `name = '${layerName}'`,
    })
  );

  const data = await fetchJson<MrmsSampleResponse>(url.toString(), {
    timeoutMs,
    retries: 2,
  });

  const sample = data.samples?.[0]?.value;
  if (sample == null || String(sample).trim() === '') return null;
  const rawValue = Number(sample);
  if (!Number.isFinite(rawValue)) {
    return null;
  }

  return convertMrmsSampleToInches(rawValue);
}

export function convertMrmsSampleToInches(rawValue: number): number {
  // NOAA's MRMS QPE image service description is written in inches, but the
  // sampled pixel values behave like native MRMS millimeters when queried
  // directly from getSamples. Convert here so downstream code stays in inches.
  return rawValue / MILLIMETERS_PER_INCH;
}
