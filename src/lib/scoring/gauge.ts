import { stopsAtLimit, upperStopLabel } from '@paddletoday/api-contract';
import { recentLow } from './recent-gauge';
import type { GaugeBand, GaugeReading, River, ScoreImpact } from '../types';
import { MINIMUM_ONLY_SCORE_CAP, clamp } from './breakdown';
import { titleCase, formatGauge } from './explanations';

// A single displayed step should not earn the entire shoulder and steady-flow
// bonus. Use the existing 10 cfs / 0.1 ft transition scale, stopping at the
// preferred center. Published bands and hard upper boundaries stay intact.
function narrowEdgeWeight({ profile }: River, { unit, current }: GaugeReading): number {
  const { thresholdModel, tooLow, idealMin, idealMax, tooHigh } = profile;
  if (thresholdModel !== 'two-sided' || tooLow == null || idealMin == null || idealMax == null || tooHigh == null) return 1;
  const step = unit === 'ft' ? 0.01 : 1;
  const center = (idealMin + idealMax) / 2;
  const low = current <= center;
  if (!low && (profile.tooHighInclusive || profile.recommendedMaxExclusive || profile.floodAtHigh)) return 1;
  const width = low ? idealMin - tooLow : tooHigh - idealMax;
  if (width <= 0 || width > step + 1e-9) return 1;
  const limit = low ? tooLow : tooHigh;
  const span = Math.min(10 * step, Math.abs(center - limit));
  const distance = low ? current - limit : limit - current;
  return distance + 1e-9 >= span ? 1 : clamp(distance / span, 0, 1);
}

