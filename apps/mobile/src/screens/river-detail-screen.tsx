import { turnOffPhoneAlert } from '../lib/turn-off-alert';
import { rememberPhoneAlert } from '../lib/phone-alert-management';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useIsFocused } from '@react-navigation/native';
import { AppButton } from '../components/app-button';
import { useQueryClient } from '@tanstack/react-query';
import { refreshDeviceConnectivity, useOnlineStatus } from '../hooks/use-online-status';
import { AlertSetupSheet } from '../components/alert-setup-sheet';
import { FormExitGuard } from '../components/form-exit-guard';
import { routeDecisionPresentation } from '../lib/map-decision';
import { currentWeatherView } from '../lib/weather-view';
import { AlertPreferencesNotice } from '../components/alert-preferences-notice';
import {
  buildRiverReadinessViewModel,
  createDecisionDisplay,
  currentDecision,
  winterSuggestionAllowed,
  type ExploreCatalogResponse,
  type DecisionReadinessStatus,
  type RiverAlertThreshold,
} from '@paddletoday/api-contract';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { StatusBar } from 'expo-status-bar';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import {
  riverQueryKeys,
  EXPLORE_STALE_TIME,
  useCreateRiverAlertMutation,
  useRiverDetailQuery,
  useRiverGroupQuery,
  useRiverHistoryQuery,
  useRiverSummaryQuery,
  useRouteCommunityQuery,
} from '../api/queries';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppErrorState, AppRefreshNotice } from '../components/app-state';
import { decisionColors } from '../components/rating-pill';
import { takeOutWarning } from '../river-detail/linked-landings';
import { PrepareTripSheet } from '../components/prepare-trip-sheet';
import { SaveToggleButton } from '../components/save-toggle-button';
import { alertMutationMessage, alertThresholdLabel } from '../lib/alerts';
import { resolveApiUrl } from '../lib/api-base-url';
import { normalizeApiText } from '../lib/format';
import { registerForRiverAlertPushNotifications } from '../lib/native-notifications';
import { captureAppException, recordDecisionView, trackAppEvent } from '../lib/observability';
import { androidBottomInset } from '../lib/safe-area';
import { useAlertPreferences } from '../providers/alert-preferences-provider';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { useRecentRoute } from '../hooks/use-recent-route';
import { spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles, routeTabHeight } from '../river-detail/styles';
import { verdictIconForDecision, DecisionSummary, PaddleWindowNotice, SavedRouteNotice } from '../river-detail/decision';
import { RouteSafetyPanel } from '../river-detail/route-facts';
import { cachedRoutePreview } from '../river-detail/route-preview';
import { RoutePhotoCard } from '../components/route-photo-card';
import { RouteDetailLoadingState, RouteBar, RouteIdentity, RouteActions } from '../river-detail/detail-header';
import { nativeTiming } from '../lib/native-timing';
import { useSectionNavigation, DetailSectionTabs } from '../river-detail/section-navigation';
import { useRouteSharing } from '../river-detail/use-route-sharing';
import { useRouteReport } from '../river-detail/use-route-report';
import { useNearViewport } from '../hooks/use-near-viewport';
import { ReportsSection } from '../river-detail/reports-section';
import { OutlookSection } from '../river-detail/outlook-section';
import { useDetailAccess } from '../river-detail/use-detail-access';
import { AccessSection } from '../river-detail/access-section';
import { useSectionRetry } from '../river-detail/use-section-retry';
import { TodaySection } from '../river-detail/today-section';

const ANDROID_NAV_CONTROL_MIN_INSET = 96;

