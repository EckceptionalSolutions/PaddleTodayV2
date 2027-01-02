import { fetchJson } from './http';
import { remember } from './server-cache';
import { reportWeatherFailure } from './weather-error-logging';
import { WEATHER_STALE_MINUTES } from './weather-freshness';
import {
  addDaysToDateKey,
  forecastDateKey,
  formatForecastDateKey,
  formatForecastHourLabel,
  upcomingWeekendDateKeys,
} from './forecast-time';
import type { ForecastWindow, HourlyWeatherPoint, WeatherSnapshot } from './types';

const NWS_HEADERS = {
  'User-Agent': 'PaddleToday/1.0 (hello@paddletoday.com)',
  Accept: 'application/geo+json',
};

type NwsPointResponse = {
  properties?: {
    forecastHourly?: string;
    forecastGridData?: string;
    observationStations?: string;
    timeZone?: string;
  };
};

type NwsPeriod = {
  startTime?: string;
  endTime?: string;
  temperature?: number;
  temperatureUnit?: string;
  probabilityOfPrecipitation?: {
    value?: number | null;
  };
  windSpeed?: string;
  windDirection?: string;
  icon?: string;
  shortForecast?: string;
  isDaytime?: boolean;
};

type NwsHourlyResponse = {
  properties?: {
    periods?: NwsPeriod[];
  };
};

type NwsGridValue = {
  validTime?: string;
  value?: number | null;
};

type NwsGridDataResponse = {
  properties?: {
    probabilityOfPrecipitation?: {
      values?: NwsGridValue[];
    };
    quantitativePrecipitation?: {
      values?: NwsGridValue[];
    };
    windGust?: {
      values?: NwsGridValue[];
    };
  };
};

type NwsStationCollection = {
  features?: Array<{
    properties?: {
      stationIdentifier?: string;
    };
  }>;
};

// The worker reads this side channel after publication. No station metadata
// or experimental evidence is attached to the shared weather contract.
type AirStudy = { stationId: string; graceThawAt?: string };
let airStudy: WeakMap<object, AirStudy> | undefined;
export function trackStationHistory(enabled: boolean) {
  airStudy = enabled ? new WeakMap() : undefined;
}
export function airStudyEvidence(weather: WeatherSnapshot | null) {
  return weather?.hourlyAir && airStudy?.get(weather.hourlyAir);
}

type NwsObservationResponse = {
  study?: AirStudy;
  lastObservedFreezeAt?: string;
  sustainedThawAt?: string;
  thermometer?: WeatherSnapshot['stationTemperature'];
  properties?: {
    timestamp?: string;
    textDescription?: string;
    temperature?: { value?: number | null; unitCode?: string; qualityControl?: string };
    windSpeed?: { value?: number | null; unitCode?: string };
    windGust?: { value?: number | null; unitCode?: string };
  };
};

// Neighboring routes can resolve to the same grid or observation station.
// Keep large grid payloads in a small separate cache from station observations.
function fetchNwsResource<T>(url: string, kind: 'hourly' | 'grid' | 'stations' | 'observation') {
  return remember<T>({
    namespace: `nws-${kind}`,
    key: url,
    ttlMs: 10 * 60_000,
    staleWhileErrorMs: 0,
    maxEntries: kind === 'observation' ? 1024 : 64,
    load: () => fetchJson<T>(url, { timeoutMs: 10_000, retries: 2, headers: NWS_HEADERS }),
  });
}

// Keep the report time (which may differ from the thermometer) and exact
// forecast intervals across the rain merge, out of the public snapshot.
const stationInputs = new WeakMap<HourlyWeatherPoint[], {
  timestamp: string;
  wind: number | null;
  gust: number | null;
  description?: string;
  ends: number[];
}>();

