export { usStateAbbreviations } from './us-state-abbreviations';
export { normalizeApiText } from './normalize-api-text';
import type { CampingClassification } from './camping';
export { mobileDecisionEvents, webDecisionEvents } from './decision-events';
export { createDecisionDisplay, currentDecision, decisionDayKey, decisionVisit } from './decision-activity';
export { assessmentExpired, expireSummaryAssessment, expireDetailAssessment, expiredAssessmentMessage,
  isCurrentCallUnavailable, type CurrentCallEvidence, GAUGE_STALE_MINUTES, WEATHER_STALE_MINUTES,
  SNAPSHOT_MAX_AGE_MS, SNAPSHOT_MAX_CLOCK_SKEW_MS, snapshotFreshnessMetadata, staleSnapshotReadiness } from './snapshot-freshness';
import { routeHazardLabels, type RouteHazard } from './route-hazards';
export { routeHazardLabels, type RouteHazard } from './route-hazards';

export type ScoreRating = 'Strong' | 'Good' | 'Fair' | 'No-go';
export type ConfidenceLabel = 'Low' | 'Medium' | 'High';
export type LiveDataState = 'live' | 'stale' | 'unavailable';
export type LiveDataOverall = 'live' | 'degraded' | 'offline';
export type GaugeUnit = 'cfs' | 'ft';
export type GaugeMetric = 'discharge_cfs' | 'gage_height_ft';
export type GaugeProvider = 'usgs' | 'mn_dnr' | 'nwps' | 'co_dwr';
export type SourceProvider =
  | 'usgs'
  | 'mn_dnr'
  | 'american_whitewater'
  | 'miles_paddled'
  | 'wisconsin_river_trips'
  | 'wisconsin_trail_guide'
  | 'nps'
  | 'milwaukee_county'
  | 'urban_ecology_center'
  | 'milwaukee_riverkeeper'
  | 'local'
  | 'manual';
export type RouteType = 'recreational' | 'whitewater';
export type RouteRiskLevel = 'standard' | 'caution' | 'advanced';
export type RiverAlertThreshold = 'good' | 'strong';
export type RiverAlertState = 'below_threshold' | 'at_or_above_threshold';
export type RiverAlertDeliveryMethod = 'email' | 'push';
export type AreaNotificationType = 'nearby_today' | 'weekend_outlook';
export type GaugeBand =
  | 'ideal'
  | 'low-shoulder'
  | 'high-shoulder'
  | 'minimum-met'
  | 'too-low'
  | 'too-high'
  | 'unknown'
  | 'unavailable';

export interface AreaNotificationSubscriptionInput {
  expoPushToken: string;
  latitude: number;
  longitude: number;
  locationLabel: string;
  maxTravelMinutes: number;
  timeZone: string;
  todayEnabled: boolean;
  weekendEnabled: boolean;
}

export interface AreaNotificationSubscriptionPatch {
  subscriptionId: string;
  managementToken: string;
  expoPushToken?: string;
  latitude?: number;
  longitude?: number;
  locationLabel?: string;
  maxTravelMinutes?: number;
  timeZone?: string;
  todayEnabled?: boolean;
  weekendEnabled?: boolean;
  isActive?: boolean;
}

export interface AreaNotificationSubscriptionResponse {
  requestId: string;
  ok: true;
  created: boolean;
  subscription: {
    id: string;
    managementToken: string;
    locationLabel: string;
    maxTravelMinutes: number;
    todayEnabled: boolean;
    weekendEnabled: boolean;
    isActive: boolean;
  };
}
export type ScoreImpact = 'positive' | 'neutral' | 'negative' | 'warning';
export type ChecklistStatus = 'go' | 'watch' | 'skip';
export type OutlookAvailability = 'available' | 'withheld';
export type SourceTone =
  | 'usgs'
  | 'official'
  | 'american_whitewater'
  | 'wisconsin_river_trips'
  | 'wisconsin_trail_guide'
  | 'mixed'
  | 'community'
  | 'derived'
  | 'minimum';

export {
  campingClassificationLabel,
  classifyCamping,
  hasCampingSupport,
  hasOvernightCampingSupport,
  type CampingClassification,
} from './camping';

