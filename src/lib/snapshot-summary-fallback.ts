import { corridorForSlug } from '../data/route-corridors';
import type { RiverDetailApiResult, RiverSummaryApiItem } from './api-contract';
import { conditionZoneIdForRiver } from './condition-zones';
import { getRiverBySlug } from './rivers';
import { gaugeDisplayForSource } from './source-adapters';
import type { GaugeBand, River, RiverGaugeSource } from './types';

// The scoring zone did not change when the landing moved off Station Rapids.
// Restore only the affected routes' access metadata, never the observed values.
export function winneboujouAccess(river: River | undefined) {
  if (river?.slug !== 'bois-brule-river-stones-winneboujou'
    && river?.slug !== 'bois-brule-river-winneboujou-bois-brule') return undefined;
  const { latitude, longitude, putIn, takeOut, accessPoints } = river;
  return { latitude, longitude, putIn, takeOut, accessPoints };
}

export function normalizeSummarySnapshotItem(item: RiverSummaryApiItem): RiverSummaryApiItem {
  const river = getRiverBySlug(item.river.slug);
  const { safetyProfile: _safetyProfile, logistics: storedLogistics, ...storedRiver } = item.river;
  return {
    ...item,
    readiness: item.readiness ?? fallbackReadiness(item),
    river: {
      ...storedRiver,
      conditionZoneId: item.river.conditionZoneId || (river ? conditionZoneIdForRiver(river) : undefined),
      corridorId: item.river.corridorId || river?.corridorId || corridorForSlug(item.river.slug)?.corridorId,
      corridorLabel: item.river.corridorLabel || river?.corridorLabel || corridorForSlug(item.river.slug)?.label,
      continuityStatus: item.river.continuityStatus || river?.continuityStatus || corridorForSlug(item.river.slug)?.continuityStatus,
      estimatedPaddleTime: item.river.estimatedPaddleTime || river?.logistics?.estimatedPaddleTime || '',
      difficulty: item.river.difficulty || river?.profile.difficulty || 'moderate',
      routeType: item.river.routeType || river?.routeType || 'recreational',
      putIn: item.river.putIn || river?.putIn,
      takeOut: item.river.takeOut || river?.takeOut,
      accessPoints: item.river.accessPoints || river?.accessPoints,
      ...winneboujouAccess(river),
      logistics: {
        campingClassification:
          storedLogistics?.campingClassification
          ?? river?.logistics?.campingClassification
          ?? 'unknown',
      },
    },
  };
}

function fallbackReadiness(item: RiverSummaryApiItem): RiverSummaryApiItem['readiness'] {
  if (item.liveData.gaugeState !== 'live') {
    return { status: 'withheld', label: 'Withheld', reason: item.liveData.gaugeDetail };
  }
  if (item.rating === 'No-go') {
    return { status: 'skip', label: 'Skip', reason: item.explanation };
  }
  return { status: 'verify', label: 'Verify', reason: 'Refresh this stored result before using it as launch readiness.' };
}

