import type {
  ConfidenceResult,
  DecisionChecklistItem,
  GaugeSample,
  GaugeUnit,
  LiveDataStatus,
  RiverAccessPoint,
  CampingClassification,
  RiverOutlook,
  RiverReadinessResult,
  RouteType,
  RouteSafetyProfile,
  ScoreBreakdown,
  ScoreFactor,
  ScoreImpact,
  ScoreRating,
  WeatherSnapshot,
  RouteSegmentEdge,
} from '@paddletoday/api-contract';
export type {
  ApiErrorResponse,
  ChecklistStatus,
  CampingClassification,
  ConfidenceLabel,
  ConfidenceResult,
  DataFreshness,
  DecisionChecklistItem,
  ForecastWindow,
  GaugeSample,
  GaugeSourceDisplay,
  GaugeUnit,
  HourlyWeatherPoint,
  LiveDataOverall,
  LiveDataState,
  LiveDataStatus,
  OutlookAvailability,
  RiverAccessPoint,
  RiverHistoryApiResult,
  RiverHistoryDaySummary,
  RiverHistoryResponse,
  RiverHistorySnapshot,
  RiverOutlook,
  RiverReadinessResult,
  RouteType,
  RouteSafetyProfile,
  ScoreBreakdown,
  ScoreFactor,
  ScoreImpact,
  ScoreRating,
  WeatherSnapshot,
} from '@paddletoday/api-contract';

export type GaugeMetric = 'discharge_cfs' | 'gage_height_ft';
export type GaugeBand =
  | 'ideal'
  | 'low-shoulder'
  | 'high-shoulder'
  | 'minimum-met'
  | 'too-low'
  | 'too-high'
  | 'unknown';
export type GaugeKind = 'direct' | 'proxy';
export type RouteScoreEligibility = 'scored' | 'planning';
export type RouteScoreEligibilityReason = 'proxy_gauge';
export type RouteConsolidationRole = 'macro' | 'segment' | 'alternative';
export type SourceStrength = 'official' | 'mixed' | 'community' | 'derived';
export type RainfallSensitivity = 'low' | 'medium' | 'high';
export type ThresholdModel = 'two-sided' | 'minimum-only';
export type TrendDirection = 'rising' | 'steady' | 'falling' | 'unknown';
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

export interface SourceLink {
  label: string;
  url: string;
  provider?: SourceProvider;
}

export interface RiverGaugeSource {
  /** Explicitly reviewed alternate name for the identical instrument series. */
  sameSeriesAs?: string;
  /** Explain why a display-only alternate cannot be scored. */
  contextNote?: string;
  datum?: string;
  id: string;
  provider: GaugeProvider;
  siteId: string;
  metric: GaugeMetric;
  unit: GaugeUnit;
  metricLabel?: string;
  kind: GaugeKind;
  siteName: string;
  detailUrl?: string;
  hydrographUrl?: string;
}

export interface RiverEvidenceNote {
  label: string;
  value: string;
  note?: string;
  sourceUrl?: string;
}

export interface RiverScoringProfile {
  thresholdModel: ThresholdModel;
  idealMin?: number;
  idealMax?: number;
  tooLow?: number;
  tooHigh?: number;
  /** Treat the high threshold as a closed boundary when the source prohibits use at that exact reading. */
  tooHighInclusive?: boolean;
  /** A recommendation to stay below tooHigh, distinct from a legal closure. */
  recommendedMaxExclusive?: boolean;
  /** The station reports flood conditions at or above tooHigh, even on floor-only profiles. */
  floodAtHigh?: boolean;
  /** Skip strictly above tooHigh without inferring a preferred band or a legal closure. */
  upperLimitSource?: 'nps-unsafe' | 'aw-runnable' | 'guide-at' | 'guide-above' | 'flood-stage';
  thresholdSource: SourceLink;
  thresholdSourceStrength: SourceStrength;
  rainfallSensitivity: RainfallSensitivity;
  windSensitivity?: number;
  rainSensitivity?: number;
  tempSensitivity?: number;
  seasonMonths: number[];
  seasonNotes: string;
  difficulty: 'easy' | 'moderate' | 'hard';
  difficultyNotes: string;
  /** A launch rule the available live readings cannot verify. */
  requiredAccessCheck?: string;
  confidenceNotes: string;
}

export interface RiverRouteAccessPoint extends RiverAccessPoint {
  id: string;
  mileFromStart: number;
  segmentKind: 'lake' | 'transition' | 'creek';
  /** Route-shape waypoints are not public launches, landings, or access sites. */
  accessPointRole?: 'public-access' | 'navigation-waypoint';
  note?: string;
}

export interface RiverTripLogistics {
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

export interface RiverTripDetails {
  putIn: RiverAccessPoint;
  takeOut: RiverAccessPoint;
  logistics: RiverTripLogistics;
  accessPoints?: RiverRouteAccessPoint[];
  segmentEdges?: RouteSegmentEdge[];
  corridorId?: string;
  corridorLabel?: string;
  continuityStatus?: 'verified' | 'partial' | 'condition-family';
}

export interface RiverConsolidation {
  group: string;
  role: RouteConsolidationRole;
  relatedRouteIds: string[];
  note: string;
}

export interface River {
  id: string;
  riverId?: string;
  slug: string;
  name: string;
  reach: string;
  aliases?: string[];
  state: string;
  region: string;
  summary: string;
  seoTitle?: string;
  seoDescription?: string;
  statusText: string;
  latitude: number;
  longitude: number;
  routeType?: RouteType;
  safetyProfile?: RouteSafetyProfile;
  gaugeSource: RiverGaugeSource;
  fallbackGaugeSources?: RiverGaugeSource[];
  profile: RiverScoringProfile;
  putIn?: RiverAccessPoint;
  takeOut?: RiverAccessPoint;
  logistics?: RiverTripLogistics;
  accessPoints?: RiverRouteAccessPoint[];
  segmentEdges?: RiverTripDetails['segmentEdges'];
  corridorId?: RiverTripDetails['corridorId'];
  corridorLabel?: RiverTripDetails['corridorLabel'];
  continuityStatus?: RiverTripDetails['continuityStatus'];
  evidenceNotes: RiverEvidenceNote[];
  sourceLinks: SourceLink[];
  embedAccessNotice?: { message: string; source: SourceLink };
  consolidation?: RiverConsolidation;
  scoreEligibility?: RouteScoreEligibility;
  scoreEligibilityReason?: RouteScoreEligibilityReason;
}

export interface GaugeReading {
  iceObservedAt?: string;
  sourceId: string;
  observedAt: string;
  current: number;
  unit: GaugeUnit;
  trend: TrendDirection;
  delta24h: number | null;
  changePercent24h: number | null;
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

export interface RiverScoreResult {
  gaugeContext?: import('@paddletoday/api-contract').GaugeContext;
  flowGuard?: import('@paddletoday/api-contract').FlowGuard;
  winterValidUntil?: string;
  winterTrip?: import('@paddletoday/api-contract').WinterTripEvidence;
  winter?: import('@paddletoday/api-contract').WinterAssessment;
  river: River;
  riverQuality: number;
  score: number;
  rating: ScoreRating;
  readiness: RiverReadinessResult;
  gaugeBand: GaugeBand | 'unavailable';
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
