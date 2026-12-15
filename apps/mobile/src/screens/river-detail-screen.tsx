import { loadRouteCatalog } from '../lib/deferred-route-catalog';
import { routeOutlineNotice } from '../lib/route-outline';
import { accessCoordinate, isGeoPoint } from '@paddletoday/geo';
import { useIsFocused } from '@react-navigation/native';
import { AppButton } from '../components/app-button';
import { useQueryClient } from '@tanstack/react-query';
import { compactPaddleTime } from '../lib/route-facts';
import { refreshDeviceConnectivity, useOnlineStatus } from '../hooks/use-online-status';
import { AlertSetupSheet } from '../components/alert-setup-sheet';
import { FormExitGuard } from '../components/form-exit-guard';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { MotionReveal } from '../components/motion-reveal';
import { MotionChevron } from '../components/motion-chevron';
import { validateRouteReport } from '../lib/route-report-validation';
import { submissionFailureMessage } from '../lib/submission-results';
import { AccessPointSelector } from '../components/access-point-selector';
import { routeDecisionPresentation } from '../lib/map-decision';
import { HourlyWeatherStrip, WeatherDecisionCard, WinterWeatherCard } from '../components/river-weather-cards';
import { currentWeatherView } from '../lib/weather-view';
import { AlertPreferencesNotice } from '../components/alert-preferences-notice';
import {
  buildRiverDetailLogisticsViewModel,
  buildRiverReadinessViewModel,
  buildRouteSafetyViewModel,
  buildScoreBreakdownViewModel,
  campingClassificationLabel,
  callStateForDecision,
  createDecisionDisplay,
  currentDecision,
  winterSuggestionAllowed,
  isRouteLanding,
  routeAccessPoints,
  routeSelectionFacts,
  signedPoints,
  type ApprovedCommunityPhoto,
  type ApprovedTripReport,
  type DecisionCallState,
  type DecisionChecklistItem,
  type LiveDataStatus,
  type ExploreCatalogResponse,
  type DecisionReadinessStatus,
  type RiverAccessPoint,
  type RiverRouteAccessPoint,
  type RiverAlertThreshold,
  type CreateRouteContributionRequest,
  type RiverDetailApiResult,
  type RiverGeometryResponse,
  type RiverSummaryApiItem,
  type RiverOutlook,
  type ScoreBreakdown,
} from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Pressable,
  RefreshControl,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  riverQueryKeys,
  riverGeometryQueryOptions,
  EXPLORE_STALE_TIME,
  useCreateRiverAlertMutation,
  useCreateRouteContributionMutation,
  useRiverGeometryQuery,
  useRiverDetailQuery,
  useRiverGroupQuery,
  useRiverHistoryQuery,
  useRiverSummaryQuery,
  useRouteCommunityQuery,
} from '../api/queries';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { HistoryBars } from '../components/history-bars';
import { AppErrorState, AppRefreshNotice } from '../components/app-state';
import { decisionColors, ratingColors } from '../components/rating-pill';
import { RoutePhotoCard } from '../components/route-photo-card';
import { RiverCameraCard } from '../components/river-camera-card';
import { RiverGaugeContextCard } from '../components/river-gauge-context-card';
import { RoutePhotoFallback } from '../components/route-photo-fallback';
import { RouteReportSheet, type SelectedReportPhoto } from '../components/route-report-sheet';
import { RouteDirectionActions } from '../components/route-direction-actions';
import { PrepareTripSheet } from '../components/prepare-trip-sheet';
import { RoutePlotMap, type RoutePlotPoint, type RouteSpanCoordinate } from '../components/route-plot-map';
import { SaveToggleButton } from '../components/save-toggle-button';
import { SectionCard } from '../components/section-card';
import { StatusPill } from '../components/status-pill';
import { alertMutationMessage, alertThresholdLabel } from '../lib/alerts';
import { resolveApiUrl, resolveWebUrl } from '../lib/api-base-url';
import {
  callForRating,
  qualityForRating,
  formatGaugeValue,
  formatPercent,
  formatTemperature,
  formatTimestamp,
  normalizeApiText,
} from '../lib/format';
import { mapUrlForAccessPoint } from '../lib/maps';
import { openExternalUrl } from '../lib/external-links';
import { endpointSnappedRouteCoordinates } from '../lib/river-geometry';
import { registerForRiverAlertPushNotifications } from '../lib/native-notifications';
import { captureAppException, recordDecisionView, trackAppEvent } from '../lib/observability';
import {
  normalizeReportPhotoBatch,
  ROUTE_REPORT_MAX_PHOTOS,
} from '../lib/report-photos';
import { androidBottomInset } from '../lib/safe-area';
import { useAlertPreferences } from '../providers/alert-preferences-provider';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { useRecentRoute } from '../hooks/use-recent-route';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

const DETAIL_SECTIONS = ['Today', 'Access', 'Reports', 'More'] as const;
const ANDROID_NAV_CONTROL_MIN_INSET = 96;

type DetailSection = (typeof DETAIL_SECTIONS)[number];

type GaugeBandVisualModel = {
  currentPercent: number;
  idealLeftPercent: number;
  idealWidthPercent: number;
  currentLabel: string;
  statusLabel: string;
  targetRangeLabel: string;
  lowLabel: string;
  idealLabel: string;
  highLabel: string;
  markerTone: object;
};

