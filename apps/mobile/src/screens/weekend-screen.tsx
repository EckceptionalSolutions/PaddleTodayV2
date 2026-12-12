import { weekendShortlist, uniqueWeekendRoutes } from '../lib/weekend-shortlist';
import { accessCoordinate } from '@paddletoday/geo';
import { LocationStorageNotice } from '../components/location-storage-notice';
import { AppButton } from '../components/app-button';
import { ManualLocationModal } from '../components/manual-location-modal';
import {
  DEFAULT_WEEKEND_DISTANCE_LIMIT,
  WEEKEND_DISTANCE_OPTIONS,
  WEEKEND_DISTANCE_STORAGE_KEY,
  parseWeekendDistanceLimit,
  rankWeekendRoutes,
  type RankedWeekendRoute,
  type WeekendSummaryApiItem,
} from '@paddletoday/api-contract';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWeekendSummaryQuery } from '../api/queries';
import { useBoardQueryState } from '../hooks/use-board-query-state';
import { AppErrorState, AppLoadingState, AppRefreshNotice } from '../components/app-state';
import { RoutePlotMap, type RoutePlotPoint, type RouteSpanCoordinate } from '../components/route-plot-map';
import { SectionCard } from '../components/section-card';
import { WeekendRiverCard } from '../components/weekend-river-card';
import { useStoredLocation } from '../hooks/use-stored-location';
import { requestFailureMessage } from '../lib/request-failure';
import { formatTravelTime } from '../lib/location';
import { androidBottomInset } from '../lib/safe-area';
import { radioKeyboardProps, tabKeyboardProps } from '../lib/selection-keyboard';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { MotionReveal } from '../components/motion-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';

