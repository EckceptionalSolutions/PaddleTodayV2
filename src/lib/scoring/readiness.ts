import { highHeat, heatReview, missingWeatherInputs } from './weather-coverage';
import { isSkipWind } from '@paddletoday/api-contract';
import type {
  ChecklistStatus, DecisionChecklistItem, GaugeBand, GaugeReading, LiveDataStatus, River,
  RiverReadinessResult, ScoreImpact, WeatherSnapshot,
} from '../types';
import type { ScoreLimit } from './breakdown';

export function computeReadiness(args: {
  weather: WeatherSnapshot | null;
  river: River;
  gauge: GaugeReading;
  gaugeBand: GaugeBand;
  liveData: LiveDataStatus;
  checklist: DecisionChecklistItem[];
  safetyScoreLimits: ScoreLimit[];
  recentRise?: string;
  dnrInterpretation: string;
  hasDnrInterpretation: boolean;
}): RiverReadinessResult {
  if (args.liveData.gauge.state !== 'live') {
    return {
      status: 'withheld',
      label: 'Withheld',
      reason: 'The gauge is missing or stale, so launch readiness is withheld until it is refreshed.',
    };
  }

  const dnrInterpretation = args.hasDnrInterpretation ? args.dnrInterpretation.toLowerCase() : '';
  const activeGaugeSource = [args.river.gaugeSource, ...(args.river.fallbackGaugeSources ?? [])]
    .find((source) => source.id === args.gauge.sourceId);
  if (
    args.gaugeBand === 'too-high' ||
    args.gaugeBand === 'too-low' ||
    dnrInterpretation === 'very high' ||
    dnrInterpretation === 'scrapable' ||
    args.checklist.some((item) => item.status === 'skip')
  ) {
    return {
      status: 'skip',
      label: 'Skip',
      reason: [args.checklist.find(item => item.status === 'skip')?.detail
        ?? 'A current safety or flow signal is outside the runnable window.', args.recentRise].filter(Boolean).join(' '),
    };
  }

  const missing = missingWeatherInputs(args.weather);
  if (missing) {
    return {
      status: 'withheld',
      label: 'Withheld',
      reason: missing,
    };
  }

  const reviews = args.safetyScoreLimits.filter(limit => limit.reviewRequired).map(limit => limit.reason);
  if (args.recentRise) reviews.unshift(args.recentRise);
  if (reviews.length) {
    return { status: 'verify', label: 'Verify', reviewRequired: true, reason: reviews.join(' ') };
  }

  if (
    args.river.profile.thresholdModel === 'minimum-only' ||
    activeGaugeSource?.kind === 'proxy' ||
    args.liveData.weather.state !== 'live' ||
    args.safetyScoreLimits.length > 0 ||
    args.checklist.some((item) => item.status === 'watch')
  ) {
    return {
      status: 'verify',
      label: 'Verify',
      reason: args.safetyScoreLimits[0]?.reason ?? args.checklist.find((item) => item.status === 'watch')?.detail ?? 'One or more conditions need a direct check before launch.',
    };
  }

  return {
    status: 'ready',
    label: 'Ready',
    reason: 'Current gauge, weather, and route checks support launch readiness.',
  };
}

