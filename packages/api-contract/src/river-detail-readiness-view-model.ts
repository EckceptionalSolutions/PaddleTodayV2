import { windPeaks } from './wind';
import type {
  LiveDataStatus,
  RiverDetailApiResult,
  WeatherSnapshot,
} from './index';
import { callLabelForDecision, type DecisionCallLabel } from './today-board';

export type RiverWeatherRiskState = 'calm' | 'wind' | 'rain' | 'cold' | 'storm';

export interface RiverWeatherViewModel {
  state: RiverWeatherRiskState;
  label: string;
  summaryValue: string;
  compactValue: string;
  conditionLabel: string;
  rainChancePercent: number | null;
  windMph: number | null;
  temperatureF: number | null;
}

export interface RiverReadinessViewModel {
  verdict: 'go' | 'watch' | 'withheld' | 'skip';
  verdictLabel: DecisionCallLabel;
  summary: string;
  note: string;
  effectiveLiveData: LiveDataStatus;
  weather: RiverWeatherViewModel;
  accessLabel: string;
}

export interface RiverReadinessViewModelOptions {
  now?: number;
  staleAfterHours?: number;
}

function roundedFinite(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
}

function weatherRiskState(weather: WeatherSnapshot, wind: number | null, gust: number | null): RiverWeatherRiskState {
  const rainChance = weather.next12hPrecipProbabilityMax;
  const temperature = weather.temperatureF;

  if (weather.next12hStormRisk) return 'storm';
  if (typeof temperature === 'number' && temperature <= 40) return 'cold';
  if (typeof rainChance === 'number' && rainChance >= 45) return 'rain';
  if ((wind ?? 0) >= 14 || (gust ?? 0) >= 20) return 'wind';
  return 'calm';
}

function weatherRiskLabel(state: RiverWeatherRiskState) {
  switch (state) {
    case 'storm':
      return 'Storm risk';
    case 'rain':
      return 'Rain possible';
    case 'cold':
      return 'Cold weather';
    case 'wind':
      return 'Wind watch';
    default:
      return 'Calm weather';
  }
}

// A station can report temperature without describing the sky. Rain timing
// describes the forecast and cannot fill that gap.
export function weatherConditionLabel(weather: Pick<WeatherSnapshot, 'conditionLabel' | 'weatherCode'>) {
  const description = weather.conditionLabel?.trim();
  if (description) return description;
  const code = weather.weatherCode;
  if (code == null || !Number.isFinite(code)) return 'Condition unavailable';
  if (code === 0) return 'Clear';
  if ([1, 2].includes(code)) return 'Mostly clear';
  if (code === 3) return 'Overcast';
  if ([45, 48].includes(code)) return 'Fog';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow';
  if ([95, 96, 99].includes(code)) return 'Thunderstorm';
  return 'Mixed weather';
}

export function buildRiverWeatherViewModel(
  weather: WeatherSnapshot | null | undefined
): RiverWeatherViewModel {
  if (!weather) {
    return {
      state: 'calm',
      label: 'Weather unavailable',
      summaryValue: 'Weather unavailable',
      compactValue: 'Unknown',
      conditionLabel: 'No forecast',
      rainChancePercent: null,
      windMph: null,
      temperatureF: null,
    };
  }

  const { wind, gust } = windPeaks(weather);
  const state = weatherRiskState(weather, wind, gust);
  const rainChancePercent = roundedFinite(weather.next12hPrecipProbabilityMax);
  const windMph = roundedFinite(wind);
  const gustLabel = gust != null && gust >= 20 ? `, gusts to ${Math.round(gust)} mph` : '';
  const temperatureF = roundedFinite(weather.temperatureF);

  return {
    state,
    label: state === 'calm' && windMph == null ? 'Wind unavailable' : weatherRiskLabel(state),
    summaryValue: `${rainChancePercent === null ? 'Rain chance unavailable' : `${rainChancePercent}% rain`} • ${windMph === null ? 'Wind unavailable' : `${windMph} mph wind`}${gustLabel}`,
    compactValue: `${temperatureF === null ? '--' : `${temperatureF}°F`} / ${windMph === null ? '--' : windMph} mph / ${rainChancePercent === null ? '--' : rainChancePercent}%`,
    conditionLabel: weatherConditionLabel(weather),
    rainChancePercent,
    windMph,
    temperatureF,
  };
}

function ageHours(value: string | null | undefined, now: number) {
  const timestamp = Date.parse(value || '');
  return Number.isFinite(timestamp) ? Math.max(0, (now - timestamp) / (1000 * 60 * 60)) : null;
}

