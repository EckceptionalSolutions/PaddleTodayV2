import type {
  ConfidenceLabel, ConfidenceResult, DataFreshness, GaugeReading, LiveDataStatus, River,
  WeatherSnapshot,
} from '../types';
import { staleMinutesForGaugeProvider } from '../source-adapters';
import { WEATHER_STALE_MINUTES } from '../weather-freshness';
import { clamp } from './breakdown';

export function computeConfidence(args: {
  river: River;
  gauge: GaugeReading | null;
  weather: WeatherSnapshot | null;
  liveData: LiveDataStatus;
}): ConfidenceResult {
  let score = 0.2;
  const reasons: string[] = [];
  const warnings: string[] = [];

  const activeGaugeSource = args.gauge
    ? [args.river.gaugeSource, ...(args.river.fallbackGaugeSources ?? [])].find((source) => source.id === args.gauge?.sourceId)
    : undefined;

  if (args.gauge && activeGaugeSource?.kind === 'direct') {
    score += 0.25;
    reasons.push('Direct gauge available.');
  } else if (args.gauge) {
    score += 0.08;
    warnings.push('Using a nearby gauge instead of one on this reach.');
  } else {
    warnings.push('No live gauge is available right now.');
  }

  if (
    args.river.profile.thresholdModel === 'two-sided' &&
    typeof args.river.profile.idealMin === 'number' &&
    typeof args.river.profile.idealMax === 'number'
  ) {
    score += 0.1;
    reasons.push('Ideal range is well defined.');
  } else if (
    args.river.profile.thresholdModel === 'minimum-only' &&
    (typeof args.river.profile.tooLow === 'number' || typeof args.river.profile.idealMin === 'number')
  ) {
    score += 0.08;
    reasons.push('A low-water floor is defined.');
    score -= 0.03;
    warnings.push('We know the low-water floor, but not the ideal range.');
  }

  if (
    args.river.profile.thresholdModel === 'two-sided' &&
    typeof args.river.profile.tooLow === 'number' &&
    typeof args.river.profile.tooHigh === 'number'
  ) {
    score += 0.08;
    reasons.push('Low and high bounds are defined.');
  }

  if (args.river.profile.thresholdSourceStrength === 'official') {
    score += 0.14;
    reasons.push('Range comes from an official source.');
  } else if (args.river.profile.thresholdSourceStrength === 'mixed') {
    score += 0.08;
    reasons.push('Range is backed by more than one source.');
  } else if (args.river.profile.thresholdSourceStrength === 'community') {
    score += 0.03;
    warnings.push('Range is based on community guidance.');
  } else {
    score -= 0.08;
    warnings.push('Range is estimated from limited source material.');
  }

  if (args.gauge && Number.isFinite(args.gauge.delta24h) && ['rising', 'steady', 'falling'].includes(args.gauge.trend)) {
    score += 0.05;
    reasons.push('Recent gauge trend is available.');
  }

  if (args.weather?.observedAt && args.liveData.weather.state === 'live') {
    score += 0.05;
    reasons.push('Weather data is recent.');
  }

  if (args.river.profile.rainfallSensitivity === 'high') {
    score -= 0.05;
    warnings.push('This river changes quickly after rain.');
  }

  if (args.liveData.gauge.state === 'stale') {
    score -= 0.22;
    warnings.push('Gauge data is older than the freshness target.');
  } else if (args.liveData.gauge.state === 'unavailable') {
    score -= 0.28;
    warnings.push('Gauge data is unavailable.');
  }

  if (args.liveData.weather.state === 'stale') {
    score -= 0.08;
    warnings.push('Weather data is older than the freshness target.');
  } else if (args.liveData.weather.state === 'unavailable') {
    score -= 0.08;
    warnings.push('Weather data is unavailable.');
  }

  score = clamp(score, 0.05, 0.95);

  const label: ConfidenceLabel = score >= 0.78 ? 'High' : score >= 0.58 ? 'Medium' : 'Low';
  const level: ConfidenceResult['level'] = label.toLowerCase() as ConfidenceResult['level'];
  const rationale = [...reasons, ...warnings].slice(0, 6);

  return {
    score: Math.round(score * 100),
    label,
    level,
    reasons: reasons.slice(0, 4),
    warnings: warnings.slice(0, 4),
    rationale,
  };
}