export function buildDecisionChecklist(args: {
  river: River;
  gauge: GaugeReading;
  weather: WeatherSnapshot | null;
  gaugeAssessment: { band: GaugeBand; detail: string; impact: ScoreImpact };
  trendAssessment: { detail: string; rise?: string };
  liveData: LiveDataStatus;
}): DecisionChecklistItem[] {
  const items: DecisionChecklistItem[] = [];
  const bandStatus = args.gaugeAssessment.band === 'ideal' && args.gaugeAssessment.impact === 'warning'
    ? 'watch' : checklistStatusForBand(args.gaugeAssessment.band);

  items.push({
    status: bandStatus,
    label: 'Gauge window',
    detail: args.gaugeAssessment.detail,
  });

  items.push({
    status:
      args.gauge.trend === 'rising' && (args.gaugeAssessment.band === 'too-high' || args.gaugeAssessment.band === 'high-shoulder')
        ? 'skip'
        : args.gauge.trend === 'falling' && (args.gaugeAssessment.band === 'too-low' || args.gaugeAssessment.band === 'low-shoulder')
          ? 'skip'
          : args.gauge.trend === 'steady' && !args.trendAssessment.rise
            ? 'go'
            : 'watch',
    label: 'Trend check',
    detail: args.trendAssessment.detail,
  });

  items.push({
    status: checklistStatusForWeather(args.weather),
    label: 'Weather window',
    detail: weatherChecklistDetail(args.weather),
  });

  items.push({
    status:
      args.river.profile.requiredAccessCheck || args.river.profile.difficulty === 'hard'
        ? 'watch'
        : args.liveData.overall === 'live'
          ? 'go'
          : 'watch',
    label: 'Skill and access',
    detail:
      args.river.profile.requiredAccessCheck ?? (args.river.profile.difficulty === 'hard'
        ? `${args.river.profile.difficultyNotes} Confirm access, scout wood, and keep extra margin on this reach.`
        : 'Confirm put-in, take-out, and any posted launch or parking rules before you leave a vehicle.'),
  });

  if (args.liveData.overall !== 'live') {
    items.push({
      status: 'watch',
      label: 'Freshness check',
      detail: args.liveData.summary,
    });
  }

  return items.slice(0, 5);
}

function checklistStatusForBand(band: GaugeBand): ChecklistStatus {
  if (band === 'too-low' || band === 'too-high') return 'skip';
  if (band === 'low-shoulder' || band === 'high-shoulder' || band === 'minimum-met') return 'watch';
  return 'go';
}

export function checklistStatusForWeather(weather: WeatherSnapshot | null): ChecklistStatus {
  if (!weather) {
    return 'watch';
  }

  if (weather.next12hStormRisk || isSkipWind(weather.next12hWindMphMax, weather.next12hGustMphMax ?? weather.gustMph)) {
    return 'skip';
  }

  if (
    missingWeatherInputs(weather) || highHeat(weather) ||
    (weather.temperatureF ?? 999) < 35 ||
    weather.rainTimingLabel === 'Imminent' ||
    weather.rainTimingLabel === 'Next few hours' ||
    (weather.recentRain24hIn ?? 0) >= 0.5 ||
    (weather.next12hPrecipProbabilityMax ?? 0) >= 40 ||
    (weather.next12hGustMphMax ?? weather.gustMph ?? 0) >= 20 ||
    (weather.next12hWindMphMax ?? 0) >= 14
  ) {
    return 'watch';
  }

  return 'go';
}

export function weatherChecklistDetail(weather: WeatherSnapshot | null): string {
  if (!weather) {
    return 'Weather coverage is unavailable, so confirm storms, wind, and rain before you commit to the drive.';
  }

  const parts: string[] = [];
  if (highHeat(weather)) parts.push(heatReview);
  const missing = missingWeatherInputs(weather);
  if (missing) parts.push(missing);
  if (typeof weather.next12hStormRisk === 'boolean') parts.push(weather.next12hStormRisk ? 'Storm signal is present in the next 12 hours.' : 'No storm signal is showing in the next 12 hours.');
  if (typeof weather.temperatureF === 'number') {
    parts.push(`Air temperature is around ${Math.round(weather.temperatureF)}°F.`);
  }
  if (typeof weather.next12hWindMphMax === 'number') {
    parts.push(`Peak wind looks near ${Math.round(weather.next12hWindMphMax)} mph.`);
  }
  const gust = weather.next12hGustMphMax ?? weather.gustMph;
  if (gust != null && gust >= 20) {
    parts.push(`Gusts reach ${Math.round(gust)} mph.`);
  }
  if (typeof weather.next12hPrecipProbabilityMax === 'number') {
    parts.push(`Rain risk peaks around ${Math.round(weather.next12hPrecipProbabilityMax)}%.`);
  }
  return parts.join(' ');
}