export function weatherAtScoring(weather: WeatherSnapshot | null, now: number): WeatherSnapshot | null {
  const cutoff = now - WEATHER_STALE_MINUTES * 60_000;
  if (!weather?.observedAt || Date.parse(weather.observedAt) >= cutoff) return weather;
  const report = stationInputs.get(weather.todayHourly);
  if (!report) return weather;

  // An observation can expire during the catalog sweep. Only fall back if
  // the original NWS period covers scoring time. Never re-date a reading.
  const hour = weather.todayHourly.find((point, index) =>
    Date.parse(point.time) <= now && now < report.ends[index]);
  if (!hour || hour.temperatureF == null) return weather;
  const station = Date.parse(report.timestamp) >= cutoff ? report : undefined;
  const windMph = station?.wind ?? hour.windMph;
  if (windMph == null) return weather;
  return {
    ...weather,
    stationTemperature: undefined,
    observedAt: station?.timestamp ?? hour.time,
    temperatureF: hour.temperatureF,
    windMph,
    gustMph: station?.gust ?? hour.windGustMph ?? null,
    conditionLabel: station?.description ?? hour.conditionLabel,
    precipitationProbabilityNow: hour.precipProbability,
    weatherSource: station ? 'NWS forecast + station observation' : 'NWS forecast',
  };
}

