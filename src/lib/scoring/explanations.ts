import { isSkipWind } from '@paddletoday/api-contract';
import type {
  ConfidenceResult, GaugeReading, GaugeUnit, LiveDataStatus, River, ScoreImpact, ScoreRating,
  WeatherSnapshot,
} from '../types';
import { buildSourceStrengthViewModel } from '@paddletoday/api-contract';

export function combinedImpact(left: ScoreImpact, right: ScoreImpact): ScoreImpact {
  if (left === 'negative' || right === 'negative') return 'negative';
  if (left === 'warning' || right === 'warning') return 'warning';
  if (left === 'positive' || right === 'positive') return 'positive';
  return 'neutral';
}

export function buildExplanation(args: {
  river: River;
  rating: ScoreRating;
  gauge: GaugeReading;
  weather: WeatherSnapshot | null;
  gaugeAssessment: { band: string; detail?: string };
  trendAssessment: { detail: string };
  weatherAssessment: { detail: string };
  temperatureAssessment: { detail: string; points: number };
  comfortAssessment: { detail: string; points: number };
  confidence: ConfidenceResult;
  liveData: LiveDataStatus;
}): string {
  const normalizedConfidenceNotes = args.river.profile.confidenceNotes
    .replace(/^Confidence\b[^.]*because\s+/i, '')
    .replace(/^Confidence\b[^.]*\.\s*/i, '')
    .replace(/\bConfidence is still slightly tempered because\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bConfidence is still a little tempered by\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bConfidence is still tempered because\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bConfidence is tempered by\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bConfidence stays a bit below absolute because\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bConfidence stays below absolute because\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bConfidence is still capped because\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bConfidence is still capped by\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bConfidence is capped mainly by\b/gi, 'The main limitation is')
    .replace(/\bConfidence is capped by\b/gi, 'The main limitation is')
    .replace(/\bConfidence is reduced because\b/gi, 'Confidence is lower because')
    .replace(/\bConfidence is still\b/g, 'It is still')
    .replace(/\bIt is still slightly tempered because\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bIt is still a little tempered by\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bIt is still tempered because\b/gi, 'Remaining uncertainty comes from')
    .replace(/\bIt is still capped by\b/gi, 'The main limitation is')
    .replace(/\bConfidence stays\b/g, 'It stays')
    .replace(/\bConfidence is reduced\b/g, 'It is reduced')
    .trim();

  const coldWeatherDriven =
    args.rating === 'No-go' &&
    typeof args.weather?.temperatureF === 'number' &&
    args.weather.temperatureF <= 40 &&
    ['ideal', 'minimum-met', 'low-shoulder'].includes(args.gaugeAssessment.band) &&
    !args.weather?.next12hStormRisk &&
    (
      (args.weather?.next12hPrecipProbabilityMax ?? 0) < 70 ||
      (args.weather?.next12hWindMphMax ?? args.weather?.windMph ?? 0) < 20
    );

  const skipWind = args.weather && isSkipWind(args.weather.next12hWindMphMax, args.weather.next12hGustMphMax ?? args.weather.gustMph);
  const lead = skipWind
    ? 'Skip today because of strong wind.'
    : args.weather?.next12hStormRisk
    ? 'Skip today because of storm risk.'
    : coldWeatherDriven
      ? `${args.river.name} is in shape, but rough weather makes it a tougher call today.`
      : riceCreekWindTradeoff(args)
        ? `${args.river.name} is paddleable today, but wind makes the full lake-and-creek route a bigger commitment.`
      : args.rating === 'Strong'
      ? `${args.river.name} looks good today.`
      : args.rating === 'Good'
        ? `${args.river.name} is workable today.`
        : args.rating === 'Fair'
          ? `${args.river.name} is fair today.`
          : `${args.river.name} looks like a skip today.`;

  const gaugeSentence =
    args.river.profile.upperLimitSource && args.gaugeAssessment.detail &&
      ['too-high', 'minimum-met'].includes(args.gaugeAssessment.band)
      ? args.gaugeAssessment.detail
    : args.gaugeAssessment.band === 'ideal'
      ? `The gauge is in the recommended range at ${formatGauge(args.gauge.current, args.gauge.unit)} ${args.gauge.unit}.`
      : args.gaugeAssessment.band === 'minimum-met'
        ? `The gauge is above the minimum level at ${formatGauge(args.gauge.current, args.gauge.unit)} ${args.gauge.unit}, but we have less guidance on the high side.`
      : args.gaugeAssessment.band === 'low-shoulder' || args.gaugeAssessment.band === 'too-low'
        ? `The gauge is still on the low side at ${formatGauge(args.gauge.current, args.gauge.unit)} ${args.gauge.unit}.`
        : args.gaugeAssessment.band === 'high-shoulder' || args.gaugeAssessment.band === 'too-high'
          ? `The gauge is on the high side at ${formatGauge(args.gauge.current, args.gauge.unit)} ${args.gauge.unit}.`
          : `The gauge reads ${formatGauge(args.gauge.current, args.gauge.unit)} ${args.gauge.unit}, but this route still needs a manual level check.`;

  const confidenceSentence = normalizedConfidenceNotes
    ? `Data reliability is ${args.confidence.label.toLowerCase()}. ${normalizedConfidenceNotes}`
    : `Data reliability is ${args.confidence.label.toLowerCase()}: the available sources and recent measurements give an incomplete picture.`;
  const trendSentence = /[.!?]$/.test(args.trendAssessment.detail)
    ? args.trendAssessment.detail
    : `${args.trendAssessment.detail}.`;

  const freshnessSentence =
    args.liveData.overall === 'live' ? '' : ` ${args.liveData.summary}`;
  const comfortSentence =
    args.comfortAssessment.points < 0
      ? ` ${args.comfortAssessment.detail}`
      : '';
  const routeTradeoffSentence = !skipWind && !args.weather?.next12hStormRisk && riceCreekWindTradeoff(args)
    ? ' Consider starting at Baldwin Lake or another downstream access to skip the most exposed upper lake miles, and check the lake crossings before launch.'
    : '';

  return `${lead} ${gaugeSentence} ${trendSentence} ${args.weatherAssessment.detail} ${args.temperatureAssessment.detail}${freshnessSentence}${comfortSentence}${routeTradeoffSentence} ${confidenceSentence}`.replace(
    /\s+/g,
    ' '
  ).trim();
}