export function detailFromSummaryItem(item: RiverSummaryApiItem): RiverDetailApiResult {
  const river = getRiverBySlug(item.river.slug);
  const normalized = normalizeSummarySnapshotItem(item);
  const gaugeSource = river?.gaugeSource ?? fallbackGaugeSource(item);
  const profile = river?.profile;

  return {
    river: {
      riverId: normalized.river.riverId,
      conditionZoneId: normalized.river.conditionZoneId,
      corridorId: normalized.river.corridorId,
      corridorLabel: normalized.river.corridorLabel,
      continuityStatus: normalized.river.continuityStatus,
      slug: normalized.river.slug,
      name: normalized.river.name,
      reach: normalized.river.reach,
      state: normalized.river.state,
      region: normalized.river.region,
      latitude: normalized.river.latitude,
      longitude: normalized.river.longitude,
      distanceLabel: normalized.river.distanceLabel,
      estimatedPaddleTime: normalized.river.estimatedPaddleTime,
      routeType: normalized.river.routeType,
      safetyProfile: normalized.river.safetyProfile ?? river?.safetyProfile,
      gaugeSource: {
        provider: gaugeSource.provider,
        siteName: gaugeSource.siteName,
        metric: gaugeSource.metric,
        unit: gaugeSource.unit,
        detailUrl: gaugeSource.detailUrl,
        hydrographUrl: gaugeSource.hydrographUrl,
        display: gaugeDisplayForSource(gaugeSource),
      },
      profile: {
        thresholdModel: profile?.thresholdModel ?? 'minimum-only',
        thresholdSourceStrength: profile?.thresholdSourceStrength ?? 'derived',
        idealMin: profile?.idealMin,
        idealMax: profile?.idealMax,
        tooLow: profile?.tooLow,
        tooHigh: profile?.tooHigh,
        upperLimitSource: profile?.upperLimitSource,
        difficulty: normalized.river.difficulty,
      },
      putIn: normalized.river.putIn,
      takeOut: normalized.river.takeOut,
      logistics: river?.logistics,
      segmentEdges: normalized.river.segmentEdges,
    },
    score: item.score,
    rating: item.rating,
    summaryGaugeNow: item.gaugeContext ? undefined : item.summary.gaugeNow,
    gaugeObservedAt: item.gaugeObservedAt,
    weatherObservedAt: item.weatherObservedAt,
    flowGuard: item.flowGuard,
    winterValidUntil: item.winterValidUntil,
    winter: item.winter,
    readiness: normalized.readiness,
    gaugeBand: gaugeBandFromSummary(item),
    gaugeBandLabel: item.gaugeBandLabel,
    explanation: item.explanation,
    scoreBreakdown: item.scoreBreakdown ?? fallbackScoreBreakdown(item),
    confidence: {
      score: item.confidence.score,
      label: item.confidence.label,
      level: confidenceLevel(item.confidence.label),
      reasons: [item.summary.confidenceText].filter(Boolean),
      warnings: item.liveData.overall === 'live' ? [] : [item.liveData.summary],
      rationale: [item.explanation],
    },
    liveData: {
      overall: item.liveData.overall,
      summary: item.liveData.summary,
      gauge: {
        state: item.liveData.gaugeState,
        ageMinutes: null,
        detail: item.liveData.gaugeDetail,
      },
      weather: {
        state: item.liveData.weatherState,
        ageMinutes: null,
        detail: item.liveData.weatherDetail,
      },
    },
    factors: [
      {
        id: 'summary-primary',
        label: 'Primary factor',
        value: item.summary.primaryFactor,
        detail: item.summary.shortExplanation || item.explanation,
        impact: item.rating === 'Strong' || item.rating === 'Good' ? 'positive' : item.rating === 'Fair' ? 'warning' : 'negative',
      },
      {
        id: 'summary-secondary',
        label: 'Secondary factor',
        value: item.summary.secondaryFactor,
        detail: item.summary.rawSignalLine || item.summary.gaugeNow,
        impact: 'neutral',
      },
    ],
    checklist: [
      {
        status: item.rating === 'Strong' || item.rating === 'Good' ? 'go' : item.rating === 'Fair' ? 'watch' : 'skip',
        label: 'Stored board call',
        detail: item.summary.shortExplanation || item.explanation,
      },
      {
        status: item.liveData.overall === 'live' ? 'go' : 'watch',
        label: 'Live data status',
        detail: item.liveData.summary,
      },
    ],
    outlooks: [],
    gauge: null,
    gaugeContext: item.gaugeContext,
    weather: null,
    generatedAt: item.generatedAt,
  };
}

function fallbackGaugeSource(item: RiverSummaryApiItem): RiverGaugeSource {
  return {
    id: `${item.river.slug}-fallback-gauge`,
    provider: 'usgs',
    siteId: '',
    metric: 'discharge_cfs',
    unit: 'cfs',
    kind: 'direct',
    siteName: item.river.name,
  };
}

function gaugeBandFromSummary(item: RiverSummaryApiItem): GaugeBand {
  const label = item.gaugeBandLabel.toLowerCase();
  if (label.includes('ideal')) return 'ideal';
  if (label.includes('too low')) return 'too-low';
  if (label.includes('too high')) return 'too-high';
  if (label.includes('low')) return 'low-shoulder';
  if (label.includes('high')) return 'high-shoulder';
  if (label.includes('minimum')) return 'minimum-met';
  return 'unknown';
}

function fallbackScoreBreakdown(item: RiverSummaryApiItem): RiverDetailApiResult['scoreBreakdown'] {
  return {
    riverQuality: item.score,
    windAdjustment: 0,
    temperatureAdjustment: 0,
    rainAdjustment: 0,
    comfortAdjustment: 0,
    rawTripScore: item.score,
    finalScore: item.score,
    capReasons: [],
    riverQualityExplanation: item.summary.gaugeNow || item.gaugeBandLabel,
    windExplanation: item.liveData.weatherDetail,
    temperatureExplanation: item.liveData.weatherDetail,
    rainExplanation: item.liveData.weatherDetail,
    comfortExplanation: item.summary.shortExplanation || item.explanation,
  };
}

function confidenceLevel(label: RiverSummaryApiItem['confidence']['label']): RiverDetailApiResult['confidence']['level'] {
  if (label === 'High') return 'high';
  if (label === 'Medium') return 'medium';
  return 'low';
}