export function assessGauge(river: River, gauge: GaugeReading): {
  points: number;
  impact: ScoreImpact;
  detail: string;
  band: GaugeBand;
  bandDetail: string;
  flood?: boolean;
} {
  const { thresholdModel, idealMin, idealMax, tooLow, tooHigh } = river.profile;
  const current = gauge.current;

  // Flood flow is a hazard regardless of how much guidance exists for lower flows.
  if (river.profile.floodAtHigh && typeof tooHigh === 'number' && current >= tooHigh) {
    const limit = formatGauge(tooHigh, gauge.unit);
    return {
      points: 0,
      impact: 'negative',
      band: 'too-high',
      flood: true,
      detail: `Skip this trip. ${river.gaugeSource.siteName} is at or above flood flow (${limit} ${gauge.unit}).`,
      bandDetail: 'At or above flood flow.',
    };
  }

  // An upper safety limit can exist without a calibrated ideal range.
  const recommendedLimit = river.profile.recommendedMaxExclusive && typeof tooHigh === 'number' ? tooHigh : null;
  const outsideRecommendation = recommendedLimit !== null && current >= recommendedLimit;
  function overRecommendation(limitValue: number, points: number): ReturnType<typeof assessGauge> {
    const limit = formatGauge(limitValue, gauge.unit);
    return {
      points,
      impact: 'negative',
      detail: `At or above ${limit} ${gauge.unit}. The park recommends staying below this flow for unguided paddling.`,
      band: 'too-high',
      bandDetail: 'Outside the recommended range for unguided paddling.',
    };
  }

  if (thresholdModel === 'minimum-only') {
    if (outsideRecommendation) return overRecommendation(recommendedLimit, 0);
    const upper = river.profile.upperLimitSource && typeof tooHigh === 'number'
      ? formatGauge(tooHigh, gauge.unit) + ' ' + gauge.unit : null;
    const source = river.profile.upperLimitSource;
    if (upper && typeof tooHigh === 'number' && (stopsAtLimit(source) ? current >= tooHigh : current > tooHigh)) {
      const reason = river.profile.upperLimitSource === 'nps-unsafe'
        ? 'The National Park Service considers flows above ' + upper + ' unsafe at this station.'
        : source === 'aw-runnable'
          ? 'Above the American Whitewater runnable range ending at ' + upper + '.'
          : upperStopLabel(source) + upper + '.';
      return { points: 0, impact: 'negative', band: 'too-high', detail: source === 'nps-unsafe' || source === 'aw-runnable' ? 'Skip this trip. ' + reason : reason,
        bandDetail: reason };
    }
    const minimum = typeof tooLow === 'number' ? tooLow : idealMin;
    if (typeof minimum !== 'number') {
      return {
        points: 45,
        impact: 'warning',
        detail: 'The river profile does not have a usable low-water threshold yet, so this score is conservative.',
        band: 'unknown',
        bandDetail: 'Thresholds are incomplete, so the app cannot place this river into a reliable flow band yet.',
      };
    }

    if (current < minimum) {
      const points = clamp(45 - ((minimum - current) / Math.max(Math.abs(minimum), 1)) * 45, 0, 45);
      return {
        points,
        impact: 'negative',
        detail: `Below the known low-water mark of ${formatGauge(minimum, gauge.unit)} ${gauge.unit}. Expect scraping, dragging, or a very thin run.`,
        band: 'too-low',
        bandDetail: 'Below the known low-water mark. This is outside the usual paddling range.',
      };
    }

    const marginAboveMinimum = (current - minimum) / Math.max(minimum, 1);
    const marginBonus = clamp(marginAboveMinimum * 27, 0, 27);

    return {
      points: 45 + marginBonus,
      impact: 'warning',
      detail: upper
        ? 'Minimum met. ' + upperStopLabel(source) + upper + '. Dangerous conditions can begin much earlier.'
        : recommendedLimit !== null
          ? 'Above the estimated low-water mark and below the park limit. Check dam releases and the current trend.'
          : `Above the known low-water mark of ${formatGauge(minimum, gauge.unit)} ${gauge.unit}, but there is not enough guidance yet to say what the upper end should be for this reach.`,
      band: 'minimum-met',
      bandDetail: upper || recommendedLimit !== null ? 'The ideal range remains uncertain.' : 'Above the low-water mark, but the upper end is still uncertain.',
    };
  }

  if (
    typeof idealMin !== 'number' ||
    typeof idealMax !== 'number' ||
    typeof tooLow !== 'number' ||
    typeof tooHigh !== 'number'
  ) {
    return {
      points: 45,
      impact: 'warning',
      detail: 'Published water-level guidance is incomplete for this trip, so the score is limited.',
      band: 'unknown',
      bandDetail: 'There is not enough water-level guidance to assess this reading.',
    };
  }

  if (current < tooLow) {
    const collapsedLowShoulder = tooLow === idealMin;
    const lowAnchor = collapsedLowShoulder ? 72 : 30;
    const lowScale = Math.max(
      (idealMax - idealMin) * (collapsedLowShoulder ? 0.25 : 1),
      gauge.unit === 'ft' ? 0.1 : 10,
    );
    const points = clamp(lowAnchor - ((tooLow - current) / lowScale) * lowAnchor, 0, lowAnchor);
    return {
      points,
      impact: 'negative',
      detail: `Below the practical low-water threshold of ${formatGauge(tooLow, gauge.unit)} ${gauge.unit}. Expect scraping or too little water.`,
      band: 'too-low',
      bandDetail: 'Below the listed minimum. Expect shallow water and scraping.',
    };
  }

  const edgeWeight = narrowEdgeWeight(river, gauge);
  if (current < idealMin) {
    const ratio = (current - tooLow) / Math.max(idealMin - tooLow, 0.01);
    return {
      points: 30 + clamp(ratio, 0, edgeWeight) * 42,
      impact: 'warning',
      detail: `Below the preferred range of ${formatGauge(idealMin, gauge.unit)} to ${formatGauge(idealMax, gauge.unit)} ${gauge.unit}, but above the listed minimum. Expect shallower water; check local conditions before launching.`,
      band: 'low-shoulder',
      bandDetail: 'Below the preferred range. Shallow sections may be harder to paddle.',
    };
  }

  if (current <= idealMax) {
    const center = (idealMin + idealMax) / 2;
    const halfWidth = Math.max((idealMax - idealMin) / 2, 0.01);
    const normalizedDistance = clamp(Math.abs(current - center) / halfWidth, 0, 1);
    const points = 84 - normalizedDistance * 12;
    if (edgeWeight < 1) {
      const detail = 'Within the preferred range, but a small change could cross the listed ' +
        (current <= center ? 'lower' : 'upper') + ' limit. Check local conditions before launching.';
      return { points: 30 + (points - 30) * edgeWeight, impact: 'warning', detail, band: 'ideal', bandDetail: detail };
    }
    const edgeBias =
      current <= center - halfWidth * 0.55
        ? 'lower edge'
        : current >= center + halfWidth * 0.55
          ? 'upper edge'
          : 'sweet spot';

    return {
      points,
      impact: 'positive',
      detail:
        edgeBias === 'sweet spot'
          ? `Near the middle of the preferred range of ${formatGauge(idealMin, gauge.unit)} to ${formatGauge(idealMax, gauge.unit)} ${gauge.unit}.`
          : `Within the preferred range of ${formatGauge(idealMin, gauge.unit)} to ${formatGauge(idealMax, gauge.unit)} ${gauge.unit}, near its ${edgeBias}.`,
      band: 'ideal',
      bandDetail:
        edgeBias === 'sweet spot'
          ? 'Near the middle of the preferred water-level range.'
          : `Within the preferred water-level range, near its ${edgeBias}.`,
    };
  }

  const atOrAboveClosedHighThreshold = river.profile.tooHighInclusive === true && current >= tooHigh;
  if (current <= tooHigh && !atOrAboveClosedHighThreshold && !outsideRecommendation) {
    const ratio = (current - idealMax) / Math.max(tooHigh - idealMax, 0.01);
    return {
      points: 72 - clamp(ratio, 1 - edgeWeight, 1) * 42,
      impact: 'warning',
      detail: 'Above the preferred range, but below the listed upper limit. Expect stronger current and check local hazards before launching.',
      band: 'high-shoulder',
      bandDetail: 'Above the preferred range. Expect stronger current.',
    };
  }

  const collapsedHighShoulder = tooHigh === idealMax;
  const highAnchor = collapsedHighShoulder ? 72 : 30;
  const highScale = Math.max(
    (idealMax - idealMin) * (collapsedHighShoulder ? 0.25 : 1),
    gauge.unit === 'ft' ? 0.1 : 10,
  );
  const points = clamp(highAnchor - ((current - tooHigh) / highScale) * highAnchor, 0, highAnchor);
  if (outsideRecommendation && !atOrAboveClosedHighThreshold) return overRecommendation(tooHigh, points);
  return {
    points,
    impact: 'negative',
    detail: atOrAboveClosedHighThreshold
      ? `At or above the ${formatGauge(tooHigh, gauge.unit)} ${gauge.unit} closure threshold. River use is prohibited at this level.`
      : `Above the high-water threshold of ${formatGauge(tooHigh, gauge.unit)} ${gauge.unit}. Expect faster current and less margin.`,
    band: 'too-high',
    bandDetail: atOrAboveClosedHighThreshold
      ? 'At or above the hard closure threshold. River use is prohibited.'
      : 'Above the hard high threshold. This is outside the workable paddling band.',
  };
}