export default function RiverDetailScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();
  const params = useLocalSearchParams<{
    slug?: string | string[];
    putin?: string | string[];
    takeout?: string | string[];
    prepare?: string | string[];
    source?: string | string[];
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom, ANDROID_NAV_CONTROL_MIN_INSET);
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug ?? '';
  const prepareRequest = firstParamValue(params.prepare);
  const handledPrepareRequest = useRef<string | null>(null);
  const routeSource = firstParamValue(params.source);
  const detailQuery = useRiverDetailQuery(slug);
  const online = useOnlineStatus();
  const focused = useIsFocused();
  const decisionDisplay = useMemo(() => createDecisionDisplay(), [slug]);
  const visibleCheck = useRef<((requested: boolean, data?: typeof detailQuery.data) => void) | null>(null);
  const rechecking = useRef(false);
  useEffect(() => {
    const check = (requested: boolean, data = detailQuery.data) => {
      if (!focused || AppState.currentState !== 'active') return;
      const eligible = online && detailQuery.isSuccess && currentDecision(data, slug);
      if (decisionDisplay(requested, eligible)) void recordDecisionView();
    };
    visibleCheck.current = check;
    check(false);
    return () => { visibleCheck.current = null; };
  }, [decisionDisplay, focused, online, detailQuery.isSuccess, detailQuery.data, slug]);
  useEffect(() => {
    if (!focused) return;
    const resume = () => visibleCheck.current?.(true);
    resume();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') resume();
    });
    return () => subscription.remove();
  }, [focused, slug]);

  async function refreshRouteConditions() {
    if (rechecking.current) return;
    rechecking.current = true;
    let current = false;
    try {
      if (await refreshDeviceConnectivity()) {
        const result = await detailQuery.refetch({ cancelRefetch: false });
        current = result.isSuccess && !result.isFetching && currentDecision(result.data, slug);
        if (current) visibleCheck.current?.(true, result.data);
      }
    } catch {
      // Keep the offline state visible if the device reachability check fails.
    } finally {
      rechecking.current = false;
      trackAppEvent(current ? 'decision_recheck' : 'decision_recheck_failed');
    }
  }
  const createAlertMutation = useCreateRiverAlertMutation();
  const createContributionMutation = useCreateRouteContributionMutation();
  const { email: storedEmail, setEmail, recordRouteAlert } = useAlertPreferences();
  const { isSaved, toggleSavedRiver, saveForLater, isHydrated, isUpdatingSavedRiver } = useSavedRivers();
  const scrollRef = useRef<ScrollView | null>(null);
  const cameraViewportCheck = useRef<(() => void) | null>(null);
  const gaugeContextViewportCheck = useRef<(() => void) | null>(null);
  const sectionTabsYRef = useRef(0);
  const sectionTabsHeightRef = useRef(0);
  const sectionContentYRef = useRef(0);
  const pendingSectionScrollRef = useRef<DetailSection | null>(null);
  const [alertStatus, setAlertStatus] = useState('');
  const [pendingThreshold, setPendingThreshold] = useState<RiverAlertThreshold | null>(null);
  const alertSubmissionInFlight = useRef(false);
  const [reportName, setReportName] = useState('');
  const [reportEmail, setReportEmail] = useState(storedEmail);
  const [reportContactBaseline, setReportContactBaseline] = useState({ name: '', email: storedEmail });
  const [reportDate, setReportDate] = useState('');
  const [reportSentiment, setReportSentiment] = useState<CreateRouteContributionRequest['tripSentiment']>('');
  const [reportWaterLevel, setReportWaterLevel] = useState<NonNullable<CreateRouteContributionRequest['scoringOutcome']>['observedWaterLevel'] | ''>('');
  const [reportCompletion, setReportCompletion] = useState<NonNullable<CreateRouteContributionRequest['scoringOutcome']>['tripCompletion'] | ''>('');
  const [reportVerdict, setReportVerdict] = useState<NonNullable<CreateRouteContributionRequest['scoringOutcome']>['overallVerdict'] | ''>('');
  const [reportText, setReportText] = useState('');
  const [reportNotes, setReportNotes] = useState('');
  const [reportPhotos, setReportPhotos] = useState<SelectedReportPhoto[]>([]);
  const [reportPhotoRights, setReportPhotoRights] = useState(false);
  const [reportConsent, setReportConsent] = useState(false);
  const [reportStatus, setReportStatus] = useState('We review reports before publishing.');
  const [reportValidationAttempted, setReportValidationAttempted] = useState(false);
  const reportValidationError = validateRouteReport({ name: reportName, email: reportEmail, tripDate: reportDate, report: reportText,
    photoCount: reportPhotos.length, waterLevel: reportWaterLevel, completion: reportCompletion, verdict: reportVerdict,
    consent: reportConsent, rights: reportPhotoRights });
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const reportSubmissionInFlight = useRef(false);
  const [reportPickingPhotos, setReportPickingPhotos] = useState(false);
  const hasReportChanges = reportName !== reportContactBaseline.name || reportEmail !== reportContactBaseline.email
    || [reportDate, reportSentiment, reportWaterLevel, reportCompletion, reportVerdict, reportText, reportNotes].some(value => Boolean(value?.trim()))
    || reportPhotos.length > 0 || reportPhotoRights || reportConsent;
  const reportPickerInFlight = useRef(false);
  const [shareStatus, setShareStatus] = useState('');
  const [communityRetrying, setCommunityRetrying] = useState(false);
  const communityRetryInFlight = useRef(false);
  const [historyRetrying, setHistoryRetrying] = useState(false);
  const historyRetryInFlight = useRef(false);
  const [sharePending, setSharePending] = useState(false);
  const [shareCopy, setShareCopy] = useState('');
  const shareRequest = useRef<object | null>(null);
  const [activeSection, setActiveSection] = useState<DetailSection>('Today');
  const [sectionTabsFloating, setSectionTabsFloating] = useState(false);
  const [reportSheetVisible, setReportSheetVisible] = useState(false);
  const [alertSheetVisible, setAlertSheetVisible] = useState(false);
  const [prepareTripVisible, setPrepareTripVisible] = useState(false);
  const [offlineFirst, setOfflineFirst] = useState(false);
  const geometryQuery = useRiverGeometryQuery(slug, activeSection === 'Access' || prepareTripVisible);
  const geometry = geometryQuery.data?.routeId === slug ? geometryQuery.data : undefined;
  const snapAccessSpan = useMemo(() => accessSpanResolver(geometry), [geometry]);
  const historyQuery = useRiverHistoryQuery(slug, 7, activeSection === 'More');
  const communityQuery = useRouteCommunityQuery(slug, activeSection === 'Reports' || reportSheetVisible);
  const summaryQuery = useRiverSummaryQuery(false);
  const summaryRoute = useMemo(
    () => summaryQuery.data?.rivers.find((route) => route.river.slug === slug),
    [slug, summaryQuery.data?.rivers]
  );
  const detail = detailQuery.data?.result ?? null;
  const riverId = detail?.river.riverId;
  const detailCounts = detailQuery.data?.groupCounts;
  const queryClient = useQueryClient();
  const knownSiblingCount = useMemo(() => {
    if (!riverId) return null;
    const count = detailCounts?.[riverId] ?? summaryQuery.data?.groupCounts?.[riverId];
    if (count !== undefined) return count;
    let newest = 0;
    let exploreCount: number | null = null;
    for (const query of queryClient.getQueryCache().findAll({ queryKey: riverQueryKeys.explore })) {
      const cached = (query.state.data as ExploreCatalogResponse | undefined)?.groupCounts?.[riverId];
      if (cached !== undefined && query.state.dataUpdatedAt > newest && !query.isStaleByTime(EXPLORE_STALE_TIME)) {
        exploreCount = cached;
        newest = query.state.dataUpdatedAt;
      }
    }
    if (exploreCount !== null) return exploreCount;
    if (!summaryRoute || summaryRoute.river.riverId !== riverId) return null;
    return summaryQuery.data!.rivers.filter(route => route.river.riverId === riverId).length;
  }, [riverId, detailCounts, summaryQuery.data, summaryRoute, queryClient]);

  useRecentRoute(detail?.river);
  const isPlanningRoute = detail?.river.scoreEligibility === 'planning';
  const groupQuery = useRiverGroupQuery(riverId ?? '', knownSiblingCount === null);
  const history = historyQuery.data?.result ?? null;
  const community = communityQuery.data ?? null;
  const checklist = useMemo(() => (detail ? detail.checklist.slice(0, 4) : []), [detail]);
  const routePoints = useMemo(() => (detail ? routeAccessPoints(detail.river) : []), [detail]);
  const accessPoints = useMemo(() => routePoints.filter(isRouteLanding), [routePoints]);
  const landmarks = routePoints.filter(point => point.accessPointRole === 'navigation-waypoint');
  // Resolve both ends against this exact catalog on every render. A refresh or
  // a second link for the same river must never mix an old end with a default.
  const hasSelection = params.putin !== undefined || params.takeout !== undefined || Boolean(prepareRequest);
  const linkedPutIn = accessPoints.find(point => point.id && point.id === params.putin);
  const linkedTakeOut = accessPoints.find(point => point.id && point.id === params.takeout);
  const validDeepLink = linkedPutIn && linkedTakeOut && linkedPutIn.mileFromStart < linkedTakeOut.mileFromStart;
  const needsReview = hasSelection && !validDeepLink;
  const selectedPutInAccess = needsReview ? undefined : linkedPutIn ?? accessPoints[0];
  const selectedTakeOutAccess = needsReview ? undefined : linkedTakeOut ?? accessPoints.at(-1);
  const selectedPutInId = selectedPutInAccess?.id ?? null;
  const selectedTakeOutId = selectedTakeOutAccess?.id ?? null;
  const selectedPutIn = selectedPutInAccess ?? (!hasSelection && detail?.river.putIn && isRouteLanding(detail.river.putIn) ? detail.river.putIn : undefined);
  const selectedTakeOut = selectedTakeOutAccess ?? (!hasSelection && detail?.river.takeOut && isRouteLanding(detail.river.takeOut) ? detail.river.takeOut : undefined);

  // Let Today render first. A quick visit or a withdrawn outline needs no extra request.
  const canWarmAccess = focused && activeSection === 'Today' && !prepareTripVisible && !needsReview
    && detail?.river.slug === slug && !routeOutlineNotice(slug) && Boolean(selectedPutIn && selectedTakeOut);
  useEffect(() => {
    if (!canWarmAccess || !online || geometry || geometryQuery.isError) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (AppState.currentState !== 'active') return;
      // Give persisted geometry first refusal. Use the same query key as Access
      // so tapping during prefetch shares the request and failures can retry.
      try { await loadRouteCatalog(queryClient); } catch { return; }
      if (cancelled || AppState.currentState !== 'active') return;
      const options = riverGeometryQueryOptions(slug);
      if (options.enabled) await queryClient.prefetchQuery(options);
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [canWarmAccess, online, slug, geometry, geometryQuery.isError, queryClient]);

  useEffect(() => {
    if (!canWarmAccess || !detail || !geometry || typeof requestIdleCallback !== 'function') return;
    const idle = requestIdleCallback(() => {
      if (AppState.currentState !== 'active') return;
      snapAccessSpan('background', fullRouteSpanCoordinates(detail));
      snapAccessSpan('selection', selectedSegmentSpanCoordinates(selectedPutIn, selectedTakeOut));
    });
    return () => cancelIdleCallback(idle);
  }, [canWarmAccess, detail, geometry, selectedPutIn, selectedTakeOut, snapAccessSpan]);

  useEffect(() => {
    shareRequest.current = null;
    setSharePending(false);
    setShareStatus('');
    setShareCopy('');
    return () => { shareRequest.current = null; };
  }, [slug, selectedPutInId, selectedTakeOutId]);

  const communityReports = community?.reports ?? [];
  const communityPhotos = community?.photos ?? [];
  const siblingRouteCount = knownSiblingCount ?? groupQuery.data?.result.routes.length ?? 0;
  const detailSlug = detail?.river.slug ?? null;

  useEffect(() => {
    if (!reportEmail) {
      setReportEmail(storedEmail);
      setReportContactBaseline(current => ({ ...current, email: storedEmail }));
    }
  }, [storedEmail]);

  useEffect(() => {
    if (!detail) {
      return;
    }

    trackAppEvent('route_opened', {
      slug: detail.river.slug,
      riverId: detail.river.riverId,
      river: detail.river.name,
      state: detail.river.state,
      region: detail.river.region,
      rating: detail.rating,
      score: detail.score,
      source: routeSource ?? 'other',
    });
    if (needsReview) return;
    const nextPutIn = selectedPutInAccess;
    const nextTakeOut = selectedTakeOutAccess;
    trackAppEvent('route_planner_viewed', {
      slug: detail.river.slug,
      river_id: detail.river.riverId,
      put_in_id: nextPutIn?.id,
      take_out_id: nextTakeOut?.id,
      segment_distance_miles: nextPutIn && nextTakeOut
        ? Number((nextTakeOut.mileFromStart - nextPutIn.mileFromStart).toFixed(1))
        : undefined,
      source: validDeepLink ? 'deep_link' : 'default',
    });
  }, [detailSlug]);

  useEffect(() => {
    if (!prepareRequest || !detail || detail.river.slug !== slug) return;
    const requestKey = `${slug}:${prepareRequest}`;
    if (handledPrepareRequest.current === requestKey) return;
    handledPrepareRequest.current = requestKey;
    setActiveSection('Access');
    if (!needsReview) setPrepareTripVisible(true);
  }, [prepareRequest, detail, slug, needsReview]);

  useEffect(() => {
    if (needsReview) {
      setPrepareTripVisible(false);
      setOfflineFirst(false);
    }
  }, [needsReview]);

  useEffect(() => {
    if (pendingSectionScrollRef.current !== activeSection) {
      return;
    }

    const timeout = setTimeout(() => {
      scrollToSectionTop();
      pendingSectionScrollRef.current = null;
    }, 80);

    return () => clearTimeout(timeout);
  }, [activeSection]);

  if (!slug) {
    return (
      <AppErrorState
        title="River route is missing"
        body="Open this route again from Today, Explore, Weekend, or Saved routes."
      />
    );
  }

  if (!detail && (!online || detailQuery.fetchStatus === 'paused')) {
    return (
      <AppErrorState
        title="Route details unavailable offline"
        body="We’ll retry when you reconnect. Downloaded trips are still available in Saved."
        secondaryAction={{ label: 'View offline trips', onPress: () => router.push('/saved?tab=offline') }}
        actionLabel="Check connection"
        onRetry={() => void refreshRouteConditions()}
      />
    );
  }

  if (detailQuery.isPending && !detail) {
    return (
      <RouteDetailLoadingState river={summaryRoute?.river} bottomInset={bottomContentInset} />
    );
  }

  if (!detail && detailQuery.error instanceof PaddleTodayApiError && detailQuery.error.status === 404) {
    return (
      <AppErrorState
        title="Route not found"
        body="This route may have moved or is no longer available. Explore current routes to choose another trip."
        icon="map-marker-question-outline"
        actionLabel="Explore routes"
        onRetry={() => router.replace('/explore')}
      />
    );
  }

  if (detailQuery.isError && !detail) {
    return (
      <AppErrorState
        title="We couldn't load this route"
        body="Check your connection, then try again."
        detail={resolveApiUrl(`/api/rivers/${slug}.json`)}
        retrying={detailQuery.isFetching}
        onRetry={() => void refreshRouteConditions()}
      />
    );
  }

  if (!detail) {
    return null;
  }

  const readiness = buildRiverReadinessViewModel(detail);
  const decisionReadiness: DecisionReadinessStatus = readiness.verdict === 'go' ? 'ready' : readiness.verdict === 'watch' ? 'verify' : readiness.verdict;
  const isStaleSnapshot = detailQuery.data?.snapshotStatus === 'stale';
  const decisionPresentation = routeDecisionPresentation({ ...detail, readiness: { ...detail.readiness, status: decisionReadiness } });
  const currentScoreUnavailable = isStaleSnapshot || decisionPresentation.score === null;
  const effectiveLiveData = readiness.effectiveLiveData;
  const canRecommend = !currentScoreUnavailable && decisionPresentation.call === 'paddle'
    && effectiveLiveData.overall === 'live' && winterSuggestionAllowed(detail.winter);
  const recommendationSourceLabel = canRecommend && routeSource === 'today'
    ? 'Recommended from Today'
    : canRecommend && routeSource === 'hub-recommended' ? 'Recommended from River Hub' : null;
  const weatherView = currentWeatherView(detail.weather, isStaleSnapshot || effectiveLiveData.weather.state !== 'live');
  const riverSlug = detail.river.slug;
  const landmarkLink = landmarks.some(point => point.id === params.putin || point.id === params.takeout);
  const accessWarning = prepareRequest
    ? 'This draft’s access points are no longer available. Your draft is still saved.'
    : landmarkLink
      ? 'This link uses a navigation landmark. It cannot be used as a launch or landing.'
      : 'We couldn’t match both access points. Confirm the launch and landing with your group.';
  const reviewAccess = (
    <View style={styles.accessBlock}>
      <Text accessibilityRole="alert" style={styles.heroFooterWarning}>{accessWarning}</Text>
      <AppButton label="Review published access" variant="secondary" onPress={() => {
        router.setParams({ putin: undefined, takeout: undefined, prepare: undefined });
        showSection('Access');
      }} />
    </View>
  );
  function updatePlannerParams(putInId: string | null, takeOutId: string | null, distanceMiles: number | null) {
    if (!putInId || !takeOutId) {
      return;
    }

    router.setParams({ putin: putInId, takeout: takeOutId });
    trackAppEvent('route_segment_selected', {
      slug: riverSlug,
      river_id: riverId,
      put_in_id: putInId,
      take_out_id: takeOutId,
      segment_distance_miles: distanceMiles ?? undefined,
      source: 'manual',
    });
  }

  async function submitNativeRiverAlert(threshold: RiverAlertThreshold) {
    if (alertSubmissionInFlight.current) return;
    alertSubmissionInFlight.current = true;
    setPendingThreshold(threshold);
    try {
      trackAppEvent('native_alert_create_started', {
        slug: riverSlug,
        threshold,
      });
      const registration = await registerForRiverAlertPushNotifications();
      if (!registration.ok || !registration.expoPushToken) {
        setAlertStatus(registration.message);
        return;
      }

      const response = await createAlertMutation.mutateAsync({
        riverSlug,
        threshold,
        deliveryMethod: 'push',
        expoPushToken: registration.expoPushToken,
      });
      await recordRouteAlert({ riverSlug, threshold, deliveryMethod: 'push' });
      trackAppEvent('native_alert_create_succeeded', {
        slug: riverSlug,
        threshold,
        duplicate: response.duplicate,
        reactivated: response.reactivated,
      });
      setAlertStatus(alertMutationMessage(response, threshold, 'push'));
    } catch (error) {
      captureAppException(error, {
        name: 'native_alert_create_failed',
        extra: {
          slug: riverSlug,
          threshold,
        },
      });
      setAlertStatus(
        error instanceof PaddleTodayApiError && error.message
          ? error.message
          : `Could not save the ${alertThresholdLabel(threshold)} phone alert right now.`
      );
    } finally {
      alertSubmissionInFlight.current = false;
      setPendingThreshold(null);
    }
  }

  async function shareRouteCall() {
    if (!detail || needsReview || shareRequest.current) {
      return;
    }

    const message = buildRouteShareMessage(detail, selectedPutIn, selectedTakeOut, isStaleSnapshot);
    const request = {};
    shareRequest.current = request;
    setSharePending(true);
    setShareCopy('');
    setShareStatus(isPlanningRoute ? 'Opening share sheet with planning details and access links.' : 'Opening share sheet with the route call and access links.');
    trackAppEvent('route_share_started', {
      slug: riverSlug,
      rating: detail.rating,
      score: detail.score,
      put_in_id: selectedPutIn?.id,
      take_out_id: selectedTakeOut?.id,
    });
    try {
      const result = await Share.share({
        title: `${detail.river.name} - ${detail.river.reach}`,
        message,
      });
      if (shareRequest.current !== request) return;
      setShareStatus(result?.action === Share.dismissedAction ? 'Sharing cancelled.' : 'Route summary ready to share.');
    } catch (error) {
      if (shareRequest.current !== request) return;
      if (error instanceof Error && error.name === 'AbortError') {
        setShareStatus('Sharing cancelled.');
      } else {
        setShareStatus('Sharing is unavailable. You can copy the route summary below.');
        setShareCopy(message);
      }
    } finally {
      if (shareRequest.current === request) {
        shareRequest.current = null;
        setSharePending(false);
      }
    }
  }

  async function pickReportPhotos() {
    if (reportPickerInFlight.current || reportSubmissionInFlight.current) return;
    const remainingSlots = ROUTE_REPORT_MAX_PHOTOS - reportPhotos.length;
    if (remainingSlots <= 0) {
      setReportStatus(`You can attach up to ${ROUTE_REPORT_MAX_PHOTOS} photos per report.`);
      return;
    }

    reportPickerInFlight.current = true;
    setReportPickingPhotos(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setReportStatus('Photo access is off. You can still send a text-only report, or enable photos in system settings.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        allowsMultipleSelection: true,
        base64: true,
        mediaTypes: ['images'],
        orderedSelection: true,
        quality: 0.82,
        selectionLimit: remainingSlots,
      });

      if (result.canceled) {
        return;
      }

      const { selected, skipped } = await normalizeReportPhotoBatch(result.assets, remainingSlots);

      if (selected.length > 0) {
        setReportPhotos((current) => [...current, ...selected].slice(0, ROUTE_REPORT_MAX_PHOTOS));
        setReportStatus(
          skipped > 0
            ? `Added ${selected.length} photo${selected.length === 1 ? '' : 's'}. Some photos could not be added.`
            : `Added ${selected.length} photo${selected.length === 1 ? '' : 's'}.`
        );
      } else if (skipped > 0) {
        setReportStatus('Those photos could not be added.');
      }
    } catch {
      setReportStatus('Photos could not be opened. You can still send a text-only report.');
    } finally {
      reportPickerInFlight.current = false;
      setReportPickingPhotos(false);
    }
  }

  function removeReportPhoto(id: string) {
    if (reportSubmissionInFlight.current) return;
    setReportPhotos((current) => current.filter((photo) => photo.id !== id));
  }

  function scrollToY(y: number) {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(y - spacing.sm, 0),
        animated: !reducedMotion,
      });
    });
  }

  function handleDetailScroll(event: { nativeEvent: { contentOffset: { y: number } } }) {
    cameraViewportCheck.current?.();
    gaugeContextViewportCheck.current?.();
    const tabsTop = sectionTabsYRef.current;
    if (tabsTop <= 0) {
      return;
    }

    const nextFloating = event.nativeEvent.contentOffset.y >= tabsTop;
    setSectionTabsFloating((current) => (current === nextFloating ? current : nextFloating));
  }

  function scrollToSectionTop() {
    const sectionTop = sectionContentYRef.current || sectionTabsYRef.current;
    const stickyOffset = sectionTabsHeightRef.current + spacing.sm;
    scrollToY(Math.max(sectionTop - stickyOffset, 0));
  }

  function showSection(section: DetailSection) {
    pendingSectionScrollRef.current = section;
    if (section !== activeSection) {
      sectionContentYRef.current = 0;
    }
    setActiveSection(section);
    if (section === activeSection) {
      scrollToSectionTop();
      pendingSectionScrollRef.current = null;
    }
  }

  async function submitRouteReport() {
    if (reportSubmissionInFlight.current || reportPickerInFlight.current) return;
    const contributorName = reportName.trim();
    const contributorEmail = reportEmail.trim().toLowerCase();
    const tripReport = reportText.trim();

    setReportValidationAttempted(true);
    if (reportValidationError) {
      setReportStatus('We review reports before publishing.');
      return reportValidationError.field;
    }
    // Keep the API payload narrowed to actual choices after field validation.
    if (!reportWaterLevel || !reportCompletion || !reportVerdict) return;

    reportSubmissionInFlight.current = true;
    setReportSubmitting(true);
    try {
      setReportStatus('Sending route report...');
      trackAppEvent('route_report_submitted', {
        slug: riverSlug,
        hasPhotos: reportPhotos.length > 0,
        photoCount: reportPhotos.length,
      });
      await setEmail(contributorEmail);
      await createContributionMutation.mutateAsync({
        riverSlug,
        contributorName,
        contributorEmail,
        tripDate: reportDate.trim(),
        tripSentiment: reportSentiment,
        tripReport,
        notes: reportNotes.trim(),
        scoringOutcome: {
          schemaVersion: 1,
          ...(detail?.generatedAt ? { decisionCapturedAt: detail.generatedAt } : {}),
          ...(typeof detail?.score === 'number' ? { appScore: detail.score } : {}),
          ...(detail?.rating ? { appRating: detail.rating } : {}),
          ...(typeof detail?.confidence.score === 'number' ? { appConfidence: detail.confidence.score } : {}),
          ...(detail?.readiness?.status ? { appReadiness: detail.readiness.status } : {}),
          ...(detail?.river.profile.thresholdModel ? { thresholdModel: detail.river.profile.thresholdModel } : {}),
          ...(detail?.river.profile.thresholdSourceStrength ? { thresholdSourceStrength: detail.river.profile.thresholdSourceStrength } : {}),
          ...(typeof detail?.gauge?.current === 'number' ? { gaugeValue: detail.gauge.current } : {}),
          ...(detail?.gauge?.unit ? { gaugeUnit: detail.gauge.unit } : {}),
          ...(detail?.gauge?.trend ? { gaugeTrend: detail.gauge.trend } : {}),
          observedWaterLevel: reportWaterLevel,
          tripCompletion: reportCompletion,
          overallVerdict: reportVerdict,
        },
        reviewConsent: reportConsent,
        rightsConfirmed: reportPhotos.length > 0 ? reportPhotoRights : false,
        files: reportPhotos.map((photo) => ({
          name: photo.name,
          type: photo.type,
          size: photo.size,
          dataUrl: photo.dataUrl,
        })),
      });
      setReportText('');
      setReportNotes('');
      setReportDate('');
      setReportSentiment('');
      setReportWaterLevel('');
      setReportCompletion('');
      setReportVerdict('');
      setReportPhotos([]);
      setReportPhotoRights(false);
      setReportConsent(false);
      setReportEmail(contributorEmail);
      setReportContactBaseline({ name: reportName, email: contributorEmail });
      setReportValidationAttempted(false);
      setReportStatus('Thank you. Your report was sent for review.');
      void communityQuery.refetch();
    } catch (error) {
      captureAppException(error, {
        name: 'route_report_failed',
        extra: {
          slug: riverSlug,
          hasPhotos: reportPhotos.length > 0,
          photoCount: reportPhotos.length,
        },
      });
      setReportStatus(submissionFailureMessage(error, 'Could not send this report. Your entries and photos are still here; please try again.'));
    } finally {
      reportSubmissionInFlight.current = false;
      setReportSubmitting(false);
    }
  }

  return (
    <SafeAreaView edges={['bottom']} style={styles.screenSafeArea}>
      <Stack.Screen options={{ title: detail.river.name }} />
      <FormExitGuard title="Leave this unsent report?" hasChanges={hasReportChanges} busy={reportSubmitting}
        message="Your route report has not been sent. Leaving this route will discard its entries and photos."
        stayLabel={reportSubmitting ? 'Stay on this route' : 'Keep report'} />
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        onScroll={handleDetailScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: spacing.xl + bottomContentInset },
        ]}
        refreshControl={
          <RefreshControl
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surfaceStrong}
            refreshing={detailQuery.isRefetching || historyQuery.isRefetching || communityQuery.isRefetching}
            onRefresh={() => Promise.all([
              refreshRouteConditions(),
              ...(activeSection === 'More' ? [historyQuery.refetch()] : []),
              ...(activeSection === 'Reports' ? [communityQuery.refetch()] : []),
            ])}
          />
        }
      >
        <AlertPreferencesNotice />
        <AppRefreshNotice
          isError={detailQuery.isError}
          isStale={detailQuery.data?.snapshotStatus === 'stale'}
          retrying={detailQuery.isFetching}
          dataUpdatedAt={detailQuery.dataUpdatedAt}
          label="Showing the last available route details. Check current conditions before launching."
          actionLabel="Retry route details"
          onRetry={() => void refreshRouteConditions()}
        />
        <View style={styles.hero}>
          <View style={styles.heroHeader}>
            {isPlanningRoute ? (
              <View style={[styles.heroScore, styles.heroScorePlanning]}>
                <Text style={styles.planningHeroMark}>—</Text>
              </View>
            ) : (
              <View style={[styles.heroScore, { backgroundColor: decisionColors(detail.rating, decisionReadiness, colors).backgroundColor }]}>
                <MaterialCommunityIcons
                  name={verdictIconForDecision(detail.rating, decisionReadiness)}
                  color={decisionColors(detail.rating, decisionReadiness, colors).textColor}
                  size={28}
                />
              </View>
            )}
            <View style={styles.heroCopy}>
              <Text style={styles.kicker}>{detail.river.name}</Text>
              <Text accessibilityRole="header" testID="route-detail-title" style={styles.title}>{detail.river.reach}</Text>
              {recommendationSourceLabel ? <Text style={styles.todayRecommendationLabel}>{recommendationSourceLabel}</Text> : null}
              <Text style={styles.heroVerdictTitle}>{isPlanningRoute ? 'Planning route' : readiness.verdictLabel}</Text>
              {isPlanningRoute ? <Text style={styles.planningLabel}>Proxy gauge · verify local conditions</Text> : null}
            </View>
          </View>
          {isPlanningRoute ? (
            <PlanningStatusCard detail={detail} referenceWeather={weatherView.reference} />
          ) : (
            <DecisionSummary key={riverSlug + ':' + decisionPresentation.call} detail={detail} stale={isStaleSnapshot}
              call={decisionPresentation.call} liveData={effectiveLiveData} />
          )}
          <RouteSafetyPanel detail={detail} />
          <View style={styles.heroMeta}>
            <Text style={styles.subtitle}>{isPlanningRoute ? 'Not scored today' : currentScoreUnavailable ? 'Current score unavailable' : decisionPresentation.scoreLabel}</Text>
            {!isPlanningRoute ? <StatusPill status={effectiveLiveData.overall} /> : null}
            <View style={styles.heroActions}>
              {!isPlanningRoute ? (
                <HeroIconButton
                  icon="bell-outline"
                  selected={alertSheetVisible}
                  accessibilityLabel="Set route alert"
                  onPress={() => {
                    trackAppEvent('route_alert_sheet_opened', { slug: riverSlug, source: 'hero' });
                    setAlertSheetVisible(true);
                  }}
                />
              ) : null}
              {!needsReview ? <HeroIconButton
                icon="share-variant-outline"
                accessibilityLabel="Share route"
                pending={sharePending}
                onPress={() => void shareRouteCall()}
              /> : null}
              <SaveToggleButton
                routeSlug={detail.river.slug}
                routeLabel={`${detail.river.name}: ${detail.river.reach}`}
                compact
                primary
                saved={isSaved(detail.river.slug)}
                onPress={() =>
                  void toggleSavedRiver({
                    slug: detail.river.slug,
                    riverId: detail.river.riverId,
                    name: detail.river.name,
                    reach: detail.river.reach,
                  })
                }
              />
            </View>
          </View>
          <Text style={styles.routeMetaLine}>{hasSelection ? 'Full route · ' : ''}{routeHeroLine(detail)}</Text>
          {!needsReview && shareStatus ? <Text accessibilityLiveRegion="polite" style={styles.shareStatus}>{shareStatus}</Text> : null}
          {!needsReview && shareCopy ? <TextInput accessibilityLabel="Route summary to copy" value={shareCopy} editable={false} multiline autoFocus selectTextOnFocus style={styles.shareCopy} /> : null}
          {!isPlanningRoute && effectiveLiveData.overall !== 'live' ? (
            <View style={styles.heroFooter}>
              <Text style={styles.heroFooterWarning}>{normalizeApiText(effectiveLiveData.summary)}</Text>
            </View>
          ) : null}
        </View>

        {needsReview ? (activeSection === 'Access' ? null : reviewAccess) : (
          <Pressable style={styles.prepareTripButton} accessibilityRole="button" accessibilityLabel="Offline trip"
            onPress={() => { setOfflineFirst(true); setPrepareTripVisible(true); }}>
            <MaterialCommunityIcons name="download-outline" color={colors.accent} size={24} />
            <View style={styles.prepareTripButtonCopy}>
              <Text style={styles.prepareTripButtonTitle}>Offline trip</Text>
              <Text style={styles.prepareTripButtonText}>Download or open your selected route, plan, and dated conditions.</Text>
            </View>
            <Text style={styles.prepareTripButtonArrow}>›</Text>
          </Pressable>
        )}

        {detail.river.riverId && siblingRouteCount > 1 ? (
          <Pressable
            style={styles.riverHubLink}
            accessibilityRole="button"
            accessibilityLabel={`Compare ${siblingRouteCount} routes on ${detail.river.name}`}
            onPress={() => router.push({ pathname: '/river-hub/[riverId]', params: { riverId: detail.river.riverId ?? '' } })}
          >
            <View style={styles.riverHubLinkIcon}>
              <MaterialCommunityIcons name="routes" color={colors.accent} size={20} />
            </View>
            <View style={styles.riverHubLinkCopy}>
              <Text style={styles.riverHubLinkTitle}>
                Compare {siblingRouteCount} routes on {detail.river.name}
              </Text>
              <Text style={styles.riverHubLinkText}>
                {routeSource === 'today'
                  ? 'This is one route on the river. Find the fit for your access, distance, and today’s conditions.'
                  : 'Compare by distance, difficulty, access, and today’s conditions.'}
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={22} />
          </Pressable>
        ) : null}

        <View
          collapsable={false}
          style={styles.sectionTabsSticky}
          onLayout={(event) => {
            sectionTabsYRef.current = event.nativeEvent.layout.y;
            sectionTabsHeightRef.current = event.nativeEvent.layout.height;
          }}
        >
          <DetailSectionTabs activeSection={activeSection} onSelect={showSection} />
        </View>

        {activeSection === 'Today' ? (
          <View
            onLayout={(event) => {
              sectionContentYRef.current = event.nativeEvent.layout.y;
            }}
          >
            <RoutePhotoCard river={detail.river} height={routePhotoHeight(windowHeight)} showCaption={false} />
            {!isPlanningRoute ? <View>
              {online && detailQuery.isSuccess && isHydrated && !isSaved(slug) && (decisionReadiness === 'skip' || decisionReadiness === 'verify')
                && currentDecision(detailQuery.data, slug) ? (
                <AppButton label="Save to recheck later" variant="secondary" disabled={isUpdatingSavedRiver(slug)}
                  onPress={() => void saveForLater({
                    slug, riverId: detail.river.riverId, name: detail.river.name, reach: detail.river.reach,
                  })} />
              ) : null}
              <SectionCard title={isStaleSnapshot ? 'Saved conditions' : 'Current conditions'} subtitle={normalizeApiText(effectiveLiveData.summary)}>
                <View style={styles.conditionList}>
                  <ConditionRow
                    icon="waves"
                    label={detail.river.gaugeSource.display.primaryMetricLabel || 'Gauge'}
                    value={detail.gauge ? formatGaugeValue(detail.gauge.current, detail.gauge.unit) : detail.gaugeBandLabel}
                    subvalue={detail.gauge ? detail.gaugeBandLabel : 'No current reading'}
                    detail={normalizeApiText(effectiveLiveData.gauge.detail)}
                    tone={conditionToneForStatus(checklistStatusForLabel(checklist, 'Gauge window'), styles)}
                  />
                  <GaugeBandCard detail={detail} />
                  <ConditionRow
                    icon="trending-up"
                    label="Trend"
                    value={trendValue(detail)}
                    subvalue={trendSubvalue(detail)}
                    detail=""
                    tone={conditionToneForStatus(checklistStatusForLabel(checklist, 'Trend check'), styles)}
                  />
                  <ConditionRow
                    icon="weather-partly-cloudy"
                    label={weatherView.reference ? 'Weather reference' : 'Weather'}
                    value={readiness.weather.compactValue}
                    subvalue={readiness.weather.conditionLabel}
                    detail={normalizeApiText(effectiveLiveData.weather.detail)}
                    tone={conditionToneForStatus(checklistStatusForLabel(checklist, 'Weather window'), styles)}
                  />
                  {detail.winter && !weatherView.reference ? <WinterWeatherCard winter={detail.winter} /> : <WeatherDecisionCard view={weatherView} refreshing={detailQuery.isFetching} onRefresh={() => void refreshRouteConditions()} />}
                </View>
                <GaugeSourceActions detail={detail} />
              </SectionCard>
            </View> : null}

            <RouteBasicsCard detail={detail} />
            <AboutRouteCard detail={detail} />
          </View>
        ) : null}

        {activeSection === 'Reports' ? (
          <View
            style={styles.reportSectionStack}
            onLayout={(event) => {
              sectionContentYRef.current = event.nativeEvent.layout.y;
            }}
          >
            <SectionCard
              title="Community reports"
              subtitle={
                communityReports.length > 0
                  ? `${communityReports.length} approved reports about the route and access.`
                  : communityQuery.isError || communityRetrying
                    ? 'Community reports are unavailable right now.'
                    : communityQuery.isLoading
                    ? 'Loading approved paddler reports.'
                    : 'No approved reports yet.'
              }
            >
              <AppRefreshNotice
                isError={communityQuery.isError || communityRetrying}
                retrying={communityQuery.isFetching}
                dataUpdatedAt={communityQuery.dataUpdatedAt}
                label={community ? 'Showing the last available community update.' : 'Photos and reports could not be loaded. Please try again.'}
                actionLabel="Retry community reports"
                onRetry={() => {
                  if (communityRetryInFlight.current) return;
                  communityRetryInFlight.current = true;
                  setCommunityRetrying(true);
                  void communityQuery.refetch().finally(() => {
                    communityRetryInFlight.current = false;
                    setCommunityRetrying(false);
                  });
                }}
              />
              {communityPhotos.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.communityPhotoStrip}>
                  {communityPhotos.slice(0, 6).map((photo) => (
                    <CommunityPhotoCard key={photo.id} photo={photo} />
                  ))}
                </ScrollView>
              ) : null}
              {communityReports.length > 0 ? (
                <View style={styles.communityReportList}>
                  {communityReports.slice(0, 3).map((report) => (
                    <CommunityReportCard key={report.id} report={report} />
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyText}>
                  {communityQuery.isError
                    ? 'Approved community notes could not be loaded right now.'
                    : communityQuery.isLoading
                      ? 'Loading photos and trip reports…'
                    : 'Photos and trip reports will show up here after approval.'}
                </Text>
              )}
            </SectionCard>

            <View style={styles.reportCta}>
              <View style={styles.reportCtaCopy}>
                <Text style={styles.reportCtaTitle}>Contribute route photos</Text>
                <Text style={styles.reportCtaText}>
                  Add access, condition, and route photos with an optional caption. Photos are reviewed before publishing.
                </Text>
              </View>
              <Pressable
                style={styles.reportCtaButton}
                accessibilityRole="button"
                accessibilityLabel="Contribute route photos"
                onPress={() => {
                  trackAppEvent('route_photo_contribution_started', { slug: riverSlug, source: 'reports_section' });
                  router.push({ pathname: '/contribute-photo/[slug]', params: { slug: riverSlug } });
                }}
              >
                <Text style={styles.reportCtaButtonText}>Photos</Text>
              </Pressable>
            </View>

            <View style={styles.reportCta}>
              <View style={styles.reportCtaCopy}>
                <Text style={styles.reportCtaTitle}>{reportSubmitting ? 'Report sending' : hasReportChanges ? 'Your unsent report' : 'Add a full report'}</Text>
                <Text style={styles.reportCtaText}>
                  {reportSubmitting ? 'Your report is still sending. Open it to check the result.' : hasReportChanges ? 'Continue editing the report you started for this route.' : 'Send access notes, wood, pace, water level, or optional photos. We review reports before publishing.'}
                </Text>
              </View>
              <Pressable
                style={styles.reportCtaButton}
                accessibilityRole="button"
                accessibilityLabel={reportSubmitting ? 'View pending route report' : hasReportChanges ? 'Continue route report' : 'Send route report'}
                onPress={() => {
                  trackAppEvent('route_report_started', { slug: riverSlug });
                  setReportSheetVisible(true);
                }}
              >
                <Text style={styles.reportCtaButtonText}>{reportSubmitting ? 'View' : hasReportChanges ? 'Continue' : 'Report'}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {activeSection === 'More' ? (
          <View
            style={styles.moreSectionStack}
            onLayout={(event) => {
              sectionContentYRef.current = event.nativeEvent.layout.y;
            }}
          >
            {!isPlanningRoute ? <SectionCard
              title="Route alerts"
              subtitle="Save a rating for when phone alerts are available."
            >
              <Pressable
                style={styles.alertCta}
                accessibilityRole="button"
                accessibilityLabel="Manage this route’s alerts"
                onPress={() => {
                  trackAppEvent('route_alert_sheet_opened', { slug: riverSlug, source: 'more' });
                  setAlertSheetVisible(true);
                }}
              >
                <View style={styles.alertCtaIcon}>
                  <MaterialCommunityIcons name="bell-outline" color={colors.accent} size={20} />
                </View>
                <View style={styles.alertCtaCopy}>
              <Text style={styles.alertCtaTitle}>Set a rating alert</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={22} />
              </Pressable>
              {alertStatus ? <Text style={styles.alertStatus}>{alertStatus}</Text> : null}
            </SectionCard> : null}

            <SectionCard
              title={isPlanningRoute ? 'Data and sources' : 'Sources'}
              subtitle={isPlanningRoute ? 'Sources for this route and planning details.' : "Sources for this route's score and planning details."}
            >
              <View style={styles.sourceList}>
                {routeSourceLabels(detail).map((source) => (
                  <View key={source} style={styles.sourceRow}>
                    <MaterialCommunityIcons name="source-branch" color={colors.accent} size={18} />
                    <Text style={styles.sourceRowText}>{source}</Text>
                  </View>
                ))}
                <Text style={styles.sourceNote}>
                  Open the gauge source in Today for the live reading and hydrograph.
                </Text>
              </View>
            </SectionCard>

            {!isPlanningRoute ? <ScoreExplanationCard breakdown={detail.scoreBreakdown} isStale={isStaleSnapshot} unavailable={currentScoreUnavailable} /> : null}

            <SectionCard
              title={isStaleSnapshot ? "Saved outlook" : "Upcoming outlook"}
              subtitle={isStaleSnapshot ? "Forecasts from the saved update. Refresh before using them to plan." : "Weekend forecasts are more cautious."}
            >
              <OutlookRows outlooks={detail.outlooks} isStale={isStaleSnapshot} />
            </SectionCard>

            <SectionCard
              title={isStaleSnapshot ? "Weather in the saved update" : weatherView.reference ? 'Weather reference' : "Weather through today"}
              subtitle={weatherView.reference ? "Reference weather. Refresh before timing your trip." : "Hourly weather for timing."}
            >
              <HourlyWeatherStrip view={weatherView} />
            </SectionCard>

            <SectionCard
              title="Recent gauge trend"
              subtitle={
                detail.gauge?.gaugeSource
                  ? `${detail.gauge.gaugeSource} - observed ${formatTimestamp(detail.gauge.observedAt)}`
                  : 'Recent gauge samples are unavailable.'
              }
            >
              <GaugeTrendChart detail={detail} />
            </SectionCard>

            {detail.river.gaugeSource.provider === 'usgs' ? <RiverGaugeContextCard
              key={`gauge-context-${detail.river.slug}`} slug={detail.river.slug} viewportCheck={gaugeContextViewportCheck}
            /> : null}
            {detail.river.gaugeSource.provider === 'usgs' ? <RiverCameraCard
              key={detail.river.slug} slug={detail.river.slug}
              siteName={detail.gauge?.gaugeSource || detail.river.gaugeSource.display.label} viewportCheck={cameraViewportCheck}
            /> : null}

            <SectionCard
              title="Score history"
              subtitle={
                historyQuery.isLoading
                  ? 'Loading score history…'
                  : historyQuery.isError || historyRetrying
                    ? 'Score history is unavailable right now.'
                    : history?.latestSnapshotAt
                  ? `Last captured ${formatTimestamp(history.latestSnapshotAt)}`
                  : 'History will fill in as snapshots are captured.'
              }
            >
              <AppRefreshNotice
                isError={historyQuery.isError || historyRetrying}
                retrying={historyQuery.isFetching}
                dataUpdatedAt={historyQuery.dataUpdatedAt}
                label={history ? 'Showing the last available score history.' : 'Score history could not be loaded. Please try again.'}
                actionLabel="Retry score history"
                onRetry={() => {
                  if (historyRetryInFlight.current) return;
                  historyRetryInFlight.current = true;
                  setHistoryRetrying(true);
                  void historyQuery.refetch().finally(() => {
                    historyRetryInFlight.current = false;
                    setHistoryRetrying(false);
                  });
                }}
              />
              {history ? <HistoryBars days={history.days} /> : null}
            </SectionCard>
          </View>
        ) : null}

        {activeSection === 'Access' ? (
          <View
            onLayout={(event) => {
              sectionContentYRef.current = event.nativeEvent.layout.y;
            }}
          >
            <SectionCard
              title="Route logistics"
              subtitle="Access, shuttle, and route basics."
            >
              {needsReview ? reviewAccess : (
                <>
                  <DetailAccessMap detail={detail} putIn={selectedPutIn} takeOut={selectedTakeOut} snap={snapAccessSpan} />
                  <View style={styles.accessBlock}>
                    <AccessPlanner
                      detail={detail}
                      points={accessPoints}
                      selectedPutInId={selectedPutInId}
                      selectedTakeOutId={selectedTakeOutId}
                      onPutInChange={(point) => {
                        const nextTakeOut = selectedTakeOutAccess && point.mileFromStart < selectedTakeOutAccess.mileFromStart
                          ? selectedTakeOutAccess
                          : accessPoints.find((candidate) => candidate.mileFromStart > point.mileFromStart);
                        updatePlannerParams(point.id, nextTakeOut?.id ?? null, nextTakeOut ? nextTakeOut.mileFromStart - point.mileFromStart : null);
                      }}
                      onTakeOutChange={(point) => {
                        updatePlannerParams(selectedPutIn?.id ?? null, point.id, selectedPutInAccess ? point.mileFromStart - selectedPutInAccess.mileFromStart : null);
                      }}
                    />
                    {landmarks.map(point => (
                      <Text key={point.id} style={styles.subtitle}>
                        {point.name} · Navigation only. No launch or landing here.{point.note ? ' ' + point.note : ''}
                      </Text>
                    ))}
                    <AccessCard label="Put-in" point={selectedPutIn} emptyLabel="Put-in not mapped yet." />
                    <AccessCard label="Take-out" point={selectedTakeOut} emptyLabel="Take-out not mapped yet." />
                    {accessPoints.length <= 2 ? (
                      <AccessMetrics detail={detail} distanceLabel={detail.river.distanceLabel || 'Check source'} />
                    ) : null}
                  </View>
                  <RouteDirectionActions putIn={selectedPutIn} takeOut={selectedTakeOut} />
                  <Pressable
                    style={styles.prepareTripButton}
                    onPress={() => {
                      trackAppEvent('prepare_trip_opened', {
                        slug: riverSlug,
                        put_in_id: selectedPutIn?.id,
                        take_out_id: selectedTakeOut?.id,
                      });
                      setPrepareTripVisible(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Prepare this trip"
                  >
                    <View style={styles.prepareTripButtonCopy}>
                      <Text style={styles.prepareTripButtonTitle}>Prepare this trip</Text>
                      <Text style={styles.prepareTripButtonText}>Offline trip, calendar, GPX route, and a shareable float plan.</Text>
                    </View>
                    <Text style={styles.prepareTripButtonArrow}>›</Text>
                  </Pressable>
                  <TripPlanningCard detail={detail} />
                  <LogisticsPanel
                    title="Shuttle"
                    body={detail.river.logistics?.shuttle || 'Shuttle notes are not tracked yet for this route.'}
                  />
                  <LogisticsPanel
                    title="Permits"
                    body={detail.river.logistics?.permits || 'Permit notes are not tracked yet for this route.'}
                  />
                  <LogisticsBulletList
                    title="Access notes"
                    items={detail.river.logistics?.accessCaveats ?? []}
                    empty="Access caveats are not tracked yet for this route."
                  />
                </>
              )}
            </SectionCard>

          </View>
        ) : null}
      </ScrollView>

      {sectionTabsFloating ? (
        <View style={styles.floatingSectionTabs} pointerEvents="box-none">
          <DetailSectionTabs activeSection={activeSection} onSelect={showSection} />
        </View>
      ) : null}

      {!needsReview ? (
        <PrepareTripSheet
          visible={prepareTripVisible}
          offlineFirst={offlineFirst}
          detail={detail}
          putIn={selectedPutIn}
          takeOut={selectedTakeOut}
          accessPoints={routePoints}
          onClose={() => { setPrepareTripVisible(false); setOfflineFirst(false); }}
          onAction={(action) => trackAppEvent('prepare_trip_action', {
            slug: riverSlug,
            action,
            put_in_id: selectedPutIn?.id,
            take_out_id: selectedTakeOut?.id,
          })}
        />
      ) : null}

      <RouteReportSheet
        validationError={reportValidationAttempted ? reportValidationError : null}
        visible={reportSheetVisible}
        name={reportName}
        email={reportEmail}
        tripDate={reportDate}
        sentiment={reportSentiment}
        observedWaterLevel={reportWaterLevel}
        tripCompletion={reportCompletion}
        overallVerdict={reportVerdict}
        report={reportText}
        notes={reportNotes}
        photos={reportPhotos}
        maxPhotos={ROUTE_REPORT_MAX_PHOTOS}
        photoRightsConfirmed={reportPhotoRights}
        contactConsentConfirmed={reportConsent}
        isSubmitting={reportSubmitting}
        isPickingPhotos={reportPickingPhotos}
        status={reportStatus}
        onClose={() => setReportSheetVisible(false)}
        onNameChange={setReportName}
        onEmailChange={setReportEmail}
        onTripDateChange={setReportDate}
        onSentimentChange={setReportSentiment}
        onObservedWaterLevelChange={setReportWaterLevel}
        onTripCompletionChange={setReportCompletion}
        onOverallVerdictChange={setReportVerdict}
        onReportChange={setReportText}
        onNotesChange={setReportNotes}
        onPickPhotos={() => void pickReportPhotos()}
        onRemovePhoto={removeReportPhoto}
        onTogglePhotoRights={() => setReportPhotoRights((current) => !current)}
        onToggleContactConsent={() => setReportConsent((current) => !current)}
        onSubmit={submitRouteReport}
      />

      <AlertSetupSheet
        routeSlug={riverSlug}
        visible={alertSheetVisible && !isPlanningRoute}
        routeName={detail.river.name}
        routeReach={detail.river.reach}
        status={alertStatus}
        bottomInset={bottomContentInset}
        pendingThreshold={pendingThreshold}
        onClose={() => setAlertSheetVisible(false)}
        onNativeAlert={(threshold) => void submitNativeRiverAlert(threshold)}
      />
    </SafeAreaView>
  );
}

function routePhotoHeight(height: number) {
  return height < 650 ? 80 : 108;
}

function RouteDetailLoadingState({ river, bottomInset }: {
  river?: RiverSummaryApiItem['river'];
  bottomInset: number;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <SafeAreaView edges={['bottom']} style={styles.screenSafeArea}>
      <Stack.Screen options={{ title: river?.name ?? 'River detail' }} />
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + bottomInset }]}>
        <View style={styles.hero} accessibilityState={{ busy: true }}>
          <View style={styles.heroHeader}>
            <View style={styles.heroScore}><ActivityIndicator color={colors.accent} /></View>
            <View style={styles.heroCopy}>
              <Text style={styles.kicker}>{river?.name ?? 'Route conditions'}</Text>
              <Text accessibilityRole="header" testID="route-detail-title" style={styles.title}>{river?.reach ?? 'Loading route'}</Text>
              <Text style={styles.emptyText} accessibilityLiveRegion="polite">Loading current conditions…</Text>
            </View>
          </View>
          <View style={[styles.loadingPlaceholder, { height: 42 }]} />
        </View>
        <View style={[styles.loadingPlaceholder, { height: 110 }]} />
        <View style={[styles.loadingPlaceholder, { height: 180 }]} />
      </ScrollView>
    </SafeAreaView>
  );
}

