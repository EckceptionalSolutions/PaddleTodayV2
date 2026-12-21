import type {
  ConfidenceLabel, ConfidenceResult, ForecastWindow, GaugeBand, GaugeReading, LiveDataStatus, River,
  RiverOutlook, RiverScoreResult, WeatherSnapshot,
} from '../types';
import { HEAT_REVIEW_F, heatReview, validRainChance } from './weather-coverage';
import { isSkipWind, gaugeBandDisplayLabel as gaugeBandLabel } from '@paddletoday/api-contract';
import { ratingForScore as ratingFromScore } from '../winter-rating';
import { MINIMUM_ONLY_SCORE_CAP, clamp } from './breakdown';
import { forecastRange } from './forecast-range';
import { recentRiseWarning, trendMagnitudeForRiver } from './gauge';

// Compare trip scores only after access, winter and safety adjustments have all run.
export function compareFinalOutlooks(result: RiverScoreResult): RiverOutlook[] {
  return result.outlooks.map(outlook => {
    if (outlook.scoreRange?.limited) {
      outlook = { ...outlook, explanation: outlook.explanation +
        ' A scoring limit shapes this range. Actual conditions remain uncertain.' };
    }
    if (outlook.score == null || outlook.availability !== 'available'
      || result.readiness.status === 'withheld' || result.confidence.label === 'Low'
      || !result.gauge || result.gauge.trend === 'unknown') return { ...outlook, direction: 'uncertain' };
    const delta = outlook.score - result.score;
    return { ...outlook, direction: delta >= 5 ? 'improving' : delta <= -5 ? 'worsening' : 'stable' };
  });
}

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

  if (!args.window?.startDate || !Number.isFinite(Date.parse(args.window.startDate))
    || !args.window.endDate || !(Date.parse(args.window.endDate) >= Date.parse(args.window.startDate))
    || !Number.isFinite(args.window.temperatureHighF) || !validRainChance(args.window.precipProbabilityMax)
    || !Number.isFinite(args.window.windMphMax) || (args.window.windMphMax ?? -1) < 0
    || typeof args.window.stormRisk !== 'boolean' || args.liveData.weather.state !== 'live') {
    return {
      id: args.id,
      label,
      availability: 'withheld',
      score: null,
      rating: null,
      confidence: null,
      direction: 'uncertain',
      scoreRange: null,
      explanation: `${label} is hidden because forecast coverage for that window is unavailable. Check dates, air temperature, wind, rain and storm risk.`,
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
      explanation: args.river.profile.upperLimitSource
        ? `${label} is hidden because this reach lacks a confirmed preferred range.`
        : `${label} is hidden because this reach only has a low-water mark, not a full working range.`,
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

  const wind = isSkipWind(args.window.windMphMax, args.window.gustMphMax ?? null);
  const hazardous = args.window.stormRisk || wind;
  const hazard = args.window.stormRisk ? wind ? 'storms and strong wind' : 'storms' : 'strong wind';
  const hot = (args.window.temperatureHighF ?? -Infinity) >= HEAT_REVIEW_F;
  const scoreCap = Math.min(
    hazardous ? 49 : hot ? 74 : 100,
    args.river.profile.thresholdModel === 'minimum-only' ? MINIMUM_ONLY_SCORE_CAP : 100,
    args.safetyScoreCap
  );
  projectedScore = clamp(Math.round(projectedScore), 0, scoreCap);
  const uncertainty = outlookUncertainty(args.id, args.confidence.label, args.river, args.gauge);

  return {
    id: args.id,
    label,
    availability: 'available',
    score: projectedScore,
    rating: ratingFromScore(projectedScore),
    confidence: args.id === 'weekend' && args.confidence.label === 'High' ? 'Medium' : args.confidence.label,
    direction: 'uncertain',
    scoreRange: forecastRange(projectedScore, 2 * uncertainty, scoreCap),
    explanation: (hazardous ? `Skip this window due to forecast ${hazard}. ` : hot ? heatReview + ' ' : '')
      + outlookExplanation(args.window, args.gaugeBand, args.gauge, args.id, recentRiseWarning(args.river, args.gauge)),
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
  windowId: 'tomorrow' | 'weekend',
  recentRise?: string
): string {
  const weatherText = weatherWindowSummary(window);
  const trendText = recentRise ?? (
    gauge.trend === 'steady'
      ? `Gauge is steady enough that today's ${gaugeBandLabel(band).toLowerCase()} call should not shift much on its own.`
      : gauge.trend === 'rising'
        ? `Gauge is still rising, which tends to improve low days and worsen high days.`
        : gauge.trend === 'falling'
          ? `Gauge is falling, which tends to improve high days and worsen low days.`
          : `Not enough recent gauge history to read the trend. The current level and weather inform this outlook; the river's direction is uncertain.`);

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

  if (window.gustMphMax != null && window.gustMphMax >= 20) notes.push(`gusts to ${Math.round(window.gustMphMax)} mph`);
  return `${window.label}: ${notes.join(', ')}.`;
}
