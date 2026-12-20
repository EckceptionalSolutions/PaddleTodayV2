import type { GaugeReading as ApiGauge, WeatherSnapshot } from './index';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface WinterTripEvidence {
  representative: boolean;
  /** No usable current reading from the usual reviewed thermometer at generation time. */
  waterUnavailable?: true;
  /** A geographically matched thermometer can inform caution but cannot clear a restriction. */
  waterUnverified?: true;
  water: WinterWater | null;
  iceObservedAt?: string;
  notices: readonly WinterNotice[];
}

export interface WinterNotice {
  /** An official closure stays in force through its end or until reviewed as reopened. */
  kind?: 'ice' | 'closure';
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
  /** Display detail only. The warning code and suggestion rules stay the same. */
  iceContext?: 'reported' | 'recent-freeze';
  reason: string;
  code: 'ice' | 'closure' | 'water' | 'air' | 'cold-water' | 'possible-ice' | 'stale-water' | 'coverage' | 'past';
  cap: 49 | 74;
  /** Excluded from default suggestions and favorable alerts. */
  exclude: boolean;
  /** Only a reviewed cold-water reading with all other checks clear can opt in. */
  allowColdWaterTrip?: true;
  source?: string;
  evidenceAt?: string;
}

export function winterSuggestionAllowed(winter?: WinterAssessment | null, includeColdWaterTrips = false) {
  return !winter?.exclude || (includeColdWaterTrips && winter.allowColdWaterTrip === true);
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
  if (Array.isArray(series?.values)) {
    const start = Date.parse(series.start);
    series.values.forEach((value, i) => {
      if (typeof value === 'number' && Number.isFinite(value)) points.set(start + i * HOUR, value);
    });
  } else {
    for (const point of Array.isArray(weather?.todayHourly) ? weather.todayHourly : []) {
      if (typeof point?.temperatureF === 'number' && Number.isFinite(point.temperatureF)) points.set(Date.parse(point.time), point.temperatureF);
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

type WinterFlow = Pick<ApiGauge, 'unit' | 'observedAt' | 'current' | 'changePercent24h'>;

function recentThaw(weather: WeatherSnapshot | null, flow: WinterFlow | null | undefined, now: number) {
  const air = weather?.stationTemperature;
  if (!air || !weather?.sustainedThawAt || flow?.unit !== 'cfs') return false;
  const recent = (time: string) => {
    const age = now - Date.parse(time);
    return age >= 0 && age <= 2 * HOUR;
  };
  return recent(weather.sustainedThawAt) && recent(air.time) && recent(flow.observedAt)
    && Number.isFinite(air.value) && air.value >= 40 && Number.isFinite(flow.current) && flow.current > 0
    && flow.changePercent24h != null && Math.abs(flow.changePercent24h) <= 25;
}

export function assessWinterConditions(input: {
  flow?: WinterFlow | null;
  slug: string; accessIds: string[]; notices: readonly WinterNotice[];
  water: WinterWater | null; representative: boolean; waterUnavailable?: true; waterUnverified?: true; iceObservedAt?: string;
  weather: WeatherSnapshot | null; now: number; window: WinterWindow; forecastFresh: boolean;
  /** Limit reuse of the current call to the lifetime of evidence actually used. */
  onExpiry?: (time: number) => void;
}): WinterAssessment | null {
  const { now, water } = input;
  // A station observation is a point in the original outing. Only the
  // remaining hours matter for forecast coverage and access notices.
  const window = { start: Math.max(now, input.window.start), end: input.window.end };
  let possibleIce: WinterAssessment | null = null;
  for (const notice of input.notices) {
    if (!notice.routes.includes(input.slug) || (notice.accessIds && !notice.accessIds.some(id => input.accessIds.includes(id)))) continue;
    if (Date.parse(notice.effectiveAt) >= window.end || (notice.endsAt && Date.parse(notice.endsAt) <= window.start)) continue;
    if (notice.kind === 'closure') {
      return { code: 'closure', cap: 49, exclude: true, reason: 'Official closure at ' + notice.location + '.',
        source: notice.sourceUrl, evidenceAt: notice.effectiveAt };
    }
    if (!notice.reviewAt || Date.parse(notice.reviewAt) > Math.max(window.start, Date.parse(notice.effectiveAt))) {
      return { code: 'ice', cap: 49, exclude: true, reason: 'Ice reported at ' + notice.location + '. Passage blocked. Check river and access conditions.', source: notice.sourceUrl, evidenceAt: notice.effectiveAt };
    }
    possibleIce = { code: 'possible-ice', cap: 74, exclude: true, reason: 'Ice previously reported at ' + notice.location + '. Verify access.', source: notice.sourceUrl, evidenceAt: notice.effectiveAt };
  }
  const status = winterWaterStatus(water, input.representative, now, window.end);
  const value = water?.waterTempF;
  const evidence = { evidenceAt: water?.waterTempObservedAt ?? undefined, source: water?.waterTempSource ?? undefined };
  const air = winterAirCoverage(input.forecastFresh ? input.weather : null, window);
  const observed = Date.parse(input.weather?.stationTemperature?.time ?? '');
  const temperature = input.weather?.stationTemperature?.value;
  const stationFreeze = typeof temperature === 'number' && Number.isFinite(temperature) && temperature <= 32 && observed <= now;
  const freezingObservation = stationFreeze && observed >= input.window.start && now < window.end
    && now - observed <= HOUR && air.minimum > 32;
  if (freezingObservation) input.onExpiry?.(observed + HOUR);
  const airWarning = air.minimum <= 32
    ? 'Freezing air during the trip. Forecast low ' + formatTemperature(air.minimum, 33) + '.'
    : freezingObservation ? 'Freezing air observed during the trip window.' : '';
  const iceTime = Date.parse(input.iceObservedAt ?? '');
  const history = Date.parse(input.weather?.lastObservedFreezeAt ?? '');
  // Older snapshots can contain the station reading without the history field.
  const freezeTime = Math.max(history <= now ? history : -Infinity, stationFreeze ? observed : -Infinity);
  // Either source independently supports the same possible-ice warning.
  const iceUntil = Math.max(iceTime <= now ? iceTime + DAY : -Infinity,
    status !== 'fresh' || input.waterUnverified ? freezeTime + 2 * DAY : -Infinity);
  if (!possibleIce && iceUntil >= window.start) {
    input.onExpiry?.(iceUntil);
    // Describe the evidence without relaxing the cap or either suggestion restriction.
    const reported = iceTime <= now && iceTime + DAY >= window.start;
    const thaw = !reported && status === 'missing' && !input.waterUnavailable && !input.waterUnverified
      && now - freezeTime >= DAY && input.forecastFresh && air.complete && air.minimum >= 40
      && recentThaw(input.weather, input.flow, now);
    possibleIce = { code: 'possible-ice', cap: 74, exclude: true,
      reason: 'Possible ice. Check the channel and both access points before launch.' };
    if (reported) {
      possibleIce.iceContext = 'reported';
      possibleIce.reason = 'Ice reported at the gauge. Check the channel and both access points before launch.';
    } else if (thaw) {
      possibleIce.iceContext = 'recent-freeze';
      possibleIce.reason = 'Recent freeze. Check the launch, channel and landing for ice before you go.';
    }
  }

  const warnings: string[] = [];
  let waterCode: WinterAssessment['code'] | undefined;
  const freshWater = status === 'fresh' && value != null;
  const cold = freshWater && value < 60;
  // Product threshold for proactive picks. The observation alone never closes a reach.
  const severe = cold && value <= 40;
  if (freshWater && value < 65) {
    waterCode = cold ? 'water' : 'cold-water';
    const label = severe ? 'Severe cold-water exposure' : cold ? 'Cold-water exposure' : 'Cold water';
    const temperature = waterTemperatureLabel(value);
    warnings.push(label + ' · ' + temperature + '.'
      + (cold ? ' A capsize can cause cold shock.' : '') + ' Wear immersion protection appropriate for the water.');
  } else if (status === 'stale' && value != null && value < 65) {
    waterCode = 'stale-water';
    warnings.push('Last measured ' + waterTemperatureLabel(value) + ' on ' + evidence.evidenceAt?.slice(0, 10) + '. Recheck water temperature before launch.');
  }
  if (airWarning) warnings.push(airWarning);
  if (input.waterUnverified) {
    warnings.unshift('Water temperature unverified. Confirm locally.');
  } else if (input.waterUnavailable && !waterCode) {
    warnings.push('Current water temperature unavailable at the usual station. Recheck before launch.');
  } else if ((airWarning || possibleIce) && !freshWater) warnings.push('Current water temperature unknown.');
  if (!air.complete) warnings.push('Trip-window air forecast incomplete. Verify temperatures before launch.');
  if (possibleIce) return { ...possibleIce, reason: [possibleIce.reason, ...warnings].join(' ') };
  const incomplete = !air.complete || input.waterUnavailable || input.waterUnverified;
  const code = waterCode ?? (airWarning ? 'air' : incomplete ? 'coverage' : null);
  if (code) {
    const unresolved = incomplete || waterCode === 'stale-water' || Boolean(airWarning && !freshWater);
    return { code, cap: 74, exclude: cold || unresolved, reason: warnings.join(' '),
      ...(cold && !severe && !unresolved && { allowColdWaterTrip: true }),
      ...(waterCode ? evidence : freezingObservation ? { evidenceAt: input.weather?.stationTemperature?.time } : {}) };
  }
  return null;
}

export function waterTemperatureLabel(value: number) {
  if (value > 40 && Number(value.toFixed(1)) === 40) return 'above 40°F';
  return formatTemperature(value, value < 60 ? 60 : 65);
}

function formatTemperature(value: number, upper: number) {
  return value < upper && Number(value.toFixed(1)) >= upper ? 'below ' + upper + '°F' : Number(value.toFixed(1)) + '°F';
}
