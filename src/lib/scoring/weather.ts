import { isSkipWind } from '@paddletoday/api-contract';
import type { GaugeReading, River, ScoreImpact, WeatherSnapshot } from '../types';
import { highHeat, heatReview, missingWeatherInputs } from './weather-coverage';
import { formatRainInches } from './explanations';

export type WeatherAssessments = ReturnType<typeof assessWeather>;

export function assessWeather(
  river: River,
  gauge: GaugeReading | null,
  weather: WeatherSnapshot | null,
  now: Date,
  stationOnly = false,
) {
  return {
    weatherAssessment: assessWeatherAdjustment(river, weather),
    temperatureAssessment: assessTemperatureAdjustment(river, gauge, weather, now, stationOnly),
    comfortAssessment: assessComfortAdjustment(river, weather, now),
  };
}

function assessWeatherAdjustment(river: River, weather: WeatherSnapshot | null): {
  points: number;
  windPoints: number;
  rainPoints: number;
  impact: ScoreImpact;
  detail: string;
  windDetail: string;
  rainDetail: string;
} {
  if (!weather) {
    return {
      points: 0,
      windPoints: 0,
      rainPoints: 0,
      impact: 'warning',
      detail: 'Weather data is unavailable, so the score leans more heavily on the river reading.',
      windDetail: 'Wind data is unavailable.',
      rainDetail: 'Rain timing and storm risk are unavailable.',
    };
  }

  let rawWindPoints = 0;
  let rawRainPoints = 0;
  const windNotes: string[] = [];
  const rainNotes: string[] = [];
  let impact: ScoreImpact = 'neutral';
  const windSensitivity = windSensitivityForRiver(river);
  const rainSensitivity = rainSensitivityForRiver(river);

  if (weather.next12hStormRisk) {
    rawRainPoints -= Math.round(8 * rainSensitivity);
    impact = 'negative';
    rainNotes.push('Storm risk is showing up in the next 12 hours.');
  }

  const sustainedWind = weather.next12hWindMphMax ?? weather.windMph;
  const gustWind = weather.next12hGustMphMax ?? weather.gustMph;
  const windPenalty =
    isSkipWind(sustainedWind, gustWind)
      ? -10
      : (sustainedWind ?? 0) >= 15 || (gustWind ?? 0) >= 24
        ? -6
        : (sustainedWind ?? 0) > 10 || (gustWind ?? 0) >= 16
          ? -3
          : 0;
  rawWindPoints += Math.round(windPenalty * windSensitivity);
  if (sustainedWind == null) {
    impact = impact === 'negative' ? 'negative' : 'warning';
    windNotes.push('Sustained wind data is unavailable. Check local conditions before launch.');
    if (gustWind != null) windNotes.push(`Gusts reach ${Math.round(gustWind)} mph.`);
  } else if (windPenalty < 0) {
    impact = impact === 'negative' ? 'negative' : 'warning';
    const strength = windPenalty === -10 ? 'Strong' : 'Noticeable';
    const gusts = gustWind != null && gustWind > sustainedWind ? `, with gusts near ${Math.round(gustWind)} mph` : '';
    windNotes.push(`${strength} wind reaches ${Math.round(sustainedWind)} mph${gusts}.`);
  } else {
    windNotes.push('Wind looks manageable.');
  }

  const precipProbability = weather.next12hPrecipProbabilityMax ?? 0;
  const precipAmount = weather.next12hPrecipitationIn ?? 0;
  const rainPenalty = precipProbability > 60 ? -6 : precipProbability >= 30 ? -3 : 0;
  rawRainPoints += Math.round(rainPenalty * rainSensitivity);
  if (rainPenalty <= -6) {
    impact = impact === 'negative' ? 'negative' : 'warning';
    rainNotes.push('Rain odds are high enough to change the trip call.');
  } else if (rainPenalty < 0) {
    impact = impact === 'negative' ? 'negative' : 'warning';
    rainNotes.push('Some rain is possible later today.');
  } else if (weather.next12hPrecipProbabilityMax != null && !weather.next12hStormRisk) {
    rainNotes.push('No major rain signal is showing up right now.');
  }

  const meaningfulRainSignal = precipProbability >= 30 || precipAmount >= 0.03 || weather.next12hStormRisk;
  const precipTimingPenalty =
    weather.rainTimingLabel === 'Imminent'
      ? -5
      : weather.rainTimingLabel === 'Next few hours'
        ? -4
        : weather.rainTimingLabel === 'Later today'
          ? meaningfulRainSignal
            ? -2
            : 0
          : typeof weather.next12hPrecipStartsInHours === 'number'
            ? !meaningfulRainSignal
              ? 0
              : weather.next12hPrecipStartsInHours <= 3
              ? -5
              : weather.next12hPrecipStartsInHours <= 12
                ? -2
                : 0
            : 0;
  rawRainPoints += Math.round(precipTimingPenalty * rainSensitivity);
  if (precipTimingPenalty <= -5) {
    impact = 'negative';
    rainNotes.push('Rain looks imminent in the next few hours.');
  } else if (precipTimingPenalty < 0) {
    impact = impact === 'negative' ? 'negative' : 'warning';
    rainNotes.push('Rain is likely later today.');
  } else if (weather.rainTimingLabel === 'Later today' && precipProbability > 0) {
    rainNotes.push('Low rain odds later today are not treated as a major trip limiter.');
  }

  const recentRain24h = weather.recentRain24hIn ?? 0;
  const recentRain72h = weather.recentRain72hIn ?? 0;
  // The last day is included in the three-day total. Count the larger loss once.
  const dayPenalty = recentRain24h >= 1 ? -6 : recentRain24h >= 0.5 ? -4 : recentRain24h >= 0.2 ? -2 : 0;
  const threeDayPenalty = recentRain72h >= 2 ? -4 : recentRain72h >= 1 ? -2 : 0;
  const recentRainPenalty = Math.min(dayPenalty, threeDayPenalty);
  rawRainPoints += Math.round(recentRainPenalty * rainSensitivity);
  if (recentRainPenalty < 0) {
    impact = impact === 'negative' ? 'negative' : 'warning';
    const totals = [
      weather.recentRain24hIn != null && `${formatRainInches(recentRain24h)} in the last 24h`,
      weather.recentRain72hIn != null && `${formatRainInches(recentRain72h)} in the last 72h`,
    ].filter(Boolean).join(', ');
    const message = recentRainPenalty <= -4
      ? 'Recent rainfall is still running through this watershed'
      : 'Some recent rainfall is still in play';
    rainNotes.push(`${message} (${totals}).`);
  }

  const missing = missingWeatherInputs(weather);
  if ((missing || highHeat(weather)) && impact !== 'negative') impact = 'warning';
  const advisory = [missing, highHeat(weather) ? heatReview : ''].filter(Boolean).join(' ');
  const normalized = normalizeWeatherBreakdown(rawWindPoints, rawRainPoints);

  return {
    points: normalized.total,
    windPoints: normalized.windPoints,
    rainPoints: normalized.rainPoints,
    impact,
    detail: [...windNotes, ...rainNotes, advisory].join(' ').trim(),
    windDetail: windNotes.join(' '),
    rainDetail: rainNotes.join(' '),
  };
}