export {
  buildTodayBoardSnapshot,
  callLabelForRating,
  callLabelForDecision,
  callStateForRating,
  callStateForDecision,
  compareTodayBoardQuality,
  compareTodayAlphabetically,
  compareTodayCertainty,
  compareTodayConfidenceStatusScore,
  compareTodayLowestRisk,
  compareTodayScore,
  compareTodayScoreThenConfidence,
  compareTodayStatusThenScore,
  ratingDetailMessage,
  ratingVerdictLabel,
  qualityTierLabel,
  todayBoardConfidenceWeight,
  todayBoardRank,
  todayBoardRatingRiskWeight,
  todayBoardStatusWeight,
  type RatingVerdictOptions,
  type CallContext,
  type CallState,
  type DecisionCallState,
  type DecisionCallLabel,
  type CompactDecisionCallLabel,
  type DecisionReadinessStatus,
  type TodayBoardItem,
  type TodayBoardSnapshot,
} from './today-board';

export {
  distanceMiles,
  distancePenalty,
  estimateTravelMinutes,
  formatTravelDuration,
} from './location';

export {
  isValidEmailAddress,
  normalizeEmailAddress,
} from './validation';

export {
  gaugeBandDisplayLabel,
  friendlyCapReason,
  isColdWeatherDrivenCall,
  ratingToneKey,
  signedPoints,
  type ColdWeatherCallInput,
} from './presentation';

export {
  buildScoreBreakdownViewModel,
  type ScoreBreakdownRowKey,
  type ScoreBreakdownViewModel,
  type ScoreBreakdownViewModelRow,
} from './river-detail-view-model';

export {
  buildRiverReadinessViewModel,
  buildRiverWeatherViewModel,
  weatherConditionLabel,
  effectiveRiverLiveData,
  type RiverReadinessViewModel,
  type RiverReadinessViewModelOptions,
  type RiverWeatherRiskState,
  type RiverWeatherViewModel,
} from './river-detail-readiness-view-model';

export {
  buildHourlyWeatherTimingViewModel,
  classifyHourlyWeatherRisk,
  findFirstHourlyRain,
  formatHourlyWeatherLabel,
  hourlyWeatherConditionKind,
  type HourlyWeatherConditionKind,
  type HourlyWeatherPointViewModel,
  type HourlyWeatherRisk,
  type HourlyWeatherRiskKind,
  type HourlyWeatherRiskLevel,
  type HourlyWeatherTimingBadgeKind,
  type HourlyWeatherTimingTone,
  type HourlyWeatherTimingViewModel,
} from './hourly-weather-view-model';

export {
  buildSourceStrengthViewModel,
  type SourceStrengthViewModel,
  type SourceStrengthViewModelOptions,
  type ThresholdModel,
  type ThresholdSourceStrength,
} from './source-strength-view-model';

export {
  buildRiverDetailLogisticsViewModel,
  hasDocumentedShuttleFreeReturn,
  compactLogisticsValue,
  type RiverDetailLogisticsViewModel,
} from './river-detail-logistics-view-model';

export interface GaugeSourceDisplay {
  provider: GaugeProvider;
  label: string;
  shortLabel: string;
  primaryMetricLabel: string;
  secondaryMetricLabel: string | null;
  interpretationLabel: string | null;
  supportsRecentSamples: boolean;
  supportsHydrograph: boolean;
}

export interface RiverAccessPoint {
  noVehicleAccess?: true;
  accessPointRole?: 'public-access' | 'navigation-waypoint';
  id?: string;
  name: string;
  latitude?: number;
  longitude?: number;
  note?: string;
}

export interface RiverRouteAccessPoint extends RiverAccessPoint {
  id: string;
  mileFromStart: number;
  segmentKind: 'lake' | 'transition' | 'creek';
  note?: string;
}

export interface RiverRouteLogistics {
  distanceLabel: string;
  estimatedPaddleTime: string;
  shuttle: string;
  permits: string;
  camping: string;
  campingClassification?: CampingClassification;
  summary: string;
  accessCaveats: string[];
  watchFor: string[];
}

export interface RiverRouteSourceLink {
  label: string;
  url: string;
  provider?: string;
}

export interface RiverRouteEvidenceNote {
  label: string;
  value: string;
  note?: string;
  sourceUrl?: string;
}

export type RiverSummaryLogistics = Pick<RiverRouteLogistics, 'campingClassification'>;

export interface RouteSafetyProfile {
  riskLevel: RouteRiskLevel;
  hazards: RouteHazard[];
  safetyNotes: string[];
  reviewStatus: 'reviewed' | 'needs_review';
}

export const routeSafetyLevelLabels: Record<RouteRiskLevel, string> = {
  standard: 'Safety check',
  caution: 'Caution',
  advanced: 'Advanced route',
};