type DecisionSummaryProps = {
  detail: RiverDetailApiResult;
  stale: boolean;
  call: DecisionCallState;
  liveData: LiveDataStatus;
};

function decisionSummaryItems({ detail, call, liveData }: DecisionSummaryProps, styles: ReturnType<typeof createStyles>) {
  const warning = detail.checklist.find(item => item.status !== 'go');
  const gated = detail.readiness.status !== 'ready';
  const caution = call !== 'paddle' || gated || Boolean(warning);
  const weather = detail.checklist.find(item => item.label === 'Weather window')
    ?? detail.checklist.find(item => item.label === 'Temperature');
  let reason = detail.readiness.reason;
  if (!gated) {
    if (liveData.overall !== 'live') reason = liveData.summary;
    else if (warning) reason = warning.detail;
    else if (call === 'paddle') reason = weather?.detail ?? liveData.summary;
  }
  const conditionItem = {
    label: call === 'unavailable' ? 'Why no call' : call === 'skip' ? 'Why skip' : caution ? 'Main concern' : 'Weather check',
    text: normalizeApiText(reason),
    tone: conditionToneForStatus(call === 'skip' ? 'skip' : caution ? 'watch' : 'go', styles),
  };
  const items = [conditionItem];
  const winterReason = normalizeApiText(detail.winter?.reason ?? '');
  if (winterReason && !conditionItem.text.includes(winterReason)) {
    items.push({ label: 'Winter conditions', text: winterReason, tone: styles.conditionWatch });
  }
  // Keep supporting evidence visible without presenting old or withheld observations as a positive.
  if (liveData.overall === 'live' && (call === 'paddle' || call === 'watch')) {
    const supporting = detail.checklist.find(item => item.status === 'go' && item.detail.trim()
      && !items.some(shown => shown.text.includes(normalizeApiText(item.detail))));
    if (supporting) items.push({ label: supporting.label, text: normalizeApiText(supporting.detail), tone: styles.conditionGood });
  }
  return items.filter(item => item.text.trim());
}