function assessTemperatureAdjustment(
  river: River,
  gauge: GaugeReading | null,
  weather: WeatherSnapshot | null,
  now: Date,
  stationOnly = false,
): {
  points: number;
  impact: ScoreImpact;
  detail: string;
} {
  if (!weather || typeof weather.temperatureF !== 'number') {
    return {
      points: 0,
      impact: 'warning',
      detail: 'Air temperature is unavailable, so the trip-day score leans more heavily on other signals.',
    };
  }

  const month = now.getMonth() + 1;
  const coldSeasonMultiplier = [4, 5, 10, 11].includes(month) ? 1.25 : 1;
  const tempSensitivity = tempSensitivityForRiver(river);
  const temp = weather.temperatureF;
  const airPenalty =
    temp < 35 ? -12 : temp < 50 ? -6 : temp < 65 ? -1 : temp <= 85 ? 0 : temp <= 92 ? -4 : -8;
  const waterTemp = gauge?.waterTempF ?? null;
  const waterPenalty = typeof waterTemp === 'number' ? (waterTemp < 45 ? -4 : waterTemp < 55 ? -2 : 0) : 0;
  const points = Math.round((airPenalty + waterPenalty) * coldSeasonMultiplier * tempSensitivity);
  const waterDetail = typeof waterTemp !== 'number' ? ' Water temperature on this reach is unknown. Check locally before launch.'
    : stationOnly ? ` The station reads ${Number(waterTemp.toFixed(1))}°F. Water temperature on this reach is unverified.`
      + (waterPenalty < 0 ? ' A cold reading lowers the score as a precaution.' : '')
    : ` Water temperature is about ${Math.round(waterTemp)} degrees F.`;

  return {
    points,
    impact: points <= -8 ? 'negative' : points < 0 ? 'warning' : 'neutral',
    detail: `${
      points < 0 && airPenalty < 0
        ? temp < 35
          ? `Air temperature is near freezing at ${Math.round(temp)} degrees F, which makes today a much tougher call${coldSeasonMultiplier > 1 ? ' in shoulder season' : ''}.`
          : temp >= 50 && temp < 65
            ? `Air temperature is ${Math.round(temp)} degrees F, which is cool but still workable${coldSeasonMultiplier > 1 ? ' in shoulder season' : ''}.`
            : `Air temperature is ${Math.round(temp)} degrees F, which makes today less appealing${coldSeasonMultiplier > 1 ? ' in shoulder season' : ''}.`
        : `Air temperature is ${Math.round(temp)} degrees F and looks fine for today.`
    }${waterDetail}`.trim(),
  };
}

