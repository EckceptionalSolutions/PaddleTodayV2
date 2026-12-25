import { applyFlowGuard, type FlowEvidence } from './scoring/flow-guard';
import { gaugeAuthority } from './gauge-compatibility';
import type { GaugeReading, LiveDataStatus, River, RiverScoreResult, ScoreFactor, WeatherSnapshot } from './types';
import {
  windPeaks, gaugeBandDisplayLabel as gaugeBandLabel, applyRouteAccessDetail, winterWaterStatus, type WinterWater,
} from '@paddletoday/api-contract';
import {
  isReviewedWaterStation, applyWinterRating, ratingForScore as ratingFromScore, winterEnabled, winterTripEvidence,
} from './winter-rating';
import { assessGauge, assessTrend, assessDnrInterpretation, computeRiverQuality } from './scoring/gauge';
import { highHeat, heatReview, missingWeatherInputs, scoringWeather } from './scoring/weather-coverage';
import { assessWeather } from './scoring/weather';
import { buildSafetyScoreLimits, forecastSafetyScoreCap, buildScoreBreakdown } from './scoring/breakdown';
import { computeConfidence, buildLiveDataStatus } from './scoring/confidence';
import {
  computeReadiness, buildDecisionChecklist, checklistStatusForWeather, weatherChecklistDetail,
} from './scoring/readiness';
import { buildOutlooks, buildOfflineOutlooks, compareFinalOutlooks } from './scoring/outlooks';
import {
  combinedImpact, buildExplanation, weatherLabel, trendLabel, titleCase, sourceStrengthViewModel,
  thresholdModelLabel, thresholdModelImpact, thresholdModelDetail, formatGauge,
} from './scoring/explanations';

export function scoreRiverCondition(args: {
  river: River;
  gauge: GaugeReading | null;
  weather: WeatherSnapshot | null;
  now?: Date;
  flowEvidence?: FlowEvidence;
  launchGauge?: GaugeReading | null;
  stageEvidence?: import('@paddletoday/api-contract').StageSample[];
  winterPolicy?: boolean;
  independentIce?: string;
  /** Temperature-only reading pre-authorized by isReviewedWaterStation in the provider path. */
  independentWater?: WinterWater | null;
}): RiverScoreResult {
  const now = args.now ?? new Date();
  // Evaluate all scoring gates against the same peaks. Keep raw observations for the chart and API.
  const clean = args.weather && scoringWeather(args.weather, now.getTime());
  const peaks = clean && windPeaks(clean, now.getTime());
  const weather = clean && peaks
    ? { ...clean, next12hWindMphMax: peaks.wind, next12hGustMphMax: peaks.gust }
    : null;
  const result = scoreObservedConditions({ ...args, weather, now });
  const guarded = applyFlowGuard(result, args.flowEvidence, now.getTime(), args.stageEvidence, args.launchGauge);
  const final = applyRouteAccessDetail({ ...guarded, weather: clean }, now.getTime());
  return { ...final, outlooks: compareFinalOutlooks(final) };
}