function routeHeroLine(detail: RiverDetailApiResult) {
  const distance = compactRouteDistanceLabel(detail.river.distanceLabel);
  const paddleTime = compactHeroPaddleTime(detail.river.estimatedPaddleTime);
  return [
    distance,
    paddleTime,
    `${capitalize(detail.river.profile.difficulty)} difficulty`,
  ].filter(Boolean).join(' - ');
}

function compactRouteDistanceLabel(value: string) {
  if (!value) return null;

  return value
    .replace(/;.*$/i, '')
    .replace(/\s+for the full corridor/i, ' full corridor')
    .trim();
}

function buildRouteShareMessage(
  detail: RiverDetailApiResult,
  putIn: RiverAccessPoint | undefined,
  takeOut: RiverAccessPoint | undefined,
  isStale: boolean
) {
  const putInUrl = mapUrlForAccessPoint(putIn);
  const takeOutUrl = mapUrlForAccessPoint(takeOut);
  const routeUrl = new URL(`https://paddletoday.com/rivers/${detail.river.slug}/`);
  if (putIn?.id && takeOut?.id) {
    routeUrl.searchParams.set('putin', putIn.id);
    routeUrl.searchParams.set('takeout', takeOut.id);
  }
  const appUrl = new URL(routeUrl);
  appUrl.searchParams.set('openApp', '1');
  const readiness = buildRiverReadinessViewModel(detail);
  const hasCurrentScore = !isStale && readiness.verdict !== 'withheld';
  const isPlanning = detail.river.scoreEligibility === 'planning';
  const lines = [
    `PaddleToday - ${detail.river.name}`,
    `${detail.river.reach}`,
    isPlanning ? 'Planning route - no same-day score' : `${hasCurrentScore ? `Score ${detail.score}` : 'Current score unavailable'} · ${readiness.verdictLabel}`,
    routeHeroLine(detail),
    `Open in app: ${appUrl}`,
    `Web link: ${routeUrl.toString()}`,
    putInUrl ? `Put-in: ${putIn?.name ?? 'Open map'} ${putInUrl}` : null,
    takeOutUrl ? `Take-out: ${takeOut?.name ?? 'Open map'} ${takeOutUrl}` : null,
    'Check gauges, weather, access, and group fit before launching.',
  ];

  return lines.filter(Boolean).join('\n');
}

