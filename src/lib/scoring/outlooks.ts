import type {
  ConfidenceLabel, ConfidenceResult, ForecastWindow, GaugeBand, GaugeReading, LiveDataStatus, River,
  RiverOutlook, WeatherSnapshot,
} from '../types';
import { gaugeBandDisplayLabel as gaugeBandLabel } from '@paddletoday/api-contract';
import { ratingForScore as ratingFromScore } from '../winter-rating';
import { MINIMUM_ONLY_SCORE_CAP, clamp } from './breakdown';
import { trendMagnitudeForRiver } from './gauge';

export function buildOutlooks(args: {
  river: River;
  gauge: GaugeReading;
  weather: WeatherSnapshot | null;
  confidence: ConfidenceResult;
  liveData: LiveDataStatus;
  currentRiverQuality: number;
  gaugeBand: GaugeBand;
  safetyScoreCap: number;
}): RiverOutlook[] {
  return [
    buildOutlook({
      id: 'tomorrow',
      window: args.weather?.tomorrow ?? null,
      river: args.river,
      gauge: args.gauge,
      confidence: args.confidence,
      liveData: args.liveData,
      currentRiverQuality: args.currentRiverQuality,
      gaugeBand: args.gaugeBand,
      safetyScoreCap: args.safetyScoreCap,
      minConfidence: 55,
      requireTwoSided: false,
    }),
    buildOutlook({
      id: 'weekend',
      window: args.weather?.weekend ?? null,
      river: args.river,
      gauge: args.gauge,
      confidence: args.confidence,
      liveData: args.liveData,
      currentRiverQuality: args.currentRiverQuality,
      gaugeBand: args.gaugeBand,
      safetyScoreCap: args.safetyScoreCap,
      minConfidence: 68,
      requireTwoSided: true,
    }),
  ];
}

export function buildOfflineOutlooks(reason?: string): RiverOutlook[] {
  return [
    {
      id: 'tomorrow',
      label: 'Tomorrow',
      availability: 'withheld',
      score: null,
      rating: null,
      confidence: null,
      direction: 'uncertain',
      scoreRange: null,
      explanation: reason ?? 'Tomorrow is hidden because the direct gauge is unavailable right now.',
    },
    {
      id: 'weekend',
      label: 'Weekend',
      availability: 'withheld',
      score: null,
      rating: null,
      confidence: null,
      direction: 'uncertain',
      scoreRange: null,
      explanation: reason ?? 'Weekend needs a current gauge read and enough confidence before the app extends the call.',
    },
  ];
}

