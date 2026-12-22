import { forecastRange } from './scoring/forecast-range';
import { assessWinterConditions, winterDayWindow, winterWaterStatus, type WinterAssessment, type WinterWindow, type WinterTripEvidence } from '@paddletoday/api-contract';
import { discontinuedThermometers, reviewedWaterStations, unverifiedThermometers, winterNotices } from '../data/winter-evidence';
import { addDaysToDateKey, forecastDateKey, upcomingWeekendDateKeys } from './forecast-time';
import type { GaugeReading, River, RiverOutlook, RiverScoreResult, WeatherSnapshot } from './types';
import { WEATHER_STALE_MINUTES } from './weather-freshness';
import { staleMinutesForGaugeProvider } from './source-adapters';

export function winterEnabled(slug: string) {
  const setting = process.env.WINTER_CONDITIONS_ROUTES?.trim();
  return setting === '*' || Boolean(setting?.split(',').some(route => route.trim() === slug));
}

export function winterEvidenceExpired(slug: string, validUntil: string | undefined) {
  return (validUntil !== undefined || winterEnabled(slug)) && !(Date.parse(validUntil ?? '') > Date.now());
}

export type WinterInputs = {
  river: River; gauge: GaugeReading | null; weather: WeatherSnapshot | null; now: number;
  representative?: boolean; accessIds?: string[]; evidence?: WinterTripEvidence;
  onExpiry?: (time: number) => void;
};

export function isReviewedWaterStation(river: River, sourceId: string) {
  const station = river.gaugeSource;
  if (station.provider !== 'usgs' || station.kind !== 'direct' || station.id !== sourceId
    || !/^\d+$/.test(station.siteId) || reviewedWaterStations[river.slug] !== sourceId) return false;

  // A stage series can have a local suffix. The USGS site number and reviewed
  // series ID must both match. Never normalize a different series into the list.
  const site = 'usgs-' + station.siteId;
  return sourceId === site || (sourceId === site + '-stage'
    && station.metric === 'gage_height_ft' && station.unit === 'ft');
}

// The independent feed is from the reviewed primary station, even if flow came
// from another instrument. Cache timestamps can differ between these feeds.
export function winterTripEvidence(args: WinterInputs, independent?: WinterTripEvidence['water']): WinterTripEvidence {
  const station = [args.river.gaugeSource, ...(args.river.fallbackGaugeSources ?? [])].find(source => source.id === args.gauge?.sourceId);
  const water = args.gauge && { waterTempF: args.gauge.waterTempF, waterTempObservedAt: args.gauge.waterTempObservedAt, waterTempSource: station?.detailUrl ?? args.gauge.waterTempSource };
  const representative = args.representative ?? (!!args.gauge && isReviewedWaterStation(args.river, args.gauge.sourceId));
  const observed = (reading: WinterTripEvidence['water']) => {
    if (!reading?.waterTempObservedAt) return -Infinity;
    const status = winterWaterStatus(reading, true, args.now, args.now);
    return status === 'fresh' || status === 'stale' ? Date.parse(reading.waterTempObservedAt) : -Infinity;
  };
  const cachedTime = representative ? observed(water) : -Infinity;
  const independentTime = observed(independent ?? null);
  const primary = args.river.gaugeSource.id;
  const expected = isReviewedWaterStation(args.river, primary) && !discontinuedThermometers.has(primary);
  const uncertain = expected && unverifiedThermometers.has(primary);
  // For an instrument under review, preserve the colder of two current
  // copies. A stale or invalid sample cannot displace a current one.
  const preferColder = independentTime === cachedTime || (uncertain && representative &&
    winterWaterStatus(water, true, args.now, args.now) === 'fresh' &&
    winterWaterStatus(independent ?? null, true, args.now, args.now) === 'fresh');
  const useIndependent = preferColder && independent?.waterTempF !== water?.waterTempF
    ? (independent?.waterTempF ?? Infinity) < (water?.waterTempF ?? Infinity)
    : independentTime > cachedTime;
  const preferred = useIndependent && Number.isFinite(independentTime) ? independent : null;
  const selected = preferred ?? water;
  const reviewed = representative || !!preferred;
  // Judge a reporting gap at collection time. A later trip can outlive a
  // perfectly current observation without indicating a station outage.
  const status = winterWaterStatus(selected, reviewed, args.now, args.now);
  const waterUnverified = uncertain && (status === 'fresh' || status === 'stale');
  // Keep the existing trip-client fallback until calibration is established.
  const waterUnavailable = expected && (uncertain || status !== 'fresh');
  return { water: selected, representative: reviewed, ...(waterUnavailable && { waterUnavailable: true }),
    ...(waterUnverified && { waterUnverified: true }),
    iceObservedAt: station?.kind === 'direct' ? args.gauge?.iceObservedAt : undefined,
    notices: winterNotices.filter(notice => notice.routes.includes(args.river.slug)) };
}