// A notable fraction of the local range in three hours warrants checking the gauge.
// Never use a stage datum as a percentage base or extrapolate a release into tomorrow.
export function recentRiseWarning(river: River, gauge: GaugeReading): string | undefined {
  const samples = Array.isArray(gauge.recentSamples) ? gauge.recentSamples : [];
  const low = recentLow(gauge.recentLow ? [gauge.recentLow, ...samples] : samples, gauge.observedAt);
  if (!low || gauge.current <= low.value) return;
  const rise = gauge.current - low.value;
  const flow = gauge.unit === 'cfs';
  if (flow ? low.value < 0 : rise < 0.18) return;
  // Small streams can cross much of their usable range in less than 30 cfs.
  // Use percentage-only alerts for a substantial rise above a positive flow.
  const relativeRise = flow && rise >= 30 && low.value > 0 && rise / low.value >= 0.25;
  const rangeChange = trendMagnitudeForRiver(river, { ...gauge, delta24h: rise, changePercent24h: null });
  if (!relativeRise && rangeChange === 'mild') return;
  const minutes = Math.max(1, Math.round((Date.parse(gauge.observedAt) - Date.parse(low.observedAt)) / 60000));
  const time = minutes % 60 === 0 ? minutes / 60 + 'h' : minutes + ' min';
  const check = river.slug.startsWith('chattahoochee-river-')
    ? 'Check upstream dam releases and rainfall before launch.'
    : 'Check upstream conditions and any scheduled releases before launch.';
  return `Recent rise from ${formatGauge(low.value, gauge.unit)} to ${formatGauge(gauge.current, gauge.unit)} ${gauge.unit} in ${time}. ${check}`;
}