function buildOutlook(args: {
  id: 'tomorrow' | 'weekend';
  window: ForecastWindow | null;
  river: River;
  gauge: GaugeReading;
  confidence: ConfidenceResult;
  liveData: LiveDataStatus;
  currentRiverQuality: number;
  gaugeBand: GaugeBand;
  safetyScoreCap: number;
  minConfidence: number;
  requireTwoSided: boolean;
}): RiverOutlook {
  const label = args.window?.label ?? (args.id === 'tomorrow' ? 'Tomorrow' : 'Weekend');

  if (!args.window?.startDate) {
    return {
      id: args.id,
      label,
      availability: 'withheld',
      score: null,
      rating: null,
      confidence: null,
      direction: 'uncertain',
      scoreRange: null,
      explanation: `${label} is hidden because forecast coverage for that window is unavailable.`,
    };
  }

  if (args.liveData.gauge.state !== 'live') {
    return {
      id: args.id,
      label,
      availability: 'withheld',
      score: null,
      rating: null,
      confidence: null,
      direction: 'uncertain',
      scoreRange: null,
      explanation: `${label} is hidden because a current river reading is unavailable.`,
    };
  }

  if (args.requireTwoSided && args.river.profile.thresholdModel !== 'two-sided') {
    return {
      id: args.id,
      label,
      availability: 'withheld',
      score: null,
      rating: null,
      confidence: null,
      direction: 'uncertain',
      scoreRange: null,
      explanation: `${label} is hidden because this reach only has a low-water mark, not a full working range.`,
    };
  }

  if (args.confidence.score < args.minConfidence) {
    return {
      id: args.id,
      label,
      availability: 'withheld',
      score: null,
      rating: null,
      confidence: null,
      direction: 'uncertain',
      scoreRange: null,
      explanation: `${label} is hidden because today's evidence strength is only ${args.confidence.score}/100.`,
    };
  }

  let projectedScore = args.currentRiverQuality;
  projectedScore += trendAdjustmentForOutlook(args.river, args.gaugeBand, args.gauge, args.id);
  projectedScore += weatherAdjustmentForWindow(args.window, args.id);
  projectedScore += temperatureAdjustmentForWindow(args.window);
  projectedScore += routeAdjustmentForWindow(args.river, args.window);

  const scoreCap = Math.min(
    args.river.profile.thresholdModel === 'minimum-only' ? MINIMUM_ONLY_SCORE_CAP : 100,
    args.safetyScoreCap
  );
  projectedScore = clamp(Math.round(projectedScore), 0, scoreCap);
  const directionDelta = projectedScore - args.currentRiverQuality;
  const direction: RiverOutlook['direction'] =
    args.confidence.label === 'Low' || args.gauge.trend === 'unknown'
      ? 'uncertain'
      : directionDelta >= 5
        ? 'improving'
        : directionDelta <= -5
          ? 'worsening'
          : 'stable';
  const uncertainty = outlookUncertainty(args.id, args.confidence.label, args.river, args.gauge);

  return {
    id: args.id,
    label,
    availability: 'available',
    score: projectedScore,
    rating: ratingFromScore(projectedScore),
    confidence: args.id === 'weekend' && args.confidence.label === 'High' ? 'Medium' : args.confidence.label,
    direction,
    scoreRange: {
      min: clamp(projectedScore - uncertainty, 0, scoreCap),
      max: clamp(projectedScore + uncertainty, 0, scoreCap),
    },
    explanation: outlookExplanation(args.window, args.gaugeBand, args.gauge, args.id),
  };
}

function outlookUncertainty(
  id: 'tomorrow' | 'weekend',
  evidence: ConfidenceLabel,
  river: River,
  gauge: GaugeReading
): number {
  const horizon = id === 'weekend' ? 10 : 6;
  const evidencePenalty = evidence === 'Low' ? 8 : evidence === 'Medium' ? 4 : 0;
  const trendPenalty = gauge.trend === 'unknown' ? 4 : trendMagnitudeForRiver(river, gauge) === 'rapid' ? 3 : 0;
  return horizon + evidencePenalty + trendPenalty;
}

function trendAdjustmentForOutlook(
  river: River,
  band: GaugeBand,
  gauge: GaugeReading,
  windowId: 'tomorrow' | 'weekend'
): number {
  const multiplier = windowId === 'weekend' ? 1.5 : 1;
  const magnitude = trendMagnitudeForRiver(river, gauge);
  const harmfulMultiplier = magnitude === 'rapid' ? 2 : magnitude === 'notable' ? 1.4 : 1;
  const helpfulMultiplier = magnitude === 'rapid' ? 0.25 : magnitude === 'notable' ? 0.65 : 1;

  if (gauge.trend === 'rising') {
    if (band === 'too-low' || band === 'low-shoulder' || band === 'minimum-met') {
      if (magnitude === 'rapid') {
        return river.profile.rainfallSensitivity === 'high' ? Math.round(-6 * multiplier) : Math.round(-2 * multiplier);
      }
      return Math.round(6 * multiplier * helpfulMultiplier);
    }
    if (band === 'high-shoulder' || band === 'too-high') {
      return Math.round(-8 * multiplier * harmfulMultiplier);
    }
    return Math.round(-2 * multiplier * harmfulMultiplier);
  }

  if (gauge.trend === 'falling') {
    if (band === 'high-shoulder' || band === 'too-high') {
      return Math.round(6 * multiplier * helpfulMultiplier);
    }
    if (band === 'too-low' || band === 'low-shoulder' || band === 'minimum-met') {
      return Math.round(-6 * multiplier * harmfulMultiplier);
    }
    return Math.round(-2 * multiplier * harmfulMultiplier);
  }

  return gauge.trend === 'steady' && band === 'ideal' ? 2 : 0;
}

