import { useBoardTopInset } from '../components/board-top-inset';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BoardHeader, boardInk, boardTint } from '../components/board-design';
import { weekendPickReason } from '../lib/weekend-display';
import { weekendShortlist } from '../lib/weekend-shortlist';
import { coverageCenter, routeAccessSpan } from '@paddletoday/geo';
import { LocationStorageNotice } from '../components/location-storage-notice';
import { AppButton } from '../components/app-button';
import { ManualLocationModal } from '../components/manual-location-modal';
import {
  DEFAULT_WEEKEND_DISTANCE_LIMIT,
  WEEKEND_DISTANCE_OPTIONS,
  WEEKEND_DISTANCE_STORAGE_KEY,
  parseWeekendDistanceLimit,
  rankWeekendRoutes,
  uniqueWeekendRoutes,
  type WeekendFilter,
  type RankedWeekendRoute,
  type WeekendSummaryApiItem,
} from '@paddletoday/api-contract';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import { BoardText as Text } from '../components/board-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRiverGeometryQuery, useWeekendSummaryQuery } from '../api/queries';
import { useBoardQueryState } from '../hooks/use-board-query-state';
import { AppLoadingState } from '../components/app-state';
import { boardPlaceholder, BoardRefreshNotice, refreshBoard } from '../components/board-state';
import { WeekendComparison } from '../components/weekend-comparison';
import { endpointSnappedRouteCoordinates } from '../lib/river-geometry';
import { RoutePlotMap, type RoutePlotMapHandle, type RoutePlotPoint } from '../components/route-plot-map';
import { SectionCard } from '../components/section-card';
import { WeekendRiverCard } from '../components/weekend-river-card';
import { useStoredLocation } from '../hooks/use-stored-location';
import { formatTravelTime, locationDescription } from '../lib/location';
import { androidBottomInset } from '../lib/safe-area';
import { radioKeyboardProps, tabKeyboardProps } from '../lib/selection-keyboard';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

const weekendFilterOrder: WeekendFilter[] = ['all', 'day-trips', 'camping', 'rechecks'];

export default function WeekendScreen() {
  const isFocused = useIsFocused();
  const { location } = useStoredLocation();
  const [distanceLimit, setDistanceLimit] = useState<number | null>(DEFAULT_WEEKEND_DISTANCE_LIMIT);
  const [distanceHydrated, setDistanceHydrated] = useState(false);
  const weekendQuery = useWeekendSummaryQuery(isFocused && distanceHydrated, location && distanceLimit !== null
    ? { latitude: location.latitude, longitude: location.longitude, radiusMiles: distanceLimit }
    : {});
  const board = useBoardQueryState(weekendQuery);
  return <WeekendContent weekendQuery={board} distanceLimit={distanceLimit} setDistanceLimit={setDistanceLimit}
    distanceHydrated={distanceHydrated} setDistanceHydrated={setDistanceHydrated} />;
}