export async function fetchNwsWeatherSnapshot(
  latitude: number,
  longitude: number,
  winter = false,
): Promise<WeatherSnapshot | null> {
  // The points service redirects higher-precision coordinates to four decimal places.
  const coordinates = `${Number(latitude.toFixed(4))},${Number(longitude.toFixed(4))}`;
  const point = await fetchJson<NwsPointResponse>(`https://api.weather.gov/points/${coordinates}`, {
    timeoutMs: 10_000,
    retries: 2,
    headers: NWS_HEADERS,
  });

  const forecastHourlyUrl = point.properties?.forecastHourly;
  const forecastGridDataUrl = point.properties?.forecastGridData;
  const observationStationsUrl = point.properties?.observationStations;
  if (!forecastHourlyUrl) {
    return null;
  }

  const [hourly, gridData, latestObservation] = await Promise.all([
    fetchNwsResource<NwsHourlyResponse>(forecastHourlyUrl, 'hourly'),
    forecastGridDataUrl ? fetchNwsResource<NwsGridDataResponse>(forecastGridDataUrl, 'grid').catch((error): NwsGridDataResponse => {
      reportWeatherFailure('nws-grid', `${latitude},${longitude}`, error);
      return {};
    }) : Promise.resolve<NwsGridDataResponse>({}),
    fetchLatestObservation(observationStationsUrl, winter),
  ]);

  const now = Date.now();
  const allPeriods = Array.isArray(hourly.properties?.periods) ? hourly.properties.periods : [];
  const upcomingPeriods = allPeriods.filter((period) =>
    typeof period.endTime === 'string' && Date.parse(period.endTime) > now
  );
  // NWS can include elapsed hours. Keep an old forecast's original timestamp
  // when no upcoming hours remain, so a fetch never makes old data look fresh.
  const periods = upcomingPeriods.length > 0 ? upcomingPeriods : allPeriods;
  if (periods.length === 0) {
    return null;
  }

  const nowPeriod = periods[0];
  const forecastTimeZone = point.properties?.timeZone ?? null;
  const forecastReferenceTime = nowPeriod.startTime ?? new Date().toISOString();
  const stationTimestamp = latestObservation?.properties?.timestamp;
  const stationAgeMs = typeof stationTimestamp === 'string' ? now - Date.parse(stationTimestamp) : NaN;
  // A delayed observation must not override the current forecast's values or
  // timestamp. Allow five minutes of clock skew, but reject bad future dates.
  const observationProps = Number.isFinite(stationAgeMs) &&
    stationAgeMs >= -5 * 60_000 && stationAgeMs <= WEATHER_STALE_MINUTES * 60_000
    ? latestObservation?.properties
    : undefined;
  // Wind and temperature may come from different reports at this station.
  // Never extend either report's lifetime using the other timestamp.
  const reading = latestObservation?.thermometer;
  const thermometer = reading && now - Date.parse(reading.time) <= WEATHER_STALE_MINUTES * 60_000 ? reading : undefined;
  const observedAt = observationProps?.timestamp
    ? thermometer?.time ?? observationProps.timestamp : nowPeriod.startTime ?? null;
  const observationTempF = thermometer?.value ?? convertTemperatureToF(
    observationProps?.temperature?.value ?? null,
    observationProps?.temperature?.unitCode ?? null
  );
  const observationWindMph = convertSpeedToMph(
    observationProps?.windSpeed?.value ?? null,
    observationProps?.windSpeed?.unitCode ?? null
  );
  const observationGustMph = convertSpeedToMph(
    observationProps?.windGust?.value ?? null,
    observationProps?.windGust?.unitCode ?? null
  );
  const weatherSource = observationProps?.timestamp
    ? 'NWS forecast + station observation'
    : 'NWS forecast';

  const gridGusts = gridData.properties?.windGust?.values;
  const forecastGusts = Array.isArray(gridGusts) ? gridGusts : [];
  const hourlyPoints = buildHourlyForecastPoints({
    periods,
    timeZone: forecastTimeZone,
    referenceTime: forecastReferenceTime,
    precipitationValues: Array.isArray(gridData.properties?.probabilityOfPrecipitation?.values)
      ? gridData.properties?.probabilityOfPrecipitation?.values ?? []
      : [],
    precipitationAmounts: Array.isArray(gridData.properties?.quantitativePrecipitation?.values)
      ? gridData.properties?.quantitativePrecipitation?.values ?? []
      : [],
    gustValues: forecastGusts,
  });

  const next12h = hourlyPoints.slice(0, 12);
  const temperatures = next12h.map(point => point.temperatureF)
    .filter((value): value is number => value != null && Number.isFinite(value));
  const precipProbabilities = next12h
    .map((point) => point.precipProbability)
    .filter((value): value is number => typeof value === 'number');
  const precipAmounts = next12h
    .map((point) => point.precipitationIn)
    .filter((value): value is number => typeof value === 'number');
  const windValues = next12h
    .map((point) => point.windMph)
    .filter((value): value is number => typeof value === 'number');
  const gustValues = next12h
    .map((point) => point.windGustMph)
    .filter((value): value is number => typeof value === 'number');

  const firstRainHour =
    next12h.find((point) => {
      const probability = point.precipProbability ?? 0;
      const amount = point.precipitationIn ?? 0;
      return probability >= 40 || amount >= 0.01 || /(rain|showers|storm|snow)/i.test(point.conditionLabel ?? '');
    }) ?? null;

  const nowTempF =
    observationTempF ??
    (typeof nowPeriod.temperature === 'number' && nowPeriod.temperatureUnit === 'F'
      ? nowPeriod.temperature
      : null);
  const nowWindMph = observationWindMph ?? parseWindSpeedMph(nowPeriod.windSpeed);

  const nowPrecipitationProbability =
    typeof nowPeriod.probabilityOfPrecipitation?.value === 'number'
      ? nowPeriod.probabilityOfPrecipitation.value
      : next12h[0]?.precipProbability ?? null;

  const stationTemperature = thermometer ?? (observationTempF != null && observationProps?.timestamp
    ? { value: observationTempF, time: observationProps.timestamp } : undefined);
  const todayHourly = hourlyPoints.slice(0, 8);
  if (observationProps?.timestamp) {
    stationInputs.set(todayHourly, {
      timestamp: observationProps.timestamp, wind: observationWindMph, gust: observationGustMph,
      description: observationProps.textDescription,
      ends: todayHourly.map(point => Date.parse(periods.find(p => p.startTime === point.time)?.endTime ?? '')),
    });
  }
  const hourlyAir = winter ? compactAirForecast(periods) : undefined;
  if (hourlyAir && latestObservation?.study) airStudy?.set(hourlyAir, latestObservation.study);
  return {
    hourlyAir,
    stationTemperature,
    sustainedThawAt: latestObservation?.sustainedThawAt,
    lastObservedFreezeAt: latestObservation?.lastObservedFreezeAt ?? (stationTemperature && stationTemperature.value <= 32 && stationAgeMs >= 0 ? stationTemperature.time : undefined),
    timeZone: forecastTimeZone,
    observedAt,
    temperatureF: nowTempF,
    windMph: nowWindMph,
    gustMph: observationGustMph ?? next12h[0]?.windGustMph ?? null,
    currentPrecipitationIn: null,
    next12hPrecipProbabilityMax: precipProbabilities.length > 0 ? Math.max(...precipProbabilities) : null,
    next12hPrecipitationIn: precipAmounts.length > 0 ? sum(precipAmounts) : null,
    next12hPrecipStartsInHours: firstRainHour
      ? Math.max(0, Math.round((new Date(firstRainHour.time).getTime() - now) / 3_600_000))
      : null,
    next12hTemperatureHighF: temperatures.length ? Math.max(...temperatures) : null,
    next12hGustMphMax: gustValues.length ? Math.max(...gustValues) : null,
    next12hWindMphMax: windValues.length > 0 ? Math.max(...windValues) : nowWindMph,
    next12hStormRisk: next12h.some((point) => /(storm|thunder)/i.test(point.conditionLabel ?? '')),
    weatherCode: null,
    conditionLabel: observationProps?.textDescription ?? nowPeriod.shortForecast ?? null,
    todayHourly,
    tomorrow: buildTomorrowWindow(periods, forecastReferenceTime, forecastTimeZone, forecastGusts),
    weekend: buildWeekendWindow(periods, forecastReferenceTime, forecastTimeZone, forecastGusts),
    recentRain24hIn: null,
    recentRain72hIn: null,
    precipitationProbabilityNow: nowPrecipitationProbability,
    rainTimingLabel: computeRainTimingLabel(firstRainHour, nowPeriod),
    weatherSource,
    rainfallSource: null,
    waterTempSource: null,
  };
}

