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
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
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
import { createStyles } from '../river-detail/styles';
import { verdictIconForDecision, DecisionSummary } from '../river-detail/decision';
import { RouteSafetyPanel } from '../river-detail/route-facts';
import { cachedRoutePreview } from '../river-detail/route-preview';
import { RouteDetailLoadingState, routeHeroLine, HeroIconButton } from '../river-detail/detail-header';
import { nativeTiming } from '../lib/native-timing';
import { useSectionNavigation, DetailSectionTabs } from '../river-detail/section-navigation';
import { useRouteSharing } from '../river-detail/use-route-sharing';
import { useRouteReport } from '../river-detail/use-route-report';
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
  const params = useLocalSearchParams<{
    slug?: string | string[];
    putin?: string | string[];
    takeout?: string | string[];
    prepare?: string | string[];
    source?: string | string[];
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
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
  const { recordRouteAlert } = useAlertPreferences();
  const { isSaved, toggleSavedRiver } = useSavedRivers();
  const {
    activeSection, setActiveSection, sectionTabsFloating, showSection, scrollRef,
    cameraViewportCheck, gaugeContextViewportCheck, sectionTabsYRef, sectionTabsHeightRef,
    sectionContentYRef, handleDetailScroll,
  } = useSectionNavigation();
  function selectSection(section: Parameters<typeof showSection>[0]) {
    if (section === 'Access' && activeSection !== section) nativeTiming?.start('access', slug);
    showSection(section);
  }
  const [alertStatus, setAlertStatus] = useState('');
  const [pendingThreshold, setPendingThreshold] = useState<RiverAlertThreshold | null>(null);
  const alertSubmissionInFlight = useRef(false);
  const [reportSheetVisible, setReportSheetVisible] = useState(false);
  const [alertSheetVisible, setAlertSheetVisible] = useState(false);
  const [prepareTripVisible, setPrepareTripVisible] = useState(false);
  const [offlineFirst, setOfflineFirst] = useState(false);
  const showHistory = activeSection === 'Outlook' && detailQuery.data?.result.river.scoreEligibility !== 'planning';
  const historyQuery = useRiverHistoryQuery(slug, 7, showHistory);
  const communityQuery = useRouteCommunityQuery(slug, activeSection === 'Reports' || reportSheetVisible);
  const communityRetry = useSectionRetry(communityQuery.refetch);
  const historyRetry = useSectionRetry(historyQuery.refetch);
  const summaryQuery = useRiverSummaryQuery(false);
  const summaryRoute = useMemo(
    () => summaryQuery.data?.rivers.find((route) => route.river.slug === slug),
    [slug, summaryQuery.data?.rivers]
  );
  const detail = detailQuery.data?.result ?? null;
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
  const currentScoreUnavailable = isStaleSnapshot || decisionPresentation.score === null;
  const effectiveLiveData = readiness.effectiveLiveData;
  const verdictColor = isPlanningRoute || isStaleSnapshot ? colors.textMuted
    : decisionColors(detail.rating, decisionReadiness, colors).textColor;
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

  return (
    <SafeAreaView edges={['bottom']} style={styles.screenSafeArea}>
      <Stack.Screen options={{
        title: detail.river.name,
        // A distinct surface makes the stack repaint the static header on a dark web deep link.
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.accentDeep,
        headerTitle: () => (
          <Text accessibilityRole="header" numberOfLines={2} style={[styles.riverTitle,
            { maxWidth: Math.max(88, width - 124 - 64 * Math.max(1, fontScale)) }]}>
            {detail.river.name}
          </Text>
        ),
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Jump to route access"
            style={styles.accessShortcut} onPress={() => selectSection('Access')}>
            <MaterialCommunityIcons name="map-marker-outline" size={18} color={colors.accentDeep} />
            <Text style={styles.accessShortcutLabel}>Access</Text>
          </Pressable>
        ),
      }} />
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
              ...(showHistory ? [historyQuery.refetch()] : []),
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
          generatedAt={detailQuery.data?.generatedAt}
          dataUpdatedAt={detailQuery.dataUpdatedAt}
          label="Showing the last available route details. Check current conditions before launching."
          actionLabel="Retry route details"
          onRetry={() => void refreshRouteConditions()}
        />
        <View style={styles.hero} onLayout={nativeTiming && (() => nativeTiming?.finish('detail', slug))}>
          {fontScale > 1.25 || detail.river.name.length > 32 ? <Text style={styles.kicker}>{detail.river.name}</Text> : null}
          <Text accessibilityRole="header" testID="route-detail-title" style={styles.title}>{detail.river.reach}</Text>
          <Text style={styles.routeMetaLine}>
            {hasSelection ? 'Full route · ' : ''}{routeHeroLine(detail)}
          </Text>
          {segmentLine ? (
            <View>
              <Text style={styles.subtitle}>{segmentLine}</Text>
              <Text style={styles.routeMetaLine}>{selectedPutIn?.name} to {selectedTakeOut?.name}</Text>
            </View>
          ) : null}
          {recommendationSourceLabel ? <Text style={styles.todayRecommendationLabel}>{recommendationSourceLabel}</Text> : null}
          <View style={styles.heroMeta}>
            <View style={styles.decisionInfo}>
              <View style={styles.verdictRow}>
                <MaterialCommunityIcons
                  name={isPlanningRoute ? 'map-outline' : isStaleSnapshot ? 'history' : verdictIconForDecision(detail.rating, decisionReadiness)}
                  color={verdictColor}
                  size={21}
                />
                <Text style={[styles.heroVerdictTitle, { color: verdictColor }]}>
                  {isPlanningRoute ? 'Planning route' : isStaleSnapshot ? 'Call unavailable' : readiness.verdictLabel}
                </Text>
              </View>
              {!isPlanningRoute ? <View style={styles.readings}>
                <Text style={styles.subtitle}>{currentScoreUnavailable ? 'Current score unavailable' : decisionPresentation.scoreLabel}</Text>
                {!currentScoreUnavailable && effectiveLiveData.overall === 'live'
                  ? <Text style={styles.subtitle}>Live readings</Text> : null}
              </View> : null}
            </View>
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
                onPress={() => void toggleSavedRiver(bookmark)}
              />
            </View>
          </View>
          {isPlanningRoute ? (
            <Text style={styles.planningStatusText}>
              Proxy gauge only. No same-day score or alerts. Verify conditions locally before launching.
            </Text>
          ) : (
            <DecisionSummary key={riverSlug + ':' + decisionPresentation.call} detail={detail} stale={isStaleSnapshot}
              call={decisionPresentation.call} liveData={effectiveLiveData} />
          )}
          <RouteSafetyPanel detail={detail} />
          {!needsReview && shareStatus ? <Text accessibilityLiveRegion="polite" style={styles.shareStatus}>{shareStatus}</Text> : null}
          {!needsReview && shareCopy ? <TextInput accessibilityLabel="Route summary to copy" value={shareCopy} editable={false} multiline autoFocus selectTextOnFocus style={styles.shareCopy} /> : null}
          {!isPlanningRoute && effectiveLiveData.overall !== 'live' ? (
            <View style={styles.heroFooter}>
              <Text style={styles.heroFooterWarning}>{normalizeApiText(effectiveLiveData.summary)}</Text>
            </View>
          ) : null}
        </View>

        {needsReview ? (activeSection === 'Access' ? null : reviewAccess) : (
          <View style={styles.tripActions}>
            <Pressable style={[styles.tripAction, styles.planAction]} accessibilityRole="button"
              onPress={() => {
                trackAppEvent('prepare_trip_opened', { slug: riverSlug, put_in_id: selectedPutIn?.id, take_out_id: selectedTakeOut?.id });
                setOfflineFirst(false);
                setPrepareTripVisible(true);
              }}>
              <Text style={styles.planLabel}>Plan this route</Text>
            </Pressable>
            <Pressable style={styles.tripAction} accessibilityRole="button" accessibilityLabel="Offline trip"
              onPress={() => { setOfflineFirst(true); setPrepareTripVisible(true); }}>
              <MaterialCommunityIcons name="download-outline" color={colors.accent} size={20} />
              <Text style={styles.prepareTripButtonTitle}>Offline trip</Text>
            </Pressable>
          </View>
        )}

        {detail.river.riverId && siblingRouteCount > 1 ? (
          <Pressable
            style={styles.riverHubLink}
            accessibilityRole="button"
            accessibilityLabel={`Compare ${siblingRouteCount} routes on ${detail.river.name}`}
            onPress={() => router.push({ pathname: '/river-hub/[riverId]', params: { riverId: detail.river.riverId ?? '', reach: riverSlug, compare: '1' } })}
          >
            <MaterialCommunityIcons name="routes" color={colors.accentDeep} size={18} />
            <Text style={styles.riverHubLinkTitle}>Compare {siblingRouteCount} routes</Text>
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
          <DetailSectionTabs activeSection={activeSection} onSelect={selectSection} />
        </View>

        {activeSection === 'Today' ? (
          <TodaySection detail={detail} bookmark={bookmark} detailQuery={detailQuery} online={online} isStaleSnapshot={isStaleSnapshot}
            decisionReadiness={decisionReadiness} weatherView={weatherView} readiness={readiness}
            refreshRouteConditions={refreshRouteConditions} sectionContentYRef={sectionContentYRef} />
        ) : null}

        {activeSection === 'Reports' ? (
          <ReportsSection retry={communityRetry} communityQuery={communityQuery} riverSlug={riverSlug} reportSubmitting={reportSubmitting}
            hasReportChanges={hasReportChanges} setReportSheetVisible={setReportSheetVisible} sectionContentYRef={sectionContentYRef} />
        ) : null}

        {activeSection === 'Outlook' ? (
          <OutlookSection retry={historyRetry} detail={detail} historyQuery={historyQuery} isStaleSnapshot={isStaleSnapshot}
            currentScoreUnavailable={currentScoreUnavailable} weatherView={weatherView} alertStatus={alertStatus}
            setAlertSheetVisible={setAlertSheetVisible} sectionContentYRef={sectionContentYRef}
            cameraViewportCheck={cameraViewportCheck} gaugeContextViewportCheck={gaugeContextViewportCheck} />
        ) : null}

        {activeSection === 'Access' ? (
          <AccessSection detail={detail} access={access} reviewAccess={reviewAccess}
            setPrepareTripVisible={setPrepareTripVisible} sectionContentYRef={sectionContentYRef} />
        ) : null}
      </ScrollView>

      {sectionTabsFloating ? (
        <View style={styles.floatingSectionTabs} pointerEvents="box-none">
          <DetailSectionTabs activeSection={activeSection} onSelect={selectSection} />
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

      {reportSheet}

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

function firstParamValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