export function buildLiveDataStatus(args: {
  river: River;
  gauge: GaugeReading | null;
  weather: WeatherSnapshot | null;
  now: Date;
}): LiveDataStatus {
  const gaugeStaleMinutes = staleMinutesForGauge(args.river, args.gauge);
  const gauge = freshnessFromObservedAt(args.gauge?.observedAt ?? null, args.now, gaugeStaleMinutes, 'gauge');
  const weather = freshnessFromObservedAt(
    args.weather?.observedAt ?? null,
    args.now,
    WEATHER_STALE_MINUTES,
    'weather'
  );

  if (gauge.state === 'unavailable') {
    return {
      overall: 'offline',
      summary: 'Direct gauge data is unavailable, so this river needs a manual check today.',
      gauge,
      weather,
    };
  }

  if (gauge.state === 'stale' && weather.state === 'stale') {
    return {
      overall: 'degraded',
      summary: `Both the gauge and weather reads are older than the freshness target. Treat this score as a cautious estimate.`,
      gauge,
      weather,
    };
  }

  if (gauge.state === 'stale') {
    return {
      overall: 'degraded',
      summary: `The latest gauge reading is ${formatAge(gauge.ageMinutes)} old, so treat this score as a cautious estimate.`,
      gauge,
      weather,
    };
  }

  if (weather.state === 'stale') {
    return {
      overall: 'degraded',
      summary: `Gauge data is current enough, but the latest weather read is ${formatAge(weather.ageMinutes)} old.`,
      gauge,
      weather,
    };
  }

  if (weather.state === 'unavailable') {
    return {
      overall: 'degraded',
      summary: 'Gauge data is current enough, but weather coverage is unavailable right now.',
      gauge,
      weather,
    };
  }

  return {
    overall: 'live',
    summary: 'Gauge and weather reads are current enough for a solid trip-day read.',
    gauge,
    weather,
  };
}

function staleMinutesForGauge(river: River, gauge: GaugeReading | null): number {
  const matchingSource = [river.gaugeSource, ...(river.fallbackGaugeSources ?? [])].find(
    (source) => source.id === gauge?.sourceId
  );
  if (matchingSource) {
    return staleMinutesForGaugeProvider(matchingSource.provider);
  }

  return staleMinutesForGaugeProvider(river.gaugeSource.provider);
}

function freshnessFromObservedAt(
  observedAt: string | null,
  now: Date,
  staleMinutes: number,
  kind: 'gauge' | 'weather'
): DataFreshness {
  if (!observedAt) {
    return {
      state: 'unavailable',
      ageMinutes: null,
      detail: `No live ${kind} reading is available.`,
    };
  }

  const observedTime = new Date(observedAt).getTime();
  if (!Number.isFinite(observedTime)) {
    return {
      state: 'stale',
      ageMinutes: null,
      detail: `The latest ${kind} timestamp could not be parsed.`,
    };
  }

  const ageMinutes = Math.max(0, Math.round((now.getTime() - observedTime) / 60000));
  if (now.getTime() - observedTime <= staleMinutes * 60_000) {
    return {
      state: 'live',
      ageMinutes,
      detail: `Latest ${kind} reading is ${formatAge(ageMinutes)} old.`,
    };
  }

  return {
    state: 'stale',
    ageMinutes,
    detail: `Latest ${kind} reading is ${formatAge(ageMinutes)} old.`,
  };
}

function formatAge(ageMinutes: number | null): string {
  if (ageMinutes === null) {
    return 'unknown';
  }

  if (ageMinutes < 60) {
    return `${ageMinutes}m`;
  }

  const hours = Math.floor(ageMinutes / 60);
  const minutes = ageMinutes % 60;
  if (hours < 24) {
    return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
  }

  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours === 0 ? `${days}d` : `${days}d ${remainingHours}h`;
}
