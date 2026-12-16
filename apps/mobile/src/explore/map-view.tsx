import { LocationStorageNotice } from '../components/location-storage-notice';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRiverGeometryQuery } from '../api/queries';
import { AppRefreshNotice } from '../components/app-state';
import { ExploreSearchBar } from '../components/explore-controls';
import {
  ActiveFilterStrip,
  countNonDefaultFilters,
  type ExploreFilters,
} from '../components/explore-filter-sheet';
import {
  ExploreRouteDrawer,
  sheetHeightValue,
  drawerCollapsedHeight,
  type MapSheetSnap,
} from '../components/explore-route-drawer';
import type { RoutePlotMapHandle, RoutePlotPoint } from '../components/route-plot-map';
import { ExploreRouteMap } from '../components/explore-route-map';
import type { StoredLocation } from '../lib/location';
import { endpointSnappedRouteCoordinates } from '../lib/river-geometry';
import {
  buildExploreMapPoints,
  dedupeExploreRoutes,
  routeSpanCoordinatesForRiver,
  type ExploreRiver,
} from '../lib/explore-map-model';
import type { ExploreViewportSnapshot } from '../lib/explore-camera';
import { routeGroupMetaForRoute } from '../lib/route-groups';
import { spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import {
  type CallRecovery,
  callFilterLabel,
  filterButtonLabel,
  ExploreEmptyResults,
  ExploreViewToggle,
} from './result-controls';
import { ExploreListView } from './list-view';
import { createStyles } from './styles';

export function FullScreenExploreMap({
  preferenceNotice,
  scopeControl,
  callRecovery,
  activeFilterCount,
  filters,
  searchQuery,
  onSearchSubmit,
  viewMode,
  onViewModeChange,
  mapHeight,
  results,
  selectedRiver,
  selectedSlug,
  status,
  bottomInset,
  topInset,
  userLocation,
  routeCounts,
  isRefetchError,
  isStale,
  retrying,
  dataUpdatedAt,
  onRetry,
  onFilterPress,
  onFocusNearest,
  onContributePhotos,
  onOpenRiverRoutes,
  onOpenRoute,
  onPrepareRoute,
  onSearchChange,
  onSelectSlug,
  onToggleSaved,
  onUseLocation,
  isSaved,
}: {
  preferenceNotice: ReactNode;
  scopeControl: ReactNode;
  callRecovery: CallRecovery | null;
  activeFilterCount: number;
  filters: ExploreFilters;
  searchQuery: string;
  onSearchSubmit: () => void;
  viewMode: 'map' | 'list';
  onViewModeChange: (mode: 'map' | 'list') => void;
  mapHeight: number;
  results: ExploreRiver[];
  selectedRiver: ExploreRiver | null;
  selectedSlug: string | null;
  status: string;
  bottomInset: number;
  topInset: number;
  userLocation: StoredLocation | null;
  routeCounts: ReadonlyMap<string, number>;
  isRefetchError: boolean;
  isStale: boolean;
  retrying: boolean;
  dataUpdatedAt?: number;
  onRetry: () => void;
  onFilterPress: () => void;
  onFocusNearest: () => void;
  onContributePhotos: (slug: string) => void;
  onOpenRiverRoutes: (route: ExploreRiver) => void;
  onOpenRoute: (route: ExploreRiver) => void;
  onPrepareRoute: (route: ExploreRiver) => void;
  onSearchChange: (query: string) => void;
  onSelectSlug: (slug: string | null) => void;
  onToggleSaved: (river: RiverSummaryApiItem) => void;
  onUseLocation: () => void;
  isSaved: (slug: string) => boolean;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [sheetSnap, setSheetSnap] = useState<MapSheetSnap>('half');
  const [controlsHeight, setControlsHeight] = useState(topInset + 200);
  const [mapFrameHeight, setMapFrameHeight] = useState(mapHeight);
  const mapRef = useRef<RoutePlotMapHandle | null>(null);
  const viewportMemory = useRef<ExploreViewportSnapshot | null>(null);
  const isFocused = useIsFocused();
  const selectedRouteCount = selectedRiver ? routeGroupMetaForRoute(selectedRiver, routeCounts).routeCount : 0;
  // Load the representative route geometry for grouped results too. Without
  // this, a grouped river selection only had access-point chords to draw,
  // which can visibly cut across bends instead of following the river.
  const selectedGeometryQuery = useRiverGeometryQuery(selectedSlug ?? '', isFocused && viewMode === 'map');
  const points = useMemo(
    () => viewMode === 'map' ? buildExploreMapPoints(results, routeCounts, results, true) : [],
    [routeCounts, results, viewMode]
  );
  const groupedResults = useMemo(() => dedupeExploreRoutes(results), [results]);
  const routeTotal = results.length + (results.length === 1 ? ' route' : ' routes');
  const riverTotal = groupedResults.length + (groupedResults.length === 1 ? ' river' : ' rivers');
  const resultLabel = callRecovery
    ? '0 ' + callRecovery.label + ' · ' + callRecovery.count + (callRecovery.count === 1 ? ' other route' : ' other routes')
    : callFilterLabel(filters.status) + ' · ' + routeTotal + ' · ' + riverTotal;
  const selectedMapPointId = useMemo(
    () => points.find((point) => point.routeSlugs.includes(selectedSlug ?? ''))?.id ?? null,
    [points, selectedSlug]
  );
  const selectMapPoint = useCallback((point: RoutePlotPoint) => {
    if (!selectedSlug) setSheetSnap('half');
    onSelectSlug(points.find(candidate => candidate.id === point.id)?.routeSlug ?? null);
  }, [onSelectSlug, points, selectedSlug]);
  const selectedCanonicalSpan = useMemo(() => {
    if (!selectedRiver) return null;
    const span = routeSpanCoordinatesForRiver(selectedRiver);
    return endpointSnappedRouteCoordinates(selectedGeometryQuery.data, span) ?? span;
  }, [selectedGeometryQuery.data, selectedRiver]);
  const canonicalSpans = useMemo(
    () => (selectedMapPointId && selectedCanonicalSpan ? new Map([[selectedMapPointId, selectedCanonicalSpan]]) : undefined),
    [selectedCanonicalSpan, selectedMapPointId]
  );
  const requesting = status === 'requesting';
  const collapsedHeight = drawerCollapsedHeight(mapFrameHeight, selectedRouteCount > 1 && !selectedRiver?.selectedSegment);
  const floatingControlBottom = (selectedRiver ? sheetHeightValue(sheetSnap, mapFrameHeight, collapsedHeight) : 0) + spacing.md;
  const hasCustomFilters = countNonDefaultFilters(filters) > 0;
  const userOutOfRange = Boolean(userLocation && !hasCustomFilters && !callRecovery);
  const filterFocusSignature = [
    filters.query,
    filters.state,
    filters.difficulty,
    filters.routeType,
    filters.status,
    filters.rating,
    filters.paddleTime,
    filters.paddleLength,
    filters.distance,
    filters.camping,
    filters.sort,
  ].join('|');
  const overlayTop = controlsHeight + spacing.md;

  const cameraContext = `${filterFocusSignature}|${userLocation?.latitude ?? ''}|${userLocation?.longitude ?? ''}`;

  function focusOrigin() {
    if (userLocation) {
      mapRef.current?.focusUserArea();
    }

    onFocusNearest();
  }

  if (viewMode === 'list') {
    return (
      <ExploreListView
        locationReady={Boolean(userLocation)}
        preferenceNotice={preferenceNotice}
        scopeControl={scopeControl}
        callRecovery={callRecovery}
        activeFilterCount={activeFilterCount}
        bottomInset={bottomInset}
        dataUpdatedAt={dataUpdatedAt}
        filters={filters}
        searchQuery={searchQuery}
        onSearchSubmit={onSearchSubmit}
        isRefetchError={isRefetchError}
        isStale={isStale}
        retrying={retrying}
        groupedResults={groupedResults}
        resultLabel={resultLabel}
        routeCounts={routeCounts}
        topInset={topInset}
        onFilterPress={onFilterPress}
        onSearchChange={onSearchChange}
        onOpenRoute={onOpenRoute}
        onPrepareRoute={onPrepareRoute}
        onOpenRiverRoutes={onOpenRiverRoutes}
        onRetry={onRetry}
        onToggleSaved={onToggleSaved}
        onViewModeChange={onViewModeChange}
        isSaved={isSaved}
      />
    );
  }

  const origin = userLocation?.source === 'search' ? userLocation.label : 'you';
  const locationControl = (!userLocation ? (
        <Pressable
          style={[styles.fullMapLocationPrompt, results.length > 0 ? { bottom: floatingControlBottom } : { position: 'relative', right: undefined, alignSelf: 'center' }]}
          disabled={requesting}
          onPress={onUseLocation}
          accessibilityRole="button"
          accessibilityLabel={requesting ? 'Finding location' : status === 'denied' ? 'Location off' : 'Use location'}
          accessibilityState={{ disabled: requesting, busy: requesting }}
          aria-busy={requesting}
        >
          <MaterialCommunityIcons name="map-marker-radius-outline" color={colors.accent} size={18} />
          <Text style={styles.fullMapLocationText}>
            {requesting ? 'Finding location' : status === 'denied' ? 'Location off · Retry' : status === 'error' ? 'Location unavailable · Retry' : 'Use location'}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          style={[styles.fullMapLocationPrompt, results.length > 0 ? { bottom: floatingControlBottom } : { position: 'relative', right: undefined, alignSelf: 'center' }]}
          onPress={focusOrigin}
          disabled={requesting}
          accessibilityRole="button"
          accessibilityLabel={`Focus rivers near ${origin}`}
          accessibilityState={{ disabled: requesting, busy: requesting }}
          aria-busy={requesting}
        >
          <MaterialCommunityIcons name="crosshairs-gps" color={colors.accent} size={18} />
          <Text style={styles.fullMapLocationText} numberOfLines={1}>Near {origin}</Text>
        </Pressable>
      ));

  return (
    <View style={styles.fullMapScreen} onLayout={event => setMapFrameHeight(Math.round(event.nativeEvent.layout.height))}>
      {results.length > 0 ? (
        <ExploreRouteMap
          mapRef={mapRef}
          viewportMemory={viewportMemory}
          cameraContext={cameraContext}
          selectedSlug={selectedSlug}
          hasFilters={hasCustomFilters}
          points={points}
          selectedId={selectedMapPointId}
          canonicalSpans={canonicalSpans}
          selectedFocusBottomInset={selectedRiver ? sheetHeightValue(sheetSnap, mapFrameHeight, collapsedHeight) + bottomInset : 0}
          userLocation={userLocation}
          onSelectPoint={selectMapPoint}
          height={mapHeight}
          showFooter={false}
          fullBleed
          clusterMarkers
          declutterScores
          dimUnselectedMarkers={false}
          refitOnPointChanges={false}
        />
      ) : (
        <ScrollView style={{ position: 'absolute', top: controlsHeight + spacing.md, bottom: 0, left: 0, right: 0, backgroundColor: colors.canvasMuted }}
          contentContainerStyle={[styles.fullMapEmptyCanvas, { flexGrow: 1, paddingBottom: bottomInset + spacing.xl }]}>
          <ExploreEmptyResults map callRecovery={callRecovery} query={filters.query} onClear={() => onSearchChange('')} onFilterPress={onFilterPress} />
          {userOutOfRange ? <Text style={styles.coverageBannerText}>Explore supported rivers or request a route near you.</Text> : null}
          {locationControl}
        </ScrollView>
      )}

      <View onLayout={event => setControlsHeight(Math.round(event.nativeEvent.layout.height))} style={[styles.fullMapTopControls, { paddingTop: topInset + spacing.md }]}>
        {preferenceNotice}
        <LocationStorageNotice />
        <AppRefreshNotice
          isError={isRefetchError}
          isStale={isStale}
          retrying={retrying}
          dataUpdatedAt={dataUpdatedAt}
          onRetry={onRetry}
        />
        <ExploreSearchBar query={searchQuery} onQueryChange={onSearchChange} onSubmit={onSearchSubmit} />
        <View style={styles.mapUnderSearchRow}>
          <Pressable
            style={[styles.mapFilterButton, activeFilterCount > 0 ? styles.mapFilterButtonActive : null]}
            onPress={onFilterPress}
            accessibilityRole="button"
            accessibilityLabel={filterButtonLabel(activeFilterCount)}
          >
            <MaterialCommunityIcons
              name="tune-variant"
              color={activeFilterCount > 0 ? colors.onAccent : colors.accent}
              size={19}
            />
            <Text style={[styles.mapFilterButtonText, activeFilterCount > 0 ? styles.mapFilterButtonTextActive : null]}>
              Filters
            </Text>
            {activeFilterCount > 0 ? (
              <View style={styles.mapFilterCount}>
                <Text style={styles.mapFilterCountText}>{activeFilterCount}</Text>
              </View>
            ) : null}
          </Pressable>
          <View style={styles.mapStatusChip}>
            <Text style={styles.mapStatusChipText} accessibilityLiveRegion="polite"
              accessibilityHint="Nearby map locations cluster together. Tap a cluster to zoom in.">
              {resultLabel}
            </Text>
          </View>
        </View>
        <ActiveFilterStrip filters={filters} locationReady={Boolean(userLocation)} />
        <View style={styles.filterActions}>
          <ExploreViewToggle mode={viewMode} onChange={onViewModeChange} />
          {scopeControl}
        </View>
      </View>

      {results.length > 0 ? <View style={[styles.mapOverlayActions, { top: overlayTop }]}>
        {selectedRiver ? <Pressable
          style={styles.mapFab}
          onPress={() => mapRef.current?.focusSelected()}
          accessibilityRole="button"
          accessibilityLabel="Center selected route"
        >
          <MaterialCommunityIcons name="crosshairs" color={colors.accent} size={20} />
        </Pressable> : null}
        <Pressable
          style={styles.mapFab}
          onPress={() => mapRef.current?.focusAll()}
          accessibilityRole="button"
          accessibilityLabel="Show all rivers"
        >
          <MaterialCommunityIcons name="map-marker-multiple" color={colors.accent} size={20} />
        </Pressable>
      </View> : null}

      {results.length > 0 ? locationControl : null}

      {selectedRiver ? (
        <ExploreRouteDrawer
          selectedRiver={selectedRiver}
          sheetSnap={sheetSnap}
          setSheetSnap={setSheetSnap}
          bottomInset={bottomInset}
          availableHeight={mapFrameHeight}
          routeCount={selectedRouteCount}
          isSaved={isSaved}
          onClose={() => {
            setSheetSnap('half');
            onSelectSlug(null);
          }}
          onOpenRoute={() => {
            if (selectedRiver) {
              onOpenRoute(selectedRiver);
            }
          }}
          onOpenRiverRoutes={() => {
            if (selectedRiver) {
              onOpenRiverRoutes(selectedRiver);
            }
          }}
          onContributePhotos={onContributePhotos}
          onToggleSaved={onToggleSaved}
        />
      ) : null}
    </View>
  );
}