async function fetchLatestObservation(observationStationsUrl: string | undefined, winter: boolean) {
  if (!observationStationsUrl) {
    return null;
  }

  const stations = await fetchNwsResource<NwsStationCollection>(observationStationsUrl, 'stations').catch(() => null);
  if (!stations) {
    return null;
  }
  const stationId = stations.features?.[0]?.properties?.stationIdentifier;
  if (!stationId) {
    return null;
  }

  const latest = () => fetchNwsResource<NwsObservationResponse>(
    `https://api.weather.gov/stations/${stationId}/observations/latest`,
    'observation'
  ).catch(() => null);
  if (!winter) return latest();

  // Cache only the derived fields and the most recent report.
  const history = await remember<NwsObservationResponse>({
    namespace: 'nws-winter-evidence', key: stationId, ttlMs: 600_000, maxEntries: 1024, staleWhileErrorMs: 0,
    load: async () => {
      const now = Date.now();
      const from = new Date(now - 48 * 3_600_000).toISOString();
      const url = new URL(`https://api.weather.gov/stations/${stationId}/observations`);
      url.search = new URLSearchParams({ start: from, limit: '500' }).toString();
      const response = await fetchJson<{ features?: NwsObservationResponse[] }>(url.href, {
        timeoutMs: 10_000, retries: 1, headers: NWS_HEADERS,
      });
      return stationEvidence(response.features ?? [], now, undefined, airStudy ? stationId : undefined);
    },
  }).catch((): NwsObservationResponse => ({ study: { stationId } }));
  const now = Date.now();
  if (history.thermometer && now - Date.parse(history.thermometer.time) <= WEATHER_STALE_MINUTES * 60_000) {
    return stationEvidence([], now, history);
  }
  const fallback = await latest();
  return stationEvidence(fallback ? [fallback] : [], Date.now(), history);
}