function compactHeroPaddleTime(value: string) {
  const compact = compactPaddleTime(value);
  if (!compact) {
    return null;
  }

  if (compact.length <= 70) {
    return compact;
  }

  const firstSentence = compact.split(/[.!?]/)[0]?.trim() ?? compact;
  if (/^Full corridor is /i.test(firstSentence)) {
    return `${firstSentence.replace(/^Full corridor is /i, '')}; shorter segments in Access`;
  }

  return `${compact.slice(0, 67).trimEnd()}…`;
}

function verdictIconForDecision(rating: RiverDetailApiResult['rating'], readiness: DecisionReadinessStatus) {
  const call = callStateForDecision(rating, readiness);
  if (call === 'unavailable') return 'help-circle-outline';
  if (call === 'paddle') return 'check-circle-outline';
  if (call === 'watch') return 'alert-circle-outline';
  return 'close-circle-outline';
}

function checklistStatusForLabel(checklist: DecisionChecklistItem[], label: string) {
  return checklist.find((item) => item.label === label)?.status ?? 'watch';
}

function conditionToneForStatus(status: DecisionChecklistItem['status'], styles: ReturnType<typeof createStyles>) {
  if (status === 'go') return styles.conditionGood;
  if (status === 'watch') return styles.conditionWatch;
  return styles.conditionSkip;
}

function trendValue(detail: RiverDetailApiResult) {
  if (!detail.gauge) {
    return 'Trend unavailable';
  }

  const trend = capitalize(detail.gauge.trend);
  const delta =
    detail.gauge.delta24h !== null
      ? formatGaugeValue(detail.gauge.delta24h, detail.gauge.unit, '0')
      : null;
  return delta ? `${trend} (${delta})` : trend;
}

function conditionFreshnessText(detail: RiverDetailApiResult) {
  if (detail.gauge?.observedAt && detail.gauge.observedAt === detail.weather?.observedAt) {
    return `Gauge and weather observed ${formatTimestamp(detail.gauge.observedAt)}`;
  }
  const updates = [
    detail.gauge?.observedAt ? `Gauge observed ${formatTimestamp(detail.gauge.observedAt)}` : null,
    detail.weather?.observedAt ? `Weather observed ${formatTimestamp(detail.weather.observedAt)}` : null,
  ].filter(Boolean);

  return updates.length > 0 ? updates.join(' · ') : 'Update timing unavailable';
}

function DecisionSummary(props: DecisionSummaryProps) {
  const { detail, stale } = props;
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [showPrevious, setShowPrevious] = useState(false);
  const [expanded, setExpanded] = useState(false);
  if (stale) return <View style={styles.decisionSummary}>
    <Text style={styles.decisionSummaryLabel}>Saved conditions</Text>
    <Text style={styles.decisionBulletText}>These observations are from an older snapshot. Refresh before relying on them.</Text>
    {detail.readiness.status === 'skip' || detail.readiness.status === 'verify' ? <Text style={styles.decisionBulletText}>Last recorded caution: {normalizeApiText(detail.readiness.reason)}</Text> : null}
    <Text style={styles.conditionFreshness}>{conditionFreshnessText(detail)}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPrevious }} aria-expanded={showPrevious}
      style={styles.decisionDisclosure} onPress={() => setShowPrevious(current => !current)}>
      <Text style={styles.decisionBulletLabel}>{showPrevious ? 'Hide saved explanation' : 'Show saved explanation'}</Text>
    </Pressable>
    {showPrevious ? <Text style={styles.decisionBulletText}>{normalizeApiText(detail.explanation)}</Text> : null}
  </View>;
  const items = decisionSummaryItems(props, styles);
  return (
    <View testID="route-decision-summary" style={styles.decisionSummary}>
      <View style={styles.decisionHeadingRow}>
        <Text accessibilityRole="header" style={styles.decisionHeading}>Why this call?</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Hide call details' : 'Show call details'}
          accessibilityState={{ expanded }} aria-expanded={expanded} style={styles.decisionDetails}
          onPress={() => setExpanded(current => !current)}>
          <Text style={styles.decisionDetailsLabel}>{expanded ? 'Less' : 'Details'}</Text>
          <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.accentDeep} />
        </Pressable>
      </View>
      <View style={styles.decisionBulletList}>
        {items.map((item) => (
          <View key={item.label + item.text} style={styles.decisionBullet}>
            <View style={[styles.decisionBulletDot, item.tone]} />
            <View style={styles.decisionBulletCopy}>
              <Text style={styles.decisionBulletLabel}>{item.label}</Text>
              <Text style={styles.decisionBulletText}>{item.text}</Text>
            </View>
          </View>
        ))}
      </View>
      {expanded && <Text style={styles.decisionBulletText}>{normalizeApiText(detail.explanation)}</Text>}
      <Text style={styles.conditionFreshness}>{conditionFreshnessText(detail)}</Text>
    </View>
  );
}

