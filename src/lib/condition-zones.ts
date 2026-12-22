import { additionalDischarge, reviewedStages } from '@paddletoday/api-contract';
import { discontinuedThermometers, reviewedWaterStations, unverifiedThermometers } from '../data/winter-evidence';

type ConditionZoneInput = {
  slug?: string;
  riverId?: string;
  fallbackGaugeSources?: readonly { id: string; siteId: string; provider: string; metric: string; unit: string; datum?: string; sameSeriesAs?: string }[];
  name: string;
  gaugeSource: {
    provider: string;
    siteId: string;
    metric: string;
  };
  profile: {
    thresholdModel: string;
    idealMin?: number;
    idealMax?: number;
    tooLow?: number;
    tooHigh?: number;
    tooHighInclusive?: boolean;
    recommendedMaxExclusive?: boolean;
    /** The station reports flood conditions at or above tooHigh, even on floor-only profiles. */
    floodAtHigh?: boolean;
    upperLimitSource?: string;
    rainfallSensitivity: string;
    windSensitivity?: number;
    rainSensitivity?: number;
    tempSensitivity?: number;
    seasonMonths: number[];
  };
};

/**
 * Stable discovery key for routes that currently share the same water-
 * condition model. This is deliberately narrower than riverId: a long river
 * can have multiple gauges, threshold models, or hydrologic zones.
 */
export function conditionZoneIdForRiver(river: ConditionZoneInput) {
  const source = river.gaugeSource;
  const profile = river.profile;
  const riverKey = river.riverId || river.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const extra = additionalDischarge(river.slug);
  const threshold = [
    profile.thresholdModel,
    profile.idealMin,
    profile.idealMax,
    profile.tooLow,
    profile.tooHigh,
    profile.rainfallSensitivity,
    profile.windSensitivity,
    profile.rainSensitivity,
    profile.tempSensitivity,
    profile.seasonMonths.join(','),
    // Preserve all other cache keys. A numeric boundary alone cannot tell
    // whether equality used to be allowed or whether the rule is advisory.
    ...(profile.tooHighInclusive ? ['closed-high-v1'] : []),
    ...(profile.recommendedMaxExclusive ? ['recommended-max-v1'] : []),
    ...(profile.upperLimitSource ? [profile.upperLimitSource] : []),
    ...(extra ? ['launch', extra.siteId, extra.maxCfs] : []),
    ...reviewedStages(river.slug).map(s => 'stage-' + s.siteId + '-' + s.stopFeet + (s.aboveOnly ? '-above' : '')),
    ...(profile.floodAtHigh ? ['flood-high-v1'] : []),
  ].map((value) => value ?? '').join(':');

  // Reject pre-guard persisted scores for routes with alternate series.
  const alternates = river.fallbackGaugeSources?.length
    ? '::series-v2:' + river.fallbackGaugeSources.map(s =>
      [s.id, s.provider, s.siteId, s.metric, s.unit, s.datum, s.sameSeriesAs].join(':')).join('|')
    : '';
  // Two reaches can share a gauge while only one has a reviewed thermometer.
  // Keep this independent of process flags so writers and readers agree.
  const station = river.slug && Object.hasOwn(reviewedWaterStations, river.slug)
    ? reviewedWaterStations[river.slug] : undefined;
  const state = station && discontinuedThermometers.has(station) ? 'historical'
    : station && unverifiedThermometers.has(station) ? 'unverified' : 'active';
  const temperature = station ? '::thermometer-v1:' + station + ':' + state : '';
  return `${riverKey}::${source.provider}:${source.siteId}:${source.metric}:${threshold}${alternates}${temperature}`;
}