// Keep the newest report, usable temperature and freeze independently. An
// older temperature can document a freeze without replacing live weather.
function stationEvidence(rows: NwsObservationResponse[], now: number, prior?: NwsObservationResponse, stationId?: string): NwsObservationResponse {
  const recent = (time?: string) => {
    const t = Date.parse(time ?? '');
    return t <= now && now - t <= 48 * 3_600_000 ? t : -Infinity;
  };
  let properties = prior?.properties;
  let thermometer = prior?.thermometer;
  let lastObservedFreezeAt = prior?.lastObservedFreezeAt;
  const temperatures: { time: number; value: number }[] = [];
  for (const row of rows) {
    const time = row.properties?.timestamp;
    const t = recent(time);
    if (!time || !Number.isFinite(t)) continue;
    if (t > recent(properties?.timestamp)) properties = row.properties;
    const temp = row.properties?.temperature;
    const value = convertTemperatureToF(temp?.value ?? null, temp?.unitCode ?? null);
    if (value == null) continue;
    if (temp?.qualityControl !== 'X') temperatures.push({ time: t, value });
    const previous = recent(thermometer?.time);
    if (!thermometer || t > previous || (t === previous && value < thermometer.value)) thermometer = { time, value };
    if (value <= 32 && t > recent(lastObservedFreezeAt)) lastObservedFreezeAt = time;
  }
  // A latest-only fallback can't establish a thaw or extend the cached history.
  let sustainedThawAt = prior?.sustainedThawAt;
  if (rows.length) {
    sustainedThawAt = !prior && lastObservedFreezeAt && hasSustainedThaw(temperatures, now)
      ? new Date(now).toISOString() : undefined;
  }
  let study = prior?.study;
  if (stationId) {
    const graceThawAt = sustainedThawAt ?? (lastObservedFreezeAt && hasSustainedThaw(temperatures, now, 135)
      ? new Date(now).toISOString() : undefined);
    study = { stationId, graceThawAt };
  } else if (rows.length && study) {
    study = { stationId: study.stationId }; // A latest-only fallback cannot establish either thaw.
  }
  return { properties, thermometer, sustainedThawAt, study,
    lastObservedFreezeAt: Number.isFinite(recent(lastObservedFreezeAt)) ? lastObservedFreezeAt : undefined };
}

// Summarize the same 48 hours already fetched for winter warnings. Keep
// the usual possible-ice message if the freeze was prolonged or data are sparse.
function hasSustainedThaw(samples: { time: number; value: number }[], now: number, newestMinutes = 120) {
  const hour = 3_600_000;
  let previous: number | undefined;
  const freezingHours = new Set<number>();
  for (const { time, value } of samples.sort((a, b) => b.time - a.time)) {
    // Only the gap to the newest sample varies. Even if it equals now,
    // every subsequent interval is still limited to two hours.
    const gap = previous == null ? now - time > newestMinutes * 60_000 : previous - time > 2 * hour;
    if (gap || value < 28 || (now - time <= 24 * hour && value < 40)) return false;
    // Anchor each observation to its UTC clock hour. A later refresh must
    // not regroup the same freeze as the 48-hour window advances.
    if (value <= 32) freezingHours.add(Math.floor(time / hour));
    previous = time;
  }
  return previous != null && now - previous >= 46 * hour && freezingHours.size > 0 && freezingHours.size <= 6;
}

function buildHourlyForecastPoints(args: {
  periods: NwsPeriod[];
  timeZone: string | null;
  referenceTime: string;
  precipitationValues: NwsGridValue[];
  precipitationAmounts: NwsGridValue[];
  gustValues: NwsGridValue[];
}): HourlyWeatherPoint[] {
  return args.periods
    .filter((period): period is NwsPeriod & { startTime: string } => typeof period.startTime === 'string')
    .slice(0, 12)
    .map((period) => {
      const timestamp = period.startTime;
      return {
        time: timestamp,
        label: formatForecastHourLabel(timestamp, {
          timeZone: args.timeZone,
          referenceTime: args.referenceTime,
        }),
        isDaytime: typeof period.isDaytime === 'boolean' ? period.isDaytime : null,
        temperatureF:
          typeof period.temperature === 'number' && period.temperatureUnit === 'F' ? period.temperature : null,
        windMph: parseWindSpeedMph(period.windSpeed),
        windGustMph: valueAtTime(args.gustValues, timestamp, convertKmToMph),
        precipProbability:
          typeof period.probabilityOfPrecipitation?.value === 'number'
            ? period.probabilityOfPrecipitation.value
            : valueAtTime(args.precipitationValues, timestamp),
        precipitationIn: valueAtTime(args.precipitationAmounts, timestamp, convertMmToInches),
        weatherCode: null,
        conditionLabel: period.shortForecast ?? null,
      };
    });
}