export function assessTripWindow(args: WinterInputs, window: WinterWindow) {
  const age = args.now - Date.parse(args.weather?.observedAt ?? '');
  const endpoints = [args.river.putIn, args.river.takeOut];
  const accessIds = args.accessIds ?? (args.river.accessPoints ?? []).filter(point =>
    endpoints.some(end => end && end.latitude === point.latitude && end.longitude === point.longitude)
  ).map(point => point.id);
  return assessWinterConditions({
    slug: args.river.slug, flow: args.gauge, accessIds, ...(args.evidence ?? winterTripEvidence(args)),
    weather: args.weather, now: args.now, window, onExpiry: args.onExpiry, forecastFresh: age >= -300_000 && age <= WEATHER_STALE_MINUTES * 60_000,
  });
}

export function assessWinterDay(args: WinterInputs, date?: string): WinterAssessment | null {
  const zone = args.weather?.timeZone;
  if (!zone) {
    // The local hour is unknown, but independent water and obstruction evidence still applies.
    const start = date ? Math.max(args.now, Date.parse(date + 'T00:00:00Z')) : args.now;
    const end = date ? Date.parse(date + 'T23:59:59Z') + 12 * 3_600_000 : start + 1;
    return assessTripWindow({ ...args, weather: null }, { start, end });
  }
  const key = date ?? forecastDateKey(new Date(args.now).toISOString(), zone)!;
  const window = winterDayWindow(key, zone);
  if (args.now >= window.end) {
    const remaining = assessTripWindow({ ...args, weather: null }, { start: args.now, end: args.now + 1 });
    if (remaining?.cap === 49) return remaining;
    return { code: 'past', cap: 74, exclude: true, reason: 'The 10 a.m. to 4 p.m. local paddle window has passed. Check the next outlook.' };
  }
  const winter = assessTripWindow(args, window);
  if (winter?.code === 'air' || winter?.code === 'coverage') {
    return { ...winter, reason: winter.reason + ' Assessed window: 10 a.m. to 4 p.m. local time.' };
  }
  return winter;
}

function winterOutlook(args: WinterInputs, outlook: RiverOutlook): RiverOutlook {
  if (outlook.availability !== 'available' || outlook.score == null) return outlook;
  const zone = args.weather?.timeZone;
  const time = new Date(args.now).toISOString();
  const today = forecastDateKey(time, zone)!;
  const weekend = upcomingWeekendDateKeys(time, zone);
  const dates = outlook.id === 'tomorrow' ? [addDaysToDateKey(today, 1)]
    : [weekend?.saturday, weekend?.sunday].filter((day): day is string => !!day && day >= today);
  const conditions = dates.map(date => ({ date, winter: assessWinterDay(args, date) }));
  const first = conditions[0]?.winter;
  const mixed = conditions.some(({ winter }) => winter?.code !== first?.code
    || winter?.exclude !== first?.exclude || winter?.allowColdWaterTrip !== first?.allowColdWaterTrip
    || winter?.reason !== first?.reason);
  if (args.evidence?.waterUnavailable || mixed || conditions.some(day => ['coverage', 'past'].includes(day.winter?.code ?? ''))) {
    return { ...outlook, availability: 'withheld', rating: null, score: null, scoreRange: null, confidence: null,
      direction: 'uncertain', explanation: conditions.map(day => day.date + ' — ' + (day.winter?.reason ?? 'No winter cap indicated.')).join(' ') };
  }
  if (!first) return outlook;
  const score = Math.min(outlook.score, first.cap);
  const range = outlook.scoreRange;
  return { ...outlook, winter: first, score, rating: ratingForScore(score),
    scoreRange: range && range.max > first.cap ? forecastRange(score, range.max - range.min, first.cap, true) : range,
    explanation: first.reason + ' ' + outlook.explanation };
}