export function effectiveRiverLiveData(
  result: Pick<RiverDetailApiResult, 'generatedAt' | 'gauge' | 'liveData'>,
  {
    now = Date.now(),
    staleAfterHours = 6,
  }: RiverReadinessViewModelOptions = {}
): LiveDataStatus {
  const observedAgeHours = ageHours(result.gauge?.observedAt, now);
  const generatedAgeHours = ageHours(result.generatedAt, now);
  const isGaugeStale = typeof observedAgeHours === 'number' && observedAgeHours > staleAfterHours;
  const isGeneratedStale = typeof generatedAgeHours === 'number' && generatedAgeHours > staleAfterHours;

  if (!isGaugeStale && !isGeneratedStale) {
    return result.liveData;
  }

  const staleParts: string[] = [];
  if (isGaugeStale) {
    staleParts.push(`Gauge read is ${Math.round(observedAgeHours)}h old`);
  }
  if (isGeneratedStale) {
    staleParts.push(`Paddle Today update is ${Math.round(generatedAgeHours)}h old`);
  }

  return {
    ...result.liveData,
    overall: result.liveData.overall === 'offline' ? 'offline' : 'degraded',
    summary: `${staleParts.join('. ')}. Treat this route as stale until refresh succeeds.`,
    gauge: {
      ...result.liveData.gauge,
      state: isGaugeStale && result.liveData.gauge.state === 'live'
        ? 'stale'
        : result.liveData.gauge.state,
      detail: isGaugeStale
        ? `Gauge read is ${Math.round(observedAgeHours)}h old. Recheck the source before you drive.`
        : result.liveData.gauge.detail,
    },
    weather: {
      ...result.liveData.weather,
      state: isGeneratedStale && result.liveData.weather.state === 'live'
        ? 'stale'
        : result.liveData.weather.state,
      detail: isGeneratedStale
        ? `Weather and score update is ${Math.round(generatedAgeHours)}h old. Refresh before relying on the call.`
        : result.liveData.weather.detail,
    },
  };
}

function readinessVerdict(result: Pick<RiverDetailApiResult, 'checklist' | 'readiness'>, liveData: LiveDataStatus) {
  // A stored affirmative readiness result cannot override stale or degraded
  // telemetry. Preserve stronger negative decisions, then downgrade any
  // potentially affirmative call until current evidence is available.
  if (result.readiness?.status === 'withheld' || result.readiness?.status === 'skip') {
    return result.readiness.status;
  }
  if (liveData.overall === 'offline') return 'skip';
  if (liveData.overall === 'degraded') return 'watch';
  if (result.checklist.some((item) => item.status === 'skip')) return 'skip';
  if (result.readiness) return result.readiness.status === 'ready' ? 'go' : 'watch';
  if (result.checklist.some((item) => item.status === 'watch')) return 'watch';
  return 'go';
}

function readinessSummary(verdict: RiverReadinessViewModel['verdict']) {
  if (verdict === 'go') return 'Conditions look good right now.';
  if (verdict === 'watch') return 'Conditions are workable, but something still needs a second look.';
  if (verdict === 'withheld') return 'A same-day call is unavailable until current evidence is available.';
  return 'Today does not look like a clean go.';
}

function accessLabel(result: Pick<RiverDetailApiResult, 'river'>) {
  const hasCoordinates = (point: { latitude?: number; longitude?: number } | null | undefined) =>
    Number.isFinite(point?.latitude) && Number.isFinite(point?.longitude);
  const hasPutIn = hasCoordinates(result.river.putIn);
  const hasTakeOut = hasCoordinates(result.river.takeOut);

  if (hasPutIn && hasTakeOut) {
    return result.river.profile.difficulty === 'hard'
      ? 'Mapped, technical reach'
      : 'Mapped put-in and take-out';
  }
  if (hasPutIn || hasTakeOut) return 'Partial access map';
  return 'Check access details';
}

export function buildRiverReadinessViewModel(
  result: RiverDetailApiResult,
  options: RiverReadinessViewModelOptions = {}
): RiverReadinessViewModel {
  const effectiveLiveData = effectiveRiverLiveData(result, options);
  const verdict = readinessVerdict(result, effectiveLiveData);
  const readinessStatus = verdict === 'go'
    ? 'ready'
    : verdict === 'watch'
      ? 'verify'
      : verdict;
  const firstChecklistNote = result.checklist.find((item) => item.status !== 'go')?.detail;

  return {
    verdict,
    verdictLabel: callLabelForDecision(result.rating, readinessStatus),
    summary: readinessSummary(verdict),
    note: verdict === 'go'
      ? result.readiness?.reason ?? firstChecklistNote ?? effectiveLiveData.summary
      : firstChecklistNote ?? result.readiness?.reason ?? effectiveLiveData.summary,
    effectiveLiveData,
    weather: buildRiverWeatherViewModel(result.weather),
    accessLabel: accessLabel(result),
  };
}