export function routeSafetySummary(profile?: RouteSafetyProfile) {
  if (profile?.riskLevel === 'advanced') {
    return 'This route has hazards that can create serious consequences if missed or misjudged. Paddle only with appropriate skill, equipment, and current local information.';
  }

  if (profile?.riskLevel === 'caution') {
    return 'This route has hazards or access considerations that require extra verification.';
  }

  return 'Verify conditions, access, hazards, closures, and takeouts before launching.';
}

export interface RouteSafetyViewModelOptions {
  standardTitle?: string;
  standardSummary?: string;
}

export interface RouteSafetyViewModel {
  riskLevel: RouteRiskLevel;
  tone: RouteRiskLevel;
  title: string;
  summary: string;
  hazards: Array<{
    key: RouteHazard;
    label: string;
  }>;
  notes: string[];
  reviewStatus: RouteSafetyProfile['reviewStatus'] | 'needs_review';
}

function normalizeRouteSafetyText(value: string) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function buildRouteSafetyViewModel(
  profile?: RouteSafetyProfile,
  options: RouteSafetyViewModelOptions = {}
): RouteSafetyViewModel {
  const riskLevel = profile?.riskLevel ?? 'standard';
  const canonicalSummary = routeSafetySummary(profile);
  const summary = riskLevel === 'standard'
    ? options.standardSummary ?? canonicalSummary
    : canonicalSummary;
  const title = riskLevel === 'standard'
    ? options.standardTitle ?? routeSafetyLevelLabels.standard
    : routeSafetyLevelLabels[riskLevel];
  const excludedSummaries = new Set([
    normalizeRouteSafetyText(canonicalSummary),
    normalizeRouteSafetyText(summary),
  ]);
  const seenNotes = new Set<string>();
  const notes = (profile?.safetyNotes ?? []).filter((note) => {
    const key = normalizeRouteSafetyText(note);
    if (!key || excludedSummaries.has(key) || seenNotes.has(key)) {
      return false;
    }
    seenNotes.add(key);
    return true;
  });

  return {
    riskLevel,
    tone: riskLevel,
    title,
    summary,
    hazards: (profile?.hazards ?? []).map((hazard) => ({
      key: hazard,
      label: routeHazardLabels[hazard],
    })),
    notes,
    reviewStatus: profile?.reviewStatus ?? 'needs_review',
  };
}

export interface ApprovedCommunityPhoto {
  id: string;
  src: string;
  alt: string;
  caption: string;
  credit?: string;
  takenLabel?: string;
  approvedAt: string;
  sourceSubmissionId: string;
}

export interface ApprovedTripReport {
  id: string;
  approvedAt: string;
  sourceSubmissionId: string;
  contributorName: string;
  tripDate: string;
  sentiment: 'great' | 'good' | 'mixed' | 'rough' | string;
  report: string;
  notes: string;
  photos?: ApprovedCommunityPhoto[];
}

export interface GaugeSample {
  estimated?: boolean;
  iceAffected?: boolean;
  observedAt: string;
  value: number;
}

export interface GaugeReading {
  iceObservedAt?: string;
  sourceId: string;
  observedAt: string;
  current: number;
  unit: GaugeUnit;
  trend: 'rising' | 'steady' | 'falling' | 'unknown';
  delta24h: number | null;
  changePercent24h: number | null;
  /** Lowest observation in the last three hours, selected before chart sampling. */
  recentLow?: GaugeSample;
  recentSamples: GaugeSample[];
  gaugeHeightNow: number | null;
  dischargeNow: number | null;
  waterTempF: number | null;
  waterTempObservedAt: string | null;
  gaugeSource: string;
  waterTempSource: string | null;
  gaugeInterpretation?: string | null;
  gaugeInterpretationRanges?: string[];
}

// Daily weather is context only. The call and confidence cover the weekend.
export interface WeekendDay {
  date: string;
  hours: number;
  rain: number | null;
  wind: number | null;
  gust: number | null;
  storm: boolean;
}

export interface ForecastWindow {
  days?: WeekendDay[];
  label: string;
  startDate: string | null;
  endDate: string | null;
  precipProbabilityMax: number | null;
  precipitationIn: number | null;
  windMphMax: number | null;
  gustMphMax?: number | null;
  stormRisk: boolean;
  weatherCode: number | null;
  temperatureHighF: number | null;
  temperatureLowF: number | null;
}

export { windPeaks, isSkipWind } from './wind';