export function assessTrend(
  river: River, gauge: GaugeReading, band: GaugeBand
) {
  const daily = assessDailyTrend(river, gauge, band);
  const rise = recentRiseWarning(river, gauge);
  if (!rise) return { ...daily, rise };
  const comparison = gauge.delta24h == null ? '24h comparison unavailable.'
    : `24h change: ${formatGauge(gauge.delta24h, gauge.unit)} ${gauge.unit} (${gauge.trend}).`;
  return { ...daily, rise, detail: rise + ' ' + comparison, impact: 'warning' as const };
}

function assessDailyTrend(
  river: River,
  gauge: GaugeReading,
  band: GaugeBand
): {
  points: number;
  impact: ScoreImpact;
  detail: string;
} {
  if (gauge.delta24h === null) {
    return {
      points: 0,
      impact: 'neutral',
      detail: 'Not enough recent gauge history to read the trend.',
    };
  }

  const delta = gauge.delta24h;
  const formattedDelta = `${delta >= 0 ? '+' : ''}${formatGauge(delta, gauge.unit)} ${gauge.unit} over the last 24h`;
  const magnitude = trendMagnitudeForRiver(river, gauge);
  const magnitudeDetail =
    magnitude === 'rapid'
      ? 'This is a rapid change relative to the configured river range.'
      : magnitude === 'notable'
        ? 'This is a meaningful change relative to the configured river range.'
        : '';
  const finish = (points: number, impact: ScoreImpact, detail: string) => ({
    points,
    impact,
    detail: `${detail} ${magnitudeDetail}`.trim(),
  });

  if (gauge.trend === 'steady') {
    const points = steadyTrendPoints(river, gauge, band);
    return finish(
      points,
      points >= 6 ? 'positive' : 'neutral',
      `${formattedDelta}. The river is holding steady${band === 'ideal' ? ' in the target range' : ''}.`,
    );
  }

  if (band === 'ideal') {
    if (gauge.trend === 'rising') {
      const points = magnitude === 'rapid'
        ? -6
        : magnitude === 'notable'
          ? river.profile.rainfallSensitivity === 'high' ? -4 : -2
          : river.profile.rainfallSensitivity === 'high' ? -2 : 4;
      return finish(
        points,
        points < 0 ? 'warning' : 'neutral',
        `${formattedDelta}. The river is still in range, but rising water deserves more caution as the change accelerates.`,
      );
    }

    if (gauge.trend === 'falling') {
      const points = magnitude === 'rapid' ? -2 : magnitude === 'notable' ? 1 : 3;
      return finish(points, points < 0 ? 'warning' : 'neutral', `${formattedDelta}. Still in range, but keep an eye on whether it keeps dropping.`);
    }

    return finish(0, 'neutral', `${formattedDelta}. The trend direction is not reliable enough to adjust the score.`);
  }

  if (band === 'minimum-met') {
    if (gauge.trend === 'rising') {
      const points = magnitude === 'rapid'
        ? -10
        : magnitude === 'notable'
          ? -5
          : river.profile.rainfallSensitivity === 'high' ? -4 : 0;
      return finish(points, points < 0 ? 'warning' : 'neutral', `${formattedDelta}. The river is above the minimum level, but rising water adds uncertainty because we have less guidance on the high side.`);
    }

    if (gauge.trend === 'falling') {
      const points = magnitude === 'rapid' ? -10 : magnitude === 'notable' ? -6 : -3;
      return finish(points, 'warning', `${formattedDelta}. The river is above the minimum for now, but falling water can quickly turn this into a scrape-heavy day.`);
    }

    return finish(0, 'neutral', `${formattedDelta}. The river is above the minimum level, but we still have less guidance on the high side.`);
  }

  if (band === 'low-shoulder' || band === 'too-low') {
    if (gauge.trend === 'rising') {
      const rapidPoints = river.profile.rainfallSensitivity === 'high' ? -6 : -2;
      const points = magnitude === 'rapid' ? rapidPoints : magnitude === 'notable' ? 3 : 7;
      return finish(points, points < 0 ? 'warning' : 'positive', `${formattedDelta}. Rising water helps a low river only while the rate of change remains manageable.`);
    }

    if (gauge.trend === 'falling') {
      const points = magnitude === 'rapid' ? -16 : magnitude === 'notable' ? -11 : -8;
      return finish(points, 'negative', `${formattedDelta}. Falling from an already low position pushes this farther from the target band.`);
    }
  }

  if (band === 'high-shoulder' || band === 'too-high') {
    if (gauge.trend === 'falling') {
      const points = magnitude === 'rapid' ? 1 : magnitude === 'notable' ? 4 : 7;
      return finish(points, 'positive', `${formattedDelta}. Falling water helps a high river, although a rapid change still adds uncertainty.`);
    }

    if (gauge.trend === 'rising') {
      const points = magnitude === 'rapid' ? -16 : magnitude === 'notable' ? -11 : -8;
      return finish(points, 'negative', `${formattedDelta}. Rising from an already high position is a bad sign.`);
    }
  }

  return finish(0, 'neutral', formattedDelta);
}