function compactAirForecast(periods: NwsPeriod[]): WeatherSnapshot['hourlyAir'] {
  const start = Date.parse(periods[0]?.startTime ?? '');
  if (!Number.isFinite(start)) return undefined;
  const values: Array<number | null> = [];
  for (const period of periods) {
    const index = (Date.parse(period.startTime ?? '') - start) / 3_600_000;
    if (!Number.isInteger(index) || index < 0 || index >= 168 || period.temperature == null) continue;
    const value = period.temperatureUnit === 'F' ? period.temperature
      : period.temperatureUnit === 'C' ? period.temperature * 9 / 5 + 32 : null;
    if (value != null && Number.isFinite(value)) values[index] = value;
  }
  return { start: new Date(start).toISOString(), values: Array.from(values, value => value ?? null) };
}

function buildTomorrowWindow(
  periods: NwsPeriod[],
  referenceTime: string,
  timeZone: string | null,
  gustValues: NwsGridValue[],
): ForecastWindow | null {
  const referenceDateKey = forecastDateKey(referenceTime, timeZone);
  if (!referenceDateKey) {
    return null;
  }
  const tomorrowDateKey = addDaysToDateKey(referenceDateKey, 1);
  const tomorrowPeriods = periods.filter((period) => {
    return typeof period.startTime === 'string' &&
      forecastDateKey(period.startTime, timeZone) === tomorrowDateKey;
  });

  return buildForecastWindow('Tomorrow', tomorrowPeriods, gustValues);
}

export function buildWeekendWindow(
  periods: NwsPeriod[],
  referenceTime: string,
  timeZone: string | null,
  gustValues: NwsGridValue[],
): ForecastWindow | null {
  const weekend = upcomingWeekendDateKeys(referenceTime, timeZone);
  if (!weekend) {
    return null;
  }
  const weekendPeriods = periods.filter((period) => {
    if (typeof period.startTime !== 'string') {
      return false;
    }
    const dateKey = forecastDateKey(period.startTime, timeZone);
    return dateKey === weekend.saturday || dateKey === weekend.sunday;
  });

  const window = buildForecastWindow(
    `Weekend (${formatForecastDateKey(weekend.saturday)}-${formatForecastDateKey(weekend.sunday)})`,
    weekendPeriods, gustValues
  );
  if (!window) return null;
  // Split the same hourly periods by the river's calendar date. Never assign
  // a weekend maximum to a day with no forecast coverage.
  window.days = [weekend.saturday, weekend.sunday].map(date => {
    const hours = weekendPeriods.filter(period => forecastDateKey(period.startTime!, timeZone) === date);
    const day = buildForecastWindow(date, hours, gustValues);
    return { date, hours: hours.length, rain: day?.precipProbabilityMax ?? null, wind: day?.windMphMax ?? null,
      gust: day?.gustMphMax ?? null, storm: day?.stormRisk ?? false };
  });
  return window;
}