export interface HourlyWeatherPoint {
  time: string;
  label: string;
  isDaytime: boolean | null;
  temperatureF: number | null;
  windMph: number | null;
  windGustMph: number | null;
  precipProbability: number | null;
  precipitationIn: number | null;
  weatherCode: number | null;
  conditionLabel: string | null;
}

export * from './winter-conditions';
export * from './trip-winter-message';

export interface WeatherSnapshot {
  hourlyAir?: { start: string; values: Array<number | null> };
  stationTemperature?: { time: string; value: number };
  lastObservedFreezeAt?: string;
  /** End of a well-observed thaw after a mild freeze. Wording only. */
  sustainedThawAt?: string;
  /** IANA timezone from the forecast location; older snapshots may omit it. */
  timeZone?: string | null;
  observedAt: string | null;
  temperatureF: number | null;
  windMph: number | null;
  gustMph: number | null;
  currentPrecipitationIn: number | null;
  next12hPrecipProbabilityMax: number | null;
  next12hPrecipitationIn: number | null;
  next12hPrecipStartsInHours: number | null;
  next12hWindMphMax: number | null;
  next12hGustMphMax?: number | null;
  next12hTemperatureHighF?: number | null;
  next12hStormRisk: boolean;
  weatherCode: number | null;
  conditionLabel: string | null;
  todayHourly: HourlyWeatherPoint[];
  tomorrow: ForecastWindow | null;
  weekend: ForecastWindow | null;
  recentRain24hIn: number | null;
  recentRain72hIn: number | null;
  precipitationProbabilityNow: number | null;
  rainTimingLabel: 'None' | 'Later today' | 'Next few hours' | 'Imminent';
  weatherSource: string;
  rainfallSource: string | null;
  waterTempSource: string | null;
}

export interface ScoreBreakdown {
  riverQuality: number;
  windAdjustment: number;
  temperatureAdjustment: number;
  rainAdjustment: number;
  comfortAdjustment: number;
  rawTripScore: number;
  finalScore: number;
  capReasons: string[];
  riverQualityExplanation: string;
  windExplanation: string;
  temperatureExplanation: string;
  rainExplanation: string;
  comfortExplanation: string;
}

export interface ScoreFactor {
  id: string;
  label: string;
  value: string;
  detail: string;
  impact: ScoreImpact;
}

export interface ConfidenceResult {
  score: number;
  label: ConfidenceLabel;
  level: 'high' | 'medium' | 'low';
  reasons: string[];
  warnings: string[];
  rationale: string[];
}

export interface DecisionChecklistItem {
  status: ChecklistStatus;
  label: string;
  detail: string;
}

export interface RiverOutlook {
  winter?: import('./winter-conditions').WinterAssessment;
  id: 'tomorrow' | 'weekend';
  label: string;
  availability: OutlookAvailability;
  score: number | null;
  rating: ScoreRating | null;
  confidence: ConfidenceLabel | null;
  direction: 'improving' | 'stable' | 'worsening' | 'uncertain';
  scoreRange: { min: number; max: number; limited?: boolean } | null;
  explanation: string;
}

export type RiverReadinessStatus = 'ready' | 'verify' | 'withheld' | 'skip';

export interface RiverReadinessResult {
  /** An unresolved local hazard needs review before proactively suggesting the trip. */
  reviewRequired?: true;
  status: RiverReadinessStatus;
  label: 'Ready' | 'Verify' | 'Withheld' | 'Skip';
  reason: string;
}

export interface DataFreshness {
  state: LiveDataState;
  ageMinutes: number | null;
  detail: string;
}

export interface LiveDataStatus {
  overall: LiveDataOverall;
  summary: string;
  gauge: DataFreshness;
  weather: DataFreshness;
}

export interface ExploreCatalogResponse {
  scope?: import('./mobile-discovery').MobileScopeMetadata;
  states?: string[];
  groupCounts?: Record<string, number>;
  requestId: string;
  generatedAt: string | null;
  snapshotStatus: string;
  riverCount: number;
  rivers: RiverSummaryApiItem[];
  coverage: {
    catalogRevision: string;
    publicRoutes: number;
    scoredRoutes: number;
    planningRoutes: number;
    missingScores: number;
    missingScoreStates: string[];
  };
}

/** Display-only measurement. Never apply the route profile to this value. */
export interface GaugeContext {
  reason: 'incompatible' | 'stale' | 'invalid';
  sourceId: string;
  provider?: string;
  siteId?: string;
  siteName?: string;
  metric?: string;
  current: number;
  unit: GaugeUnit;
  observedAt: string;
}

