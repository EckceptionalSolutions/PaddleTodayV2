import { isSkipWind } from '@paddletoday/api-contract';
import type { GaugeReading, LiveDataStatus, River, RiverScoreResult, WeatherSnapshot } from '../types';
import type { WeatherAssessments } from './weather';

export const MINIMUM_ONLY_SCORE_CAP = 74;

export interface ScoreLimit {
  limit: number;
  reason: string;
  reviewRequired?: true;
}

export function buildSafetyScoreLimits(args: {
  stationOnly: boolean;
  river: River;
  gauge: GaugeReading;
  liveData: LiveDataStatus;
  dnrInterpretation: string;
  hasDnrInterpretation: boolean;
}): ScoreLimit[] {
  const limits: ScoreLimit[] = [];
  const accessCheck = args.river.profile.requiredAccessCheck;
  if (accessCheck) limits.push({ limit: 74, reason: accessCheck, reviewRequired: true });
  const dnrInterpretation = args.hasDnrInterpretation ? args.dnrInterpretation.toLowerCase() : '';

  if (args.river.profile.thresholdModel === 'minimum-only') {
    limits.push({
      limit: MINIMUM_ONLY_SCORE_CAP,
      reason: args.river.profile.upperLimitSource
        ? 'No preferred range is established, so the score is capped at ' + MINIMUM_ONLY_SCORE_CAP + '.'
        : `This route has minimum-only gauge guidance, so today's score is limited to ${MINIMUM_ONLY_SCORE_CAP} or lower.`,
    });
  }

  if (dnrInterpretation === 'scrapable' || dnrInterpretation === 'very high') {
    limits.push({
      limit: 49,
      reason: `The current MN DNR ${args.dnrInterpretation} interpretation limits today's score to 49 until conditions are verified.`,
    });
  }

  if (args.liveData.gauge.state === 'stale') {
    limits.push({
      limit: 49,
      reason: "Stale gauge data limits today's score to 49 until a current river reading is available.",
    });
  }

  if (args.liveData.weather.state === 'stale' || args.liveData.weather.state === 'unavailable') {
    limits.push({
      limit: 74,
      reason: `Weather data is ${args.liveData.weather.state}, so today's score is limited to 74 or lower.`,
    });
  }

  if (args.stationOnly && args.gauge.waterTempF != null && args.gauge.waterTempF < 60) {
    limits.push({
      limit: 74, reviewRequired: true,
      reason: 'A nearby station reads below 60°F. Water temperature on this reach is unverified. Check locally and plan for cold immersion as a precaution.',
    });
  } else if (typeof args.gauge.waterTempF === 'number' && args.gauge.waterTempF < 45) {
    limits.push({ limit: 74, reason: "Water temperature below 45 degrees F limits today's score to 74 or lower." });
  }

  return limits;
}

export function forecastSafetyScoreCap(args: {
  winter: boolean;
  river: River;
  gauge: GaugeReading;
  dnrInterpretation: string;
  hasDnrInterpretation: boolean;
}): number {
  let cap = args.river.profile.thresholdModel === 'minimum-only' ? MINIMUM_ONLY_SCORE_CAP : 100;
  if (args.river.profile.requiredAccessCheck) cap = Math.min(cap, 74);
  const dnrInterpretation = args.hasDnrInterpretation ? args.dnrInterpretation.toLowerCase() : '';

  if (dnrInterpretation === 'scrapable' || dnrInterpretation === 'very high') {
    cap = Math.min(cap, 49);
  }

  if (!args.winter && typeof args.gauge.waterTempF === 'number' && args.gauge.waterTempF < 45) {
    cap = Math.min(cap, 74);
  }

  return cap;
}

export function buildScoreBreakdown(args: {
  assessments: WeatherAssessments;
  weather: WeatherSnapshot | null;
  riverQuality: number;
  riverQualityExplanation: string;
  additionalScoreLimits: ScoreLimit[];
}): RiverScoreResult['scoreBreakdown'] {
  const { weatherAssessment, temperatureAssessment, comfortAssessment } = args.assessments;
  const rawTripScore = Math.round(
    args.riverQuality + weatherAssessment.points + temperatureAssessment.points + comfortAssessment.points
  );
  let finalScore = rawTripScore;
  const capReasons: string[] = [];

  const applyScoreLimit = (limit: number, reason: string) => {
    if (finalScore <= limit) {
      return;
    }
    finalScore = limit;
    capReasons.push(reason);
  };

  if (typeof args.weather?.temperatureF === 'number' && args.weather.temperatureF < 35) {
    applyScoreLimit(70, "Cold air limits today's score to 70 or lower.");
  }

  if (args.weather && isSkipWind(args.weather.next12hWindMphMax, args.weather.next12hGustMphMax ?? args.weather.gustMph)) {
    applyScoreLimit(74, "Strong wind limits today's score to 74 or lower.");
  } else if (args.weather && args.weather.next12hWindMphMax == null) {
    applyScoreLimit(74, "Missing sustained wind data limits today's score to 74 or lower.");
  }

  const rainOrStormsSoon =
    (typeof args.weather?.next12hPrecipStartsInHours === 'number' &&
      args.weather.next12hPrecipStartsInHours <= 3) ||
    args.weather?.rainTimingLabel === 'Imminent';
  const strongRainOrStormSignal =
    (args.weather?.next12hPrecipProbabilityMax ?? 0) > 60 ||
    (args.weather?.next12hPrecipitationIn ?? 0) >= 0.3 ||
    args.weather?.next12hStormRisk === true;

  if (rainOrStormsSoon && strongRainOrStormSignal) {
    applyScoreLimit(65, "Heavy rain or storms likely soon limit today's score to 65 or lower.");
  }

  for (const scoreLimit of args.additionalScoreLimits) {
    applyScoreLimit(scoreLimit.limit, scoreLimit.reason);
  }

  finalScore = clamp(finalScore, 0, 100);

  return {
    riverQuality: args.riverQuality,
    windAdjustment: weatherAssessment.windPoints,
    temperatureAdjustment: temperatureAssessment.points,
    rainAdjustment: weatherAssessment.rainPoints,
    comfortAdjustment: comfortAssessment.points,
    rawTripScore,
    finalScore,
    capReasons,
    riverQualityExplanation: args.riverQualityExplanation,
    windExplanation: weatherAssessment.windDetail,
    temperatureExplanation: temperatureAssessment.detail,
    rainExplanation: weatherAssessment.rainDetail,
    comfortExplanation: comfortAssessment.detail,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