const WeekendContent = memo(function WeekendContent({ weekendQuery, distanceLimit, setDistanceLimit, distanceHydrated, setDistanceHydrated }: {
  weekendQuery: ReturnType<typeof useBoardQueryState<ReturnType<typeof useWeekendSummaryQuery>>>;
  distanceLimit: number | null;
  setDistanceLimit: (value: number | null) => void;
  distanceHydrated: boolean;
  setDistanceHydrated: (value: boolean) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = useBoardTopInset();
  const bottomContentInset = androidBottomInset(insets.bottom);
  const { location, status, requestLocation, clearLocation, searchLocations, selectPlanningLocation, cancelLocationRequest } = useStoredLocation();
  const [locationSearchOpen, setLocationSearchOpen] = useState(false);
  const [openPanel, setOpenPanel] = useState<'filters' | 'location' | null>(null);
  const filtersOpen = openPanel === 'filters';
  const [showMap, setShowMap] = useState(false);
  const [choices, setChoices] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const compactTools = width / fontScale < 370;
  const isStale = weekendQuery.data?.snapshotStatus === 'stale';
  const [distanceSaveError, setDistanceSaveError] = useState(false);
  const distanceChanged = useRef(false);
  const distanceWriteQueue = useRef(Promise.resolve());
  const distanceWriteVersion = useRef(0);
  const [weekendFilter, setWeekendFilter] = useState<WeekendFilter>('all');

  const rivers = useMemo(
    () => rankWeekendRoutes(weekendQuery.data?.rivers ?? [], location, formatTravelTime),
    [weekendQuery.data?.rivers, location]
  );
  const {
    inRangeCount, topPicks, canExpand, nearbyWatch, hasWeekendPlan,
    lowerCommitment, campingFriendlyRoutes, campingPicks, watchList, skipList, allWeekendRoutes,
    paddleCount, watchCount, skipCount,
  } = useMemo(() => weekendShortlist(rivers, Boolean(location), distanceLimit), [rivers, location, distanceLimit]);
  const visibleCampingRoutes = weekendFilter === 'camping' ? campingPicks : campingFriendlyRoutes;
  // One list row per route. Keep each heading with its first card so a
  // variable-height section never forces all its photos to mount together.
  const rows = useMemo(() => {
    const result: { river: RankedWeekendRoute; title?: string; subtitle?: string }[] = [];
    function add(filter: WeekendFilter, routes: RankedWeekendRoute[], title: string, subtitle?: string) {
      if (weekendFilter !== 'all' && weekendFilter !== filter) return;
      routes.forEach((river, index) => result.push(index ? { river } : { river, title, subtitle }));
    }
    add('day-trips', topPicks, isStale ? 'Top routes in the saved forecast' : location ? 'Best in range' : 'Best weekend',
      isStale ? 'Previous rankings, awaiting a current forecast.' : undefined);
    add('day-trips', lowerCommitment, 'Shorter or easier routes',
      location ? 'Easier or shorter options after the top nearby picks.' : 'Shorter, easier routes.');
    if (!hasWeekendPlan) add('rechecks', nearbyWatch, location ? 'Worth watching nearby' : 'Worth watching',
      'Routes to watch within your range.');
    add('camping', visibleCampingRoutes, 'Camping-friendly', 'Paddle this weekend routes with camping nearby or along the way.');
    add('rechecks', watchList, 'Watch list', 'Watch routes as the forecast settles.');
    add('all', skipList, 'Skip this weekend', 'These routes are below the current launch threshold.');
    return result;
  }, [weekendFilter, topPicks, lowerCommitment, visibleCampingRoutes, hasWeekendPlan, nearbyWatch,
    watchList, skipList, location, isStale]);
  const weekendMapRoutes = useMemo(() => uniqueWeekendRoutes(rows.map(row => row.river)), [rows]);
  useEffect(() => {
    if (isStale || weekendMapRoutes.length < 2) setComparing(false);
  }, [isStale, weekendMapRoutes.length]);
  const boardLabel = weekendQuery.data?.label || '';
  const openWeekend = useCallback((river: WeekendSummaryApiItem) => {
    // A local forecast can differ from the board's first route near a weekend boundary.
    const label = river.weekend.label;
    const weekendLabel = label && label !== 'Weekend' ? label : boardLabel || label || '';
    router.push({ pathname: '/river/[slug]', params: { slug: river.river.slug, source: 'weekend', weekendLabel } });
  }, [boardLabel, router]);
  const locationLabel = location ? locationDescription(location, status) : null;
  const shortLocation = location?.source === 'device'
    ? locationDescription({ ...location, label: location.label.split(',')[0] }, status) : locationLabel;

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(WEEKEND_DISTANCE_STORAGE_KEY).then(raw => {
      const parsed = parseWeekendDistanceLimit(raw);
      if (active && !distanceChanged.current && parsed !== undefined) setDistanceLimit(parsed);
    }).catch(() => { /* Keep the default without overwriting the stored preference. */ })
      .finally(() => { if (active) setDistanceHydrated(true); });
    return () => { active = false; distanceWriteVersion.current++; };
  }, []);

  function chooseDistance(value: number | null) {
    distanceChanged.current = true;
    setDistanceLimit(value);
    const version = ++distanceWriteVersion.current;
    setDistanceSaveError(false);
    distanceWriteQueue.current = distanceWriteQueue.current.then(async () => {
      try {
        await AsyncStorage.setItem(WEEKEND_DISTANCE_STORAGE_KEY, JSON.stringify(value));
      } catch {
        if (version === distanceWriteVersion.current) setDistanceSaveError(true);
      }
    });
  }

  if (status === 'loading') return <AppLoadingState title="Loading weekend routes" body="Checking the weekend outlook." />;
  if (distanceHydrated || weekendQuery.isError) {
    const placeholder = boardPlaceholder(weekendQuery, 'Loading weekend routes', 'Checking the weekend outlook.', 'Weekend outlook did not load');
    if (placeholder) return placeholder;
  }

  const browse = <AppButton label="Browse all routes in Explore" variant="secondary" onPress={() => router.push('/explore')} />;
  const date = /^Weekend \((.+)\)$/.exec(boardLabel)?.[1];
  const showing = weekendMapRoutes.length;
  const spotlight = !isStale && rows.length > 0 &&
    (topPicks.includes(rows[0].river) || (weekendFilter === 'camping' && campingPicks.includes(rows[0].river)));
  const picks = weekendFilter === 'camping' ? campingPicks : topPicks;
  const reason = spotlight ? weekendPickReason(picks[0], picks[1]) : null;
  const filtered = weekendFilter !== 'all' || (location && distanceLimit !== DEFAULT_WEEKEND_DISTANCE_LIMIT);
  const compareAvailable = !isStale && showing > 1;
  const reset = <AppButton label="Reset weekend filters" variant="secondary" onPress={() => {
    setWeekendFilter('all');
    if (location && distanceLimit !== DEFAULT_WEEKEND_DISTANCE_LIMIT) chooseDistance(DEFAULT_WEEKEND_DISTANCE_LIMIT);
  }} />;
  const header = (
    <View style={styles.list}>
      <View style={styles.banner}>
        <BoardHeader title={isStale ? 'Saved weekend outlook' : date ? 'Weekend' : boardLabel || 'Plan the weekend'}
          actions={!isStale && date ? <Text style={styles.date}>{date}</Text> : undefined}
          subtitle={isStale && boardLabel ? boardLabel : undefined}>
          <View style={styles.origin}>
            <Pressable accessibilityRole="button" style={styles.cityButton}
              accessibilityLabel={locationLabel ? 'Planning from ' + locationLabel : 'Set weekend location'}
              accessibilityState={{ expanded: openPanel === 'location' }} aria-expanded={openPanel === 'location'}
              onPress={() => setOpenPanel(openPanel === 'location' ? null : 'location')}>
              <MaterialCommunityIcons name="map-marker-outline" color={boardTint} size={18} />
              <Text style={styles.cityTitle}>{shortLocation ?? 'Set location'}</Text>
              <MaterialCommunityIcons name={openPanel === 'location' ? 'chevron-up' : 'chevron-down'} color={boardTint} size={19} />
            </Pressable>
            <Text style={styles.area}>{location ? rangeFreshnessLabel(distanceLimit) : 'Nationwide'}</Text>
          </View>
        </BoardHeader>
      </View>
      <LocationStorageNotice />
      <BoardRefreshNotice query={weekendQuery} />
      <View style={styles.hero}>
        {isStale ? <Text style={styles.emptyText}>These forecasts need a fresh update before you make a plan.</Text> : null}
        <View style={styles.controls}>
          <Text style={styles.resultCount} accessibilityLiveRegion="polite">
            {showing} {weekendFilter === 'all' ? (showing === 1 ? 'route' : 'routes') : weekendFilter === 'rechecks' ? 'to watch' : weekendFilter === 'camping' ? 'camping' : showing === 1 ? 'day trip' : 'day trips'}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={filtersOpen ? 'Done' : 'Filters'}
            accessibilityState={{ expanded: filtersOpen }} aria-expanded={filtersOpen}
            style={styles.tool} onPress={() => setOpenPanel(filtersOpen ? null : 'filters')}>
            {!compactTools && <MaterialCommunityIcons name={filtersOpen ? 'check' : 'tune-variant'} size={17} color={colors.accent} />}
            <Text style={styles.toolText}>{filtersOpen ? 'Done' : 'Filters'}</Text>
            {!!filtered && !filtersOpen && <View style={styles.dot} />}
          </Pressable>
          {compareAvailable && <Pressable accessibilityRole="button" accessibilityLabel="Compare weekend routes"
            style={styles.tool} onPress={() => setComparing(true)}>
            {!compactTools && <MaterialCommunityIcons name="compare-horizontal" size={18} color={colors.accent} />}
            <Text style={styles.toolText}>Compare</Text>
          </Pressable>}
          {(showMap || showing > 0) && <Pressable accessibilityRole="button" accessibilityLabel={showMap ? 'List' : 'Map'} style={[styles.tool, styles.viewTool]} onPress={() => {
            setOpenPanel(null);
            setShowMap(!showMap);
          }}>
            {!compactTools && <MaterialCommunityIcons name={showMap ? 'format-list-bulleted' : 'map-outline'} size={17} color={colors.accent} />}
            <Text style={styles.toolText}>{showMap ? 'List' : 'Map'}</Text>
          </Pressable>}
        </View>
        {!filtersOpen && showing < inRangeCount && <Text style={styles.planLanesHint}>
          Showing {showing} of {inRangeCount} {location && distanceLimit !== null ? 'in range' : 'nationwide'} · {isStale ? 'Saved forecast' : 'Weekend shortlist'}
        </Text>}
        {canExpand && !filtersOpen && inRangeCount > 0 && (
          <Text style={styles.planLanesHint}>No Paddle routes within {rangeFreshnessLabel(distanceLimit)}. Open Filters to increase your range.</Text>
        )}
        {filtered && !filtersOpen && !showing ? reset : null}
        {openPanel === 'location' ? (
          <WeekendLocationStrip
            locationLabel={locationLabel}
            status={status}
            onUseLocation={() => void requestLocation()}
            onClear={() => void clearLocation()}
            onChooseCity={() => { cancelLocationRequest(); setLocationSearchOpen(true); }}
          />
        ) : null}
        {filtersOpen ? <>
          {location ? (
            <WeekendFilters
              distance={distanceLimit}
              onSelectDistance={chooseDistance}
              totalRoutes={allWeekendRoutes.length}
              dayTrips={topPicks.length + lowerCommitment.length}
              campingRoutes={campingPicks.length}
              rechecks={nearbyWatch.length + watchList.length}
              selectedRouteType={weekendFilter}
              onSelectRouteType={setWeekendFilter}
            />
          ) : (
            <WeekendPlanLanes
              totalRoutes={allWeekendRoutes.length}
              dayTrips={topPicks.length + lowerCommitment.length}
              campingRoutes={campingPicks.length}
              rechecks={nearbyWatch.length + watchList.length}
              selected={weekendFilter}
              onSelect={setWeekendFilter}
            />
          )}
          {filtered ? reset : null}
          <Text style={styles.planLanesHint}>{isStale ? 'Previous forecast totals' : 'Forecast totals'} · {inRangeCount} {inRangeCount === 1 ? 'route' : 'routes'} {location && distanceLimit !== null ? 'in range' : 'nationwide'}</Text>
          <View style={styles.snapshotRow}>
            <SnapshotStat label="Paddle" value={paddleCount} tone={styles.snapshotStrong} />
            <SnapshotStat label="Watch" value={watchCount} tone={styles.snapshotWatch} />
            <SnapshotStat label="Skip" value={skipCount} tone={styles.snapshotNoGo} />
          </View>
        </> : null}
        {distanceSaveError ? <View style={{ gap: spacing.sm }}>
          <Text style={styles.emptyText} accessibilityLiveRegion="polite">Your range is applied, but could not be saved on this device.</Text>
          <AppButton label="Retry saving range" variant="secondary" onPress={() => chooseDistance(distanceLimit)} />
        </View> : null}
      </View>

      {showMap && showing > 0 && <WeekendMap
        key={[weekendFilter, distanceLimit, location?.latitude, location?.longitude].join(':')}
        routes={weekendMapRoutes} stale={isStale} onOpen={openWeekend} />}

      {weekendFilter === 'all' && weekendMapRoutes.length === 0 ? (
        <Text accessibilityLiveRegion="polite" style={styles.emptyText}>
          {location && distanceLimit !== null ? 'No weekend routes in this range. Open Filters to increase your range.' : 'No weekend routes are available. Check Explore for current conditions.'}
        </Text>
      ) : null}

      {weekendFilter !== 'all' && weekendMapRoutes.length === 0 ? (
        <SectionCard title={`No ${weekendFilterLabel(weekendFilter)} routes`}>
          <Text style={styles.emptyText} accessibilityLiveRegion="polite">
            {location && distanceLimit !== null
              ? 'No routes match this weekend category within your range. Choose All or increase the range above.'
              : 'No routes match this weekend category right now. Choose All above to see the other weekend options.'}
          </Text>
        </SectionCard>
      ) : null}
    </View>
  );

  return (
    // Keep the status bar outside the scrolling viewport, including during pull-to-refresh.
    <View style={[styles.screen, { paddingTop: topInset }]}>
      <FlatList
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + bottomContentInset }]}
        refreshControl={
          <RefreshControl
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surfaceStrong}
            refreshing={weekendQuery.isRefetching}
            onRefresh={() => {
              if (location?.source === 'device') void requestLocation('refresh');
              refreshBoard(weekendQuery);
            }}
          />
        }
        data={showMap ? [] : rows}
        keyExtractor={item => item.river.river.slug}
        initialNumToRender={3}
        // Prepare variable-height photo cards farther ahead of a native fling.
        // Spread the same throughput across smaller commits on the UI thread.
        maxToRenderPerBatch={Platform.OS === 'web' ? 2 : 1}
        updateCellsBatchingPeriod={Platform.OS === 'web' ? 50 : 25}
        windowSize={Platform.OS === 'web' ? 5 : 9}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => {
          const featured = spotlight && index === 0;
          const heading = featured ? null : item.title || (index === 1 && spotlight ? 'More to consider' : null);
          return <View style={styles.list}>
            {heading && <View style={styles.sectionHeading}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>{heading}</Text>
              {item.subtitle && <Text style={styles.subtitle}>{item.subtitle}</Text>}
            </View>}
            <WeekendRoute river={item.river} isStale={isStale} onOpen={openWeekend}
              reason={featured ? reason : null} mode={featured ? 'spotlight' : 'compact'} tag={weekendFilter === 'camping' ? 'Camping pick' : 'Top weekend pick'} />
            {index === rows.length - 1 && browse}
          </View>;
        }}
        ListEmptyComponent={!showing ? browse : null}
      />
      {comparing && compareAvailable && <WeekendComparison routes={weekendMapRoutes} choices={choices} setChoices={setChoices}
        onClose={() => setComparing(false)} onOpen={route => { setComparing(false); openWeekend(route); }} />}
      <ManualLocationModal visible={locationSearchOpen}
        subtitle="Enter a city or ZIP code to plan weekend routes and estimate drive times."
        onDismiss={() => { cancelLocationRequest(); setLocationSearchOpen(false); }}
        onSearch={searchLocations} onSelect={selectPlanningLocation} />
    </View>
  );
});

