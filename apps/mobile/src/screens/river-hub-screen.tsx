import { routeOutlineNotice } from '../lib/route-outline';
import { accessCoordinate } from '@paddletoday/geo';
import { refreshDeviceConnectivity, useOnlineStatus } from '../hooks/use-online-status';
import { AppButton } from '../components/app-button';
import { ComparisonChoice, useComparisonActions, type ComparisonActions } from '../components/comparison-choice';
import { RouteComparisonSheet } from '../components/route-comparison-sheet';
import { useStoredLocation } from '../hooks/use-stored-location';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { ROUTE_COMPARISON_LIMIT, toggleRouteComparison } from '../lib/route-comparison';
import { readRiverHubSession, writeRiverHubSession } from '../lib/river-hub-session';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import {
  isRouteLanding,
  buildSourceStrengthViewModel,
  callStateForDecision,
  friendlyCapReason,
  signedPoints,
  type RiverDetailApiResult,
  type ScoreBreakdown,
} from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ImageBackground, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRiverGeometryQuery, useRiverGroupQuery } from '../api/queries';
import { AppErrorState, AppLoadingState, AppRefreshNotice } from '../components/app-state';
import { RoutePlotMap, type RoutePlotPoint } from '../components/route-plot-map';
import { QualityPill, decisionColors } from '../components/rating-pill';
import { SaveToggleButton } from '../components/save-toggle-button';
import { SectionCard } from '../components/section-card';
import { StatusPill } from '../components/status-pill';
import { callForDecision, normalizeApiText } from '../lib/format';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { mapDecision, routeGroupMarkerDetails } from '../lib/map-decision';
import { routePreviewFactLine } from '../lib/route-facts';
import { endpointSnappedRouteCoordinates } from '../lib/river-geometry';
import {
  conditionScoreKey,
  coverageAnchorForRoute,
  groupRoutesByConditionScore,
} from '../lib/river-coverage';
import {
  activeRiverHubFilterCount,
  filterRiverHubRoutes,
  routeDistanceMiles,
  type HubDifficultyFilter,
  type HubDistanceFilter,
} from '../lib/river-hub-filters';
import { androidBottomInset } from '../lib/safe-area';
import { radioKeyboardProps } from '../lib/selection-keyboard';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { trackAppEvent } from '../lib/observability';
import { foregroundRipple, radius, shadowForColors, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

const SORT_MODES = ['Best', 'Shortest', 'Easiest', 'Confidence'] as const;
const DISTANCE_FILTERS: Array<{ value: HubDistanceFilter; label: string }> = [
  { value: 'all', label: 'Any length' },
  { value: 'under-5', label: 'Under 5 mi' },
  { value: '5-10', label: '5–10 mi' },
  { value: '10-plus', label: '10+ mi' },
];
const DIFFICULTY_FILTERS: Array<{ value: HubDifficultyFilter; label: string }> = [
  { value: 'all', label: 'All difficulty' },
  { value: 'easy', label: 'Easy' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'hard', label: 'Hard' },
];
type SortMode = (typeof SORT_MODES)[number];
type MapCoordinate = { latitude: number; longitude: number };
type HubAccessPoint = NonNullable<RiverDetailApiResult['river']['accessPoints']>[number];

export default function RiverHubScreen() {
  const params = useLocalSearchParams<{ riverId?: string | string[] }>();
  const riverId = Array.isArray(params.riverId) ? params.riverId[0] : params.riverId ?? '';
  return <RiverHubContent key={riverId} riverId={riverId} />;
}

function RiverHubContent({ riverId }: { riverId: string }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const { location } = useStoredLocation();
  const [session] = useState(() => readRiverHubSession(riverId));
  const [comparison, setComparison] = useState({ riverId, slugs: session.slugs });
  const [comparisonOpenFor, setComparisonOpenFor] = useState<string | null>(null);
  const routeSelectionRef = useRef<View>(null);
  const [comparisonBarHeight, setComparisonBarHeight] = useState(130);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [expandedRoutes, setExpandedRoutes] = useState<Set<string>>(() => new Set());
  const [selectedRouteSlug, setSelectedRouteSlug] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>(session.sort);
  const [distanceFilter, setDistanceFilter] = useState<HubDistanceFilter>(session.distance);
  const [difficultyFilter, setDifficultyFilter] = useState<HubDifficultyFilter>(session.difficulty);
  const [regionFilter, setRegionFilter] = useState<string | null>(session.region);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [mapZoomLevel, setMapZoomLevel] = useState(5);
  const listRef = useRef<FlatList<RiverDetailApiResult> | null>(null);
  const routeCardScrollRequestRef = useRef<{ index: number; retries: number } | null>(null);
  const routeCardScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trackedHubIdRef = useRef<string | null>(null);
  useEffect(() => {
    writeRiverHubSession({ riverId, slugs: comparison.slugs, sort: sortMode, distance: distanceFilter, difficulty: difficultyFilter, region: regionFilter });
  }, [riverId, comparison.slugs, sortMode, distanceFilter, difficultyFilter, regionFilter]);
  const groupQuery = useRiverGroupQuery(riverId);
  const online = useOnlineStatus();
  async function refreshRouteConditions() {
    try {
      if (await refreshDeviceConnectivity()) await groupQuery.refetch({ cancelRefetch: false });
    } catch {
      // Keep the offline state visible if the device reachability check fails.
    }
  }
  const { isSaved, toggleSavedRiver } = useSavedRivers();
  const result = groupQuery.data?.result ?? null;
  const allRoutes = result?.routes ?? [];
  const hero = useRoutePhoto(allRoutes[0]?.river ?? { slug: riverId, riverId }, 'hero', result?.group.heroPhoto?.src);
  const comparedRoutes = comparison.riverId === riverId
    ? comparison.slugs.map(slug => allRoutes.find(route => route.river.slug === slug)).filter((route): route is RiverDetailApiResult => Boolean(route)) : [];
  const comparisonActions = useComparisonActions(comparedRoutes.length ? <View style={styles.comparisonActions}>
    <AppButton label="Compare routes" accessibilityLabel={`Compare ${comparedRoutes.length} selected routes`} disabled={comparedRoutes.length < 2} onPress={() => setComparisonOpenFor(riverId)} />
    <AppButton label="Clear comparison" variant="secondary" onPress={() => setComparison({ riverId, slugs: [] })} />
  </View> : null);

  function toggleComparedRoute(slug: string) {
    setComparison(current => ({ riverId, slugs: toggleRouteComparison(current.riverId === riverId ? current.slugs : [], slug, allRoutes.map(route => route.river.slug)) }));
  }

  const filters = useMemo(() => ({
    distance: distanceFilter,
    difficulty: difficultyFilter,
    region: regionFilter,
  }), [difficultyFilter, distanceFilter, regionFilter]);
  const filteredRoutes = useMemo(() => filterRiverHubRoutes(allRoutes, filters), [allRoutes, filters]);
  const routes = useMemo(() => sortedRoutes(filteredRoutes, sortMode), [filteredRoutes, sortMode]);
  const bestRoute = useMemo(() => {
    if (sortMode === 'Best') return routes[0] ?? null;
    let best: RiverDetailApiResult | null = null;
    for (const route of filteredRoutes) {
      if (!best || compareBestRoute(route, best) < 0) best = route;
    }
    return best;
  }, [filteredRoutes, routes, sortMode]);
  useEffect(() => () => {
    routeCardScrollRequestRef.current = null;
    if (routeCardScrollTimerRef.current !== null) clearTimeout(routeCardScrollTimerRef.current);
    routeCardScrollTimerRef.current = null;
  }, [routes, reducedMotion]);
  const routePoints = useMemo(() => routeMapPoints(routes, mapZoomLevel), [routes, mapZoomLevel]);
  const coverageSpans = useMemo(
    () => routes.map(routeSpanCoordinates).filter((span): span is MapCoordinate[] => Boolean(span && span.length >= 2)),
    [routes]
  );
  const selectedGeometryQuery = useRiverGeometryQuery(selectedRouteSlug ?? '');
  const selectedRoute = allRoutes.find((route) => route.river.slug === selectedRouteSlug) ?? null;
  const selectedMapPointId = useMemo(
    () => mapPointIdForRoute(selectedRoute, routes),
    [routes, selectedRoute]
  );
  const filterCount = activeRiverHubFilterCount(filters);
  const regions = result?.group.regions
    ?? [...new Set(allRoutes.map((route) => route.river.region))].sort();
  const selectedCanonicalSpan = useMemo(
    () => (selectedRoute ? endpointSnappedRouteCoordinates(selectedGeometryQuery.data, routeSpanCoordinates(selectedRoute)) : null),
    [selectedGeometryQuery.data, selectedRoute]
  );
  const canonicalSpans = useMemo(
    () => (selectedMapPointId && selectedCanonicalSpan ? new Map([[selectedMapPointId, selectedCanonicalSpan]]) : undefined),
    [selectedCanonicalSpan, selectedMapPointId]
  );

  useEffect(() => {
    if (routes.length === 0) {
      setSelectedRouteSlug(null);
      return;
    }

    setSelectedRouteSlug((current) => {
      if (current && routes.some((route) => route.river.slug === current)) {
        return current;
      }

      return bestRoute?.river.slug ?? routes[0].river.slug;
    });
  }, [bestRoute?.river.slug, routes]);

  useEffect(() => {
    if (!result || trackedHubIdRef.current === riverId) {
      return;
    }

    trackedHubIdRef.current = riverId;
    trackAppEvent('river_hub_viewed', {
      river_id: riverId,
      river: result.group.name,
      state: allRoutes[0]?.river.state,
      region: allRoutes[0]?.river.region,
      trip_option_count: allRoutes.length,
    });
  }, [allRoutes.length, result, riverId]);

  if (!riverId) {
    return (
      <View style={styles.centerState}>
        <Text style={styles.stateTitle}>River hub is missing.</Text>
      </View>
    );
  }

  if (!result && (!online || groupQuery.fetchStatus === 'paused')) {
    return (
      <AppErrorState
        title="This river hub is not saved on this device"
        body="Connect to load the routes on this river. This page will retry when your connection returns."
        actionLabel="Check connection"
        onRetry={() => void refreshRouteConditions()}
      />
    );
  }

  if (groupQuery.isPending && !result) {
    return (
      <AppLoadingState title="Loading river hub" body="Comparing the routes on this river." />
    );
  }

  if (!result && groupQuery.error instanceof PaddleTodayApiError && groupQuery.error.status === 404) {
    return (
      <AppErrorState
        title="River not found"
        body="This river page may have moved or is no longer available. Explore current routes to choose another trip."
        icon="map-marker-question-outline"
        actionLabel="Explore routes"
        onRetry={() => router.replace('/explore')}
      />
    );
  }

  if (groupQuery.isError && !result) {
    return (
      <AppErrorState
        title="This river hub did not load."
        body="Couldn't load the routes on this river."
        actionLabel="Retry"
        retrying={groupQuery.isFetching}
        onRetry={() => void refreshRouteConditions()}
      />
    );
  }

  if (!result) {
    return null;
  }

  const summary = routeStatusSummary(allRoutes);
  const heroPhoto = hero.photo.isPlaceholder ? undefined : result.group.heroPhoto;
  const bottomContentInset = androidBottomInset(insets.bottom);

  function toggleExpandedRoute(slug: string) {
    setExpandedRoutes((current) => {
      const next = new Set(current);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      return next;
    });
  }

  function selectRouteFromMap(slug: string) {
    setSelectedRouteSlug(slug);
  }

  function viewRouteCard(slug: string) {
    const index = routes.findIndex((route) => route.river.slug === slug);
    if (index >= 0) {
      if (routeCardScrollTimerRef.current !== null) clearTimeout(routeCardScrollTimerRef.current);
      routeCardScrollTimerRef.current = null;
      routeCardScrollRequestRef.current = { index, retries: 0 };
      listRef.current?.scrollToIndex({ index, animated: !reducedMotion, viewPosition: 0.08 });
    }
  }

  function openHubRoute(route: RiverDetailApiResult, source: 'river_hub_list') {
    trackAppEvent('corridor_trip_selected', {
      corridor_id: route.river.corridorId ?? route.river.conditionZoneId ?? route.river.riverId,
      slug: route.river.slug,
      grouped_reach_count: groupedReachCountForRoute(route, allRoutes),
      river: route.river.name,
      state: route.river.state,
      region: route.river.region,
      source,
    });
    router.push({ pathname: '/river/[slug]', params: { slug: route.river.slug, source: 'river-hub' } });
  }

  function renderRoute({ item: route, index }: { item: RiverDetailApiResult; index: number }) {
    return (
      <RouteChoiceCard
        route={route}
        isStale={groupQuery.data?.snapshotStatus === 'stale'}
        groupedReachCount={groupedReachCountForRoute(route, allRoutes)}
        comparisonActions={comparisonActions}
        comparisonAvailable={allRoutes.length > 1}
        compared={comparedRoutes.some(item => item.river.slug === route.river.slug)}
        comparisonFull={comparedRoutes.length >= ROUTE_COMPARISON_LIMIT}
        onToggleComparison={() => toggleComparedRoute(route.river.slug)}
        rank={index + 1}
        recommended={route.river.slug === bestRoute?.river.slug && mapDecision(route).call === 'paddle'}
        selected={route.river.slug === selectedRouteSlug}
        saved={isSaved(route.river.slug)}
        expanded={expandedRoutes.has(route.river.slug)}
        onToggleExpanded={() => toggleExpandedRoute(route.river.slug)}
        onToggleSaved={() =>
          void toggleSavedRiver({
            slug: route.river.slug,
            riverId: route.river.riverId,
            name: route.river.name,
            reach: route.river.reach,
          })
        }
        onOpen={() => {
          openHubRoute(route, 'river_hub_list');
        }}
      />
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: result.group.name }} />
      <FlatList
        ref={listRef}
        data={routes}
        keyExtractor={(route) => route.river.slug}
        renderItem={renderRoute}
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + bottomContentInset + (comparedRoutes.length && Platform.OS !== 'android' ? comparisonBarHeight : 0) }]}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          listRef.current?.scrollToOffset({
            offset: Math.max(0, averageItemLength * index),
            animated: !reducedMotion,
          });
          const request = routeCardScrollRequestRef.current;
          if (!request || request.index !== index || request.retries >= 1) {
            return;
          }

          request.retries += 1;
          routeCardScrollTimerRef.current = setTimeout(() => {
            routeCardScrollTimerRef.current = null;
            if (routeCardScrollRequestRef.current !== request) return;
            listRef.current?.scrollToIndex({
              index,
              animated: !reducedMotion,
              viewPosition: 0.08,
            });
          }, 180);
        }}
        refreshControl={
          <RefreshControl
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surfaceStrong}
            refreshing={groupQuery.isRefetching}
            onRefresh={() => void refreshRouteConditions()}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerStack}>
            <AppRefreshNotice
              isError={groupQuery.isError}
              isStale={groupQuery.data?.snapshotStatus === 'stale'}
              retrying={groupQuery.isFetching}
              dataUpdatedAt={groupQuery.dataUpdatedAt}
              label="Showing the last available routes on this river."
              actionLabel="Retry river hub"
              onRetry={() => void refreshRouteConditions()}
            />
            <View style={styles.hero}>
              <ImageBackground
                source={hero.unavailable ? undefined : { uri: hero.photo.uri }}
                onError={hero.onError}
                style={styles.heroPhoto}
                imageStyle={styles.heroPhotoImage}
                accessibilityRole="image"
                accessibilityLabel={heroPhoto?.alt ?? `${result.group.name} river`}
              >
                <View style={styles.heroPhotoScrim} />
                {heroPhoto ? (
                  <View style={styles.heroPhotoCaption}>
                    <Text style={styles.heroPhotoCaptionText}>{heroPhoto.caption}</Text>
                    <Text style={styles.heroPhotoCredit}>{heroPhoto.credit} · {heroPhoto.licenseLabel}</Text>
                  </View>
                ) : null}
              </ImageBackground>
              <View style={styles.heroCopy}>
                <Text style={styles.kicker}>{result.group.stateSummary} · River guide</Text>
                <Text accessibilityRole="header" style={styles.title}>{result.group.name}</Text>
                <Text style={styles.subtitle}>
                  {riverHubChoiceLine(result.group.routeCount, regions.length)} {result.routes.some(route => route.river.scoreEligibility !== 'planning')
                    ? 'Compare paddle length, difficulty, and current scores where available.'
                    : 'Compare paddle length, difficulty, and access. These planning routes have no live conditions score.'}
                </Text>
                <Text style={styles.routeCalls}>{hubStatusLine(summary, result.group.routeCount)}</Text>
              </View>
            </View>

            <View style={styles.listIntro} ref={routeSelectionRef} testID="hub-route-selection" tabIndex={Platform.OS === 'web' ? -1 : undefined}>
              <Text style={styles.listIntroTitle}>Choose a route</Text>
              <Text style={styles.listIntroSubtitle}>Start with paddle length, then narrow by difficulty or paddle area.</Text>
              <PaddleLengthOptions
                value={distanceFilter}
                onChange={(value) => {
                  setDistanceFilter(value);
                  trackAppEvent('river_hub_filter_applied', { river_id: riverId, filter: 'distance', value });
                }}
              />
              <View style={styles.filterActions}>
                <Pressable
                  style={[styles.moreFiltersButton, showMoreFilters ? styles.moreFiltersButtonActive : null]}
                  onPress={() => setShowMoreFilters((current) => !current)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showMoreFilters }}
                  accessibilityLabel="More river filters"
                  aria-expanded={showMoreFilters}
                >
                  <MaterialCommunityIcons name="tune-variant" color={colors.accent} size={16} />
                  <Text style={styles.moreFiltersButtonText}>
                    More filters{filterCount > Number(distanceFilter !== 'all') ? ` (${filterCount - Number(distanceFilter !== 'all')})` : ''}
                  </Text>
                </Pressable>
                {filterCount > 0 ? (
                  <Pressable
                    onPress={() => {
                      setDistanceFilter('all');
                      setDifficultyFilter('all');
                      setRegionFilter(null);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.clearFiltersText}>Clear</Text>
                  </Pressable>
                ) : null}
              </View>
              {showMoreFilters ? (
                <View style={styles.moreFiltersPanel}>
                  <Text style={styles.filterLabel}>Difficulty</Text>
                  <View style={styles.filterChips}>
                    {DIFFICULTY_FILTERS.map((option) => (
                      <FilterChip
                        key={option.value}
                        label={option.label}
                        selected={difficultyFilter === option.value}
                        onPress={() => {
                          setDifficultyFilter(option.value);
                          trackAppEvent('river_hub_filter_applied', { river_id: riverId, filter: 'difficulty', value: option.value });
                        }}
                      />
                    ))}
                  </View>
                  {regions.length > 1 ? (
                    <>
                      <Text style={styles.filterLabel}>Paddle area</Text>
                      <View style={styles.filterChips}>
                        <FilterChip label="All areas" selected={!regionFilter} onPress={() => setRegionFilter(null)} />
                        {regions.map((region) => (
                          <FilterChip
                            key={region}
                            label={region}
                            selected={regionFilter === region}
                            onPress={() => {
                              setRegionFilter(region);
                              trackAppEvent('river_hub_filter_applied', { river_id: riverId, filter: 'region', value: region });
                            }}
                          />
                        ))}
                      </View>
                    </>
                  ) : null}
                </View>
              ) : null}
              <Text accessibilityLiveRegion="polite" style={styles.resultCount}>
                Showing {routes.length} of {allRoutes.length} routes
                {filterCount ? ` · ${filterCount} active ${filterCount === 1 ? 'filter' : 'filters'}` : ''}
              </Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Sort river routes" style={styles.sortTabs}>
                {SORT_MODES.map((mode, index) => (
                  <Pressable
                    {...radioKeyboardProps(index, sortMode === mode, SORT_MODES.length, (next) => setSortMode(SORT_MODES[next]))}
                    key={mode}
                    style={[styles.sortTab, sortMode === mode ? styles.sortTabSelected : null]}
                    onPress={() => setSortMode(mode)}
                    accessibilityRole="radio"
                    accessibilityLabel={mode}
                    accessibilityState={{ checked: sortMode === mode }}
                    aria-checked={sortMode === mode}
                  >
                    <MaterialCommunityIcons name={sortIcon(mode) as never} color={sortMode === mode ? colors.onAccent : colors.accent} size={15} />
                    <Text style={[styles.sortTabText, sortMode === mode ? styles.sortTabTextSelected : null]}>{mode}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {routes.length > 0 ? (
              <View style={styles.mapSection}>
                <SectionCard title="Compare on the map" subtitle="Tap a marker to focus its route, then choose when to view the card.">
                  <View style={styles.mapFrame}>
                    <RoutePlotMap
                      points={routePoints}
                      selectedId={selectedMapPointId}
                      backgroundSpanSegments={coverageSpans}
                      canonicalSpans={canonicalSpans}
                      height={260}
                      fitToAllOnReady
                      fitToAllEdgePadding={24}
                      focusOnSelect
                      showAllControl
                      fullBleed
                      onSelectPoint={(point) => selectRouteFromMap(point.id)}
                      onViewSelected={(point) => viewRouteCard(point.id)}
                      onZoomLevelChange={setMapZoomLevel}
                    />
                  </View>
                </SectionCard>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={(
          <View style={styles.emptyResults}>
            <MaterialCommunityIcons name="filter-remove-outline" color={colors.textMuted} size={30} />
            <Text style={styles.emptyResultsTitle}>{allRoutes.length ? 'No routes match' : 'No routes available'}</Text>
            <Text style={styles.emptyResultsBody}>{allRoutes.length ? 'Clear a filter to see more of this river.' : 'This river hub has no routes to show right now.'}</Text>
          </View>
        )}
      />
      {comparedRoutes.length ? <View onLayout={event => setComparisonBarHeight(Math.round(event.nativeEvent.layout.height))}
        style={[styles.comparisonBar, { paddingBottom: bottomContentInset + spacing.sm }]}>
        <Text accessibilityLiveRegion="polite" style={styles.comparisonCount}>{comparedRoutes.length} of {ROUTE_COMPARISON_LIMIT} routes selected{comparedRoutes.length === 1 ? ' · Choose one more' : ''}</Text>
        {comparisonActions.toolbar}
      </View> : null}
      <RouteComparisonSheet selectionRef={routeSelectionRef} visible={comparisonOpenFor === riverId} routes={comparedRoutes} location={location}
        snapshot={groupQuery.data} onClose={() => setComparisonOpenFor(null)}
        onRemove={slug => setComparison(current => ({ ...current, slugs: current.slugs.filter(id => id !== slug) }))} onOpen={route => { setComparisonOpenFor(null); openHubRoute(route, 'river_hub_list'); }} />
    </>
  );
}

function RouteChoiceCard({
  route,
  isStale,
  groupedReachCount,
  comparisonActions, comparisonAvailable, compared, comparisonFull, onToggleComparison,
  rank,
  recommended = false,
  selected,
  saved,
  expanded,
  onToggleExpanded,
  onToggleSaved,
  onOpen,
}: {
  route: RiverDetailApiResult;
  isStale: boolean;
  groupedReachCount: number;
  comparisonActions: ComparisonActions;
  comparisonAvailable: boolean; compared: boolean; comparisonFull: boolean; onToggleComparison: () => void;
  rank?: number;
  recommended?: boolean;
  selected: boolean;
  saved: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onToggleSaved: () => void;
  onOpen: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const image = useRoutePhoto(route.river);
  const decision = mapDecision(route);
  const tone = decisionColors(route.rating, route.river.scoreEligibility === 'planning' ? 'withheld' : route.readiness.status, colors);
  return (
    <View style={[styles.routeCard, recommended ? styles.routeCardRecommended : null, selected ? styles.routeCardSelected : null]}>
      <View style={styles.routeBadgeRow}>
        {recommended ? <Text style={styles.recommendedBadge}>Recommended today</Text> : null}
        {rank ? <Text style={styles.routeRank}>Rank #{rank}</Text> : null}
        <SaveToggleButton routeSlug={route.river.slug} routeLabel={`${route.river.name}: ${route.river.reach}`} compact saved={saved} onPress={onToggleSaved} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`View route: ${route.river.name}, ${route.river.reach}`} style={styles.routeMainRow} onPress={onOpen} android_ripple={foregroundRipple}>
        <View style={styles.routeThumb}>
          <ImageBackground
            source={image.unavailable ? undefined : { uri: image.photo.uri }}
            onError={image.onError}
            style={styles.routeThumbImage}
            imageStyle={styles.routeThumbRadius}
          >
            <View style={[styles.routeThumbScore, { backgroundColor: tone.backgroundColor }]}>
              <Text style={[styles.routeThumbScoreValue, { color: tone.textColor }]}>{decision.score ?? '—'}</Text>
              <Text style={[styles.routeThumbScoreLabel, { color: tone.textColor }]}>{route.river.scoreEligibility === 'planning' ? 'Planning' : decision.call === 'unavailable' ? 'No call' : 'Score'}</Text>
            </View>
          </ImageBackground>
        </View>

        <View style={styles.routeCopy}>
          {recommended ? <Text style={styles.recommendationReason}>{recommendationReason(route)}</Text> : null}
          <View style={styles.routeCallRow}>
            <Text style={styles.routeVerdict}>{route.river.scoreEligibility === 'planning' ? 'Planning only' : callForDecision(route.rating, route.readiness.status)}</Text>
            {route.river.scoreEligibility !== 'planning' ? <QualityPill rating={route.rating} readiness={route.readiness.status} /> : null}
          </View>
          <Text style={styles.routeName}>{route.river.reach}</Text>
        </View>
      </Pressable>
      <Text style={styles.routeMeta}>
        {groupedReachCount} {groupedReachCount === 1 ? 'route uses' : 'routes share'} these conditions · {routeMetaLine(route)}
      </Text>

      {isStale ? <Text style={styles.savedConditionsNotice}>Saved conditions · update needed</Text> : null}
      <View style={styles.reasonChips}>
        {route.river.scoreEligibility !== 'planning' ? <StatusPill status={route.liveData.overall} /> : null}
        <ReasonChip label={`${isStale ? 'Previous water level: ' : ''}${normalizeApiText(route.gaugeBandLabel)}`} />
        {route.river.scoreEligibility !== 'planning' ? <ReasonChip label={`${isStale ? 'Previous ' : ''}${route.confidence.label} confidence`} /> : null}
        <ReasonChip label={buildSourceStrengthViewModel(route.river.profile.thresholdSourceStrength).waterLevelLabel} />
        {route.weather?.windMph ? <ReasonChip label={`${isStale ? 'Previous wind: ' : ''}${Math.round(route.weather.windMph)} mph${isStale ? '' : ' wind'}`} /> : null}
      </View>

      {expanded && route.river.scoreEligibility !== 'planning' ? <ScoreBreakdownPanel route={route} isStale={isStale} /> : null}

      {comparisonAvailable ? <ComparisonChoice actions={comparisonActions}>
        <AppButton label={compared ? 'In comparison · Remove' : 'Add to comparison'}
          accessibilityLabel={`${compared ? 'Remove from' : 'Add to'} comparison: ${route.river.reach}`}
          icon={compared ? 'check' : 'plus'} variant="secondary" disabled={!compared && comparisonFull} onPress={onToggleComparison} />
      </ComparisonChoice> : null}
      <View style={styles.routeFooter}>
        <Pressable
          style={styles.whyButtonTarget}
          onPress={route.river.scoreEligibility === 'planning' ? onOpen : onToggleExpanded}
          accessibilityRole="button"
          accessibilityLabel={`${route.river.scoreEligibility === 'planning' ? 'View planning details' : 'Score details'}: ${route.river.reach}`}
          accessibilityState={route.river.scoreEligibility === 'planning' ? undefined : { expanded }}
          aria-expanded={route.river.scoreEligibility === 'planning' ? undefined : expanded}
        >
          <Text style={styles.whyButton}>{route.river.scoreEligibility === 'planning' ? 'View planning details' : expanded ? 'Hide score details' : isStale ? 'View saved score details' : 'Why this score?'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function ScoreBreakdownPanel({ route, isStale }: { route: RiverDetailApiResult; isStale: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const breakdown = route.scoreBreakdown;
  const rows = scoreBreakdownRows(breakdown);
  const capReasons = breakdown.capReasons
    .map((reason) => friendlyCapReason(reason))
    .filter((reason) => reason.length > 0);

  return (
    <View style={styles.scoreBreakdownPanel}>
      <Text style={styles.scoreBreakdownSummary}>
        {isStale
          ? `The saved calculation started at ${breakdown.riverQuality} for river quality and ended at ${breakdown.finalScore}. It does not describe current conditions.`
          : `River quality starts at ${breakdown.riverQuality}. Weather shifts it to ${breakdown.finalScore} today.`}
      </Text>
      <View style={styles.scoreBreakdownRows}>
        {rows.map((row) => (
          <View key={row.label} style={styles.scoreBreakdownRow}>
            <Text style={styles.scoreBreakdownLabel}>{row.label}</Text>
            <Text style={[styles.scoreBreakdownValue, scoreBreakdownValueTone(row.value, colors)]}>
              {signedPoints(row.value)}
            </Text>
          </View>
        ))}
      </View>
      {capReasons.length > 0 ? (
        <View style={styles.scoreCapPanel}>
          <Text style={styles.scoreCapTitle}>{isStale ? 'What limited the saved score' : "What held today's score back"}</Text>
          {capReasons.map((reason) => (
            <Text key={reason} style={styles.scoreCapText}>- {reason}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ReasonChip({ label }: { label: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.reasonChip}>
      <Text style={styles.reasonChipText}>{label}</Text>
    </View>
  );
}

function PaddleLengthOptions({
  value,
  onChange,
}: {
  value: HubDistanceFilter;
  onChange: (value: HubDistanceFilter) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View>
      <Text style={styles.filterLabel}>Paddle length</Text>
      <View style={styles.filterChips}>
        {DISTANCE_FILTERS.map((option) => (
          <FilterChip
            key={option.value}
            label={option.label}
            selected={value === option.value}
            onPress={() => onChange(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={[styles.filterChip, selected ? styles.filterChipSelected : null]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      aria-pressed={selected}
    >
      <Text style={[styles.filterChipText, selected ? styles.filterChipTextSelected : null]}>{label}</Text>
    </Pressable>
  );
}

function routeMapPoints(routes: RiverDetailApiResult[], zoomLevel = 5): RoutePlotPoint[] {
  routes = routes.filter((route) => route.river.scoreEligibility !== 'planning');
  if (zoomLevel >= 8.5) {
    return routes.map((route) => {
      const decision = mapDecision(route);
      const span = routeSpanCoordinates(route);
      const markerCoordinate = coverageAnchorForRoute(route, span) ?? mapMarkerCoordinate(route, span);
      return {
        id: route.river.slug,
        label: route.river.reach,
        latitude: markerCoordinate.latitude,
        longitude: markerCoordinate.longitude,
        score: decision.score,
        rating: decision.rating,
        markerLabel: decision.markerLabel,
        markerAccessibilityLabel: `${route.river.reach}, ${decision.description}`,
        routeCount: 1,
        spanSegments: span ? [span] : [],
        meta: [route.river.reach, decision.description].filter(Boolean).join(' - '),
      };
    });
  }

  return groupRoutesByConditionScore(routes).map((group) => {
    const route = group.representative;
    const decision = mapDecision(route);
    const spanSegments = group.routes
      .map(routeSpanCoordinates)
      .filter((span): span is MapCoordinate[] => Boolean(span && span.length >= 2));
    const markerCoordinate = coverageAnchorForRoute(route, routeSpanCoordinates(route)) ?? mapMarkerCoordinate(route, routeSpanCoordinates(route));
    return {
      id: route.river.slug,
      label: group.regions.join(', ') || route.river.reach,
      latitude: markerCoordinate.latitude,
      longitude: markerCoordinate.longitude,
      score: decision.score,
      rating: decision.rating,
      markerLabel: decision.markerLabel,
      markerAccessibilityLabel: routeGroupMarkerDetails(route.river.reach, group.routes.length, decision.description),
      routeCount: group.routes.length,
      spanSegments,
      meta: [
        `${group.routes.length} ${group.routes.length === 1 ? 'route' : 'routes'}`,
        accessPointCountLabel(route),
        decision.description,
      ]
        .filter(Boolean)
        .join(' - '),
    };
  });
}

function riverHubChoiceLine(_routeCount: number, areaCount: number) {
  const areaLabel = `${areaCount} ${areaCount === 1 ? 'paddle area' : 'paddle areas'}`;
  return `Choose a route across ${areaLabel}.`;
}

function mapPointIdForRoute(
  route: RiverDetailApiResult | null,
  routes: RiverDetailApiResult[]
) {
  if (!route) return null;
  const direct = routes.find((candidate) => candidate.river.slug === route.river.slug);
  if (direct) return direct.river.slug;
  const group = groupRoutesByConditionScore(routes).find((candidate) => (
    candidate.key === conditionScoreKey(route)
  ));
  return group?.representative.river.slug ?? route.river.slug;
}

function mapMarkerCoordinate(route: RiverDetailApiResult, spanCoordinates: MapCoordinate[] | null): MapCoordinate {
  if (spanCoordinates && spanCoordinates.length >= 2) {
    const start = spanCoordinates[0];
    const end = spanCoordinates[spanCoordinates.length - 1];
    return {
      latitude: (start.latitude + end.latitude) / 2,
      longitude: (start.longitude + end.longitude) / 2,
    };
  }

  return {
    latitude: route.river.latitude,
    longitude: route.river.longitude,
  };
}

function routeSpanCoordinates(route: RiverDetailApiResult): MapCoordinate[] | null {
  if (routeOutlineNotice(route.river.slug)) return null;
  const accessPoints = route.river.accessPoints
    ?.map((point) => ({ point, coordinate: accessCoordinate(point) }))
    .filter(hasMappedAccessCoordinate)
    .sort((left, right) => left.point.mileFromStart - right.point.mileFromStart);

  if (accessPoints && accessPoints.length >= 2) {
    return accessPoints.map((entry) => entry.coordinate);
  }

  const endpoints = [accessCoordinate(route.river.putIn), accessCoordinate(route.river.takeOut)].filter(isMapCoordinate);
  if (endpoints.length >= 2) {
    return endpoints;
  }

  return null;
}

function accessPointCountLabel(route: RiverDetailApiResult) {
  const accessPointCount = route.river.accessPoints?.filter((point) => isRouteLanding(point) && accessCoordinate(point)).length ?? 0;
  if (accessPointCount > 2) {
    return `${accessPointCount} access points`;
  }

  return null;
}

function isMapCoordinate(coordinate: MapCoordinate | null): coordinate is MapCoordinate {
  return coordinate !== null;
}

function hasMappedAccessCoordinate(
  entry: { point: HubAccessPoint; coordinate: MapCoordinate | null }
): entry is { point: HubAccessPoint; coordinate: MapCoordinate } {
  return entry.coordinate !== null;
}

function routeStatusSummary(routes: RiverDetailApiResult[]) {
  return routes.reduce(
    (summary, route) => {
      if (route.river.scoreEligibility === 'planning') {
        summary.planning += 1;
        return summary;
      }
      const call = callStateForDecision(route.rating, route.readiness.status);
      if (call === 'paddle') {
        summary.paddleable += 1;
      } else if (call === 'watch') {
        summary.watch += 1;
      } else if (call === 'unavailable') {
        summary.unavailable += 1;
      } else {
        summary.skip += 1;
      }
      return summary;
    },
    { paddleable: 0, watch: 0, unavailable: 0, skip: 0, planning: 0 }
  );
}

function hubStatusLine(summary: { paddleable: number; watch: number; unavailable: number; skip: number; planning: number }, _total: number) {
  const planning = summary.planning > 0 ? ` · ${summary.planning} planning` : '';
  const unavailable = summary.unavailable > 0 ? ` · ${summary.unavailable} no call` : '';
  return `Today: ${summary.paddleable} paddle · ${summary.watch} watch${unavailable} · ${summary.skip} skip${planning}`;
}

function compareBestRoute(left: RiverDetailApiResult, right: RiverDetailApiResult) {
  const planningDifference = Number(left.river.scoreEligibility === 'planning') - Number(right.river.scoreEligibility === 'planning');
  if (planningDifference) return planningDifference;
  const callDifference = decisionCallRank(right) - decisionCallRank(left);
  if (callDifference !== 0) return callDifference;
  return right.score - left.score || right.confidence.score - left.confidence.score || comparableDistance(left) - comparableDistance(right);
}

function decisionCallRank(route: RiverDetailApiResult) {
  const call = callStateForDecision(route.rating, route.readiness.status);
  if (call === 'paddle') return 3;
  if (call === 'watch') return 2;
  if (call === 'unavailable') return 1;
  return 0;
}

function sortedRoutes(routes: RiverDetailApiResult[], sortMode: SortMode) {
  const sorted = [...routes];
  if (sortMode === 'Shortest') {
    return sorted.sort((left, right) => comparableDistance(left) - comparableDistance(right) || compareBestRoute(left, right));
  }

  if (sortMode === 'Easiest') {
    return sorted.sort((left, right) => difficultyRank(left) - difficultyRank(right) || compareBestRoute(left, right));
  }

  if (sortMode === 'Confidence') {
    return sorted.sort((left, right) => right.confidence.score - left.confidence.score || compareBestRoute(left, right));
  }

  return sorted.sort(compareBestRoute);
}

function comparableDistance(route: RiverDetailApiResult) {
  return routeDistanceMiles(route) ?? Number.POSITIVE_INFINITY;
}

function difficultyRank(route: RiverDetailApiResult) {
  if (route.river.profile.difficulty === 'easy') return 0;
  if (route.river.profile.difficulty === 'moderate') return 1;
  return 2;
}

function sortIcon(sortMode: SortMode) {
  if (sortMode === 'Shortest') return 'map-marker-distance';
  if (sortMode === 'Easiest') return 'waves';
  if (sortMode === 'Confidence') return 'shield-check-outline';
  return 'star-outline';
}

function corridorKey(route: RiverDetailApiResult) {
  return route.river.continuityStatus === 'condition-family'
    ? route.river.conditionZoneId || route.river.slug
    : route.river.corridorId || route.river.conditionZoneId || route.river.riverId || route.river.slug;
}

function groupedReachCountForRoute(route: RiverDetailApiResult, routes: RiverDetailApiResult[]) {
  const key = corridorKey(route);
  return routes.filter((candidate) => corridorKey(candidate) === key).length;
}

function routeMetaLine(route: RiverDetailApiResult) {
  return routePreviewFactLine(route.river);
}

function recommendationReason(route: RiverDetailApiResult) {
  return [
    route.gaugeBandLabel ? normalizeApiText(route.gaugeBandLabel) : null,
    route.weather?.windMph ? `${Math.round(route.weather.windMph)} mph wind` : null,
    route.confidence?.label ? `${route.confidence.label} confidence` : null,
  ].filter(Boolean).join(' · ');
}

function scoreBreakdownRows(breakdown: ScoreBreakdown) {
  const rows = [
    { label: 'River quality', value: breakdown.riverQuality },
    { label: 'Wind', value: breakdown.windAdjustment },
    { label: 'Temperature', value: breakdown.temperatureAdjustment },
    { label: 'Rain timing', value: breakdown.rainAdjustment },
  ];

  if (breakdown.comfortAdjustment !== 0) {
    rows.push({ label: 'Other', value: breakdown.comfortAdjustment });
  }

  if (breakdown.finalScore !== breakdown.rawTripScore) {
    rows.push({ label: 'Limit applied', value: breakdown.finalScore - breakdown.rawTripScore });
  }

  return rows;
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

const createStyles = (colors: AppColors) => StyleSheet.create({
  // Keep Android's keyboard scroll viewport above the actions. Overlaying
  // the list makes the OS scroll focused controls behind the bar.
  comparisonBar: { position: Platform.OS === 'android' ? 'relative' : 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surfaceStrong, borderTopWidth: 1, borderColor: colors.border },
  comparisonCount: { color: colors.text, fontSize: 13, lineHeight: 19, fontWeight: '700' },
  comparisonActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  savedConditionsNotice: { color: colors.textMuted, fontSize: 13, lineHeight: 18, paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  headerStack: {
    gap: spacing.md,
  },
  hero: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadowForColors(colors),
  },
  heroPhoto: {
    height: 190,
    justifyContent: 'flex-end',
    backgroundColor: colors.canvasMuted,
  },
  heroPhotoImage: {
    resizeMode: 'cover',
  },
  heroPhotoScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(9, 24, 31, 0.22)',
  },
  heroPhotoCaption: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: 'rgba(9, 24, 31, 0.62)',
    gap: 1,
  },
  heroPhotoCaptionText: {
    color: colors.onImage,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '900',
  },
  heroPhotoCredit: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
  },
  heroCopy: {
    padding: spacing.lg,
    gap: 9,
  },
  kicker: {
    color: colors.accentDeep,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  title: {
    color: colors.text,
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '900',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 21,
  },
  routeCalls: {
    color: colors.accentDeep,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '900',
    marginTop: -2,
  },
  mapSection: {
    ...shadowForColors(colors),
  },
  mapFrame: {
    overflow: 'hidden',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvasMuted,
  },
  listIntro: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 3,
    ...shadowForColors(colors),
  },
  listIntroTitle: {
    color: colors.text,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '900',
  },
  listIntroSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  filterLabel: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: spacing.sm,
  },
  filterChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 5,
  },
  filterChip: {
    minHeight: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  filterChipSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  filterChipText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  filterChipTextSelected: {
    color: colors.onAccent,
  },
  filterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  moreFiltersButton: {
    minHeight: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  moreFiltersButtonActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  moreFiltersButtonText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  clearFiltersText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
    padding: 8,
  },
  moreFiltersPanel: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  resultCount: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '800',
    marginTop: spacing.sm,
  },
  sortTabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: spacing.sm,
  },
  sortTab: {
    minHeight: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sortTabSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  sortTabText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  sortTabTextSelected: {
    color: colors.onAccent,
  },
  emptyResults: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: 5,
  },
  emptyResultsTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
  },
  emptyResultsBody: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  routeCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    gap: 7,
    overflow: 'hidden',
  },
  routeCardRecommended: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentBorder,
  },
  routeCardSelected: {
    borderColor: colors.accent,
  },
  routeMainRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  routeThumb: {
    width: 76,
    height: 76,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.canvasMuted,
  },
  routeThumbImage: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    padding: 6,
  },
  routeThumbRadius: {
    borderRadius: radius.md,
  },
  routeThumbScore: {
    minWidth: 36,
    minHeight: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  routeThumbScoreValue: {
    color: colors.accentDeep,
    fontSize: 18,
    lineHeight: 19,
    fontWeight: '900',
  },
  routeThumbScoreLabel: {
    color: colors.accentDeep,
    fontSize: 8,
    lineHeight: 9,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  routeCopy: {
    flex: 1,
    gap: 3,
    paddingTop: 1,
  },
  routeBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  recommendedBadge: {
    color: colors.accentDeep,
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 2,
    fontSize: 10,
    fontWeight: '900',
  },
  recommendationReason: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
  },
  routeName: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 19,
    fontWeight: '900',
  },
  routeVerdict: {
    color: colors.accentDeep,
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '900',
  },
  routeCallRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  routeMeta: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  routeRank: {
    color: colors.accentDeep,
    fontSize: 11,
    fontWeight: '900',
  },
  reasonChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  reasonChip: {
    minHeight: 23,
    borderRadius: radius.pill,
    backgroundColor: colors.canvasMuted,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  reasonChipText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  routeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: spacing.md,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  whyButton: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  whyButtonTarget: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  scoreBreakdownPanel: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  scoreBreakdownSummary: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  scoreBreakdownRows: {
    gap: 6,
  },
  scoreBreakdownRow: {
    minHeight: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  scoreBreakdownLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '900',
  },
  scoreBreakdownValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  scoreCapPanel: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: 4,
  },
  scoreCapTitle: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  scoreCapText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  centerState: {
    flex: 1,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  stateTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
});