export default function RiverDetailScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { height, width, fontScale } = useWindowDimensions();
  const params = useLocalSearchParams<{
    slug?: string | string[];
    putin?: string | string[];
    takeout?: string | string[];
    prepare?: string | string[];
    startName?: string | string[];
    endName?: string | string[];
    coordinates?: string | string[];
    source?: string | string[];
    weekendLabel?: string | string[];
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [viewportHeight, setViewportHeight] = useState(0);
  const bottomContentInset = androidBottomInset(insets.bottom, ANDROID_NAV_CONTROL_MIN_INSET);
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug ?? '';
  const prepareRequest = firstParamValue(params.prepare);
  const handledPrepareRequest = useRef<string | null>(null);
  const routeSource = firstParamValue(params.source);
  const fromWeekend = routeSource === 'weekend' && !prepareRequest;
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
  const { recordRouteAlert, removeRouteAlert } = useAlertPreferences();
  const { isSaved, toggleSavedRiver } = useSavedRivers();
  const {
    activeSection, setActiveSection, compact, showSection, scrollRef,
    cameraViewportCheck, gaugeContextViewportCheck, communityViewportCheck, overviewRef, titleHeight, handleDetailScroll,
  } = useSectionNavigation(fromWeekend ? 'Outlook' : 'Today');
  function selectSection(section: Parameters<typeof showSection>[0]) {
    if (section === 'Access' && activeSection !== section) nativeTiming?.start('access', slug);
    showSection(section);
  }
  // The sticky tabs cover the section above this row once it scrolls past.
  const overviewHeight = useRef(0);
  const tripToolEnd = useRef(0);
  const [pastTripTools, setPastTripTools] = useState(false);
  const [alertStatus, setAlertStatus] = useState('');
  const [pendingThreshold, setPendingThreshold] = useState<RiverAlertThreshold | null>(null);
  const alertSubmissionInFlight = useRef(false);
  const [reportSheetVisible, setReportSheetVisible] = useState(false);
  const [alertSheetVisible, setAlertSheetVisible] = useState(false);
  const [prepareTripVisible, setPrepareTripVisible] = useState(false);
  const [offlineFirst, setOfflineFirst] = useState(false);
  const showHistory = activeSection === 'Outlook' && detailQuery.data?.result.river.scoreEligibility !== 'planning';
  const historyQuery = useRiverHistoryQuery(slug, 7, showHistory);
  const community = useNearViewport(communityViewportCheck);
  const showCommunity = activeSection === 'Today' && community.nearViewport;
  const communityQuery = useRouteCommunityQuery(slug, (focused && showCommunity) || reportSheetVisible);
  const communityRetry = useSectionRetry(communityQuery.refetch);
  const historyRetry = useSectionRetry(historyQuery.refetch);
  const summaryQuery = useRiverSummaryQuery(false);
  const summaryRoute = useMemo(
    () => summaryQuery.data?.rivers.find((route) => route.river.slug === slug),
    [slug, summaryQuery.data?.rivers]
  );
  const detail = detailQuery.data?.result ?? null;
  // Mount the decision, all safety information and the plan actions first.
  // Heavy below-the-fold charts and reports can follow the initial layout.
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const loadedSlug = detail?.river.slug;
  useEffect(() => {
    if (Platform.OS !== 'android' || !loadedSlug || !focused || loadedSlug === expandedSlug) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setExpandedSlug(loadedSlug));
    });
    return () => cancelAnimationFrame(frame);
  }, [loadedSlug, expandedSlug, focused]);
  const showEvidence = Platform.OS !== 'android' || expandedSlug === loadedSlug;
  const riverId = detail?.river.riverId;
  const detailCounts = detailQuery.data?.groupCounts;
  const queryClient = useQueryClient();
  const preview = useMemo(() => detailQuery.isPending && !detail
    ? cachedRoutePreview(queryClient, slug, [riverQueryKeys.summary[0], riverQueryKeys.explore[0], riverQueryKeys.weekend[0]])
    : undefined, [queryClient, slug, detailQuery.isPending, detail]);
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

  const access = useDetailAccess({ slug, detail, params, prepareRequest, activeSection, prepareTripVisible, online, focused });
  const { routePoints, landmarks, hasSelection, validDeepLink, needsReview, segmentLine,
    selectedPutInAccess, selectedTakeOutAccess, selectedPutIn, selectedTakeOut } = access;
  const isStaleSnapshot = detailQuery.data?.snapshotStatus === 'stale';
  const { sharePending, shareRouteCall, shareStatus, shareCopy } = useRouteSharing(slug, detail, access, isStaleSnapshot);
  const { hasReportChanges, reportSubmitting, reportSheet } = useRouteReport(detail, communityQuery, reportSheetVisible, setReportSheetVisible);
  const siblingRouteCount = knownSiblingCount ?? groupQuery.data?.result.routes.length ?? 0;
  const detailSlug = detail?.river.slug ?? null;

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
      <RouteDetailLoadingState river={hasSelection ? undefined : preview ?? summaryRoute?.river} bottomInset={bottomContentInset} />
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
  const decisionPresentation = routeDecisionPresentation({ ...detail, readiness: { ...detail.readiness, status: decisionReadiness } });
  const score = isStaleSnapshot || isPlanningRoute ? null : decisionPresentation.score;
  const currentScoreUnavailable = score === null;
  const effectiveLiveData = readiness.effectiveLiveData;
  // Keep source limitations available beside the map and outlook, even without Today's explanation.
  const showSourceWarning = !isStaleSnapshot && effectiveLiveData.overall !== 'live';
  const tone = isPlanningRoute || isStaleSnapshot
    ? { backgroundColor: colors.canvasMuted, textColor: colors.textMuted }
    : decisionColors(detail.rating, decisionReadiness, colors);
  const textWidth = width / Math.max(1, fontScale);
  const compactScore = score !== null && (textWidth < 360 || height < 600);
  const windowEnded = !isStaleSnapshot && detail.winter?.code === 'past';
  const verdict = (
    <View testID="route-call" style={[styles.routeCall, height < 600 && styles.shortCall,
      compactScore && styles.narrowCall, { backgroundColor: tone.backgroundColor }]}>
      {score === null || textWidth >= 300 ? (
        <View style={[styles.callIcon, compactScore && styles.smallCallIcon, { backgroundColor: tone.textColor }]}>
          <MaterialCommunityIcons
            name={isPlanningRoute ? 'map-outline' : isStaleSnapshot ? 'history' : verdictIconForDecision(detail.rating, decisionReadiness)}
            color={colors.onAccent}
            size={compactScore ? 23 : 26}
          />
        </View>
      ) : null}
      <View style={styles.callCopy}>
        <Text accessibilityRole="header" style={[styles.callTitle, height < 600 && styles.shortCallTitle, { color: tone.textColor }]}>
          {isPlanningRoute ? 'Planning route' : isStaleSnapshot ? 'Call unavailable' : readiness.verdictLabel}
        </Text>
        {windowEnded ? (
          <Text style={[styles.callReading, styles.windowEnded]}>Paddle window ended</Text>
        ) : score !== null && effectiveLiveData.overall === 'live' ? <Text style={styles.callReading}>Live readings</Text> : null}
      </View>
      {score !== null ? (
        <View testID="route-call-score" accessible accessibilityRole="text"
          accessibilityLabel={`Score ${score} out of 100`} style={styles.callScore}>
          <Text style={[styles.callScoreValue, compactScore && styles.smallCallScoreValue, { color: tone.textColor }]}>{score}</Text>
          <Text style={[styles.callScoreScale, { color: tone.textColor }]}>/100</Text>
        </View>
      ) : null}
    </View>
  );
  const canRecommend = !currentScoreUnavailable && decisionPresentation.call === 'paddle'
    && effectiveLiveData.overall === 'live' && winterSuggestionAllowed(detail.winter);
  const recommendationSourceLabel = canRecommend && routeSource === 'today'
    ? 'Recommended from Today'
    : canRecommend && routeSource === 'hub-recommended' ? 'Recommended from River Hub' : null;
  const weatherView = currentWeatherView(detail.weather, isStaleSnapshot || effectiveLiveData.weather.state !== 'live');
  const riverSlug = detail.river.slug;
  const bookmark = {
    slug: riverSlug, riverId: detail.river.riverId, name: detail.river.name, reach: detail.river.reach,
    ...(segmentLine && selectedPutIn?.id && selectedTakeOut?.id
      ? { landings: { putin: selectedPutIn.id, takeout: selectedTakeOut.id } } : {}),
  };
  function openTrip(offline: boolean) {
    if (needsReview) return;
    if (!offline) trackAppEvent('prepare_trip_opened', { slug: riverSlug, put_in_id: selectedPutIn?.id, take_out_id: selectedTakeOut?.id });
    setOfflineFirst(offline);
    setPrepareTripVisible(true);
  }
  const tripTools = !needsReview && (
    <View style={styles.tripTools} onLayout={({ nativeEvent: { layout } }) => {
      tripToolEnd.current = layout.y + layout.height;
    }}>
      <AppButton label="Plan trip" icon="calendar-outline" style={styles.tripTool} onPress={() => openTrip(false)} />
      <AppButton label="Download offline copy" icon="download-outline" variant="secondary" style={styles.tripTool} onPress={() => openTrip(true)} />
    </View>
  );
  const exitWarning = !needsReview && takeOutWarning(selectedTakeOut?.name, detail.river.safetyProfile?.hazards.includes('access_uncertain'));
  const landmarkLink = landmarks.some(point => point.id === params.putin || point.id === params.takeout);
  const missingLanding = !routePoints.some(p => p.id === params.putin) || !routePoints.some(p => p.id === params.takeout);
  const accessWarning = prepareRequest
    ? landmarkLink ? 'This draft’s access points include a navigation landmark. Choose a launch and landing instead. Your draft is still saved.'
      : missingLanding ? 'This draft’s access points are no longer available. Your draft is still saved.'
      : 'We couldn’t verify the launch and take-out for this draft. Review both landings. Your draft is still saved.'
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
      if (response.alert?.managementToken) {
        await rememberPhoneAlert({ ...response.alert, alertId: response.alert.id });
      }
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

  return (
    <SafeAreaView edges={['bottom']} style={styles.screenSafeArea}>
      <Stack.Screen options={{ title: detail.river.name, headerShown: false }} />
      {/* Android paints the themed canvas behind its status icons in the root layout. */}
      {focused && online && Platform.OS === 'ios' ? <StatusBar style="light" /> : null}
      <RouteBar river={detail.river} siblingRouteCount={siblingRouteCount} compact={compact}>
        <RouteActions key={riverSlug} sharePending={sharePending}
          feedback={shareStatus || shareCopy ? (
            <View style={styles.shareFeedback}>
              {shareStatus ? <Text accessibilityLiveRegion="polite" style={styles.shareStatus}>{shareStatus}</Text> : null}
              {shareCopy ? <TextInput accessibilityLabel="Route summary to copy" value={shareCopy} editable={false} multiline autoFocus selectTextOnFocus style={styles.shareCopy} /> : null}
            </View>
          ) : null}
          onTrip={needsReview || !compact || !pastTripTools ? undefined : openTrip}
          onAlert={isPlanningRoute ? undefined : () => {
            trackAppEvent('route_alert_sheet_opened', { slug: riverSlug, source: 'hero' });
            setAlertSheetVisible(true);
          }}
          onShare={needsReview ? undefined : shareRouteCall}>
          <SaveToggleButton
            routeSlug={detail.river.slug}
            routeLabel={`${detail.river.name}: ${detail.river.reach}`}
            compact
            header
            saved={isSaved(detail.river.slug)}
            onPress={() => void toggleSavedRiver(bookmark)}
          />
        </RouteActions>
      </RouteBar>
      <FormExitGuard title="Leave this unsent report?" hasChanges={hasReportChanges} busy={reportSubmitting}
        message="Your route report has not been sent. Leaving this route will discard its entries and photos."
        stayLabel={reportSubmitting ? 'Stay on this route' : 'Keep report'} />
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        onScroll={event => {
          handleDetailScroll(event);
          setPastTripTools(tripToolEnd.current > 0 && event.nativeEvent.contentOffset.y >= overviewHeight.current + tripToolEnd.current);
        }}
        scrollEventThrottle={16}
        stickyHeaderIndices={[1]}
        onLayout={event => setViewportHeight(event.nativeEvent.layout.height)}
        refreshControl={
          <RefreshControl
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surfaceStrong}
            refreshing={detailQuery.isRefetching || historyQuery.isRefetching || communityQuery.isRefetching}
            onRefresh={() => Promise.all([
              refreshRouteConditions(),
              ...(showHistory ? [historyQuery.refetch()] : []),
              ...(showCommunity ? [communityQuery.refetch()] : []),
            ])}
          />
        }
      >
        <View ref={overviewRef} collapsable={false} onLayout={event => { overviewHeight.current = event.nativeEvent.layout.height; }}>
          <RouteIdentity detail={detail} segmentFacts={access.segmentFacts} needsReview={needsReview}
            segmentEndpoints={segmentLine && selectedPutIn && selectedTakeOut ? [selectedPutIn.name, selectedTakeOut.name] : undefined}
            onTitleLayout={height => { titleHeight.current = height; }} />
          <RoutePhotoCard river={detail.river} header />
          {exitWarning ? <Text style={styles.heroFooterWarning}>{exitWarning}</Text> : null}
          <View style={[styles.overview, height < 600 && styles.shortOverview]}
            onLayout={nativeTiming && (() => nativeTiming?.finish('detail', slug))}>
            <AlertPreferencesNotice />
            {!isStaleSnapshot ? <AppRefreshNotice
              isError={detailQuery.isError}
              retrying={detailQuery.isFetching}
              generatedAt={detailQuery.data?.generatedAt}
              dataUpdatedAt={detailQuery.dataUpdatedAt}
              label="Showing the last available route details. Check current conditions before launching."
              actionLabel="Retry route details"
              onRetry={() => void refreshRouteConditions()}
            /> : null}
            {segmentLine ? (
              <Text style={styles.routeMetaLine}>
                {isPlanningRoute ? 'Selected segment' : 'Selected segment · Score covers the full route'}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.sectionTabsSticky}>
          <DetailSectionTabs activeSection={activeSection} onSelect={selectSection} />
        </View>
        <View style={[styles.sectionContent, { minHeight: Math.max(0, viewportHeight - routeTabHeight), paddingBottom: spacing.xl + bottomContentInset }]}>
          {activeSection === 'Today' || isStaleSnapshot || isPlanningRoute || showSourceWarning ? (
            <View style={[styles.todayIntro, height < 600 && styles.shortIntro]}>
              {activeSection === 'Today' ? verdict : null}
              {activeSection === 'Today' && recommendationSourceLabel ? <Text style={styles.todayRecommendationLabel}>{recommendationSourceLabel}</Text> : null}
              {isStaleSnapshot ? (
                <SavedRouteNotice offline={!online} generatedAt={detailQuery.data?.generatedAt ?? detail.generatedAt}
                  failed={detailQuery.isError} refreshing={detailQuery.isFetching} onRefresh={() => void refreshRouteConditions()} />
              ) : null}
              {isPlanningRoute ? (
                <View style={styles.decisionSummary}>
                  <Text style={styles.planningStatusText}>
                    Proxy gauge only. No same-day score or alerts. Verify conditions locally before launching.
                  </Text>
                  {detail.winter?.reason ? (
                    <View style={styles.decisionBullet}>
                      <View style={[styles.decisionRule, styles.conditionWatch]} />
                      <View style={styles.decisionBulletCopy}>
                        <Text style={styles.decisionBulletLabel}>{detail.winter.code === 'past' ? (isStaleSnapshot ? 'Last recorded paddle window' : 'Paddle window')
                          : isStaleSnapshot ? 'Last recorded winter caution' : 'Winter conditions'}</Text>
                        <PaddleWindowNotice text={normalizeApiText(detail.winter.reason)}
                          onOutlook={windowEnded && activeSection !== 'Outlook' ? () => selectSection('Outlook') : undefined} />
                      </View>
                    </View>
                  ) : null}
                </View>
              ) : activeSection === 'Today' ? (
                <DecisionSummary key={riverSlug + ':' + decisionPresentation.call} detail={detail} stale={isStaleSnapshot}
                  call={decisionPresentation.call} liveData={effectiveLiveData} onOutlook={() => selectSection('Outlook')} />
              ) : showSourceWarning ? (
                <Text style={styles.heroFooterWarning}>{normalizeApiText(effectiveLiveData.summary)}</Text>
              ) : null}
              {activeSection === 'Today' ? (
                <>
                  <RouteSafetyPanel detail={detail} />
                  {needsReview ? reviewAccess : null}
                </>
              ) : null}
            </View>
          ) : null}
          {tripTools}
          {activeSection === 'Today' && showEvidence ? (
            <View style={styles.sectionStack}>
              <TodaySection detail={detail} detailQuery={detailQuery} isStaleSnapshot={isStaleSnapshot}
                weatherView={weatherView} readiness={readiness} refreshRouteConditions={refreshRouteConditions} />
              <View ref={community.anchor} onLayout={community.checkViewport} collapsable={false}>
                <ReportsSection key={riverSlug} retry={communityRetry} communityQuery={communityQuery} riverSlug={riverSlug}
                  reportSubmitting={reportSubmitting} hasReportChanges={hasReportChanges} setReportSheetVisible={setReportSheetVisible} />
              </View>
            </View>
          ) : null}

          {activeSection === 'Outlook' ? (
            <OutlookSection weekendLabel={fromWeekend ? firstParamValue(params.weekendLabel) ?? '' : undefined}
              retry={historyRetry} detail={detail} historyQuery={historyQuery} isStaleSnapshot={isStaleSnapshot}
              currentScoreUnavailable={currentScoreUnavailable} weatherView={weatherView} alertStatus={alertStatus}
              setAlertSheetVisible={setAlertSheetVisible}
              cameraViewportCheck={cameraViewportCheck} gaugeContextViewportCheck={gaugeContextViewportCheck} />
          ) : null}

          {activeSection === 'Access' ? (
            <AccessSection markerCall={isPlanningRoute ? 'Planning route' : isStaleSnapshot ? 'Call unavailable'
              : currentScoreUnavailable ? decisionPresentation.label
              : (segmentLine ? 'Full route · ' : '') + readiness.verdictLabel + ' · ' + decisionPresentation.scoreLabel}
              detail={detail} access={access} reviewAccess={reviewAccess} />
          ) : null}
        </View>
      </ScrollView>

      {!needsReview && prepareTripVisible ? (
        <PrepareTripSheet
          visible={prepareTripVisible}
          offlineFirst={offlineFirst}
          detail={detail}
          putIn={selectedPutIn}
          takeOut={selectedTakeOut}
          accessPoints={routePoints}
          onClose={navigating => {
            setPrepareTripVisible(false);
            setOfflineFirst(false);
            if (!navigating && routeSource === 'trips' && prepareRequest && router.canGoBack()) router.back();
          }}
          onAction={(action) => trackAppEvent('prepare_trip_action', {
            slug: riverSlug,
            action,
            put_in_id: selectedPutIn?.id,
            take_out_id: selectedTakeOut?.id,
          })}
        />
      ) : null}

      {reportSheetVisible && reportSheet}

      {alertSheetVisible && <AlertSetupSheet
        routeSlug={riverSlug}
        visible={alertSheetVisible && !isPlanningRoute}
        routeName={detail.river.name}
        routeReach={detail.river.reach}
        status={alertStatus}
        bottomInset={bottomContentInset}
        pendingThreshold={pendingThreshold}
        onClose={() => setAlertSheetVisible(false)}
        onTurnOff={async alert => {
          if (alertSubmissionInFlight.current) return;
          alertSubmissionInFlight.current = true;
          setPendingThreshold(alert.threshold);
          setAlertStatus('Turning off alert…');
          try { setAlertStatus(await turnOffPhoneAlert(alert, removeRouteAlert)); }
          finally { alertSubmissionInFlight.current = false; setPendingThreshold(null); }
        }}
        onNativeAlert={(threshold) => void submitNativeRiverAlert(threshold)}
      />}
    </SafeAreaView>
  );
}

function firstParamValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