const WeekendRoute = memo(function WeekendRoute({ river, isStale, onOpen, mode, tag, reason }: {
  reason?: string | null;
  mode: 'spotlight' | 'compact' | 'map';
  tag?: string;
  river: RankedWeekendRoute;
  isStale: boolean;
  onOpen: (river: WeekendSummaryApiItem) => void;
}) {
  const { isSaved, toggleSavedRiver } = useSavedRivers();
  return (
    <WeekendRiverCard
      river={river}
      isStale={isStale}
      mode={mode}
      tag={tag}
      reason={reason}
      saved={isSaved(river.river.slug)}
      onToggleSaved={() =>
        void toggleSavedRiver({
          slug: river.river.slug,
          riverId: river.river.riverId,
          name: river.river.name,
          reach: river.river.reach,
        })
      }
      onPress={() => onOpen(river)}
    />
  );
});

function WeekendMap({ routes, stale, onOpen }: {
  routes: RankedWeekendRoute[];
  stale: boolean;
  onOpen: (route: WeekendSummaryApiItem) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { height } = useWindowDimensions();
  const map = useRef<RoutePlotMapHandle>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const focused = useIsFocused();
  const onReady = useCallback(() => { requestAnimationFrame(() => setReady(true)); }, []);
  const index = Math.max(0, routes.findIndex(r => r.river.slug === slug));
  const selected = routes[index];
  const selectedId = selected.river.slug === slug ? slug : null;
  // Landings frame the camera. Only the matched river track is drawn.

  const points = useMemo(() => weekendRouteMapPoints(routes, stale), [routes, stale]);
  const geometry = useRiverGeometryQuery(selectedId ?? '', !!selectedId && ready && focused);
  const spans = useMemo(() => {
    if (!selectedId) return;
    const span = endpointSnappedRouteCoordinates(geometry.data, points[index].spanSegments?.[0]);
    return span ? new Map([[selectedId, span]]) : undefined;
  }, [selectedId, geometry.data, points, index]);
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => {
      if (selectedId) map.current?.focusSelected();
      else map.current?.focusAll();
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId, ready]);
  function select(id: string) {
    if (id === selectedId) map.current?.focusSelected();
    else setSlug(id);
  }
  function move(step: number) {
    select(routes[(index + step + routes.length) % routes.length].river.slug);
  }
  return <View style={styles.mapFrame}>
    <RoutePlotMap ref={map} points={points} height={Math.min(400, Math.max(224, Math.round(height * 0.34)))}
      onReady={onReady} exploreTopInset={0} selectedId={selectedId} canonicalSpans={spans}
      interactive fullBleed declutterScores clusterMarkers showFooter={false}
      onSelectPoint={point => select(point.id)} />
    <View style={styles.pager}>
      {routes.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel="Previous weekend route"
        style={styles.arrow} onPress={() => move(-1)}>
        <MaterialCommunityIcons name="chevron-left" size={22} color={colors.accent} />
      </Pressable>}
      <Text accessibilityLiveRegion="polite" style={styles.pagerText}>Route {index + 1} of {routes.length}</Text>
      {routes.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel="Next weekend route"
        style={styles.arrow} onPress={() => move(1)}>
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.accent} />
      </Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel="Show all weekend routes" style={styles.tool}
        onPress={() => { if (selectedId) setSlug(null); else map.current?.focusAll(); }}>
        <MaterialCommunityIcons name="fit-to-screen-outline" size={16} color={colors.accent} />
        <Text style={styles.toolText}>Show all</Text>
      </Pressable>
    </View>
    <WeekendRoute river={selected} isStale={stale} onOpen={onOpen} mode="map" />
  </View>;
}