export interface RiverSummaryApiItem {
  gaugeContext?: GaugeContext;
  /** ISO source instants when available. Display-only readings keep their time on gaugeContext. */
  /** Omitted on standard USGS rows. */
  gaugeProvider?: GaugeProvider;
  gaugeObservedAt?: string;
  weatherObservedAt?: string;
  flowGuard?: import('./flow-guard').FlowGuard;
  winterValidUntil?: string;
  winter?: import('./winter-conditions').WinterAssessment;
  river: {
    scoreEligibility?: 'scored' | 'planning';
    scoreEligibilityReason?: 'proxy_gauge';
    riverId?: string;
    conditionZoneId?: string;
    corridorId?: string;
    corridorLabel?: string;
    continuityStatus?: 'verified' | 'partial' | 'condition-family';
    slug: string;
    name: string;
    reach: string;
    state: string;
    region: string;
    latitude: number;
    longitude: number;
    distanceLabel: string;
    estimatedPaddleTime: string;
    difficulty: 'easy' | 'moderate' | 'hard';
    routeType: RouteType;
    safetyProfile?: RouteSafetyProfile;
    putIn?: RiverAccessPoint;
    takeOut?: RiverAccessPoint;
    accessPoints?: RiverRouteAccessPoint[];
    segmentEdges?: import('./route-planning').RouteSegmentEdge[];
    logistics?: RiverSummaryLogistics;
  };
  sources: Array<{
    label: string;
    tone: SourceTone;
  }>;
  score: number;
  rating: ScoreRating;
  readiness: RiverReadinessResult;
  gaugeBandLabel: string;
  explanation: string;
  confidence: {
    score: number;
    label: ConfidenceLabel;
  };
  liveData: {
    overall: LiveDataOverall;
    summary: string;
    gaugeState: LiveDataState;
    gaugeDetail: string;
    weatherState: LiveDataState;
    weatherDetail: string;
  };
  summary: {
    cardText: string;
    shortExplanation: string;
    rawSignalLine: string;
    gaugeNow: string;
    confidenceText: string;
    freshnessText: string;
    primaryFactor: string;
    secondaryFactor: string;
  };
  scoreBreakdown?: ScoreBreakdown;
  generatedAt: string;
}

export interface WeekendSummaryApiItem {
  flowGuard?: import('./flow-guard').FlowGuard;
  winterValidUntil?: string;
  river: {
    scoreEligibility?: 'scored' | 'planning';
    scoreEligibilityReason?: 'proxy_gauge';
    riverId?: string;
    conditionZoneId?: string;
    corridorId?: string;
    corridorLabel?: string;
    continuityStatus?: 'verified' | 'partial' | 'condition-family';
    slug: string;
    name: string;
    reach: string;
    state: string;
    region: string;
    latitude: number;
    longitude: number;
    distanceLabel: string;
    estimatedPaddleTime: string;
    difficulty: 'easy' | 'moderate' | 'hard';
    routeType: RouteType;
    safetyProfile?: RouteSafetyProfile;
    putIn?: RiverAccessPoint;
    takeOut?: RiverAccessPoint;
    accessPoints?: RiverRouteAccessPoint[];
    segmentEdges?: import('./route-planning').RouteSegmentEdge[];
    logistics?: RiverSummaryLogistics;
  };
  current: {
    score: number;
    rating: ScoreRating;
    gaugeBandLabel: string;
  };
  weekend: {
    label: string;
    days?: WeekendDay[];
    forecastStartDate?: string | null;
    forecastEndDate?: string | null;
    score: number;
    rating: ScoreRating;
    confidence: ConfidenceLabel;
    explanation: string;
    summary: string;
    signalLine: string;
  };
  liveData: {
    overall: LiveDataOverall;
    summary: string;
    gaugeState: LiveDataState;
    gaugeDetail: string;
    weatherState: LiveDataState;
    weatherDetail: string;
  };
  generatedAt: string;
}

export * from './route-planning';
export * from './sawtooth-access';
export * from './route-access';
export * from './flow-guard';
export * from './suwannee';
// Preserve the original access transform names for existing app builds.
export {
  applyRouteAccessSummary as applySawtoothSummary,
  applyRouteAccessDetail as applySawtoothDetail,
  applyRouteAccessWeekend as applySawtoothWeekend,
} from './route-access';
export * from './day-trip-agent';