function riceCreekWindTradeoff(args: {
  river: River;
  rating: ScoreRating;
  weather: WeatherSnapshot | null;
}) {
  if (args.river.slug !== 'rice-creek-peltier-to-long-lake' || args.rating !== 'Fair' || !args.weather) {
    return false;
  }

  const sustainedWind = args.weather.next12hWindMphMax ?? args.weather.windMph ?? 0;
  const gustWind = args.weather.next12hGustMphMax ?? args.weather.gustMph ?? 0;
  return sustainedWind >= 14 || gustWind >= 24;
}

export function weatherLabel(weather: WeatherSnapshot | null): string {
  if (!weather) {
    return 'Unavailable';
  }

  const parts: string[] = [];

  if (typeof weather.conditionLabel === 'string' && weather.conditionLabel.trim()) {
    parts.push(weather.conditionLabel.trim());
  }

  if (typeof weather.windMph === 'number') {
    parts.push(`${Math.round(weather.windMph)} mph wind`);
  }

  if (typeof weather.gustMph === 'number' && weather.gustMph >= 18) {
    parts.push(`gusts ${Math.round(weather.gustMph)} mph`);
  }

  if (typeof weather.next12hPrecipProbabilityMax === 'number' && weather.next12hPrecipProbabilityMax > 0) {
    parts.push(`${Math.round(weather.next12hPrecipProbabilityMax)}% rain risk`);
  }

  if (typeof weather.recentRain24hIn === 'number' && weather.recentRain24hIn >= 0.2) {
    parts.push(`${formatRainInches(weather.recentRain24hIn)} recent rain`);
  }

  if (weather.next12hStormRisk) {
    parts.push('storm signal');
  }

  return parts.length > 0 ? parts.join(', ') : 'Calm';
}

export function trendLabel(gauge: GaugeReading): string {
  if (gauge.delta24h === null) {
    return 'Unknown';
  }

  const delta = `${gauge.delta24h >= 0 ? '+' : ''}${formatGauge(gauge.delta24h, gauge.unit)} ${gauge.unit}`;
  return `${titleCase(gauge.trend)} (${delta} over 24h)`;
}

export function titleCase(value: string): string {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

export function sourceStrengthViewModel(river: River) {
  return buildSourceStrengthViewModel(river.profile.thresholdSourceStrength, {
    thresholdModel: river.profile.thresholdModel,
    sourceLabel: river.profile.thresholdSource.label,
  });
}

export function thresholdModelLabel(model: River['profile']['thresholdModel']): string {
  return model === 'minimum-only' ? 'Minimum-only guidance' : 'Two-sided range';
}

export function thresholdModelImpact(model: River['profile']['thresholdModel']): ScoreImpact {
  return model === 'minimum-only' ? 'warning' : 'positive';
}

export function thresholdModelDetail(river: River): string {
  if (river.profile.upperLimitSource) {
    return 'The low and high limits do not establish an ideal paddling range.';
  }
  if (river.profile.thresholdModel === 'minimum-only') {
    return 'This reach has a known low-water mark, but not a full working range yet.';
  }

  return 'This reach has a preferred range plus low and high bounds.';
}

export function formatGauge(value: number, unit: GaugeUnit): string {
  if (unit === 'cfs') {
    return Math.round(value).toLocaleString('en-US');
  }

  return value.toFixed(2).replace(/\.00$/, '');
}

export function formatRainInches(value: number | null): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '--';
  }

  return value < 0.1 ? value.toFixed(2) : value.toFixed(1);
}