function weatherAdjustmentForWindow(window: ForecastWindow, windowId: 'tomorrow' | 'weekend'): number {
  let points = 0;
  const rainPenalty = windowId === 'weekend' ? 8 : 6;
  const windPenalty = windowId === 'weekend' ? 6 : 5;

  if (window.stormRisk) {
    points -= windowId === 'weekend' ? 12 : 10;
  }

  if ((window.precipProbabilityMax ?? 0) >= 70 || (window.precipitationIn ?? 0) >= 0.4) {
    points -= rainPenalty;
  } else if ((window.precipProbabilityMax ?? 0) >= 40 || (window.precipitationIn ?? 0) >= 0.15) {
    points -= Math.round(rainPenalty / 2);
  }

  if ((window.windMphMax ?? 0) >= 20) {
    points -= windPenalty;
  } else if ((window.windMphMax ?? 0) >= 14) {
    points -= Math.round(windPenalty / 2);
  }

  return points;
}

function temperatureAdjustmentForWindow(window: ForecastWindow): number {
  const temperature = window.temperatureHighF;
  if (typeof temperature !== 'number') {
    return 0;
  }

  return temperature < 35
    ? -12
    : temperature < 50
      ? -6
      : temperature < 65
        ? -1
        : temperature <= 85
          ? 0
          : temperature <= 92
            ? -4
            : -8;
}

function routeAdjustmentForWindow(river: River, window: ForecastWindow): number {
  const startMonth = Number(window.startDate?.slice(5, 7));
  const inSeason = Number.isInteger(startMonth) && river.profile.seasonMonths.includes(startMonth);
  let points = inSeason ? 0 : -4;

  if (river.profile.difficulty === 'hard') {
    points -= 6;
  }

  const pleasant =
    inSeason &&
    river.profile.difficulty !== 'hard' &&
    typeof window.temperatureHighF === 'number' &&
    window.temperatureHighF >= 65 &&
    window.temperatureHighF <= 82 &&
    (window.windMphMax ?? Infinity) <= 10 &&
    (window.precipProbabilityMax ?? Infinity) < 20 &&
    !window.stormRisk &&
    window.weatherCode !== null &&
    [0, 1, 2].includes(window.weatherCode);

  return points + (pleasant ? 8 : 0);
}

function outlookExplanation(
  window: ForecastWindow,
  band: GaugeBand,
  gauge: GaugeReading,
  windowId: 'tomorrow' | 'weekend'
): string {
  const weatherText = weatherWindowSummary(window);
  const trendText =
    gauge.trend === 'steady'
      ? `Gauge is steady enough that today's ${gaugeBandLabel(band).toLowerCase()} call should not shift much on its own.`
      : gauge.trend === 'rising'
        ? `Gauge is still rising, which tends to improve low days and worsen high days.`
        : gauge.trend === 'falling'
          ? `Gauge is falling, which tends to improve high days and worsen low days.`
          : `Not enough recent gauge history to read the trend. The current level and weather inform this outlook; the river's direction is uncertain.`;

  return `${trendText} ${weatherText} ${windowId === 'weekend' ? 'Re-check this before you commit to the drive.' : 'Tomorrow is an early read, not a promise.'}`;
}

function weatherWindowSummary(window: ForecastWindow): string {
  const notes: string[] = [];

  if (window.stormRisk) {
    notes.push('Storm signal is present');
  } else {
    notes.push('No thunderstorm signal is showing');
  }

  if (typeof window.precipProbabilityMax === 'number') {
    notes.push(`${Math.round(window.precipProbabilityMax)}% rain chance`);
  }

  if (typeof window.windMphMax === 'number') {
    notes.push(`winds up to ${Math.round(window.windMphMax)} mph`);
  }

  return `${window.label}: ${notes.join(', ')}.`;
}