export interface RiverDetailApiResult {
  /** Display-only value with units from this same summary snapshot. */
  summaryGaugeNow?: string;
  /** Source instants retained on summary fallbacks without raw readings. */
  gaugeObservedAt?: string;
  weatherObservedAt?: string;
  gaugeContext?: GaugeContext;
  flowGuard?: import('./flow-guard').FlowGuard;
  winterValidUntil?: string;
  winterTrip?: import('./winter-conditions').WinterTripEvidence;
  winter?: import('./winter-conditions').WinterAssessment;
  river: {
    scoreEligibility?: 'scored' | 'planning';
    scoreEligibilityReason?: 'proxy_gauge';
    riverId?: string;
    conditionZoneId?: string;
    corridorId?: string;
    corridorLabel?: string;
    continuityStatus?: 'verified' | 'partial' | 'condition-family';
    slug: string;
    name: string;
    reach: string;
    state: string;
    region: string;
    latitude: number;
    longitude: number;
    distanceLabel: string;
    estimatedPaddleTime: string;
    routeType: RouteType;
    safetyProfile?: RouteSafetyProfile;
    gaugeSource: {
      provider: GaugeProvider;
      siteName?: string;
      metric: GaugeMetric;
      unit: GaugeUnit;
      detailUrl?: string;
      hydrographUrl?: string;
      display: GaugeSourceDisplay;
    };
    profile: {
      thresholdModel: 'two-sided' | 'minimum-only';
      thresholdSourceStrength: 'official' | 'mixed' | 'community' | 'derived';
      idealMin?: number;
      idealMax?: number;
      tooLow?: number;
      tooHigh?: number;
      upperLimitSource?: 'nps-unsafe' | 'aw-runnable' | 'guide-at' | 'guide-above' | 'flood-stage';
      difficulty: 'easy' | 'moderate' | 'hard';
    };
    putIn?: RiverAccessPoint;
    takeOut?: RiverAccessPoint;
    accessPoints?: RiverRouteAccessPoint[];
    segmentEdges?: import('./route-planning').RouteSegmentEdge[];
    logistics?: RiverRouteLogistics;
    sourceLinks?: RiverRouteSourceLink[];
    evidenceNotes?: RiverRouteEvidenceNote[];
  };
  sources?: RiverSummaryApiItem['sources'];
  score: number;
  rating: ScoreRating;
  readiness: RiverReadinessResult;
  gaugeBand: GaugeBand;
  gaugeBandLabel: string;
  explanation: string;
  scoreBreakdown: ScoreBreakdown;
  confidence: ConfidenceResult;
  liveData: LiveDataStatus;
  factors: ScoreFactor[];
  checklist: DecisionChecklistItem[];
  outlooks: RiverOutlook[];
  gauge: GaugeReading | null;
  weather: WeatherSnapshot | null;
  generatedAt: string;
}

export interface RiverGroupHeroPhoto {
  src: string;
  alt: string;
  caption: string;
  credit: string;
  sourceUrl?: string;
  licenseLabel: string;
  licenseUrl?: string;
  width?: number;
  height?: number;
}

export interface RiverGroupApiResult {
  group: {
    riverId: string;
    name: string;
    routeCount: number;
    scoredRouteCount?: number;
    planningRouteCount?: number;
    stateSummary: string;
    regionSummary: string;
    regions?: string[];
    difficultyOptions?: Array<'easy' | 'moderate' | 'hard'>;
    distanceRange?: {
      minMiles: number;
      maxMiles: number;
      label: string;
    } | null;
    heroPhoto?: RiverGroupHeroPhoto | null;
  };
  routes: RiverDetailApiResult[];
}

export interface RiverHistorySnapshot {
  slug: string;
  capturedAt: string;
  localDate: string;
  localHour: string;
  score: number;
  rating: ScoreRating;
  riverQuality: number;
  windAdjustment: number;
  temperatureAdjustment: number;
  rainAdjustment: number;
  comfortAdjustment: number;
  gaugeBandLabel: string;
  gaugeNow: string | null;
  temperatureF: number | null;
  windMph: number | null;
  rainChance: number | null;
}

export interface RiverHistoryDaySummary {
  date: string;
  avgScore: number;
  minScore: number;
  maxScore: number;
  latestScore: number;
  latestRating: ScoreRating;
  sampleCount: number;
  morningScore: number | null;
  afternoonScore: number | null;
}

