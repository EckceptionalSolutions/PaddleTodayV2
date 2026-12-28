import { refreshDeviceConnectivity, useOnlineStatus } from '../hooks/use-online-status';
import { AppButton } from '../components/app-button';
import { useComparisonActions } from '../components/comparison-choice';
import { RouteComparisonSheet } from '../components/route-comparison-sheet';
import { useStoredLocation } from '../hooks/use-stored-location';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { ROUTE_COMPARISON_LIMIT, toggleRouteComparison } from '../lib/route-comparison';
import { readRiverHubSession, writeRiverHubSession } from '../lib/river-hub-session';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import type { RiverDetailApiResult } from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ImageBackground, Platform, Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRiverGeometryQuery, useRiverGroupQuery } from '../api/queries';
import { AppErrorState, AppLoadingState, AppRefreshNotice } from '../components/app-state';
import { RoutePlotMap } from '../components/route-plot-map';
import { SectionCard } from '../components/section-card';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { mapDecision } from '../lib/map-decision';
import { endpointSnappedRouteCoordinates } from '../lib/river-geometry';
import {
  activeRiverHubFilterCount,
  filterRiverHubRoutes,
  type HubDifficultyFilter,
  type HubDistanceFilter,
} from '../lib/river-hub-filters';
import { androidBottomInset } from '../lib/safe-area';
import { radioKeyboardProps } from '../lib/selection-keyboard';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { trackAppEvent } from '../lib/observability';
import { spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import {
  SORT_MODES,
  type SortMode,
  riverHubChoiceLine,
  routeStatusSummary,
  hubStatusLine,
  compareBestRoute,
  sortedRoutes,
  sortIcon,
  groupedReachCountForRoute,
} from '../river-hub/route-ranking';
import { DIFFICULTY_FILTERS, PaddleLengthOptions, FilterChip } from '../river-hub/filter-controls';
import {
  type MapCoordinate,
  routeMapPoints,
  mapPointIdForRoute,
  routeSpanCoordinates,
} from '../river-hub/map-model';
import { RouteChoiceCard } from '../river-hub/route-choice-card';
import { createStyles } from '../river-hub/styles';

export default function RiverHubScreen() {
  const params = useLocalSearchParams<{ riverId?: string | string[]; reach?: string; compare?: string }>();
  const riverId = Array.isArray(params.riverId) ? params.riverId[0] : params.riverId ?? '';
  return <RiverHubContent key={riverId} riverId={riverId} initialReach={params.reach} startComparison={params.compare === '1'} />;
}

function RiverHubContent({ riverId, initialReach, startComparison }: { riverId: string; initialReach?: string; startComparison: boolean }) {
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
  const [distanceFilter, setDistanceFilter] = useState<HubDistanceFilter>(initialReach ? 'all' : session.distance);
  const [difficultyFilter, setDifficultyFilter] = useState<HubDifficultyFilter>(initialReach ? 'all' : session.difficulty);
  const [regionFilter, setRegionFilter] = useState<string | null>(initialReach ? null : session.region);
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
  // Only a Compare action should add the originating reach. A normal
  // deep link still focuses its route without changing the shortlist.
  const comparisonStarted = useRef(false);
  useEffect(() => {
    if (!startComparison || !initialReach || comparisonStarted.current || !result) return;
    if (!result.routes.some(route => route.river.slug === initialReach)) return;
    comparisonStarted.current = true;
    setComparison(current => {
      const valid = current.slugs.filter(slug => result.routes.some(route => route.river.slug === slug));
      if (valid.includes(initialReach) || valid.length >= ROUTE_COMPARISON_LIMIT) return current;
      return { riverId, slugs: [initialReach, ...valid] };
    });
  }, [startComparison, initialReach, result, riverId]);
  const hero = useRoutePhoto(allRoutes[0]?.river ?? { slug: riverId, riverId }, 'hero', result?.group.heroPhoto?.src);
  const comparedRoutes = comparison.riverId === riverId
    ? comparison.slugs.map(slug => allRoutes.find(route => route.river.slug === slug)).filter((route): route is RiverDetailApiResult => Boolean(route)) : [];
  const comparisonActions = useComparisonActions(comparedRoutes.length ? <View style={styles.comparisonActions}>
    <AppButton label={`Compare up to ${ROUTE_COMPARISON_LIMIT}`} accessibilityLabel={`Compare ${comparedRoutes.length} selected routes`} disabled={comparedRoutes.length < 2} onPress={() => setComparisonOpenFor(riverId)} />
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

      return routes.find(route => route.river.slug === initialReach)?.river.slug ?? bestRoute?.river.slug ?? routes[0].river.slug;
    });
  }, [bestRoute?.river.slug, routes, initialReach]);

  const openedReach = useRef(false);
  useEffect(() => {
    if (!initialReach || openedReach.current || !routes.some(route => route.river.slug === initialReach)) return;
    const frame = requestAnimationFrame(() => {
      openedReach.current = true;
      viewRouteCard(initialReach);
    });
    return () => cancelAnimationFrame(frame);
  }, [initialReach, routes]);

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
              <Text style={styles.listIntroSubtitle}>Choose up to {ROUTE_COMPARISON_LIMIT} routes to compare. Filter by paddle length, difficulty or area.</Text>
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
