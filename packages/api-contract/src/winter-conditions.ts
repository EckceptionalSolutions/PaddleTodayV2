import type { GaugeReading as ApiGauge, WeatherSnapshot } from './index';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface WinterTripEvidence {
  representative: boolean;
  water: WinterWater | null;
  iceObservedAt?: string;
  notices: readonly WinterNotice[];
}

export interface WinterNotice {
  location: string;
  sourceUrl: string;
  effectiveAt: string;
  endsAt?: string;
  /** Omit only for an official closure effective until reopened. */
  reviewAt?: string;
  routes: string[];
  /** For a landing, list the corresponding access IDs on all affected itineraries. */
  accessIds?: string[];
}

export interface WinterWindow { start: number; end: number }
export interface WinterAssessment {
  reason: string;
  code: 'ice' | 'water' | 'air' | 'cold-water' | 'possible-ice' | 'stale-water' | 'coverage' | 'past';
  cap: 49 | 74;
  exclude: boolean;
  source?: string;
  evidenceAt?: string;
}

const localHours = new Map<string, Intl.DateTimeFormat>();
function localHour(time: number, zone: string) {
  let formatter = localHours.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: zone });
    localHours.set(zone, formatter);
  }
  return Number(formatter.format(time));
}

/** Local 10:00–16:00. The second pass resolves offset changes on DST weekends. */
export function winterDayWindow(date: string, zone: string): WinterWindow {
  const noon = Date.parse(date + 'T12:00:00Z');
  let start = noon + (10 - localHour(noon, zone)) * HOUR;
  start += (10 - localHour(start, zone)) * HOUR;
  return { start, end: start + 6 * HOUR };
}

export function winterAirCoverage(weather: WeatherSnapshot | null, window: WinterWindow) {
  const series = weather?.hourlyAir;
  const points = new Map<number, number>();
  if (series) {
    const start = Date.parse(series.start);
    series.values.forEach((value, i) => {
      if (typeof value === 'number' && Number.isFinite(value)) points.set(start + i * HOUR, value);
    });
  } else {
    for (const point of weather?.todayHourly ?? []) {
      if (typeof point.temperatureF === 'number' && Number.isFinite(point.temperatureF)) points.set(Date.parse(point.time), point.temperatureF);
    }
  }
  let covered = 0;
  let minimum = Infinity;
  for (const [time, value] of points) {
    const overlap = Math.min(time + HOUR, window.end) - Math.max(time, window.start);
    if (overlap > 0) {
      covered += overlap;
      minimum = Math.min(value, minimum);
    }
  }
  return { complete: window.end > window.start && covered >= window.end - window.start, minimum };
}

export type WinterWater = Pick<ApiGauge, 'waterTempF' | 'waterTempObservedAt' | 'waterTempSource'>;
export function winterWaterStatus(gauge: WinterWater | null, representative: boolean, now: number, end: number) {
  if (gauge?.waterTempF == null) return 'missing';
  const time = Date.parse(gauge.waterTempObservedAt ?? '');
  if (!Number.isFinite(time) || time > now || !Number.isFinite(gauge.waterTempF) ||
    gauge.waterTempF < 26 || gauge.waterTempF > 120) return 'invalid';
  if (!representative) return 'unreviewed';
  return end - time <= DAY ? 'fresh' : end - time <= 7 * DAY ? 'stale' : 'expired';
}

export function assessWinterConditions(input: {
  slug: string; accessIds: string[]; notices: readonly WinterNotice[];
  water: WinterWater | null; representative: boolean; iceObservedAt?: string;
  weather: WeatherSnapshot | null; now: number; window: WinterWindow; forecastFresh: boolean;
}): WinterAssessment | null {
  const { window, now, water } = input;
  let possibleIce: WinterAssessment | null = null;
  for (const notice of input.notices) {
    if (!notice.routes.includes(input.slug) || (notice.accessIds && !notice.accessIds.some(id => input.accessIds.includes(id)))) continue;
    if (Date.parse(notice.effectiveAt) >= window.end || (notice.endsAt && Date.parse(notice.endsAt) <= window.start)) continue;
    if (!notice.reviewAt || Date.parse(notice.reviewAt) > Math.max(window.start, Date.parse(notice.effectiveAt))) {
      return { code: 'ice', cap: 49, exclude: true, reason: 'Ice blocks ' + notice.location + '.', source: notice.sourceUrl, evidenceAt: notice.effectiveAt };
    }
    possibleIce = { code: 'possible-ice', cap: 74, exclude: true, reason: 'Ice previously reported at ' + notice.location + '. Verify access.', source: notice.sourceUrl, evidenceAt: notice.effectiveAt };
  }
  const status = winterWaterStatus(water, input.representative, now, window.end);
  const value = water?.waterTempF;
  const evidence = { evidenceAt: water?.waterTempObservedAt ?? undefined, source: water?.waterTempSource ?? undefined };
  if (status === 'fresh' && value != null && value < 60) {
    return { code: 'water', cap: 49, exclude: true, reason: 'Water measured ' + formatTemperature(value, 60) + '. Cold-shock risk.', ...evidence };
  }
  const air = winterAirCoverage(input.forecastFresh ? input.weather : null, window);
  if (air.minimum <= 32) return { code: 'air', cap: 49, exclude: true, reason: 'Air forecast to reach ' + formatTemperature(air.minimum, 33) + ' during the trip.' };
  const observed = Date.parse(input.weather?.stationTemperature?.time ?? '');
  const freezingObservation = (input.weather?.stationTemperature?.value ?? Infinity) <= 32 && observed <= now;
  if (freezingObservation && observed >= Math.floor(window.start / HOUR) * HOUR && observed < window.end && window.start <= now && now < window.end && now - observed <= HOUR) {
    return { code: 'air', cap: 49, exclude: true, reason: 'Freezing air observed during the trip window.', evidenceAt: input.weather?.stationTemperature?.time };
  }
  if (possibleIce) return possibleIce;
  const iceTime = Date.parse(input.iceObservedAt ?? '');
  const freezeTime = Date.parse(input.weather?.lastObservedFreezeAt ?? '');
  if ((iceTime <= now && window.end - iceTime <= DAY) || (status !== 'fresh' && freezeTime <= now && window.start - freezeTime <= 2 * DAY)) {
    return { code: 'possible-ice', cap: 74, exclude: true, reason: 'Possible ice. Check the channel and both access points before launch.' };
  }
  if (status === 'stale' && value != null && value < 65) return {
    code: 'stale-water', cap: 74, exclude: true, reason: 'Last measured ' + formatTemperature(value, 65) + ' on ' + evidence.evidenceAt?.slice(0, 10) + '. Recheck water temperature before launch.', ...evidence,
  };
  if (status === 'fresh' && value != null && value < 65) return {
    code: 'cold-water', cap: 74, exclude: !air.complete, reason: 'Water measured ' + formatTemperature(value, 65) + '. Wear a life jacket and a wetsuit or drysuit appropriate for immersion.' + (air.complete ? '' : ' Verify the incomplete air forecast.'), ...evidence,
  };
  if (!air.complete) return { code: 'coverage', cap: 74, exclude: true, reason: 'Trip-window air forecast incomplete. Verify temperatures before launch.' };
  return null;
}

function formatTemperature(value: number, upper: number) {
  return value < upper && Number(value.toFixed(1)) >= upper ? 'below ' + upper + '°F' : Number(value.toFixed(1)) + '°F';
}