function ScoreExplanationCard({ breakdown, isStale, unavailable }: { breakdown: ScoreBreakdown; isStale: boolean; unavailable: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const model = buildScoreBreakdownViewModel(breakdown);
  const labels = {
    riverQuality: 'River',
    wind: 'Wind',
    temperature: 'Temp',
    rain: 'Rain',
    comfort: 'Other',
    limit: 'Limit applied',
  };

  return (
    <View style={styles.scoreWhyCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        accessibilityLabel={expanded ? 'Collapse score explanation' : 'Expand score explanation'}
        onPress={() => setExpanded((current) => !current)}
        style={styles.scoreWhyHeader}
      >
        <View style={styles.scoreWhyHeaderCopy}>
          <Text style={styles.scoreWhyTitle}>{isStale ? 'Saved score calculation' : unavailable ? 'Score calculation' : 'Why this score?'}</Text>
          <Text style={styles.scoreWhySubtitle}>{isStale ? 'Reference from the saved update, not current conditions.' : unavailable ? 'These factors do not establish a current call.' : 'How today’s score was calculated.'}</Text>
        </View>
        <View style={styles.scoreWhyToggle}>
          <MotionChevron
            expanded={expanded}
            color={colors.accentDeep}
            size={18}
          />
        </View>
      </Pressable>
      {expanded ? (
        <>
          <MotionReveal reducedMotion={reducedMotion} style={styles.scoreWhyRows}>
            {model.rows.map((row) => (
              <View key={row.key} style={styles.scoreWhyRow}>
                <Text style={styles.scoreWhyLabel}>{labels[row.key]}</Text>
                <Text style={[styles.scoreWhyValue, scoreBreakdownValueTone(row.value, colors)]}>{signedPoints(row.value)}</Text>
              </View>
            ))}
          </MotionReveal>
          {model.capReasons.length > 0 ? (
            <View style={styles.scoreCapList}>
              {model.capReasons.slice(0, 2).map((reason) => (
                <Text key={reason} style={styles.scoreCapText}>- {reason}</Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function dedupeSourceLabels(sources: RiverDetailApiResult['sources'] = []) {
  return [...new Set(sources.map((source) => source.label).filter(Boolean))];
}

function routeSourceLabels(detail: RiverDetailApiResult) {
  const labels = dedupeSourceLabels(detail.sources ?? []);
  if (labels.length > 0) {
    return labels;
  }

  return [detail.river.gaugeSource.display.shortLabel || detail.river.gaugeSource.display.label];
}

function scoreBreakdownValueTone(value: number, colors: AppColors) {
  if (value > 0) {
    return { color: colors.accentDeep };
  }

  if (value < 0) {
    return { color: colors.noGo };
  }

  return { color: colors.textMuted };
}

function ConditionRow({
  icon,
  label,
  value,
  subvalue,
  detail,
  tone,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
  subvalue: string;
  detail: string;
  tone: object;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.conditionRow}>
      <View style={[styles.conditionIcon, tone]}>
        <MaterialCommunityIcons name={icon} color={colors.onAccent} size={18} />
      </View>
      <View style={styles.conditionCopy}>
        <Text style={styles.conditionLabel}>{label}</Text>
        <Text style={styles.conditionValue} numberOfLines={1}>{value}</Text>
        <Text style={styles.conditionSubvalue} numberOfLines={1}>{subvalue}</Text>
        {detail ? <Text style={styles.conditionDetail}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function GaugeBandCard({ detail }: { detail: RiverDetailApiResult }) {
  const styles = useThemedStyles(createStyles);
  const model = gaugeBandVisualModel(detail, styles);

  if (!model) {
    return null;
  }

  return (
    <View style={styles.gaugeBandPanel}>
      <View style={styles.gaugeBandHeader}>
        <View style={styles.gaugeBandTitleWrap}>
          <Text style={styles.gaugeBandKicker}>Gauge band</Text>
          <Text style={styles.gaugeBandStatus}>{model.statusLabel}</Text>
          <Text style={styles.gaugeBandRange} numberOfLines={1}>
            Target {model.targetRangeLabel}
          </Text>
        </View>
        <View style={[styles.gaugeBandCurrentPill, model.markerTone]}>
          <Text style={styles.gaugeBandCurrentText}>{model.currentLabel}</Text>
        </View>
      </View>
      <View style={styles.gaugeBandMeter}>
        <View style={styles.gaugeBandTrack}>
          <View
            style={[
              styles.gaugeBandIdealSegment,
              {
                left: `${model.idealLeftPercent}%`,
                width: `${model.idealWidthPercent}%`,
              },
            ]}
          />
          <View
            style={[
              styles.gaugeBandMarker,
              model.markerTone,
              {
                left: `${model.currentPercent}%`,
              },
            ]}
          />
        </View>
        <View style={styles.gaugeBandLabels}>
          <Text style={styles.gaugeBandLabel} numberOfLines={1}>{model.lowLabel}</Text>
          <Text style={[styles.gaugeBandLabel, styles.gaugeBandLabelCenter]} numberOfLines={1}>{model.idealLabel}</Text>
          <Text style={[styles.gaugeBandLabel, styles.gaugeBandLabelRight]} numberOfLines={1}>{model.highLabel}</Text>
        </View>
      </View>
    </View>
  );
}

function GaugeSourceActions({ detail }: { detail: RiverDetailApiResult }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const sourceUrl = detail.river.gaugeSource.detailUrl;
  const hydrographUrl = detail.river.gaugeSource.hydrographUrl;

  if (!sourceUrl && !hydrographUrl) {
    return null;
  }

  return (
    <View style={styles.sourceActionsPanel}>
      <View style={styles.sourceActionsCopy}>
        <Text style={styles.sourceActionsTitle}>Verify the gauge</Text>
        <Text style={styles.sourceActionsText} numberOfLines={2}>
          {detail.river.gaugeSource.display.shortLabel || detail.river.gaugeSource.display.label}
        </Text>
      </View>
      <View style={styles.sourceActionsButtons}>
        {sourceUrl ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open gauge source" style={styles.sourceActionButton} onPress={() => openGaugeSource(detail, sourceUrl, 'detail')}>
            <MaterialCommunityIcons name="open-in-new" color={colors.accent} size={16} />
            <Text style={styles.sourceActionText}>Source</Text>
          </Pressable>
        ) : null}
        {hydrographUrl ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open gauge graph" style={styles.sourceActionButton} onPress={() => openGaugeSource(detail, hydrographUrl, 'hydrograph')}>
            <MaterialCommunityIcons name="chart-line" color={colors.accent} size={16} />
            <Text style={styles.sourceActionText}>Graph</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function RouteSafetyPanel({ detail }: { detail: RiverDetailApiResult }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const profile = detail.river.safetyProfile;
  const safetyModel = buildRouteSafetyViewModel(profile, {
    standardTitle: 'Before you launch',
    standardSummary: 'Confirm access, shuttle, source data, hazards, closures, and takeouts before launching.',
  });
  const riskLevel = safetyModel.riskLevel;
  const advanced = riskLevel === 'advanced';
  const caution = riskLevel === 'caution';
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={[styles.safetyPanel, !expanded ? styles.safetyPanelCollapsed : null, advanced ? styles.safetyPanelAdvanced : caution ? styles.safetyPanelCaution : null]}>
      <Pressable
        style={styles.safetyHeader}
        onPress={() => setExpanded((current) => !current)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        accessibilityLabel={expanded ? 'Collapse safety details' : 'Expand safety details'}
      >
        <MaterialCommunityIcons
          name={advanced ? 'alert-octagon-outline' : caution ? 'alert-outline' : 'shield-check-outline'}
          color={advanced ? colors.noGo : caution ? colors.fair : colors.accent}
          size={20}
        />
        <View style={styles.safetyHeaderText}>
          <Text style={styles.safetyKicker}>Safety</Text>
          <Text style={styles.safetyTitle}>{safetyModel.title}</Text>
        </View>
        <MotionChevron
          expanded={expanded}
          color={advanced ? colors.noGo : caution ? colors.fair : colors.accent}
          size={20}
        />
      </Pressable>
      {expanded ? <MotionReveal reducedMotion={reducedMotion}><Text style={styles.safetyBody}>{safetyModel.summary}</Text></MotionReveal> : null}
      {safetyModel.hazards.length > 0 ? (
        <View style={styles.safetyChipRow}>
          {safetyModel.hazards.map((hazard) => (
            <Text key={hazard.key} style={[
              styles.safetyChip, styles.safetyChipText,
              caution ? styles.safetyChipCaution : null,
              caution ? styles.safetyChipTextCaution : null,
            ]}>{hazard.label}</Text>
          ))}
        </View>
      ) : null}
      {expanded ? safetyModel.notes.map((note) => (
        <Text key={note} style={styles.safetyNote}>{normalizeApiText(note)}</Text>
      )) : null}
    </View>
  );
}

function RouteBasicsCard({ detail }: { detail: RiverDetailApiResult }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const basics = [
    { label: 'Paddle time', value: compactPaddleTime(detail.river.estimatedPaddleTime) || 'Not tracked', icon: 'clock-outline' },
    { label: 'Difficulty', value: capitalize(detail.river.profile.difficulty), icon: 'waves' },
    { label: 'Camping', value: campingClassificationLabel(detail.river.logistics?.campingClassification), icon: 'tent' },
  ];

  return (
    <SectionCard title="Route details">
      <View style={styles.routeBasicsGrid}>
        {basics.map((item) => (
          <View key={item.label} style={styles.routeBasicCell}>
            <View style={styles.routeBasicLabelRow}>
              <MaterialCommunityIcons name={item.icon as never} color={colors.accent} size={16} />
              <Text style={styles.routeBasicLabel}>{item.label}</Text>
            </View>
            <Text style={styles.routeBasicValue}>{item.value}</Text>
          </View>
        ))}
      </View>
      {detail.river.estimatedPaddleTime ? <Text style={styles.aboutRouteText}>Paddle time: {normalizeApiText(detail.river.estimatedPaddleTime)}</Text> : null}
    </SectionCard>
  );
}

function AboutRouteCard({ detail }: { detail: RiverDetailApiResult }) {
  const styles = useThemedStyles(createStyles);
  const logistics = detail.river.logistics;

  return (
    <SectionCard title="About this route">
      <Text style={styles.aboutRouteText}>
        {normalizeApiText(logistics?.summary || detail.explanation)}
      </Text>
      <LogisticsBulletList
        title="Watch for"
        items={logistics?.watchFor ?? []}
        empty="No hazards noted yet."
        tone="warning"
      />
      <LogisticsPanel
        title="Camping"
        body={logistics?.camping || 'Camping information is not tracked yet for this route.'}
      />
    </SectionCard>
  );
}

function LogisticsPanel({ title, body }: { title: string; body: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.logisticsPanel}>
      <View style={styles.logisticsPanelHeader}>
        <LogisticsIcon title={title} />
        <Text accessibilityRole="header" style={styles.logisticsPanelTitle}>{title}</Text>
      </View>
      <Text style={styles.logisticsPanelText}>{normalizeApiText(body)}</Text>
    </View>
  );
}

function LogisticsBulletList({
  title,
  items,
  empty,
  tone = 'normal',
}: {
  title: string;
  items: string[];
  empty: string;
  tone?: 'normal' | 'warning';
}) {
  const styles = useThemedStyles(createStyles);
  const visibleItems = items.map(normalizeApiText).filter(Boolean);

  return (
    <View style={[styles.logisticsPanel, tone === 'warning' ? styles.logisticsPanelWarning : null]}>
      <View style={styles.logisticsPanelHeader}>
        <LogisticsIcon title={title} warning={tone === 'warning'} />
        <Text accessibilityRole="header" style={styles.logisticsPanelTitle}>{title}</Text>
      </View>
      {visibleItems.length > 0 ? (
        <View style={styles.logisticsBulletList}>
          {visibleItems.slice(0, 4).map((item) => (
            <View key={item} style={styles.logisticsBullet}>
              <View style={[styles.logisticsBulletDot, tone === 'warning' ? styles.logisticsBulletDotWarning : null]} />
              <Text style={styles.logisticsBulletText}>{item}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.logisticsPanelText}>{empty}</Text>
      )}
    </View>
  );
}

function LogisticsIcon({ title, warning = false }: { title: string; warning?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <MaterialCommunityIcons
      name={logisticsIconName(title) as never}
      color={warning ? colors.noGo : colors.accent}
      size={18}
    />
  );
}

function TripPlanningCard({ detail }: { detail: RiverDetailApiResult }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const logistics = buildRiverDetailLogisticsViewModel(detail.river.logistics);
  const rows = [
    { label: 'Shuttle', value: logistics.compactShuttle, icon: 'car' },
    { label: 'Permits', value: logistics.compactPermits, icon: 'ticket-confirmation-outline' },
    { label: 'Camping', value: logistics.compactCamping, icon: 'tent' },
  ];

  return (
    <View style={styles.tripPlanningCard}>
      <Text accessibilityRole="header" style={styles.tripPlanningTitle}>Route planning</Text>
      <View style={styles.tripPlanningRows}>
        {rows.map((row) => (
          <View key={row.label} style={styles.tripPlanningRow}>
            <MaterialCommunityIcons name={row.icon as never} color={colors.accent} size={18} />
            <Text style={styles.tripPlanningLabel}>{row.label}</Text>
            <Text style={styles.tripPlanningValue} numberOfLines={2}>{row.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function OutlookRows({ outlooks, isStale }: { outlooks: RiverOutlook[]; isStale: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  if (outlooks.length === 0) {
    return <Text style={styles.emptyText}>No forecasts are available for this route yet.</Text>;
  }

  return (
    <View style={styles.outlookList}>
      {outlooks.map((outlook) => (
        <View key={outlook.id} style={styles.outlookCard}>
          <View style={styles.outlookHeader}>
            <View style={styles.outlookTitleWrap}>
              <Text style={styles.outlookLabel}>{outlook.label}</Text>
              <Text style={styles.outlookAvailability}>
                {outlook.availability === 'available' ? isStale ? 'Saved forecast' : 'Available' : 'No forecast'}
              </Text>
            </View>
            <View style={[styles.outlookScore, !isStale && outlook.rating ? ratingBackground(outlook.rating, colors) : styles.outlookScoreMuted]}>
              <Text style={[styles.outlookScoreValue, !isStale && outlook.rating ? { color: ratingColors(outlook.rating, colors).textColor } : null]}>{outlook.scoreRange ? `${outlook.scoreRange.min}-${outlook.scoreRange.max}` : (outlook.score ?? '--')}</Text>
              <Text style={[styles.outlookScoreLabel, !isStale && outlook.rating ? { color: ratingColors(outlook.rating, colors).textColor } : null]}>
                {isStale ? 'Saved forecast score' : outlook.rating
                  ? `${callForRating(outlook.rating, outlook.id === 'weekend' ? 'weekend' : 'today', true)} · ${qualityForRating(outlook.rating)}`
                  : 'No forecast yet'}
              </Text>
            </View>
          </View>
          <Text style={styles.outlookText}>{normalizeApiText(outlook.explanation)}</Text>
          {outlook.availability === 'available' ? (
            <Text style={styles.outlookMeta}>Direction: {outlook.direction === 'improving' ? 'Trending better' : outlook.direction === 'worsening' ? 'Trending worse' : outlook.direction === 'stable' ? 'Holding steady' : 'Uncertain'}</Text>
          ) : null}
          {outlook.confidence ? (
            <Text style={styles.outlookMeta}>Forecast evidence: {outlook.confidence}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function PlanningStatusCard({ detail, referenceWeather }: { detail: RiverDetailApiResult; referenceWeather: boolean }) {
  const styles = useThemedStyles(createStyles);
  const weather = detail.weather;
  const weatherSummary = weather
    ? [
        formatTemperature(weather.temperatureF),
        weather.windMph !== null ? `${Math.round(weather.windMph)} mph wind` : null,
        referenceWeather ? null : weather.rainTimingLabel,
      ].filter(Boolean).join(' · ')
    : 'Check the local forecast before launching.';

  return (
    <View style={styles.planningStatusCard}>
      <Text style={styles.planningStatusEyebrow}>Planning route</Text>
      <Text style={styles.planningStatusTitle}>No same-day score</Text>
      <Text style={styles.planningStatusText}>
        Use this route for access, safety, and logistics details. Its nearest gauge is a proxy for this route, so Paddle Today does not issue a score or alert here.
      </Text>
      <View style={styles.planningStatusFacts}>
        <View style={styles.planningStatusFact}>
          <Text style={styles.planningStatusFactLabel}>Gauge context</Text>
          <Text style={styles.planningStatusFactValue}>Proxy gauge</Text>
        </View>
        <View style={styles.planningStatusFact}>
          <Text style={styles.planningStatusFactLabel}>Before launching</Text>
          <Text style={styles.planningStatusFactValue}>Verify locally</Text>
        </View>
      </View>
      <View style={styles.planningWeatherBox}>
        <View style={styles.planningWeatherHeader}>
          <Text style={styles.planningWeatherLabel}>{referenceWeather ? 'Reference weather' : 'Local weather context'}</Text>
          <Text style={styles.planningWeatherNote}>Not used for a score</Text>
        </View>
        <Text style={styles.planningWeatherCondition}>{weather?.conditionLabel ?? 'Forecast unavailable'}</Text>
        <Text style={styles.planningWeatherSummary}>{weatherSummary}</Text>
        {referenceWeather ? <Text style={styles.planningWeatherSummary}>Refresh the forecast before timing your trip.</Text> : null}
      </View>
      <Pressable
        style={styles.planningPrimaryAction}
        accessibilityRole="button"
        onPress={() => void openExternalUrl(detail.river.gaugeSource.detailUrl ?? resolveWebUrl('/about/#proxy-gauges'), 'Source gauge')}
      >
        <Text style={styles.planningPrimaryActionText}>Open source gauge</Text>
      </Pressable>
      <Pressable
        style={styles.planningMethodologyAction}
        accessibilityRole="button"
        onPress={() => void openExternalUrl(resolveWebUrl('/about/#proxy-gauges'), 'Gauge methodology')}
      >
        <Text style={styles.planningMethodologyActionText}>Why proxy routes are not scored</Text>
      </Pressable>
    </View>
  );
}

function GaugeTrendChart({ detail }: { detail: RiverDetailApiResult }) {
  const styles = useThemedStyles(createStyles);
  const chartRef = useRef<ScrollView>(null);
  const { fontScale } = useWindowDimensions();
  const unit = detail.gauge?.unit ?? detail.river.gaugeSource.unit;
  const samples = (detail.gauge?.recentSamples ?? []).slice(-10);

  if (samples.length === 0) {
    return <Text style={styles.emptyText}>Recent gauge samples are unavailable right now.</Text>;
  }

  const values = samples.map((sample) => sample.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);

  return (
    <View style={styles.gaugeChartWrap}>
      <View style={styles.gaugeSummaryRow}>
        <GaugeSummaryPill
          label={detail.river.gaugeSource.display.primaryMetricLabel || 'Current gauge'}
          value={detail.gauge ? formatGaugeValue(detail.gauge.current, detail.gauge.unit) : 'No reading'}
        />
        <GaugeSummaryPill
          label={detail.river.gaugeSource.unit === 'cfs' ? '24h flow change' : '24h gauge change'}
          value={
            detail.gauge?.delta24h !== null && detail.gauge
              ? formatGaugeValue(detail.gauge.delta24h, detail.gauge.unit, '0')
              : 'Unavailable'
          }
        />
      </View>

      <Text style={styles.gaugeChartHint}>Swipe to view readings. Times are shown in local time.</Text>
      <ScrollView horizontal ref={chartRef} contentContainerStyle={styles.gaugeChart}
        onContentSizeChange={() => chartRef.current?.scrollToEnd({ animated: false })}>
        {samples.map((sample, index) => {
          const normalized = (sample.value - min) / span;
          const height = 26 + normalized * 96;
          const isLatest = index === samples.length - 1;
          return (
            <View key={`${sample.observedAt}-${index}`} style={[styles.gaugeColumn, { width: Math.ceil(72 * fontScale) }]}
              accessible accessibilityLabel={`${new Date(sample.observedAt).toLocaleString('en-US')}, ${formatGaugeValue(sample.value, unit)}${isLatest ? ', latest reading' : ''}`}>
              <Text style={[styles.gaugeValue, isLatest ? styles.gaugeValueLatest : null]}>
                {compactGaugeSample(sample.value, unit)}
              </Text>
              <View style={styles.gaugeBarTrack}>
                <View
                  style={[
                    styles.gaugeBar,
                    { height },
                    isLatest ? styles.gaugeBarLatest : null,
                  ]}
                />
              </View>
              <Text style={styles.gaugeTime} numberOfLines={1}>{formatShortTime(sample.observedAt)}</Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function GaugeSummaryPill({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.gaugeSummaryPill}>
      <Text style={styles.gaugeSummaryLabel}>{label}</Text>
      <Text style={styles.gaugeSummaryValue}>{value}</Text>
    </View>
  );
}

function MetricPill({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.metricPill}>
      <Text style={styles.metricPillLabel} numberOfLines={1}>{label}</Text>
      <Text style={styles.metricPillValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

function HeroIconButton({
  icon,
  pending = false,
  selected = false,
  accessibilityLabel,
  onPress,
}: {
  icon: string;
  pending?: boolean;
  selected?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={[styles.heroIconButton, selected ? styles.heroIconButtonSelected : null]}
      onPress={onPress}
      disabled={pending}
      aria-busy={pending}
      accessibilityState={{ disabled: pending, busy: pending }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      android_ripple={foregroundRipple}
    >
      <MaterialCommunityIcons name={icon as never} size={20} color={selected ? colors.onAccent : colors.accent} />
    </Pressable>
  );
}

function DetailSectionTabs({
  activeSection,
  onSelect,
}: {
  activeSection: DetailSection;
  onSelect: (section: DetailSection) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sectionTabs}>
      {DETAIL_SECTIONS.map((section) => {
        const selected = activeSection === section;
        return (
          <Pressable
            key={section}
            style={[styles.sectionTab, selected ? styles.sectionTabSelected : null]}
            hitSlop={4}
            pressRetentionOffset={8}
            android_ripple={foregroundRipple}
            accessibilityRole="button"
            accessibilityLabel={`Show ${section} section`}
            accessibilityState={{ selected }}
            aria-pressed={selected}
            onPress={() => onSelect(section)}
          >
            <Text style={[styles.sectionTabText, selected ? styles.sectionTabTextSelected : null]}>{section}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function AccessCard({
  label,
  point,
  emptyLabel,
}: {
  label: string;
  point: RiverAccessPoint | undefined;
  emptyLabel: string;
}) {
  const styles = useThemedStyles(createStyles);
  const url = mapUrlForAccessPoint(point);

  return (
    <View style={styles.accessCard}>
      <Text style={styles.accessLabel}>{label}</Text>
      <Text style={styles.accessName}>{point?.name ?? emptyLabel}</Text>
      <Text style={styles.accessCoords}>
        {point?.latitude && point?.longitude
          ? `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`
          : 'Coordinates unavailable'}
      </Text>
      {url ? (
        <Pressable
          style={styles.accessMapButton}
          onPress={() => void openExternalUrl(url, 'Map link')}
          accessibilityRole="button"
          accessibilityLabel={`Open ${point?.name ?? 'access point'} in maps`}
        >
          <Text style={styles.linkText}>Open in maps</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function AccessPlanner({
  detail,
  points,
  selectedPutInId,
  selectedTakeOutId,
  onPutInChange,
  onTakeOutChange,
}: {
  detail: RiverDetailApiResult;
  points: RiverRouteAccessPoint[];
  selectedPutInId: string | null;
  selectedTakeOutId: string | null;
  onPutInChange: (point: RiverRouteAccessPoint) => void;
  onTakeOutChange: (point: RiverRouteAccessPoint) => void;
}) {
  const styles = useThemedStyles(createStyles);
  if (points.length <= 2) {
    return null;
  }

  const selectedPutIn = points.find((point) => point.id === selectedPutInId) ?? points[0];
  const selectedTakeOut = points.find((point) => point.id === selectedTakeOutId) ?? points[points.length - 1];
  const { distanceMiles, minutes, timeLabel } = routeSelectionFacts(detail.river, routeAccessPoints(detail.river), selectedPutIn.id, selectedTakeOut.id);
  const distanceLabel = distanceMiles ? formatSegmentDistance(distanceMiles) : 'Unknown';
  const paddleTime = minutes && timeLabel ? timeLabel : 'Time unknown';
  const takeOutOptions = points.filter((point) => point.mileFromStart > selectedPutIn.mileFromStart);

  return (
    <View style={styles.accessPlanner}>
      <View style={styles.accessPlannerHeader}>
        <View style={styles.accessPlannerTitleWrap}>
          <Text style={styles.accessPlannerKicker}>Shorten your trip</Text>
          <Text accessibilityRole="header" style={styles.accessPlannerTitle}>Pick a shorter segment</Text>
        </View>
        <View style={styles.accessPlannerDistance}>
          <Text style={styles.accessPlannerDistanceValue}>{distanceLabel}</Text>
          <Text style={styles.accessPlannerDistanceLabel}>selected</Text>
        </View>
      </View>
      <Text style={styles.accessPlannerText}>
        This changes the distance and access, not the river score.
      </Text>
      <AccessPointSelector
        label="Put-in"
        points={points.slice(0, -1)}
        selectedId={selectedPutIn.id}
        onSelect={onPutInChange}
      />
      <AccessPointSelector
        label="Take-out"
        points={takeOutOptions}
        selectedId={selectedTakeOut.id}
        onSelect={onTakeOutChange}
      />
      <AccessMetrics detail={detail} distanceLabel={distanceLabel} paddleTime={paddleTime} />
      <Text style={styles.accessPlannerSummary}>
        {selectedPutIn.name} to {selectedTakeOut.name}
        {selectedPutIn.note || selectedTakeOut.note ? ` - ${selectedPutIn.note ?? selectedTakeOut.note}` : ''}
      </Text>
      <Text style={styles.accessPlannerRoute}>Full route: {detail.river.distanceLabel || 'distance not tracked'}.</Text>
      {detail.river.estimatedPaddleTime ? <Text style={styles.accessPlannerRoute}>Full-route paddle time: {normalizeApiText(detail.river.estimatedPaddleTime)}</Text> : null}
    </View>
  );
}

function AccessMetrics({
  detail,
  distanceLabel,
  paddleTime,
}: {
  detail: RiverDetailApiResult;
  distanceLabel: string;
  paddleTime?: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <>
    <View style={styles.accessMeta}>
      <MetricPill label="Distance" value={distanceLabel} />
      <MetricPill label="Paddle time" value={compactPaddleTime(paddleTime || detail.river.estimatedPaddleTime) || 'Not tracked'} />
      <MetricPill label="Difficulty" value={capitalize(detail.river.profile.difficulty)} />
      <MetricPill
        label="Camping"
        value={buildRiverDetailLogisticsViewModel(detail.river.logistics).compactCamping}
      />
    </View>
    {paddleTime ? <Text style={styles.accessPlannerRoute}>Selected paddle time: {normalizeApiText(paddleTime)}</Text> : null}
    </>
  );
}

function accessSpanResolver(geometry: RiverGeometryResponse | undefined) {
  // Keep the background and latest selection when the Access section unmounts.
  type Entry = { key: string; span: RouteSpanCoordinate[] | null };
  const recent: { background?: Entry; selection?: Entry } = {};
  return (kind: keyof typeof recent, points: RouteSpanCoordinate[] | null) => {
    if (!geometry || !points?.length) return null;
    const key = JSON.stringify(points.map(({ latitude, longitude }) => [latitude, longitude]));
    const match = recent.background?.key === key ? recent.background : recent.selection?.key === key ? recent.selection : undefined;
    const entry = match ?? { key, span: endpointSnappedRouteCoordinates(geometry, points) };
    recent[kind] = entry;
    return entry.span;
  };
}

function DetailAccessMap({ detail, putIn, takeOut, snap }: {
  detail: RiverDetailApiResult;
  putIn?: RiverAccessPoint;
  takeOut?: RiverAccessPoint;
  snap: ReturnType<typeof accessSpanResolver>;
}) {
  const points = useMemo(() => buildDetailRoutePoints(detail, putIn, takeOut), [detail, putIn, takeOut]);
  const background = useMemo(() => fullRouteSpanCoordinates(detail), [detail]);
  const canonical = useMemo(() => snap('background', background), [snap, background]);
  const selectedSpans = useMemo(() => {
    const span = snap('selection', selectedSegmentSpanCoordinates(putIn, takeOut));
    return span ? new Map([['put-in', span]]) : undefined;
  }, [snap, putIn, takeOut]);
  if (!points.length) return null;
  return <RoutePlotMap points={points} selectedId={points[0].id} backgroundSpanCoordinates={canonical ?? background}
    canonicalSpans={selectedSpans} height={220} showFooter={false} markerMode="pin" />;
}

function buildDetailRoutePoints(
  detail: RiverDetailApiResult,
  putIn: RiverAccessPoint | undefined = detail.river.putIn,
  takeOut: RiverAccessPoint | undefined = detail.river.takeOut
): RoutePlotPoint[] {
  const points: RoutePlotPoint[] = [];
  const selectedSpan = routeOutlineNotice(detail.river.slug) ? null : selectedSegmentSpanCoordinates(putIn, takeOut);

  if (isGeoPoint(putIn)) {
    points.push({
      id: 'put-in',
      label: putIn.name,
      latitude: putIn.latitude,
      longitude: putIn.longitude,
      rating: detail.rating,
      score: detail.score,
      meta: 'Put-in',
      spanCoordinates: selectedSpan,
    });
  }

  if (isGeoPoint(takeOut)) {
    points.push({
      id: 'take-out',
      label: takeOut.name,
      latitude: takeOut.latitude,
      longitude: takeOut.longitude,
      rating: detail.rating,
      score: detail.score,
      meta: 'Take-out',
    });
  }

  if (points.length === 0 && Number.isFinite(detail.river.latitude) && Number.isFinite(detail.river.longitude)) {
    points.push({
      id: 'route',
      label: detail.river.name,
      latitude: detail.river.latitude,
      longitude: detail.river.longitude,
      rating: detail.rating,
      score: detail.score,
      meta: detail.river.reach,
    });
  }

  return points;
}

function fullRouteSpanCoordinates(detail: RiverDetailApiResult): RouteSpanCoordinate[] | null {
  if (routeOutlineNotice(detail.river.slug)) return null;
  const accessCoordinates = routeAccessPoints(detail.river)
    .map(accessCoordinate)
    .filter(isRouteSpanCoordinate);

  if (accessCoordinates.length >= 2) {
    return accessCoordinates;
  }

  return selectedSegmentSpanCoordinates(detail.river.putIn, detail.river.takeOut);
}

function selectedSegmentSpanCoordinates(
  putIn: RiverAccessPoint | undefined,
  takeOut: RiverAccessPoint | undefined
): RouteSpanCoordinate[] | null {
  const putInCoordinate = accessCoordinate(putIn);
  const takeOutCoordinate = accessCoordinate(takeOut);

  if (!putInCoordinate || !takeOutCoordinate) {
    return null;
  }

  return [putInCoordinate, takeOutCoordinate];
}

function isRouteSpanCoordinate(coordinate: RouteSpanCoordinate | null): coordinate is RouteSpanCoordinate {
  return coordinate !== null;
}

function firstParamValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatSegmentDistance(distance: number) {
  if (!Number.isFinite(distance) || distance <= 0) {
    return '0 mi';
  }

  return `${distance.toFixed(distance >= 10 ? 0 : 1).replace(/\.0$/, '')} mi`;
}


function openGaugeSource(detail: RiverDetailApiResult, url: string, target: 'detail' | 'hydrograph') {
  trackAppEvent('gauge_source_opened', {
    slug: detail.river.slug,
    provider: detail.river.gaugeSource.provider,
    target,
  });
  void openExternalUrl(url, target === 'detail' ? 'Gauge source' : 'Hydrograph');
}

function CommunityPhotoCard({ photo }: { photo: ApprovedCommunityPhoto }) {
  const styles = useThemedStyles(createStyles);
  const imageUrl = resolveApiUrl(photo.src);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const description = normalizeApiText(photo.alt || photo.caption || 'Approved route photo');

  return (
    <Pressable
      style={styles.communityPhotoCard}
      onPress={() => void openExternalUrl(imageUrl, 'Community photo')}
      accessibilityRole="button"
      accessibilityLabel={`Open community photo: ${description}`}
    >
      {failedUrl === imageUrl ? (
        <View style={[styles.communityPhotoImage, { overflow: 'hidden' }]}><RoutePhotoFallback compact label="Photo unavailable" /></View>
      ) : <Image source={{ uri: imageUrl }} onError={() => setFailedUrl(imageUrl)} style={styles.communityPhotoImage} resizeMode="cover" />}
      <Text style={styles.communityPhotoCaption} numberOfLines={2}>
        {normalizeApiText(photo.caption || 'Approved route photo')}
      </Text>
      <Text style={styles.communityPhotoMeta} numberOfLines={1}>
        {photo.credit ? `Photo by ${photo.credit}` : 'Approved photo'}
      </Text>
    </Pressable>
  );
}

function CommunityReportCard({ report }: { report: ApprovedTripReport }) {
  const styles = useThemedStyles(createStyles);
  const metaBits = [formatTripDate(report.tripDate), sentimentLabel(report.sentiment), report.contributorName].filter(Boolean);

  return (
    <View style={styles.communityReportCard}>
      <View style={styles.communityReportHeader}>
        <Text style={styles.communityReportTitle}>{metaBits[0] || 'Recent paddle'}</Text>
        <Text style={styles.communityReportAge}>{ageLabel(report.approvedAt)}</Text>
      </View>
      {metaBits.length > 1 ? (
        <Text style={styles.communityReportMeta}>{metaBits.slice(1).join(' / ')}</Text>
      ) : null}
      <Text style={styles.communityReportBody}>{normalizeApiText(report.report)}</Text>
      {report.notes ? <Text style={styles.communityReportNotes}>{normalizeApiText(report.notes)}</Text> : null}
      {report.photos?.length ? (
        <Text style={styles.communityReportPhotos}>{report.photos.length} photo{report.photos.length === 1 ? '' : 's'} attached</Text>
      ) : null}
    </View>
  );
}

function trendSubvalue(detail: RiverDetailApiResult) {
  if (!detail.gauge) {
    return 'Recent samples unavailable';
  }

  if (detail.gauge.changePercent24h !== null) {
    return `${formatPercent(detail.gauge.changePercent24h)} over 24h`;
  }

  if (detail.gauge.delta24h !== null) {
    return `${formatGaugeValue(detail.gauge.delta24h, detail.gauge.unit, '0')} over 24h`;
  }

  return '24h change unavailable';
}

function formatShortTime(value: string) {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    return '--';
  }

  return parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function compactGaugeSample(value: number, unit: RiverDetailApiResult['river']['gaugeSource']['unit']) {
  if (unit === 'ft') {
    return value.toFixed(2).replace(/\.00$/, '');
  }

  const rounded = Math.round(value);
  if (rounded >= 1000) {
    return `${(rounded / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }

  return `${rounded}`;
}

function gaugeBandVisualModel(detail: RiverDetailApiResult, styles: ReturnType<typeof createStyles>): GaugeBandVisualModel | null {
  const gauge = detail.gauge;
  const unit = detail.river.gaugeSource.unit;
  const { idealMin, idealMax, tooLow, tooHigh, thresholdModel } = detail.river.profile;

  if (
    !gauge ||
    thresholdModel !== 'two-sided' ||
    typeof idealMin !== 'number' ||
    typeof idealMax !== 'number' ||
    idealMax <= idealMin
  ) {
    return null;
  }

  const idealSpan = Math.max(idealMax - idealMin, 1);
  const nonnegativeDischarge = unit === 'cfs';
  const inferredLow = typeof tooLow === 'number' && tooLow < idealMin ? tooLow : idealMin - idealSpan * 0.75;
  const lowEdge = nonnegativeDischarge ? Math.max(0, inferredLow) : inferredLow;
  const highEdge = typeof tooHigh === 'number' && tooHigh > idealMax ? tooHigh : idealMax + idealSpan * 0.75;
  const rawMin = Math.min(lowEdge, idealMin, gauge.current);
  const rawMax = Math.max(highEdge, idealMax, gauge.current);
  const domainSpan = Math.max(rawMax - rawMin, 1);
  const paddedMin = rawMin - domainSpan * 0.05;
  const domainMin = nonnegativeDischarge ? Math.max(0, paddedMin) : paddedMin;
  const domainMax = rawMax + domainSpan * 0.05;
  const domain = Math.max(domainMax - domainMin, 1);
  const percent = (value: number) => clampToRange(((value - domainMin) / domain) * 100, 0, 100);

  return {
    currentPercent: percent(gauge.current),
    idealLeftPercent: percent(idealMin),
    idealWidthPercent: Math.max(percent(idealMax) - percent(idealMin), 8),
    currentLabel: formatGaugeValue(gauge.current, gauge.unit),
    statusLabel: gaugeBandStatusLabel(detail, idealMin, idealMax),
    targetRangeLabel: `${formatGaugeValue(idealMin, unit)} to ${formatGaugeValue(idealMax, unit)}`,
    lowLabel: formatGaugeValue(lowEdge, unit),
    idealLabel: 'Target',
    highLabel: formatGaugeValue(highEdge, unit),
    markerTone: gaugeBandMarkerTone(detail.gaugeBand, styles),
  };
}

function gaugeBandStatusLabel(detail: RiverDetailApiResult, idealMin: number, idealMax: number) {
  const current = detail.gauge?.current;

  if (typeof current !== 'number') {
    return detail.gaugeBandLabel;
  }

  if (current < idealMin) {
    return 'Below target band';
  }

  if (current > idealMax) {
    return 'Above target band';
  }

  const position = (current - idealMin) / Math.max(idealMax - idealMin, 1);

  if (position < 0.35) {
    return 'Low side of target';
  }

  if (position > 0.65) {
    return 'High side of target';
  }

  return 'Middle of target';
}

function gaugeBandMarkerTone(gaugeBand: RiverDetailApiResult['gaugeBand'], styles: ReturnType<typeof createStyles>) {
  if (gaugeBand === 'too-low' || gaugeBand === 'too-high') {
    return styles.conditionSkip;
  }

  if (gaugeBand === 'low-shoulder' || gaugeBand === 'high-shoulder' || gaugeBand === 'minimum-met') {
    return styles.conditionWatch;
  }

  return styles.conditionGood;
}

function clampToRange(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function logisticsIconName(title: string) {
  const normalized = title.toLowerCase();
  if (normalized.includes('watch')) return 'alert-outline';
  if (normalized.includes('camp')) return 'tent';
  if (normalized.includes('shuttle')) return 'car';
  if (normalized.includes('permit')) return 'ticket-confirmation-outline';
  if (normalized.includes('access')) return 'map-marker-alert-outline';
  return 'information-outline';
}

function ratingBackground(rating: string, colors: AppColors) {
  return { backgroundColor: ratingColors(rating, colors).backgroundColor };
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function formatTripDate(value: string) {
  if (!value) {
    return '';
  }

  const parsed = new Date(`${value}T12:00:00`);
  if (!Number.isFinite(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function sentimentLabel(value: string) {
  switch ((value || '').trim().toLowerCase()) {
    case 'great':
      return 'Great day';
    case 'good':
      return 'Good day';
    case 'mixed':
      return 'Mixed day';
    case 'rough':
      return 'Rough day';
    default:
      return '';
  }
}

function ageLabel(value: string) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return 'Recent';
  }

  const diffHours = Math.max(0, Math.round((Date.now() - timestamp) / (1000 * 60 * 60)));
  if (diffHours < 24) {
    return `${diffHours || 1}h ago`;
  }

  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays}d ago`;
  }

  const diffMonths = Math.round(diffDays / 30);
  return `${diffMonths}mo ago`;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  decisionDisclosure: { minHeight: 44, justifyContent: 'center' },
  loadingPlaceholder: {
    backgroundColor: colors.canvasMuted,
    borderRadius: radius.lg,
  },
  screenSafeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  hero: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  heroHeader: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  heroScore: {
    width: 58,
    height: 58,
    borderRadius: 17,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroScorePlanning: {
    backgroundColor: colors.canvasMuted,
  },
  planningHeroMark: {
    color: colors.textMuted,
    fontSize: 24,
    fontWeight: '800',
  },
  heroCopy: {
    flex: 1,
    gap: 4,
  },
  todayRecommendationLabel: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    color: colors.accentDeep,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  heroActions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: spacing.xs,
  },
  heroIconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroIconButtonSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  kicker: {
    color: colors.accentDeep,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  title: {
    color: colors.text,
    fontSize: 19,
    lineHeight: 23,
    fontWeight: '900',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  heroVerdictTitle: {
    color: colors.text,
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '900',
  },
  planningLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  planningStatusCard: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  planningStatusEyebrow: {
    color: colors.accentDeep,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  planningStatusTitle: {
    color: colors.text,
    fontSize: 20,
    lineHeight: 23,
    fontWeight: '900',
  },
  planningStatusText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  planningStatusFacts: {
    gap: 6,
  },
  planningStatusFact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  planningStatusFactLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  planningStatusFactValue: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'right',
  },
  planningWeatherBox: {
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  planningWeatherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs,
    alignItems: 'center',
  },
  planningWeatherLabel: {
    color: colors.accentDeep,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  planningWeatherNote: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'right',
  },
  planningWeatherCondition: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  planningWeatherSummary: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  planningPrimaryAction: {
    minHeight: 42,
    borderRadius: 21,
    backgroundColor: colors.accentDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planningPrimaryActionText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '900',
  },
  planningMethodologyAction: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  planningMethodologyActionText: {
    color: colors.accentDeep,
    fontSize: 12,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  routeMetaLine: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '800',
  },
  heroMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  shareStatus: {
    color: colors.accentDeep,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '800',
  },
  shareCopy: {
    minHeight: 160,
    maxHeight: 240,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceStrong,
    color: colors.text,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  decisionSummary: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  decisionSummaryLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  scoreWhyCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.md,
    gap: spacing.sm,
  },
  scoreWhyHeader: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  scoreWhyHeaderCopy: {
    flex: 1,
    gap: 2,
  },
  scoreWhyToggle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  scoreWhyTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  scoreWhySubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  scoreWhyRows: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  scoreWhyRow: {
    minWidth: 68,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 2,
  },
  scoreWhyLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  scoreWhyValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
  },
  scoreCapList: {
    gap: 2,
  },
  scoreCapText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  decisionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginTop: -spacing.sm,
  },
  decisionHeading: {
    flexShrink: 1,
    color: colors.text,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '900',
  },
  decisionDetails: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.xs,
  },
  decisionDetailsLabel: { color: colors.accentDeep, fontSize: 13, fontWeight: '800' },
  decisionBulletList: {
    gap: spacing.xs,
  },
  decisionBullet: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  decisionBulletDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
  },
  decisionBulletCopy: {
    flex: 1,
    gap: 2,
  },
  decisionBulletLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
  },
  decisionBulletText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 17,
  },
  heroFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  heroFooterWarning: {
    color: colors.noGo,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  sectionTabsSticky: {
    position: 'relative',
    backgroundColor: colors.canvas,
    paddingVertical: spacing.xs,
    overflow: 'visible',
  },
  floatingSectionTabs: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.canvas,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    zIndex: 100,
    elevation: 32,
    shadowColor: '#0F172A',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  sectionTabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    gap: 3,
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  moreSectionStack: {
    gap: spacing.md,
  },
  sectionTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  sectionTabSelected: {
    backgroundColor: colors.accent,
  },
  sectionTabText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '900',
  },
  sectionTabTextSelected: {
    color: colors.onAccent,
  },
  conditionList: {
    gap: spacing.sm,
  },
  conditionFreshness: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  conditionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  conditionIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conditionGood: {
    backgroundColor: colors.strong,
  },
  conditionWatch: {
    backgroundColor: colors.fair,
  },
  conditionSkip: {
    backgroundColor: colors.noGo,
  },
  conditionCopy: {
    flex: 1,
    gap: 3,
  },
  conditionLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  conditionValue: {
    color: colors.text,
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '900',
  },
  conditionSubvalue: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '800',
  },
  conditionDetail: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  gaugeBandPanel: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.md,
    gap: spacing.md,
  },
  gaugeBandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  gaugeBandTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  gaugeBandKicker: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  gaugeBandStatus: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '900',
  },
  gaugeBandRange: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '800',
  },
  gaugeBandCurrentPill: {
    minWidth: 78,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
    alignItems: 'center',
  },
  gaugeBandCurrentText: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '900',
  },
  gaugeBandMeter: {
    gap: spacing.sm,
  },
  gaugeBandTrack: {
    height: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.canvasMuted,
  },
  gaugeBandIdealSegment: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  gaugeBandMarker: {
    position: 'absolute',
    top: -4,
    width: 10,
    height: 24,
    marginLeft: -5,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.surfaceStrong,
  },
  gaugeBandLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  gaugeBandLabel: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '800',
  },
  gaugeBandLabelCenter: {
    flex: 1.4,
    color: colors.accentDeep,
    textAlign: 'center',
  },
  gaugeBandLabelRight: {
    textAlign: 'right',
  },
  sourceActionsPanel: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  sourceActionsCopy: {
    flex: 1,
    gap: 2,
  },
  sourceActionsTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  sourceActionsText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  sourceActionsButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  sourceActionButton: {
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sourceActionText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  routeBasicsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  routeBasicCell: {
    width: '48%',
    minHeight: 70,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    justifyContent: 'center',
    gap: 4,
  },
  routeBasicLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  routeBasicLabel: {
    flexShrink: 1,
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  routeBasicValue: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '900',
    flexShrink: 1,
  },
  safetyPanel: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.md,
    gap: spacing.sm,
  },
  safetyPanelCollapsed: {
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  safetyPanelCaution: {
    borderColor: colors.warningBorder,
    backgroundColor: colors.fairSoft,
  },
  safetyPanelAdvanced: {
    borderColor: colors.dangerBorder,
    backgroundColor: colors.noGoSoft,
  },
  safetyHeader: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  safetyHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  safetyKicker: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  safetyTitle: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '900',
  },
  safetyBody: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '700',
  },
  safetyChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.xs,
    rowGap: spacing.xs,
    paddingVertical: 2,
  },
  safetyChip: {
    maxWidth: '100%',
    flexShrink: 0,
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  safetyChipCaution: {
    borderColor: colors.warningBorder,
    backgroundColor: colors.fairSoft,
  },
  safetyChipText: {
    color: colors.text,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '900',
  },
  safetyChipTextCaution: {
    color: colors.fair,
  },
  safetyNote: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '700',
  },
  aboutRouteText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  logisticsPanel: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  logisticsPanelWarning: {
    backgroundColor: colors.noGoSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  logisticsPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  logisticsPanelTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  logisticsPanelText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  logisticsBulletList: {
    gap: spacing.sm,
  },
  logisticsBullet: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  logisticsBulletDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent,
    marginTop: 6,
  },
  logisticsBulletDotWarning: {
    backgroundColor: colors.noGo,
  },
  logisticsBulletText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  tripPlanningCard: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  tripPlanningTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  tripPlanningRows: {
    gap: spacing.xs,
  },
  tripPlanningRow: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  tripPlanningLabel: {
    width: 68,
    paddingTop: 2,
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  tripPlanningValue: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    textAlign: 'right',
  },
  outlookList: {
    gap: spacing.sm,
  },
  outlookCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  outlookHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  outlookTitleWrap: {
    flex: 1,
    gap: 2,
  },
  outlookLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  outlookAvailability: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  outlookScore: {
    minWidth: 58,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  outlookScoreMuted: {
    backgroundColor: colors.canvasMuted,
  },
  outlookScoreValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
  },
  outlookScoreLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '800',
  },
  outlookText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  outlookMeta: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  accessBlock: {
    gap: spacing.md,
  },
  prepareTripButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    padding: spacing.md,
    gap: spacing.md,
  },
  prepareTripButtonCopy: {
    flex: 1,
    gap: 3,
  },
  prepareTripButtonTitle: {
    color: colors.accentDeep,
    fontSize: 14,
    fontWeight: '900',
  },
  prepareTripButtonText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  prepareTripButtonArrow: {
    color: colors.accent,
    fontSize: 26,
    fontWeight: '500',
  },
  accessPlanner: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.md,
    gap: spacing.sm,
  },
  accessPlannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  accessPlannerTitleWrap: {
    flex: 1,
    gap: 2,
  },
  accessPlannerKicker: {
    color: colors.accentDeep,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  accessPlannerTitle: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '900',
  },
  accessPlannerDistance: {
    minWidth: 72,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    alignItems: 'center',
  },
  accessPlannerDistanceValue: {
    color: colors.accentDeep,
    fontSize: 17,
    fontWeight: '900',
  },
  accessPlannerDistanceLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  accessPlannerText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  accessPlannerSummary: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  accessPlannerRoute: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  accessCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
  },
  accessLabel: {
    color: colors.textMuted,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  accessName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  accessCoords: {
    color: colors.textMuted,
    fontSize: 13,
  },
  linkText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
  accessMapButton: {
    minHeight: 48,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  accessMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metricPill: {
    backgroundColor: colors.canvasMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
    minWidth: 116,
    flexGrow: 1,
    flexBasis: 116,
  },
  metricPillLabel: {
    color: colors.textMuted,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontWeight: '900',
  },
  metricPillValue: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '800',
  },
  alertCta: {
    minHeight: 70,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentSoft,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  alertCtaIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertCtaCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  alertCtaTitle: {
    color: colors.accentDeep,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '900',
  },
  alertStatus: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  communityPhotoStrip: {
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  communityPhotoCard: {
    width: 156,
    gap: 6,
  },
  communityPhotoImage: {
    width: 156,
    height: 108,
    borderRadius: radius.md,
    backgroundColor: colors.canvasMuted,
  },
  communityPhotoCaption: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  communityPhotoMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  communityReportList: {
    gap: spacing.md,
  },
  reportSectionStack: {
    gap: spacing.md,
  },
  sourceList: {
    gap: spacing.sm,
  },
  sourceRow: {
    minHeight: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sourceRowText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  sourceNote: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  communityReportCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
  },
  communityReportHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  communityReportTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
    flex: 1,
  },
  communityReportAge: {
    color: colors.textMuted,
    fontSize: 12,
  },
  communityReportMeta: {
    color: colors.textMuted,
    fontSize: 13,
  },
  communityReportBody: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  communityReportNotes: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  communityReportPhotos: {
    color: colors.accentDeep,
    fontSize: 12,
    fontWeight: '700',
  },
  reportCta: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  reportCtaCopy: {
    flex: 1,
    gap: 3,
  },
  reportCtaTitle: {
    color: colors.accentDeep,
    fontSize: 15,
    fontWeight: '900',
  },
  reportCtaText: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
  },
  reportCtaButton: {
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  reportCtaButtonText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '900',
  },
  riverHubLink: {
    minHeight: 54,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  riverHubLinkIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riverHubLinkCopy: {
    flex: 1,
    gap: 2,
  },
  riverHubLinkTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
  },
  riverHubLinkText: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
  },
  gaugeChartWrap: {
    gap: spacing.md,
  },
  gaugeSummaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  gaugeSummaryPill: {
    backgroundColor: colors.canvasMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  gaugeSummaryLabel: {
    color: colors.textMuted,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  gaugeSummaryValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  gaugeChart: {
    minWidth: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 150,
  },
  gaugeColumn: {
    flexShrink: 0,
    alignItems: 'center',
    gap: 8,
  },
  gaugeValue: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  gaugeValueLatest: {
    color: colors.accentDeep,
  },
  gaugeBarTrack: {
    height: 124,
    justifyContent: 'flex-end',
    width: '100%',
    alignItems: 'center',
  },
  gaugeBar: {
    width: '100%',
    maxWidth: 18,
    minHeight: 14,
    borderRadius: 999,
    backgroundColor: colors.accentBorder,
  },
  gaugeBarLatest: {
    backgroundColor: colors.accent,
  },
  gaugeTime: {
    color: colors.textMuted,
    fontSize: 11,
  },
  gaugeChartHint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
});