function steadyTrendPoints(river: River, gauge: GaugeReading, band: GaugeBand): number {
  const edgeWeight = narrowEdgeWeight(river, gauge);
  if (band === 'ideal') return Math.round(8 * edgeWeight);
  if (band === 'minimum-met') return 2;

  const { thresholdModel, tooLow, idealMin, idealMax, tooHigh } = river.profile;
  if (thresholdModel === 'minimum-only') {
    const minimum = typeof tooLow === 'number' ? tooLow : idealMin;
    if (band === 'too-low' && typeof minimum === 'number') {
      return Math.round(clamp(2 - ((minimum - gauge.current) / Math.max(Math.abs(minimum), 1)) * 2, 0, 2));
    }
    return 0;
  }

  if (
    typeof tooLow !== 'number' ||
    typeof idealMin !== 'number' ||
    typeof idealMax !== 'number' ||
    typeof tooHigh !== 'number'
  ) {
    return 0;
  }

  if (band === 'low-shoulder') {
    return Math.round(clamp((gauge.current - tooLow) / Math.max(idealMin - tooLow, 0.01), 0, edgeWeight) * 8);
  }
  if (band === 'high-shoulder') {
    return Math.round(clamp((tooHigh - gauge.current) / Math.max(tooHigh - idealMax, 0.01), 0, edgeWeight) * 8);
  }

  const idealWidth = idealMax - idealMin;
  if (band === 'too-low' && tooLow === idealMin) {
    const scale = Math.max(idealWidth * 0.25, gauge.unit === 'ft' ? 0.1 : 10);
    return Math.round(clamp(1 - (tooLow - gauge.current) / scale, 0, 1) * 8);
  }
  if (band === 'too-high' && tooHigh === idealMax) {
    const scale = Math.max(idealWidth * 0.25, gauge.unit === 'ft' ? 0.1 : 10);
    return Math.round(clamp(1 - (gauge.current - tooHigh) / scale, 0, 1) * 8);
  }

  return 0;
}

