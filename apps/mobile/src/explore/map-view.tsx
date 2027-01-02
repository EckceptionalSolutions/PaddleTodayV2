import { LocationStorageNotice } from '../components/location-storage-notice';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useRiverGeometryQuery } from '../api/queries';
import { ExploreSearchBar } from '../components/explore-controls';
import {
  countNonDefaultFilters,
  type ExploreFilters,
} from '../components/explore-filter-sheet';
import { ExploreRoutePreview } from '../components/explore-route-preview';
import type { RoutePlotMapHandle, RoutePlotPoint } from '../components/route-plot-map';
import { ExploreRouteMap } from '../components/explore-route-map';
import type { StoredLocation } from '../lib/location';
import { endpointSnappedRouteCoordinates } from '../lib/river-geometry';
import {
  buildExploreMapPoints,
  dedupeExploreRoutes,
  nearbyRouteSlugs,
  routeSpanCoordinatesForRiver,
  type ExploreRiver,
} from '../lib/explore-map-model';
import type { ExploreViewportSnapshot } from '../lib/explore-camera';
import { routeGroupMetaForRoute } from '../lib/route-groups';
import { spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import {
  type CallRecovery,
  ExploreFilterButton,
  ExploreEmptyResults,
  ExploreViewToggle,
} from './result-controls';
import { ExploreListView } from './list-view';
import { createStyles } from './styles';

export function FullScreenExploreMap({
  preferenceNotice,
  callRecovery,
  filters,
  nationwide,
  searchQuery,
  searchArea,
  onSearchSubmit,
  viewMode,
  onViewModeChange,
  mapHeight,
  results,
  selectedRiver,
  selectedSlug,
  locationControl, previewControl, locateRequest, onLocated,
  bottomInset,
  topInset,
  userLocation,
  routeCounts,
  loadingRoutes,
  refreshNotice,
  onFilterPress,
  onOpenRiverRoutes,
  onOpenRoute,
  onPrepareRoute,
  onSearchChange,
  onSelectSlug,
  onToggleSaved,
  isSaved,
}: {
  preferenceNotice: ReactNode;
  callRecovery: CallRecovery | null;
  filters: ExploreFilters;
  nationwide: boolean;
  searchQuery: string;
  searchArea: ReactNode;
  onSearchSubmit: () => void;
  viewMode: 'map' | 'list';
  onViewModeChange: (mode: 'map' | 'list') => void;
  mapHeight: number;
  results: ExploreRiver[];
  selectedRiver: ExploreRiver | null;
  selectedSlug: string | null;
  locationControl: (summary?: string) => ReactNode;
  previewControl: ReactNode;
  locateRequest: number;
  onLocated: () => void;
  bottomInset: number;
  topInset: number;
  userLocation: StoredLocation | null;
  routeCounts: ReadonlyMap<string, number>;
  loadingRoutes: boolean;
  refreshNotice: ReactNode;
  onFilterPress: () => void;
  onOpenRiverRoutes: (route: ExploreRiver) => void;
  onOpenRoute: (route: ExploreRiver) => void;
  onPrepareRoute: (route: ExploreRiver) => void;
  onSearchChange: (query: string) => void;
  onSelectSlug: (slug: string | null) => void;
  onToggleSaved: (river: RiverSummaryApiItem) => void;
  isSaved: (slug: string) => boolean;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [previewHeight, setPreviewHeight] = useState(190);
  const [showFit, setShowFit] = useState(false);
  const revealFit = useCallback(() => setShowFit(true), []);
  const [dockHeight, setDockHeight] = useState(44);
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
  const individual = !!(filters.query.trim() || filters.firstPaddle || filters.maxDriveMinutes || filters.maxTotalMinutes);
  const groupedResults = useMemo(() => individual ? results : dedupeExploreRoutes(results), [individual, results]);
  const routeTotal = loadingRoutes ? 'Loading routes…'
    : callRecovery && filters.query.trim() && !filters.firstPaddle ? 'Filtered results'
    : results.length + (results.length === 1 ? ' route' : ' routes');
  const [anchorSlug, setAnchorSlug] = useState<string | null>(null);
  const selectedMapPointId = useMemo(
    () => selectedSlug ? points.find(point => point.routeSlug === selectedSlug)?.id ?? null : null,
    [points, selectedSlug]
  );
  const browseAnchor = selectedMapPointId ? anchorSlug : null;
  const nearby = useMemo(() => nearbyRouteSlugs(points, browseAnchor), [points, browseAnchor]);
  const index = selectedSlug ? nearby.indexOf(selectedSlug) : -1;
  const selectMapPoint = useCallback((point: RoutePlotPoint) => {
    const slug = points.find(candidate => candidate.id === point.id)?.routeSlug ?? null;
    setShowFit(true);
    setAnchorSlug(slug);
    onSelectSlug(slug);
  }, [onSelectSlug, points]);
  const selectedCanonicalSpan = useMemo(() => {
    if (!selectedRiver) return null;
    const span = routeSpanCoordinatesForRiver(selectedRiver);
    return endpointSnappedRouteCoordinates(selectedGeometryQuery.data, span);
  }, [selectedGeometryQuery.data, selectedRiver]);
  const canonicalSpans = useMemo(
    () => (selectedMapPointId && selectedCanonicalSpan ? new Map([[selectedMapPointId, selectedCanonicalSpan]]) : undefined),
    [selectedCanonicalSpan, selectedMapPointId]
  );
  useEffect(() => {
    if (!isFocused || !selectedSlug || viewMode !== 'map') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onSelectSlug(null);
      return true;
    });
    return () => listener.remove();
  }, [isFocused, selectedSlug, viewMode, onSelectSlug]);
  const hasCustomFilters = countNonDefaultFilters(filters) > 0;
  const userOutOfRange = Boolean(userLocation && !hasCustomFilters && !callRecovery);
  const filterFocusSignature = [
    nationwide,
    filters.query,
    filters.state,
    filters.firstPaddle, filters.difficulty,
    filters.routeType,
    filters.status,
    filters.rating,
    filters.paddleTime,
    filters.paddleLength,
    filters.distance,
    filters.camping,
    filters.sort, filters.maxDriveMinutes, filters.maxTotalMinutes,
  ].join('|');
  const cameraContext = `${filterFocusSignature}|${userLocation?.latitude ?? ''}|${userLocation?.longitude ?? ''}`;

  useEffect(() => setShowFit(false), [cameraContext]);

  if (viewMode === 'list') {
    return (
      <ExploreListView
        preferenceNotice={preferenceNotice}
        locationControl={locationControl()}
        previewControl={previewControl}
        callRecovery={callRecovery}
        bottomInset={bottomInset}
        filters={filters}
        searchQuery={searchQuery}
        searchArea={searchArea}
        onSearchSubmit={onSearchSubmit}
        loadingRoutes={loadingRoutes}
        refreshNotice={refreshNotice}
        groupedResults={groupedResults}
        resultLabel={routeTotal}
        routeCounts={routeCounts}
        topInset={topInset}
        onFilterPress={onFilterPress}
        onSearchChange={onSearchChange}
        onOpenRoute={onOpenRoute}
        onPrepareRoute={onPrepareRoute}
        onOpenRiverRoutes={onOpenRiverRoutes}
        onToggleSaved={onToggleSaved}
        onViewModeChange={onViewModeChange}
        isSaved={isSaved}
      />
    );
  }

  // A full-width Android ScrollView intercepts touches in the empty space
  // beside buttons. Only add scrolling when the controls need it.
  const controlsLimit = Math.max(60, mapFrameHeight - (selectedRiver ? 0 : dockHeight + 2 * spacing.md));
  // Keep the same search input mounted when a partially typed query has
  // zero matches. Let a tall empty state scroll in its own remaining space.
  const remainingHeight = controlsLimit - controlsHeight - spacing.md;
  const scrollControls = selectedRiver ? controlsHeight > controlsLimit : remainingHeight < 100;
  const Controls = scrollControls ? ScrollView : View;
  const EmptyPanel = scrollControls ? View : ScrollView;
  return (
    <View style={styles.fullMapScreen} onLayout={event => setMapFrameHeight(Math.round(event.nativeEvent.layout.height))}>
      <ExploreRouteMap
          mapRef={mapRef}
          viewportMemory={viewportMemory}
          cameraContext={cameraContext}
          selectedSlug={selectedSlug}
          onPanDrag={revealFit}
          hasFilters={hasCustomFilters || nationwide}
          points={points}
          selectedId={selectedMapPointId}
          canonicalSpans={canonicalSpans}
          exploreTopInset={controlsHeight}
          locateRequest={locateRequest}
          onLocated={onLocated}
          selectedFocusBottomInset={selectedRiver ? previewHeight : dockHeight + spacing.md}
          userLocation={userLocation}
          onSelectPoint={selectMapPoint}
          height={mapFrameHeight}
          showFooter={false}
          fullBleed
          clusterMarkers
          declutterScores
          dimUnselectedMarkers
          refitOnPointChanges={false}
        />
      {Platform.OS === 'ios' && topInset > 0 && (
        <View pointerEvents="none" style={[styles.mapStatusBar, { height: topInset }]} />
      )}
      <Controls style={[styles.fullMapTopControls, scrollControls && { maxHeight: controlsLimit }]}
        {...(scrollControls ? { keyboardShouldPersistTaps: 'handled' as const } : { pointerEvents: 'box-none' as const })}>
      <View pointerEvents="box-none" onLayout={event => setControlsHeight(Math.round(event.nativeEvent.layout.height))} style={{ paddingTop: topInset + spacing.md, gap: spacing.sm }}>
        {selectedRiver && refreshNotice}
        {selectedRiver ? <View pointerEvents="box-none" style={styles.selectionBar}>
          <View style={styles.selectionLocation}>{locationControl()}</View>
          <Pressable style={styles.mapFab} accessibilityRole="button" accessibilityLabel="Center selected route"
            onPress={() => mapRef.current?.focusSelected()}>
            <MaterialCommunityIcons name="fit-to-screen-outline" color={colors.accent} size={21} />
          </Pressable>
          <Pressable style={styles.mapFab} accessibilityRole="button" accessibilityLabel="View list" onPress={() => onViewModeChange('list')}>
            <MaterialCommunityIcons name="format-list-bulleted" color={colors.accent} size={21} />
          </Pressable>
        </View> : <>
        {preferenceNotice}
        <LocationStorageNotice />
        {refreshNotice}
        <ExploreSearchBar query={searchQuery} onQueryChange={onSearchChange} onSubmit={onSearchSubmit} />
        {searchArea}
        <View pointerEvents="box-none" style={styles.mapUnderSearchRow}>
          <ExploreFilterButton filters={filters} onPress={onFilterPress} floating />
          <ExploreViewToggle compact mode={viewMode} onChange={onViewModeChange} />
        </View>
        </>}
      </View>
      {!loadingRoutes && !results.length && (
        <EmptyPanel style={{ marginTop: spacing.md, maxHeight: scrollControls ? undefined : remainingHeight }}
          {...(scrollControls ? {} : { keyboardShouldPersistTaps: 'handled' as const })}>
          <View style={styles.fullMapEmptyCanvas}>
            <ExploreEmptyResults firstPaddle={filters.firstPaddle} map callRecovery={callRecovery} query={filters.query} onClear={() => onSearchChange('')} onFilterPress={onFilterPress} />
            {userOutOfRange ? <Text style={styles.coverageBannerText}>Explore supported rivers or request a route near you.</Text> : null}
          </View>
        </EmptyPanel>
      )}
      </Controls>
      {!selectedRiver && <View pointerEvents="box-none" style={[styles.mapLocationDock, { bottom: spacing.md }]}
        onLayout={event => setDockHeight(Math.round(event.nativeEvent.layout.height))}>
        {previewControl}
        <View style={styles.locationRow} pointerEvents="box-none">
          <View style={styles.selectionLocation}>{locationControl(routeTotal)}</View>
          {showFit && results.length > 0 && <Pressable style={styles.mapFab}
            onPress={() => { setShowFit(false); mapRef.current?.focusAll(); }} accessibilityRole="button" accessibilityLabel="Show all rivers">
            <MaterialCommunityIcons name="map-marker-multiple" color={colors.accent} size={20} />
          </Pressable>}
        </View>
      </View>}

      {selectedRiver ? (
        <ExploreRoutePreview
          selectedRiver={selectedRiver}
          navigation={index < 0 ? undefined : {
            index, count: nearby.length,
            move: delta => onSelectSlug(nearby[(index + delta + nearby.length) % nearby.length]),
          }}
          onMeasure={setPreviewHeight}
          outlineStatus={selectedCanonicalSpan ? null : selectedGeometryQuery.isFetching ? 'Loading route outline…' : 'Route outline unavailable'}
          availableHeight={mapFrameHeight}
          routeCount={selectedRouteCount}
          onClose={() => onSelectSlug(null)}
          onOpenRoute={() => onOpenRoute(selectedRiver)}
          onOpenRiverRoutes={() => onOpenRiverRoutes(selectedRiver)}
        />
      ) : null}
    </View>
  );
}