export function applyWinterRating(result: RiverScoreResult, evidence: WinterTripEvidence, independentIce?: string): RiverScoreResult {
  const args = { river: result.river, gauge: result.gauge, weather: result.weather, now: Date.parse(result.generatedAt) };
  // Compare instants across cache formats. A future or malformed report
  // cannot displace a valid observation from the other read.
  if (independentIce || evidence.iceObservedAt) {
    const latest = Math.max(...[independentIce, evidence.iceObservedAt]
      .map(stamp => Date.parse(stamp ?? '')).filter(time => time <= args.now));
    evidence = { ...evidence, iceObservedAt: Number.isFinite(latest) ? new Date(latest).toISOString() : undefined };
  }
  const expiries = [args.now + 2 * 3_600_000];
  for (const time of [Date.parse(evidence.water?.waterTempObservedAt ?? '') + 24 * 3_600_000,
    Date.parse(evidence.water?.waterTempObservedAt ?? '') + 7 * 24 * 3_600_000,
    Date.parse(args.gauge?.observedAt ?? '') + staleMinutesForGaugeProvider(args.river.gaugeSource.provider) * 60_000,
    Date.parse(args.weather?.observedAt ?? '') + WEATHER_STALE_MINUTES * 60_000]) {
    // An observation can meet the inclusive age limit at generation. It has
    // no remaining lifetime, so it cannot authorize another two hours.
    if (time >= args.now) expiries.push(time);
  }
  // A notice transition at generation is already reflected in this assessment.
  for (const time of evidence.notices.flatMap(n => [n.effectiveAt, n.reviewAt, n.endsAt].map(t => Date.parse(t ?? '')))) {
    if (time > args.now) expiries.push(time);
  }
  if (args.weather?.timeZone) {
    const date = forecastDateKey(result.generatedAt, args.weather.timeZone)!;
    const end = winterDayWindow(date, args.weather.timeZone).end;
    if (end > args.now) expiries.push(end);
  }
  const inputs = { ...args, evidence };
  const outlooks = result.outlooks.map(outlook => winterOutlook(inputs, outlook));
  const winter = assessWinterDay({ ...inputs, onExpiry: time => expiries.push(time) });
  const winterValidUntil = new Date(Math.min(...expiries)).toISOString();
  if (!winter) return { ...result, winterValidUntil, winterTrip: evidence, outlooks };
  const score = Math.min(result.score, winter.cap);
  const rating = ratingForScore(score);
  let readiness = result.readiness;
  if (readiness.status !== 'withheld') {
    if (winter.cap === 49) readiness = { status: 'skip', label: 'Skip', reason: winter.reason };
    else if (readiness.status !== 'skip') {
      // Keep an independent No-go visible even if a thermometer also went offline.
      readiness = evidence.waterUnavailable && rating !== 'No-go'
        ? { status: 'withheld', label: 'Withheld', reason: winter.reason }
        : { status: 'verify', label: 'Verify', reason: winter.reason };
    }
  }
  // A winter advisory cannot erase an independent weather, station or release check.
  const preserve = result.readiness.reviewRequired || result.readiness.status === 'withheld'
    || (result.readiness.status === 'skip' && winter.cap > 49);
  const lead = preserve ? result.readiness.reason + ' ' : '';
  if (result.readiness.reviewRequired && readiness.status === 'verify') {
    readiness = { ...readiness, reviewRequired: true, reason: lead + winter.reason };
  }
  return { ...result, winterValidUntil, winterTrip: evidence, winter, outlooks, score, rating, readiness, explanation: lead + winter.reason,
    checklist: result.checklist.map(item => {
      if (!item.label.toLowerCase().includes('weather') || (item.status === 'skip' && winter.cap > 49) || result.readiness.reviewRequired || result.readiness.status === 'withheld') return item;
      return { ...item, status: winter.cap === 49 ? 'skip' : 'watch', detail: winter.reason };
    }),
    scoreBreakdown: { ...result.scoreBreakdown, finalScore: score, capReasons: [...result.scoreBreakdown.capReasons, winter.reason] } };
}

export function ratingForScore(score: number) {
  if (score >= 90) return 'Strong';
  if (score >= 75) return 'Good';
  if (score >= 50) return 'Fair';
  return 'No-go';
}