export function trendMagnitudeForRiver(river: River, gauge: GaugeReading): 'mild' | 'notable' | 'rapid' {
  const absoluteDelta = Math.abs(gauge.delta24h ?? 0);
  const percentChange = typeof gauge.changePercent24h === 'number' && Number.isFinite(gauge.changePercent24h)
    ? Math.abs(gauge.changePercent24h) / 100
    : 0;
  const rangeWidth =
    river.profile.thresholdModel === 'two-sided' &&
    typeof river.profile.idealMin === 'number' &&
    typeof river.profile.idealMax === 'number'
      ? Math.abs(river.profile.idealMax - river.profile.idealMin)
      : typeof river.profile.tooLow === 'number'
        ? Math.max(Math.abs(river.profile.tooLow), 1)
        : Math.max(Math.abs(gauge.current), 1);
  const rangeFraction = absoluteDelta / Math.max(rangeWidth, 0.01);

  if (percentChange >= 0.25 || rangeFraction >= 0.35) return 'rapid';
  if (percentChange >= 0.12 || rangeFraction >= 0.15) return 'notable';
  return 'mild';
}

export function assessDnrInterpretation(
  river: River,
  gauge: GaugeReading
): {
  points: number;
  impact: ScoreImpact;
  detail: string;
  value: string;
  hasInterpretation: boolean;
} {
  const label = normalizeDnrInterpretation(gauge.gaugeInterpretation);
  const activeGaugeSource = [river.gaugeSource, ...(river.fallbackGaugeSources ?? [])]
    .find((source) => source.id === gauge.sourceId);
  const isDnrGauge = activeGaugeSource?.provider === 'mn_dnr' || gauge.sourceId.startsWith('mn-dnr-');

  if (!isDnrGauge || !label) {
    return {
      points: 0,
      impact: 'neutral',
      detail: '',
      value: 'Not published',
      hasInterpretation: false,
    };
  }

  switch (label) {
    case 'scrapable':
      return {
        points: -12,
        impact: 'negative',
        value: 'Scrapable',
        detail: 'MN DNR classifies this gauge as Scrapable, so the river-quality score applies an extra low-water penalty.',
        hasInterpretation: true,
      };
    case 'low':
      return {
        points: -5,
        impact: 'warning',
        value: 'Low',
        detail: 'MN DNR classifies this gauge as Low, so the river-quality score treats low-water risk as an added caution.',
        hasInterpretation: true,
      };
    case 'medium':
      return {
        points: 4,
        impact: 'positive',
        value: 'Medium',
        detail: 'MN DNR classifies this gauge as Medium, which modestly supports the river-quality score.',
        hasInterpretation: true,
      };
    case 'high':
      return {
        points: -6,
        impact: 'warning',
        value: 'High',
        detail: 'MN DNR classifies this gauge as High, so the river-quality score adds high-water caution.',
        hasInterpretation: true,
      };
    case 'very high':
      return {
        points: -18,
        impact: 'negative',
        value: 'Very High',
        detail: 'MN DNR classifies this gauge as Very High, so the river-quality score applies a strong high-water penalty.',
        hasInterpretation: true,
      };
    default:
      return {
        points: 0,
        impact: 'neutral',
        value: titleCase(label),
        detail: `MN DNR publishes this gauge as ${titleCase(label)}, but that label is not treated as a scoring adjustment.`,
        hasInterpretation: true,
      };
  }
}

function normalizeDnrInterpretation(value: string | null | undefined): string | null {
  const normalized = value?.trim().toLowerCase().replace(/\s+/g, ' ');
  return normalized || null;
}

export function computeRiverQuality(
  river: River,
  gaugeAssessment: { points: number },
  trendAssessment: { points: number },
  dnrInterpretationAssessment: { points: number }
): number {
  const scoreCap = river.profile.thresholdModel === 'minimum-only' ? MINIMUM_ONLY_SCORE_CAP : 100;
  return clamp(
    Math.round(gaugeAssessment.points + trendAssessment.points + dnrInterpretationAssessment.points),
    0,
    scoreCap
  );
}