function WeekendLocationStrip({
  locationLabel,
  status,
  onUseLocation,
  onClear,
  onChooseCity,
}: {
  locationLabel: string | null;
  status: string;
  onUseLocation: () => void;
  onClear: () => void;
  onChooseCity: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const requesting = status === 'requesting';

  return (
    <View style={styles.locationStrip}>
      <View style={styles.locationRow}>
      <View style={styles.locationCopy}>
        <Text style={styles.locationLabel}>
          {locationLabel ? `Planning from ${locationLabel}` : 'Plan from your location'}
        </Text>
        <Text style={styles.locationHint} accessibilityLiveRegion="polite">
          {locationLabel ? 'Drive times included.'
            : requesting ? 'Finding your location to estimate drive times.'
              : status === 'denied' ? 'Location permission was denied. Choose a city below or allow location access and retry.'
                : status === 'error' ? 'Could not find your location. Try again or choose a city below.'
                  : 'Use GPS or choose a city to sort by drive time.'}
        </Text>
      </View>
      <Pressable
        style={[styles.locationButton, requesting ? styles.locationButtonDisabled : null]}
        disabled={requesting}
        onPress={locationLabel ? onClear : onUseLocation}
        accessibilityRole="button"
        accessibilityLabel={locationLabel ? 'Clear weekend planning location' : 'Use location for weekend routes'}
        accessibilityState={{ disabled: requesting, busy: requesting }}
        aria-busy={requesting}
      >
        <Text style={styles.locationButtonText}>
          {requesting ? 'Finding' : locationLabel ? 'Clear' : status === 'denied' || status === 'error' ? 'Retry' : 'Use my location'}
        </Text>
      </Pressable>
      </View>
      {locationLabel ? <AppButton label="Use my current location" busy={requesting} busyLabel="Finding location" onPress={onUseLocation} /> : null}
      <AppButton label={locationLabel ? 'Change planning city' : 'Choose a city or ZIP'} variant="secondary" icon="map-search-outline" onPress={onChooseCity} />
    </View>
  );
}

function WeekendFilters({
  distance,
  onSelectDistance,
  totalRoutes,
  dayTrips,
  campingRoutes,
  rechecks,
  selectedRouteType,
  onSelectRouteType,
}: {
  distance: number | null;
  onSelectDistance: (value: number | null) => void;
  totalRoutes: number;
  dayTrips: number;
  campingRoutes: number;
  rechecks: number;
  selectedRouteType: WeekendFilter;
  onSelectRouteType: (filter: WeekendFilter) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const selectedIndex = WEEKEND_DISTANCE_OPTIONS.findIndex((option) => option.value === distance);

  return (
    <View style={styles.weekendFilters}>
      <Text style={styles.filterTitle}>Weekend filters</Text>

      <View style={styles.filterSection}>
        <View style={styles.filterLabelRow}>
          <Text style={styles.filterLabel}>Range</Text>
          <Text style={styles.filterValue}>{rangeFreshnessLabel(distance)}</Text>
        </View>
        <View style={styles.rangeControl}>
          <View testID="weekend-range-track" style={styles.rangeTrack} />
          <View
            style={[
              styles.rangeTrackActive,
              { width: `${Math.max(0, selectedIndex) * 20}%` },
            ]}
          />
          <View style={styles.rangeStops} accessibilityRole="radiogroup" accessibilityLabel="Weekend range">
            {WEEKEND_DISTANCE_OPTIONS.map((option, index) => {
              const active = index <= selectedIndex;
              const selected = index === selectedIndex;
              return (
                <Pressable
                  key={option.label}
                  style={styles.rangeStopButton}
                  onPress={() => onSelectDistance(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  {...radioKeyboardProps(index, selected, WEEKEND_DISTANCE_OPTIONS.length, (nextIndex) => onSelectDistance(WEEKEND_DISTANCE_OPTIONS[nextIndex].value))}
                  accessibilityLabel={`Weekend range ${option.label}`}
                >
                  <View style={styles.rangeMarkerSlot}>
                    <View testID={`weekend-range-marker-${index}`} style={[styles.rangeStop, active ? styles.rangeStopActive : null, selected ? styles.rangeThumb : null]} />
                  </View>
                  <Text style={[styles.rangeStopLabel, selected ? styles.rangeStopLabelActive : null]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <View style={styles.filterDivider} />

      <View style={styles.filterSection}>
        <Text style={styles.filterLabel}>Shortlist route type</Text>
        <Text style={styles.planLanesHint}>Counts cover selected routes below, a subset of the forecast totals.</Text>
        <View style={styles.routeTypeRow} accessibilityRole="tablist" accessibilityLabel="Weekend route type">
          <RouteTypeChip index={0} onSelectIndex={(next) => onSelectRouteType(weekendFilterOrder[next])} label="All" value={totalRoutes} active={selectedRouteType === 'all'} onPress={() => onSelectRouteType('all')} />
          <RouteTypeChip index={1} onSelectIndex={(next) => onSelectRouteType(weekendFilterOrder[next])} label="Day trips" value={dayTrips} active={selectedRouteType === 'day-trips'} onPress={() => onSelectRouteType('day-trips')} />
          <RouteTypeChip index={2} onSelectIndex={(next) => onSelectRouteType(weekendFilterOrder[next])} label="Camping" value={campingRoutes} active={selectedRouteType === 'camping'} onPress={() => onSelectRouteType('camping')} />
          <RouteTypeChip index={3} onSelectIndex={(next) => onSelectRouteType(weekendFilterOrder[next])} label="Watch" value={rechecks} active={selectedRouteType === 'rechecks'} onPress={() => onSelectRouteType('rechecks')} />
        </View>
      </View>
    </View>
  );
}

function RouteTypeChip({ label, value, active, onPress, index, onSelectIndex }: { label: string; value: number; active: boolean; onPress: () => void; index: number; onSelectIndex: (index: number) => void }) {
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  return (
    <Pressable
      style={[styles.routeTypeChip, width / fontScale < 310 && styles.wideChip, active ? styles.routeTypeChipActive : null]}
      onPress={onPress}
      android_ripple={foregroundRipple}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      aria-selected={active}
      {...tabKeyboardProps(index, active, weekendFilterOrder.length, onSelectIndex)}
      accessibilityLabel={`${label}, ${value} routes`}
    >
      <Text style={[styles.routeTypeCount, active ? styles.routeTypeTextActive : null]}>{value}</Text>
      <Text style={[styles.routeTypeLabel, active ? styles.routeTypeTextActive : null]}>{label}</Text>
    </Pressable>
  );
}

function SnapshotStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: object;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.snapshotCard, tone]}>
      <Text style={styles.snapshotValue}>{value}</Text>
      <Text style={styles.snapshotLabel}>{label}</Text>
    </View>
  );
}

function WeekendPlanLanes({
  totalRoutes,
  dayTrips,
  campingRoutes,
  rechecks,
  selected,
  onSelect,
}: {
  totalRoutes: number;
  dayTrips: number;
  campingRoutes: number;
  rechecks: number;
  selected: WeekendFilter;
  onSelect: (filter: WeekendFilter) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.planLanes}>
      <Text style={styles.planLanesTitle}>Shortlisted weekend routes</Text>
      <Text style={styles.planLanesHint}>Counts cover the selected shortlist below, a subset of the forecast totals.</Text>
      <View style={styles.planLaneGrid} accessibilityRole="tablist" accessibilityLabel="Weekend route type">
        <PlanLane index={0} onSelectIndex={(next) => onSelect(weekendFilterOrder[next])} label="All" value={totalRoutes} active={selected === 'all'} onPress={() => onSelect('all')} />
        <PlanLane index={1} onSelectIndex={(next) => onSelect(weekendFilterOrder[next])} label="Day trips" value={dayTrips} active={selected === 'day-trips'} onPress={() => onSelect('day-trips')} />
        <PlanLane index={2} onSelectIndex={(next) => onSelect(weekendFilterOrder[next])} label="Camping" value={campingRoutes} active={selected === 'camping'} onPress={() => onSelect('camping')} />
        <PlanLane index={3} onSelectIndex={(next) => onSelect(weekendFilterOrder[next])} label="Watch" value={rechecks} active={selected === 'rechecks'} onPress={() => onSelect('rechecks')} />
      </View>
    </View>
  );
}

function PlanLane({ label, value, active, onPress, index, onSelectIndex }: { label: string; value: number; active: boolean; onPress: () => void; index: number; onSelectIndex: (index: number) => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={[styles.planLane, active ? styles.planLaneActive : null]}
      onPress={onPress}
      android_ripple={foregroundRipple}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      aria-selected={active}
      {...tabKeyboardProps(index, active, weekendFilterOrder.length, onSelectIndex)}
      accessibilityLabel={`${label}, ${value} routes`}
    >
      <Text style={[styles.planLaneValue, active ? styles.planLaneValueActive : null]}>{value}</Text>
      <Text style={[styles.planLaneLabel, active ? styles.planLaneLabelActive : null]}>{label}</Text>
    </Pressable>
  );
}

function weekendFilterLabel(filter: WeekendFilter) {
  if (filter === 'day-trips') return 'day trip';
  if (filter === 'camping') return 'camping-friendly';
  if (filter === 'rechecks') return 'watch';
  return 'weekend';
}

function weekendRouteMapPoints(rivers: WeekendSummaryApiItem[], isStale: boolean): RoutePlotPoint[] {
  return rivers.map((river) => {
    const span = routeAccessSpan(river.river);
    const center = coverageCenter([span]) ?? river.river;

    return {
      id: river.river.slug,
      label: river.river.name,
      latitude: center.latitude,
      longitude: center.longitude,
      score: river.weekend.score,
      rating: isStale ? 'stale' : river.weekend.rating,
      markerAccessibilityLabel: `${river.river.reach}, ${isStale ? 'saved forecast, update needed, ' : ''}weekend score ${river.weekend.score}`,
      spanSegments: span.length >= 2 ? [span] : [],
      meta: [river.river.reach, river.river.distanceLabel].filter(Boolean).join(' - '),
    };
  });
}

function rangeFreshnessLabel(distanceLimit: number | null) {
  return distanceLimit === null ? 'All distances' : `${distanceLimit} mi`;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    paddingHorizontal: spacing.md,
  },
  hero: {
    gap: spacing.sm,
  },
  banner: { marginHorizontal: -spacing.md },
  origin: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cityButton: { flexShrink: 1, flexDirection: 'row', gap: spacing.xs, minHeight: 44, alignItems: 'center' },
  date: { color: boardInk, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  cityTitle: { color: boardInk, fontWeight: '600', fontSize: 13, flexShrink: 1 },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  locationStrip: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  locationRow: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  locationCopy: {
    flexGrow: 1,
    flexBasis: 145,
    minWidth: 0,
    gap: 3,
  },
  locationLabel: {
    minWidth: 0,
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  locationHint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  locationButton: {
    flexShrink: 0,
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationButtonDisabled: {
    opacity: 0.64,
  },
  locationButtonText: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '900',
  },
  weekendFilters: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  filterTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  filterSection: {
    gap: spacing.sm,
  },
  filterLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  filterLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  filterValue: {
    color: colors.accentDeep,
    fontSize: 13,
    fontWeight: '900',
  },
  filterDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  rangeControl: {
    minHeight: 52,
    justifyContent: 'flex-start',
    paddingTop: 2,
    marginHorizontal: 2,
  },
  rangeTrack: {
    position: 'absolute',
    top: 11,
    left: '10%',
    right: '10%',
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  rangeTrackActive: {
    position: 'absolute',
    top: 11,
    left: '10%',
    maxWidth: '80%',
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  rangeStops: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rangeStopButton: {
    width: '20%',
    minHeight: 48,
    alignItems: 'center',
    gap: 7,
  },
  rangeStop: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
  },
  rangeMarkerSlot: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeStopActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  rangeThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 4,
    borderColor: colors.surfaceStrong,
    backgroundColor: colors.accent,
    shadowColor: '#0F172A',
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  rangeStopLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  rangeStopLabelActive: {
    color: colors.accentDeep,
    fontWeight: '900',
  },
  routeTypeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  routeTypeChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    gap: 1,
    overflow: 'hidden',
  },
  wideChip: { flexBasis: '40%' },
  routeTypeChipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  routeTypeCount: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  routeTypeLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '800',
  },
  routeTypeTextActive: {
    color: colors.onAccent,
  },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  viewTool: { borderLeftWidth: 1, borderLeftColor: colors.border, paddingLeft: 12 },
  resultCount: { flexGrow: 1, color: colors.text, fontSize: 13, fontWeight: '800' },
  area: { color: boardTint, fontSize: 13, fontWeight: '700' },
  tool: { minWidth: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 6 },
  toolText: { color: colors.accent, fontWeight: '800', fontSize: 13 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  mapFrame: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', backgroundColor: colors.surfaceStrong },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 4 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pagerText: { color: colors.text, fontWeight: '800', fontSize: 13, flexShrink: 1, textAlign: 'center' },
  snapshotRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  snapshotCard: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  snapshotStrong: {
    backgroundColor: colors.strongSoft,
  },
  snapshotWatch: {
    backgroundColor: colors.fairSoft,
  },
  snapshotNoGo: {
    backgroundColor: colors.noGoSoft,
  },
  snapshotValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
  },
  snapshotLabel: {
    color: colors.textMuted,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sectionHeading: { gap: spacing.xs },
  sectionTitle: { fontSize: 19, fontWeight: '900', color: colors.text },
  list: {
    paddingBottom: 9,
    gap: spacing.xs,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  planLanes: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  planLanesTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  planLanesHint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  planLaneGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  planLane: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 6,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    elevation: 1,
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  planLaneActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  planLaneValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  planLaneValueActive: {
    color: colors.onAccent,
  },
  planLaneLabel: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.25,
    textAlign: 'center',
  },
  planLaneLabelActive: {
    color: colors.onAccent,
  },
});