export interface RiverHistoryApiResult {
  river: {
    slug: string;
    name: string;
    reach: string;
  };
  latestSnapshotAt: string | null;
  days: RiverHistoryDaySummary[];
  todayHourly: RiverHistorySnapshot[];
}

export type SnapshotStatus = 'live' | 'fresh' | 'stale';

export interface SnapshotResponseMetadata {
  scope?: import('./mobile-discovery').MobileScopeMetadata;
  states?: string[];
  groupCounts?: Record<string, number>;
  snapshotStatus?: SnapshotStatus;
  snapshotAgeSeconds?: number;
}

export interface UnlistedRoute {
  slug: string;
  status: 'review' | 'retired' | 'moved' | 'unlisted';
  riverId?: string;
}

export interface RiverSummaryResponse extends SnapshotResponseMetadata {
  /** Catalog status for explicitly requested slugs only. Missing data alone is not evidence of retirement. */
  unlistedRoutes?: UnlistedRoute[];
  requestId: string;
  generatedAt: string;
  riverCount: number;
  rivers: RiverSummaryApiItem[];
}

export interface WeekendSummaryResponse extends SnapshotResponseMetadata {
  requestId: string;
  generatedAt: string;
  label: string;
  riverCount: number;
  withheldCount: number;
  rivers: WeekendSummaryApiItem[];
}

export interface RiverDetailResponse extends SnapshotResponseMetadata {
  requestId: string;
  generatedAt: string;
  result: RiverDetailApiResult;
}

export interface RiverGroupResponse extends SnapshotResponseMetadata {
  requestId: string;
  generatedAt: string;
  result: RiverGroupApiResult;
}

export interface RiverCamera {
  id: string;
  name: string;
  siteId: string;
  imageUrl: string;
  capturedAt: string;
  sourceUrl: string;
}

export interface RiverCamerasResponse {
  requestId: string;
  cameras: RiverCamera[];
}

export interface GaugeContextObservation {
  value: number | null;
  unit: string;
  observedAt: string;
  approvalStatus: string | null;
  qualifiers: string[];
}

export interface RiverGaugeContext {
  siteId: string;
  sourceUrl: string;
  fetchedAt: string;
  primary: GaugeContextObservation | null;
  changes: Array<{ hours: number; delta: number; from: string; to: string }>;
  waterTemperature: GaugeContextObservation | null;
  waterTemperatureChange24h: number | null;
  turbidity: GaugeContextObservation | null;
  seasonalFlow: {
    dailyMean: GaugeContextObservation;
    date: string;
    lowerQuartile: number;
    median: number;
    upperQuartile: number;
    sampleCount: number;
    category: 'below typical' | 'typical' | 'above typical';
  } | null;
  unavailable: string[];
}

export interface RiverGaugeContextResponse {
  requestId: string;
  context: RiverGaugeContext | null;
}

export { gaugeContextRows } from './gauge-context';

export interface RiverHistoryResponse {
  requestId: string;
  generatedAt: string;
  result: RiverHistoryApiResult;
}

export interface ApiErrorResponse {
  requestId?: string;
  error: string;
  message?: string;
}

export interface RouteCommunityResponse {
  requestId: string;
  riverSlug: string;
  photos: ApprovedCommunityPhoto[];
  reports: ApprovedTripReport[];
}

export interface CreateRiverAlertRequest {
  email?: string;
  expoPushToken?: string;
  deliveryMethod?: RiverAlertDeliveryMethod;
  riverSlug: string;
  threshold: RiverAlertThreshold;
  company?: string;
}

export interface UnsubscribeRiverAlertResponse {
  ok: true;
  unsubscribed?: boolean;
  alreadyInactive?: boolean;
  alert: { id: string; threshold: RiverAlertThreshold; riverSlug: string };
}

export interface CreateRiverAlertResponse {
  requestId: string;
  ok: true;
  duplicate: boolean;
  reactivated: boolean;
  alert: {
    id: string;
    managementToken?: string;
    threshold: RiverAlertThreshold;
    riverSlug: string;
    lastState: RiverAlertState;
    deliveryMethod: RiverAlertDeliveryMethod;
  };
}

export interface CreateRiverRequestRequest {
  routeName: string;
  state: string;
  putIn?: string;
  takeOut?: string;
  sources?: string;
  notes: string;
  replyEmail?: string;
  company?: string;
}

export interface CreateRiverRequestResponse {
  requestId: string;
  ok: true;
  stored: boolean;
  storage?: 'local' | string;
}