function scoreObservedConditions(args: Parameters<typeof scoreRiverCondition>[0]): RiverScoreResult {
  const enabled = args.winterPolicy ?? winterEnabled(args.river.slug);
  const gauge = args.gauge;
  const now = args.now ?? new Date();
  const evidenceFor = (reading: GaugeReading | null) =>
    winterTripEvidence({ ...args, gauge: reading, now: now.getTime() }, args.independentWater);
  if (gauge) {
    const authority = gaugeAuthority(args.river, gauge, now.getTime());
    if (authority.state === 'incompatible' || authority.state === 'invalid'
        || (authority.state === 'stale' && args.river.fallbackGaugeSources?.length
          && now.getTime() - Date.parse(gauge.observedAt) >= 48 * 3600000)) {
      // Keep a display-only observation separate from the scored gauge. This
      // also prevents legacy forecasts, planner and charts treating it as flow.
      const base = scoreBaseCondition({ ...args, gauge: null, now }, enabled);
      const result = enabled
        ? applyWinterRating(base, { ...evidenceFor(null), iceObservedAt: gauge.iceObservedAt }, args.independentIce)
        : base;
      const source = authority.source;
      const age = now.getTime() - Date.parse(gauge.observedAt);
      const reason = authority.state === 'stale'
        ? 'The last compatible gauge reading is stale. Wait for a current reading.'
        : authority.state === 'invalid'
          ? 'The gauge source, time or value could not be verified.'
          : source?.contextNote ?? 'The available measurement has no matching threshold profile for this route.';
      if (source && age >= -300000 && age < 86400000 && Number.isFinite(gauge.current)) {
        result.gaugeContext = {
          reason: authority.state, sourceId: gauge.sourceId, provider: source.provider,
          siteId: source.siteId, siteName: source.siteName, metric: source.metric,
          current: gauge.current, unit: gauge.unit, observedAt: gauge.observedAt,
        };
      }
      result.readiness.reason = reason;
      result.explanation = [reason, result.winter?.reason].filter(Boolean).join(' ');
      const context = result.gaugeContext;
      result.liveData.gauge.detail = context && source?.contextNote && context.reason === 'incompatible'
        ? reason + ' For reference only, ' + formatGauge(context.current, context.unit) + ' ' + context.unit +
          ' recorded at ' + new Date(context.observedAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC.'
        : reason;
      result.liveData.summary = reason;
      for (const factor of result.factors) {
        if (factor.id === 'gauge' || factor.id === 'live-data') factor.detail = reason;
      }
      for (const item of result.checklist) {
        if (item.label === 'Gauge check') item.detail = reason;
        if (item.label === 'Weather check' && checklistStatusForWeather(args.weather) === 'skip') {
          item.status = 'skip';
          item.detail = weatherChecklistDetail(args.weather);
        }
      }
      return result;
    }
  }
  const evidence = enabled ? evidenceFor(gauge) : null;
  let scoringGauge = gauge;
  let stationOnly = false;
  if (gauge) {
    // Keep the existing precaution for a fresh but unreviewed station. It
    // cannot establish the trip temperature or clear a possible ice warning.
    const fresh = (water: WinterWater | null) => winterWaterStatus(water, true, now.getTime(), now.getTime()) === 'fresh';
    const reviewed = evidence?.representative && fresh(evidence.water) ? evidence.water : null;
    const water = reviewed ?? (fresh(gauge) ? gauge : null);
    stationOnly = !!water && !reviewed && !isReviewedWaterStation(args.river, gauge.sourceId);
    scoringGauge = { ...gauge, waterTempF: water?.waterTempF ?? null,
      waterTempObservedAt: water?.waterTempObservedAt ?? null, waterTempSource: water?.waterTempSource ?? null };
  }
  const base = scoreBaseCondition({ ...args, gauge: scoringGauge, now }, enabled, stationOnly);
  if (gauge && base.liveData.gauge.state === 'stale' && args.river.fallbackGaugeSources?.length) {
    base.gaugeBandLabel = 'Historical reading only';
    base.explanation = 'Historical reading only. ' + base.liveData.gauge.detail;
    base.outlooks = buildOfflineOutlooks();
  }
  return evidence ? applyWinterRating({ ...base, gauge }, evidence, args.independentIce) : { ...base, gauge };
}

function scoreBaseCondition(args: Parameters<typeof scoreRiverCondition>[0], winter: boolean, stationOnly = false): RiverScoreResult {
  const now = args.now ?? new Date();
  const liveData = buildLiveDataStatus({
    river: args.river,
    gauge: args.gauge,
    weather: args.weather,
    now,
  });

  if (!args.gauge) {
    return scoreWithoutGauge({
      river: args.river,
      weather: args.weather,
      liveData,
      now,
    });
  }

  const gaugeAssessment = assessGauge(args.river, args.gauge);
  const trendAssessment = assessTrend(args.river, args.gauge, gaugeAssessment.band);
  const dnrInterpretationAssessment = assessDnrInterpretation(args.river, args.gauge);
  const assessments = assessWeather(args.river, args.gauge, args.weather, now, stationOnly);
  const { weatherAssessment, temperatureAssessment, comfortAssessment } = assessments;
  const riverQuality = computeRiverQuality(
    args.river,
    gaugeAssessment,
    trendAssessment,
    dnrInterpretationAssessment
  );
  const safetyScoreLimits = buildSafetyScoreLimits({
    stationOnly,
    river: args.river,
    gauge: args.gauge,
    liveData,
    dnrInterpretation: dnrInterpretationAssessment.value,
    hasDnrInterpretation: dnrInterpretationAssessment.hasInterpretation,
  });
  const confidence = computeConfidence({
    river: args.river,
    gauge: args.gauge,
    weather: args.weather,
    liveData,
  });
  const missing = missingWeatherInputs(args.weather);
  if (missing && args.weather) safetyScoreLimits.push({ limit: 74, reason: missing });
  if (highHeat(args.weather)) safetyScoreLimits.push({ limit: 74, reason: heatReview, reviewRequired: true });
  const checklist = buildDecisionChecklist({
    river: args.river,
    gauge: args.gauge,
    weather: args.weather,
    gaugeAssessment,
    trendAssessment,
    liveData,
  });
  const readiness = computeReadiness({
    recentRise: trendAssessment.rise,
    weather: args.weather,
    river: args.river,
    gauge: args.gauge,
    gaugeBand: gaugeAssessment.band,
    liveData,
    checklist,
    safetyScoreLimits,
    dnrInterpretation: dnrInterpretationAssessment.value,
    hasDnrInterpretation: dnrInterpretationAssessment.hasInterpretation,
  });
  if (readiness.status === 'skip') {
    safetyScoreLimits.push({ limit: 49, reason: 'Skip today limits the trip score to 49. ' + readiness.reason });
  }
  const scoreBreakdown = buildScoreBreakdown({
    assessments,
    weather: args.weather,
    riverQuality,
    riverQualityExplanation: `${gaugeAssessment.detail} ${trendAssessment.detail} ${dnrInterpretationAssessment.detail}`.trim(),
    additionalScoreLimits: safetyScoreLimits,
  });
  const score = scoreBreakdown.finalScore;
  const rating = ratingFromScore(score);
  const withholdOutlook = gaugeAssessment.flood ||
    (args.river.profile.upperLimitSource && gaugeAssessment.band === 'too-high');
  const outlooks = withholdOutlook ? buildOfflineOutlooks(gaugeAssessment.detail) : buildOutlooks({
    river: args.river,
    gauge: args.gauge,
    weather: args.weather,
    confidence,
    liveData,
    currentRiverQuality: riverQuality,
    gaugeBand: gaugeAssessment.band,
    safetyScoreCap: forecastSafetyScoreCap({
      winter,
      river: args.river,
      gauge: args.gauge,
      dnrInterpretation: dnrInterpretationAssessment.value,
      hasDnrInterpretation: dnrInterpretationAssessment.hasInterpretation,
    }),
  });

  const factors: ScoreFactor[] = [
    {
      id: 'flow-band',
      label: 'Flow band',
      value: gaugeBandLabel(gaugeAssessment.band),
      detail: gaugeAssessment.bandDetail,
      impact: gaugeAssessment.impact,
    },
    {
      id: 'gauge',
      label: 'Gauge now',
      value: `${formatGauge(args.gauge.current, args.gauge.unit)} ${args.gauge.unit}`,
      detail: gaugeAssessment.detail,
      impact: gaugeAssessment.impact,
    },
    {
      id: 'trend',
      label: 'Level trend',
      value: trendAssessment.rise ? 'Recent rise · ' + trendLabel(args.gauge) : trendLabel(args.gauge),
      detail: trendAssessment.detail,
      impact: trendAssessment.impact,
    },
    ...(dnrInterpretationAssessment.hasInterpretation
      ? [
          {
            id: 'dnr-interpretation',
            label: 'DNR interpretation',
            value: dnrInterpretationAssessment.value,
            detail: dnrInterpretationAssessment.detail,
            impact: dnrInterpretationAssessment.impact,
          } satisfies ScoreFactor,
        ]
      : []),
    {
      id: 'weather',
      label: 'Weather',
      value: weatherLabel(args.weather),
      detail: [weatherAssessment.detail, temperatureAssessment.detail].filter(Boolean).join(' '),
      impact: combinedImpact(weatherAssessment.impact, temperatureAssessment.impact),
    },
    {
      id: 'live-data',
      label: 'Live data coverage',
      value: titleCase(liveData.overall),
      detail: liveData.summary,
      impact:
        liveData.overall === 'live'
          ? 'positive'
          : liveData.overall === 'offline'
            ? 'negative'
            : 'warning',
    },
    {
      id: 'threshold-model',
      label: 'Threshold model',
      value: args.river.profile.upperLimitSource ? 'Low and high limits' : thresholdModelLabel(args.river.profile.thresholdModel),
      detail: thresholdModelDetail(args.river),
      impact: thresholdModelImpact(args.river.profile.thresholdModel),
    },
    {
      id: 'threshold-quality',
      label: 'Range source strength',
      value: sourceStrengthViewModel(args.river).guidanceLabel,
      detail: sourceStrengthViewModel(args.river).detail ?? '',
      impact: sourceStrengthViewModel(args.river).impact,
    },
    {
      id: 'difficulty',
      label: 'Difficulty',
      value: titleCase(args.river.profile.difficulty),
      detail: args.river.profile.difficultyNotes,
      impact: comfortAssessment.difficultyImpact,
    },
    {
      id: 'seasonality',
      label: 'Seasonality',
      value: comfortAssessment.seasonValue,
      detail: comfortAssessment.seasonDetail,
      impact: comfortAssessment.seasonImpact,
    },
  ];

  return {
    river: args.river,
    riverQuality,
    score,
    rating,
    readiness,
    gaugeBand: gaugeAssessment.band,
    gaugeBandLabel: gaugeBandLabel(gaugeAssessment.band),
    explanation: gaugeAssessment.flood ? gaugeAssessment.detail
      : readiness.reviewRequired || (readiness.status === 'withheld' && liveData.gauge.state === 'live')
      ? readiness.reason : buildExplanation({
      river: args.river,
      rating,
      gauge: args.gauge,
      weather: args.weather,
      gaugeAssessment,
      trendAssessment,
      weatherAssessment,
      temperatureAssessment,
      comfortAssessment,
      confidence,
      liveData,
    }),
    scoreBreakdown,
    confidence,
    liveData,
    factors,
    checklist,
    outlooks,
    gauge: args.gauge,
    weather: args.weather,
    generatedAt: now.toISOString(),
  };
}

function scoreWithoutGauge(args: {
  river: River;
  weather: WeatherSnapshot | null;
  liveData: LiveDataStatus;
  now: Date;
}): RiverScoreResult {
  const assessments = assessWeather(args.river, null, args.weather, args.now);
  const { weatherAssessment, temperatureAssessment, comfortAssessment } = assessments;
  const riverQuality = 30;
  const scoreBreakdown = buildScoreBreakdown({
    assessments,
    weather: args.weather,
    riverQuality,
    riverQualityExplanation: 'River quality is held down because the direct gauge is unavailable.',
    additionalScoreLimits: [],
  });
  const score = scoreBreakdown.finalScore;
  const confidence = computeConfidence({
    river: args.river,
    gauge: null,
    weather: args.weather,
    liveData: args.liveData,
  });

  return {
    river: args.river,
    riverQuality,
    score,
    rating: ratingFromScore(score),
    readiness: {
      status: 'withheld',
      label: 'Withheld',
      reason: 'A current gauge reading is required before Paddle Today issues launch readiness.',
    },
    gaugeBand: 'unavailable',
    gaugeBandLabel: 'Unavailable',
    explanation: `${args.river.name} cannot be scored confidently right now. ${args.liveData.summary}`,
    scoreBreakdown,
    confidence,
    liveData: args.liveData,
    factors: [
      {
        id: 'gauge',
        label: 'Gauge now',
        value: 'Unavailable',
        detail: 'The direct gauge could not be read, so the product cannot make a strong river-quality decision.',
        impact: 'warning',
      },
      {
        id: 'weather',
        label: 'Weather',
        value: weatherLabel(args.weather),
        detail: [weatherAssessment.detail, temperatureAssessment.detail].filter(Boolean).join(' '),
        impact: weatherAssessment.impact,
      },
      {
        id: 'live-data',
        label: 'Live data coverage',
        value: titleCase(args.liveData.overall),
        detail: args.liveData.summary,
        impact: args.liveData.overall === 'offline' ? 'negative' : 'warning',
      },
      {
        id: 'threshold-model',
        label: 'Threshold model',
        value: args.river.profile.upperLimitSource ? 'Low and high limits' : thresholdModelLabel(args.river.profile.thresholdModel),
        detail: thresholdModelDetail(args.river),
        impact: thresholdModelImpact(args.river.profile.thresholdModel),
      },
      {
        id: 'threshold-quality',
        label: 'Range source strength',
        value: sourceStrengthViewModel(args.river).guidanceLabel,
        detail: sourceStrengthViewModel(args.river).detail ?? '',
        impact: sourceStrengthViewModel(args.river).impact,
      },
      {
        id: 'seasonality',
        label: 'Seasonality',
        value: comfortAssessment.seasonValue,
        detail: comfortAssessment.seasonDetail,
        impact: comfortAssessment.seasonImpact,
      },
    ],
    checklist: [
      {
        status: 'skip',
        label: 'Gauge check',
        detail: 'The direct gauge is unavailable right now, so double-check this river before you drive.',
      },
      {
        status: 'watch',
        label: 'Weather check',
        detail: weatherAssessment.detail,
      },
      {
        status: 'watch',
        label: 'Access check',
        detail: 'Confirm put-in, take-out, and any local launch rules directly from the source links before you drive.',
      },
    ],
    outlooks: buildOfflineOutlooks(),
    gauge: null,
    weather: args.weather,
    generatedAt: args.now.toISOString(),
  };
}