function assessComfortAdjustment(
  river: River,
  weather: WeatherSnapshot | null,
  now: Date
): {
  points: number;
  impact: ScoreImpact;
  detail: string;
  seasonValue: string;
  seasonDetail: string;
  seasonImpact: ScoreImpact;
  difficultyImpact: ScoreImpact;
} {
  const month = now.getMonth() + 1;
  const inSeason = river.profile.seasonMonths.includes(month);
  let points = 0;

  const seasonValue = inSeason ? 'Normal window' : 'Outside core window';
  const seasonImpact: ScoreImpact = inSeason ? 'neutral' : 'warning';
  const seasonDetail = inSeason
    ? river.profile.seasonNotes
    : `Outside the usual season. ${river.profile.seasonNotes}`;

  if (!inSeason) {
    points -= 4;
  }

  let difficultyImpact: ScoreImpact = 'neutral';
  if (river.profile.difficulty === 'hard') {
    points -= 6;
    difficultyImpact = 'warning';
  }

  return {
    points: points + pleasantDayBonus({ river, weather, inSeason }),
    impact: points > 0 ? 'positive' : points < 0 ? 'warning' : 'neutral',
    detail:
      river.profile.difficulty === 'hard'
        ? `${river.profile.difficultyNotes} This kind of reach needs more margin, even when the gauge is in range.`
        : inSeason
          ? 'No extra comfort penalty beyond the weather and flow.'
          : 'Outside the usual season knocks the trip quality down a bit, even if the gauge is workable.',
    seasonValue,
    seasonDetail,
    seasonImpact,
    difficultyImpact,
  };
}

function pleasantDayBonus(args: {
  river: River;
  weather: WeatherSnapshot | null;
  inSeason: boolean;
}): number {
  if (!args.inSeason || !args.weather || args.river.profile.difficulty === 'hard') {
    return 0;
  }

  const comfortableTemp =
    typeof args.weather.temperatureF === 'number' &&
    args.weather.temperatureF >= 65 &&
    args.weather.temperatureF <= 82;
  const calmWind = (args.weather.next12hWindMphMax ?? args.weather.windMph ?? Infinity) <= 10
    && (args.weather.next12hGustMphMax ?? args.weather.gustMph ?? 0) < 16;
  const dry = (args.weather.next12hPrecipProbabilityMax ?? Infinity) < 20;
  const noStorms = !args.weather.next12hStormRisk;
  const fairSky =
    (args.weather.weatherCode !== null && [0, 1, 2].includes(args.weather.weatherCode)) ||
    (typeof args.weather.conditionLabel === 'string' &&
      !/(rain|storm|snow|showers|thunder)/i.test(args.weather.conditionLabel));

  return !missingWeatherInputs(args.weather) && !highHeat(args.weather) && comfortableTemp && calmWind && dry && noStorms && fairSky ? 8 : 0;
}

function normalizeWeatherBreakdown(windPoints: number, rainPoints: number): {
  windPoints: number;
  rainPoints: number;
  total: number;
} {
  const total = windPoints + rainPoints;
  if (total >= -25) {
    return {
      windPoints,
      rainPoints,
      total,
    };
  }

  const scale = -25 / total;
  const scaledWindPoints = Math.round(windPoints * scale);

  return {
    windPoints: scaledWindPoints,
    rainPoints: -25 - scaledWindPoints,
    total: -25,
  };
}

function windSensitivityForRiver(river: River): number {
  if (typeof river.profile.windSensitivity === 'number') {
    return river.profile.windSensitivity;
  }

  return river.name === 'Rice Creek' ? 1.15 : 1;
}

function rainSensitivityForRiver(river: River): number {
  if (typeof river.profile.rainSensitivity === 'number') {
    return river.profile.rainSensitivity;
  }

  if (river.profile.rainfallSensitivity === 'high') {
    return 1.3;
  }

  if (river.profile.rainfallSensitivity === 'low') {
    return 0.8;
  }

  return 1;
}

function tempSensitivityForRiver(river: River): number {
  if (typeof river.profile.tempSensitivity === 'number') {
    return river.profile.tempSensitivity;
  }

  return 1;
}