export interface RiverGeometryResponse {
  requestId: string;
  routeId: string;
  state: string | null;
  source: string;
  geometry: {
    type: 'MultiLineString' | 'LineString';
    coordinates: number[][][] | number[][];
  };
}

export type AppFeedbackCategory =
  | 'route_coverage'
  | 'river_calls'
  | 'maps'
  | 'alerts'
  | 'usability'
  | 'other';

export interface CreateAppFeedbackRequest {
  category: AppFeedbackCategory;
  message: string;
  replyEmail?: string;
  sourceScreen?: string;
  appVersion?: string;
  platform?: string;
  company?: string;
}

export interface CreateAppFeedbackResponse {
  requestId: string;
  ok: true;
  stored: boolean;
  storage?: 'local' | string;
  notificationSent?: boolean;
}

export interface RouteContributionFileInput {
  name: string;
  type: string;
  size: number;
  lastModified?: number;
  dataUrl: string;
  caption?: string;
}

export type ObservedWaterLevel = 'too-low' | 'low' | 'ideal' | 'high' | 'unsafe' | 'unknown';
export type TripCompletion = 'completed' | 'shortened' | 'aborted' | 'not-launched';
export type TripOutcomeVerdict = 'unsafe' | 'poor' | 'fair' | 'good' | 'excellent';
export type ScoringGaugeTrend = 'rising' | 'steady' | 'falling' | 'unknown';

export interface ScoringOutcomeObservationInput {
  schemaVersion: 1;
  decisionCapturedAt?: string;
  decisionPolicyRevision?: string;
  evidenceAgeMinutes?: number;
  appScore?: number;
  appRating?: ScoreRating;
  appConfidence?: number;
  appReadiness?: RiverReadinessStatus;
  thresholdModel?: 'two-sided' | 'minimum-only';
  thresholdSourceStrength?: 'official' | 'mixed' | 'community' | 'derived';
  gaugeValue?: number;
  gaugeUnit?: GaugeUnit;
  gaugeTrend?: ScoringGaugeTrend;
  observedWaterLevel: ObservedWaterLevel;
  tripCompletion: TripCompletion;
  overallVerdict: TripOutcomeVerdict;
  comfortRating?: 1 | 2 | 3 | 4 | 5;
  accessStatus?: 'open' | 'limited' | 'closed' | 'unknown';
  paddlerExperience?: 'beginner' | 'intermediate' | 'advanced' | 'guide';
  craftType?: 'canoe' | 'recreational-kayak' | 'touring-kayak' | 'whitewater-kayak' | 'packraft' | 'sup' | 'other';
  hazards?: string[];
  reasonCodes?: string[];
}

export interface CreateRouteReportRequest {
  riverSlug: string;
  contributorName: string;
  contributorEmail: string;
  tripDate?: string;
  tripSentiment?: 'great' | 'good' | 'mixed' | 'rough' | string;
  tripReport: string;
  notes?: string;
  rightsConfirmed?: boolean;
  reviewConsent: boolean;
  company?: string;
  files?: RouteContributionFileInput[];
  scoringOutcome?: ScoringOutcomeObservationInput;
}

export type CreateRouteContributionRequest = CreateRouteReportRequest;

export interface CreateRouteReportResponse {
  requestId: string;
  ok: true;
  stored: boolean;
  storage?: 'local' | string;
  submissionId?: string;
}

export interface CreateRouteContributionResponse {
  requestId: string;
  ok: true;
  stored: boolean;
  storage: string;
  submissionId: string;
}

export * from './saved-route-changes';

export { boundedPaddleTimeHours, segmentPaddleMinutes, parsePaddleTimeHours, formatPaddleTimeLabel, fitsPaddleTimeLimit } from './paddle-duration';
export { normalizeSearchText, routeSearchText, createRouteSearch, createTripSearch } from './search-text';

/** Public route metadata, independent of live scoring and snapshot coverage. */
export interface RiverCatalogItem {
  river: Pick<RiverSummaryApiItem['river'], 'slug' | 'riverId' | 'name' | 'state' | 'region'>;
}
export interface RiverCatalogResponse {
  rivers: RiverCatalogItem[];
}
export * from './account-sync';
export * from './shared-trip-plan';
export * from './trips';
export * from './trip-notes';
export * from './mobile-discovery';
export * from './mobile-conditions-wire';
export * from './weekend-distance';
export * from './weekend-ranking';
export * from './weekend-selection';
export * from './river-hub-distance';