function buildForecastWindow(label: string, periods: NwsPeriod[], gustValues: NwsGridValue[]): ForecastWindow | null {
  if (periods.length === 0) {
    return null;
  }

  const precip = periods
    .map((period) => period.probabilityOfPrecipitation?.value)
    .filter((value): value is number => typeof value === 'number');
  const temperatures = periods
    .map((period) => (typeof period.temperature === 'number' && period.temperatureUnit === 'F' ? period.temperature : null))
    .filter((value): value is number => typeof value === 'number');
  const gusts = periods.map(period => period.startTime ? valueAtTime(gustValues, period.startTime, convertKmToMph) : null)
    .filter((value): value is number => value != null && Number.isFinite(value));
  const winds = periods
    .map((period) => parseWindSpeedMph(period.windSpeed))
    .filter((value): value is number => typeof value === 'number');

  return {
    label,
    startDate: periods[0]?.startTime?.slice(0, 10) ?? null,
    endDate: periods.at(-1)?.endTime?.slice(0, 10) ?? periods.at(-1)?.startTime?.slice(0, 10) ?? null,
    precipProbabilityMax: precip.length > 0 ? Math.max(...precip) : null,
    precipitationIn: null,
    gustMphMax: gusts.length ? Math.max(...gusts) : null,
    windMphMax: winds.length > 0 ? Math.max(...winds) : null,
    stormRisk: periods.some((period) => /(storm|thunder)/i.test(period.shortForecast ?? '')),
    weatherCode: null,
    temperatureHighF: temperatures.length > 0 ? Math.max(...temperatures) : null,
    temperatureLowF: temperatures.length > 0 ? Math.min(...temperatures) : null,
  };
}

function valueAtTime(
  values: NwsGridValue[],
  timestamp: string,
  transform: (value: number) => number = (value) => value
): number | null {
  const target = new Date(timestamp).getTime();
  for (const entry of values) {
    const bounds = parseValidTime(entry.validTime);
    if (!bounds || bounds.start > target || bounds.end <= target) {
      continue;
    }

    if (typeof entry.value === 'number' && Number.isFinite(entry.value)) {
      return transform(entry.value);
    }
  }

  return null;
}

function parseValidTime(value: string | undefined): { start: number; end: number } | null {
  if (!value) {
    return null;
  }

  const [startRaw, durationRaw] = value.split('/');
  const start = new Date(startRaw).getTime();
  if (!Number.isFinite(start)) {
    return null;
  }

  const hoursMatch = durationRaw?.match(/PT(?:(\d+)H)?(?:(\d+)M)?/i);
  const daysMatch = durationRaw?.match(/P(?:(\d+)D)?(?:T(?:(\d+)H)?)?/i);
  if (!hoursMatch && !daysMatch) {
    return null;
  }

  const days = Number(daysMatch?.[1] ?? 0);
  const hours = Number(hoursMatch?.[1] ?? daysMatch?.[2] ?? 0);
  const minutes = Number(hoursMatch?.[2] ?? 0);
  const durationMs = (((days * 24) + hours) * 60 + minutes) * 60 * 1000;
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return null;
  }

  return {
    start,
    end: start + durationMs,
  };
}

function parseWindSpeedMph(raw: string | undefined): number | null {
  if (!raw) {
    return null;
  }

  const matches = [...raw.matchAll(/(\d+(?:\.\d+)?)/g)].map((match) => Number(match[1]));
  if (matches.length === 0) {
    return null;
  }

  return Math.max(...matches);
}

function computeRainTimingLabel(firstRainHour: HourlyWeatherPoint | null, nowPeriod: NwsPeriod): WeatherSnapshot['rainTimingLabel'] {
  if (!firstRainHour) {
    return 'None';
  }

  const hoursUntil = Math.max(
    0,
    Math.round((new Date(firstRainHour.time).getTime() - new Date(nowPeriod.startTime ?? firstRainHour.time).getTime()) / 3_600_000)
  );

  if (hoursUntil <= 1) return 'Imminent';
  if (hoursUntil <= 4) return 'Next few hours';
  return 'Later today';
}

function convertTemperatureToF(value: number | null, unitCode: string | null): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  if (unitCode?.includes('degC')) {
    return (value * 9) / 5 + 32;
  }
  if (unitCode?.includes('degF')) {
    return value;
  }
  return null;
}

function convertSpeedToMph(value: number | null, unitCode: string | null): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  if (unitCode?.includes('km_h-1')) {
    return convertKmToMph(value);
  }
  if (unitCode?.includes('m_s-1')) {
    return value * 2.23694;
  }
  return value;
}

function convertMmToInches(value: number): number {
  return value / 25.4;
}

function convertKmToMph(value: number): number {
  return value * 0.621371;
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}