type WeekendFilter = 'all' | 'day-trips' | 'camping' | 'rechecks';
const weekendFilterOrder: WeekendFilter[] = ['all', 'day-trips', 'camping', 'rechecks'];
type WeekendAccessPoint = NonNullable<WeekendSummaryApiItem['river']['accessPoints']>[number];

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
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom);
  const { location, status, requestLocation, clearLocation, searchLocations, selectPlanningLocation, cancelLocationRequest } = useStoredLocation();
  const [locationSearchOpen, setLocationSearchOpen] = useState(false);
  const [openPanel, setOpenPanel] = useState<'filters' | 'map' | 'location' | null>(null);
  const filtersOpen = openPanel === 'filters';
  const showMap = openPanel === 'map';
  const { isSaved, toggleSavedRiver } = useSavedRivers();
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
    inRangeCount, topPicks, expandedPicks, nearbyWatch, hasWeekendPlan,
    lowerCommitment, campingFriendlyRoutes, campingPicks, watchList, skipList, allWeekendRoutes,
    paddleCount, watchCount, skipCount,
  } = useMemo(() => weekendShortlist(rivers, Boolean(location), distanceLimit), [rivers, location, distanceLimit]);
  const visibleCampingRoutes = weekendFilter === 'camping' ? campingPicks : campingFriendlyRoutes;
  const weekendMapRoutes = useMemo(() => uniqueWeekendRoutes(
    weekendFilter === 'day-trips'
      ? [...topPicks, ...lowerCommitment, ...expandedPicks]
      : weekendFilter === 'camping'
        ? campingPicks
        : weekendFilter === 'rechecks'
          ? [...(!hasWeekendPlan ? nearbyWatch : []), ...watchList]
          : allWeekendRoutes
  ), [weekendFilter, topPicks, lowerCommitment, expandedPicks, campingPicks, hasWeekendPlan, nearbyWatch, watchList, allWeekendRoutes]);
  const weekendMapPoints = useMemo(() => showMap ? weekendRouteMapPoints(weekendMapRoutes, isStale) : [], [showMap, weekendMapRoutes, isStale]);
  const weekendMapSpans = useMemo(() => weekendMapPoints.flatMap((point) => point.spanSegments ?? []), [weekendMapPoints]);
  const locationLabel = location?.label ?? null;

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

  if (status === 'loading' || (distanceHydrated && weekendQuery.isPending && !weekendQuery.data)) {
    return (
      <AppLoadingState title="Loading weekend routes" body="Checking the weekend outlook." />
    );
  }

  if (weekendQuery.isError && !weekendQuery.data) {
    return (
      <AppErrorState
        title="Weekend outlook did not load"
        body={requestFailureMessage(weekendQuery.error)}
        retrying={weekendQuery.isFetching}
        onRetry={() => weekendQuery.refetch()}
      />
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: spacing.md + insets.top,
          paddingBottom: spacing.xl + bottomContentInset,
        },
      ]}
      refreshControl={
        <RefreshControl
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor={colors.surfaceStrong}
          refreshing={weekendQuery.isRefetching}
          onRefresh={() => weekendQuery.refetch()}
        />
      }
    >
      <LocationStorageNotice />
      <AppRefreshNotice
        isError={weekendQuery.isRefetchError}
        isStale={weekendQuery.data?.snapshotStatus === 'stale'}
        dataUpdatedAt={weekendQuery.dataUpdatedAt}
        retrying={weekendQuery.isFetching}
        onRetry={() => void weekendQuery.refetch()}
      />
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={styles.title}>{isStale ? 'Saved weekend outlook' : 'Plan the weekend'}</Text>
        {weekendQuery.data?.label ? <Text style={styles.subtitle}>{weekendQuery.data.label}</Text> : null}
        {isStale ? <Text style={styles.emptyText}>These forecasts need a fresh update before you make a plan.</Text> : null}
        <View style={styles.controls}>
          <AppButton label={locationLabel ?? 'Set location'} accessibilityLabel={locationLabel ? 'Planning from ' + locationLabel : 'Set weekend location'}
            icon="map-marker-outline" variant="secondary" expanded={openPanel === 'location'}
            onPress={() => setOpenPanel(openPanel === 'location' ? null : 'location')} />
          <AppButton label={filtersOpen ? 'Done' : 'Filters'} variant={filtersOpen ? 'primary' : 'secondary'}
            expanded={filtersOpen} onPress={() => setOpenPanel(filtersOpen ? null : 'filters')} />
          {weekendMapRoutes.length > 0 ? <AppButton label={showMap ? 'Done with map' : 'Map'} variant={showMap ? 'primary' : 'secondary'}
            expanded={showMap} onPress={() => setOpenPanel(showMap ? null : 'map')} /> : null}
        </View>
        <Text style={styles.resultCount} accessibilityLiveRegion="polite">
          {location ? rangeFreshnessLabel(distanceLimit) : 'Nationwide'} · {weekendMapRoutes.length} shortlisted {weekendFilterLabel(weekendFilter)} {weekendMapRoutes.length === 1 ? 'route' : 'routes'}
        </Text>
        {weekendFilter !== 'all' || (location && distanceLimit !== DEFAULT_WEEKEND_DISTANCE_LIMIT) ? (
          <AppButton label="Reset weekend filters" variant="secondary" onPress={() => {
            setWeekendFilter('all');
            if (location && distanceLimit !== DEFAULT_WEEKEND_DISTANCE_LIMIT) chooseDistance(DEFAULT_WEEKEND_DISTANCE_LIMIT);
          }} />
        ) : null}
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
              dayTrips={topPicks.length + lowerCommitment.length + expandedPicks.length}
              campingRoutes={campingPicks.length}
              rechecks={nearbyWatch.length + watchList.length}
              selectedRouteType={weekendFilter}
              onSelectRouteType={setWeekendFilter}
            />
          ) : (
            <WeekendPlanLanes
              totalRoutes={allWeekendRoutes.length}
              dayTrips={topPicks.length + lowerCommitment.length + expandedPicks.length}
              campingRoutes={campingPicks.length}
              rechecks={nearbyWatch.length + watchList.length}
              selected={weekendFilter}
              onSelect={setWeekendFilter}
            />
          )}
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

      {showMap && weekendMapRoutes.length > 0 ? (
        <SectionCard title={isStale ? 'Saved forecast on the map' : 'Weekend routes on the map'}
          subtitle={isStale ? 'Scores are from the previous forecast.' : 'Tap a score to open a route.'}>
          <View style={styles.mapFrame}>
            <RoutePlotMap
              points={weekendMapPoints}
              interactive
              showAllControl={Platform.OS !== 'web'}
              backgroundSpanSegments={weekendMapSpans}
              height={270}
              showFooter={false}
              fitToAllOnReady
              fullBleed
              onSelectPoint={(point) => { setOpenPanel(null); router.push({ pathname: '/river/[slug]', params: { slug: point.id } }); }}
            />
          </View>
        </SectionCard>
      ) : null}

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

      {(weekendFilter === 'all' || weekendFilter === 'day-trips') && topPicks.length > 0 ? (
        <SectionCard
          title={isStale ? 'Top routes in the saved forecast' : location ? 'Best near you' : 'Best weekend'}
          subtitle={isStale ? 'Previous rankings, awaiting a current forecast.' : undefined}
        >
          <View style={styles.list}>
            {topPicks.map((river, index) => (
              <MotionReveal key={river.river.slug} reducedMotion={reducedMotion} index={index}>
              <WeekendRiverCard
                key={river.river.slug}
                river={river}
                isStale={isStale}
                travelLabel={river.travelLabel}
                saved={isSaved(river.river.slug)}
                onToggleSaved={() =>
                  void toggleSavedRiver({
                    slug: river.river.slug,
                    riverId: river.river.riverId,
                    name: river.river.name,
                    reach: river.river.reach,
                  })
                }
                onPress={() => router.push({ pathname: '/river/[slug]', params: { slug: river.river.slug } })}
              />
              </MotionReveal>
            ))}
          </View>
        </SectionCard>
      ) : null}

      {(weekendFilter === 'all' || weekendFilter === 'day-trips') && lowerCommitment.length > 0 ? (
        <SectionCard
          title="Shorter or easier routes"
          subtitle={location ? 'Easier or shorter options after the top nearby picks.' : 'Shorter, easier routes.'}
        >
          <View style={styles.list}>
            {lowerCommitment.map((river) => renderWeekendCard(river))}
          </View>
        </SectionCard>
      ) : null}

      {(weekendFilter === 'all' || weekendFilter === 'rechecks') && !hasWeekendPlan && nearbyWatch.length > 0 ? (
        <SectionCard
          title={location ? 'Worth watching nearby' : 'Worth watching'}
          subtitle="Routes to watch within your range."
        >
          <View style={styles.list}>
            {nearbyWatch.map((river) => renderWeekendCard(river))}
          </View>
        </SectionCard>
      ) : null}

      {(weekendFilter === 'all' || weekendFilter === 'day-trips') && expandedPicks.length > 0 ? (
        <SectionCard
          title="Expand the drive"
          subtitle={`No Paddle routes inside ${rangeFreshnessLabel(distanceLimit)}. These are farther options.`}
        >
          <View style={styles.list}>
            {expandedPicks.map((river) => renderWeekendCard(river))}
          </View>
        </SectionCard>
      ) : null}

      {(weekendFilter === 'all' || weekendFilter === 'camping') && visibleCampingRoutes.length > 0 ? (
        <SectionCard
          title="Camping-friendly"
          subtitle="Paddle this weekend routes with camping nearby or along the way."
        >
          <View style={styles.list}>
            {visibleCampingRoutes.map((river) => renderWeekendCard(river))}
          </View>
        </SectionCard>
      ) : null}

      {(weekendFilter === 'all' || weekendFilter === 'rechecks') && watchList.length > 0 ? (
        <SectionCard
          title="Watch list"
          subtitle="Watch routes as the forecast settles."
        >
          <View style={styles.list}>
            {watchList.map((river) => renderWeekendCard(river))}
          </View>
        </SectionCard>
      ) : null}

      {weekendFilter === 'all' && skipList.length > 0 ? (
        <SectionCard
          title="Skip this weekend"
          subtitle="These routes are below the current launch threshold."
        >
          <View style={styles.list}>
            {skipList.map((river) => renderWeekendCard(river))}
          </View>
        </SectionCard>
      ) : null}

      <AppButton label="Browse all routes in Explore" variant="secondary" onPress={() => router.push('/explore')} />
      <ManualLocationModal visible={locationSearchOpen}
        subtitle="Enter a city or ZIP code to plan weekend routes and estimate drive times."
        onDismiss={() => { cancelLocationRequest(); setLocationSearchOpen(false); }}
        onSearch={searchLocations} onSelect={selectPlanningLocation} />
    </ScrollView>
  );

  function renderWeekendCard(river: RankedWeekendRoute) {
    return (
      <WeekendRiverCard
        key={river.river.slug}
        river={river}
        isStale={isStale}
        travelLabel={river.travelLabel}
        saved={isSaved(river.river.slug)}
        onToggleSaved={() =>
          void toggleSavedRiver({
            slug: river.river.slug,
            riverId: river.river.riverId,
            name: river.river.name,
            reach: river.river.reach,
          })
        }
        onPress={() => router.push({ pathname: '/river/[slug]', params: { slug: river.river.slug } })}
      />
    );
  }

});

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
  return (
    <Pressable
      style={[styles.routeTypeChip, active ? styles.routeTypeChipActive : null]}
      onPress={onPress}
      android_ripple={foregroundRipple}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      aria-selected={active}
      {...tabKeyboardProps(index, active, weekendFilterOrder.length, onSelectIndex)}
      accessibilityLabel={`${label}, ${value} routes`}
    >
      <Text style={[styles.routeTypeCount, active ? styles.routeTypeTextActive : null]}>{value}</Text>
      <Text style={[styles.routeTypeLabel, active ? styles.routeTypeTextActive : null]} numberOfLines={1}>{label}</Text>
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
    const span = weekendRouteSpan(river);
    const center = span.length > 0
      ? {
          latitude: span.reduce((sum, point) => sum + point.latitude, 0) / span.length,
          longitude: span.reduce((sum, point) => sum + point.longitude, 0) / span.length,
        }
      : { latitude: river.river.latitude, longitude: river.river.longitude };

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

function weekendRouteSpan(river: WeekendSummaryApiItem): RouteSpanCoordinate[] {
  const accessPoints = river.river.accessPoints
    ?.map((point) => ({ point, coordinate: accessCoordinate(point) }))
    .filter(hasMappedWeekendAccessCoordinate)
    .sort((left, right) => left.point.mileFromStart - right.point.mileFromStart);
  const chain = [
    accessCoordinate(river.river.putIn),
    ...(accessPoints?.map((entry) => entry.coordinate) ?? []),
    accessCoordinate(river.river.takeOut),
  ].filter(isWeekendMapCoordinate);

  return dedupeAdjacentCoordinates(chain);
}

function hasMappedWeekendAccessCoordinate(
  entry: { point: WeekendAccessPoint; coordinate: RouteSpanCoordinate | null }
): entry is { point: WeekendAccessPoint; coordinate: RouteSpanCoordinate } {
  return entry.coordinate !== null;
}

function isWeekendMapCoordinate(
  coordinate: RouteSpanCoordinate | null
): coordinate is RouteSpanCoordinate {
  return coordinate !== null;
}

function dedupeAdjacentCoordinates(coordinates: RouteSpanCoordinate[]) {
  return coordinates.filter((coordinate, index) => (
    index === 0
    || coordinate.latitude !== coordinates[index - 1].latitude
    || coordinate.longitude !== coordinates[index - 1].longitude
  ));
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
    padding: spacing.md,
    gap: spacing.md,
  },
  hero: {
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '800',
  },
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
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  resultCount: { color: colors.text, fontSize: 14, fontWeight: '700' },
  mapFrame: {
    minHeight: 270,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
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
  list: {
    gap: spacing.md,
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
