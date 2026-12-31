import { LocationStorageNotice } from '../components/location-storage-notice';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useRiverGeometryQuery } from '../api/queries';
import { ExploreSearchBar } from '../components/explore-controls';
import {
  ActiveFilterStrip,
  countNonDefaultFilters,
  type ExploreFilters,
} from '../components/explore-filter-sheet';
import {
  ExploreRouteDrawer,
  sheetHeightValue,
  type MapSheetSnap,
} from '../components/explore-route-drawer';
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
import { riverGroupKeyForRoute, routeGroupMetaForRoute } from '../lib/route-groups';
import { spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import {
  type CallRecovery,
  callFilterLabel,
  filterButtonLabel, QuickCalls,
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
  nationwide,
  searchQuery,
  searchArea, onRemoveFilter, onResetFilters, hasRadius,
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
  refreshNotice,
  onFilterPress, onCallChange,
  onContributePhotos,
  onOpenRiverRoutes,
  onOpenRoute,
  onPrepareRoute,
  onSearchChange,
  onSelectSlug,
  onToggleSaved,
  isSaved,
}: {
  preferenceNotice: ReactNode;
  scopeControl: ReactNode;
  callRecovery: CallRecovery | null;
  activeFilterCount: number;
  filters: ExploreFilters;
  nationwide: boolean;
  searchQuery: string;
  searchArea: ReactNode;
  onResetFilters: () => void;
  hasRadius: boolean;
  onRemoveFilter: (key: keyof ExploreFilters) => void;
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
  refreshNotice: ReactNode;
  onFilterPress: () => void;
  onCallChange: (status: ExploreFilters['status']) => void;
  onContributePhotos: (slug: string) => void;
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
  const [sheetSnap, setSheetSnap] = useState<MapSheetSnap>('peek');
  const [collapsedHeight, setCollapsedHeight] = useState(136);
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
  const groupedResults = useMemo(() => dedupeExploreRoutes(results), [results]);
  const routeTotal = results.length + (results.length === 1 ? ' route' : ' routes');
  const riverCount = useMemo(() => new Set(groupedResults.map(riverGroupKeyForRoute)).size, [groupedResults]);
  const riverTotal = riverCount + (riverCount === 1 ? ' river' : ' rivers');
  const resultLabel = callRecovery
    ? '0 ' + callRecovery.label + ' · ' + callRecovery.count + (callRecovery.count === 1 ? ' other route' : ' other routes')
    : callFilterLabel(filters.status) + ' · ' + routeTotal + ' · ' + riverTotal;
  const calls = <QuickCalls status={filters.status} onChange={onCallChange}
    onReset={activeFilterCount > (filters.status === 'any' ? 0 : 1) ? onResetFilters : undefined} />;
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
    setSheetSnap('peek');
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
  const trayHeight = selectedRiver ? sheetHeightValue(sheetSnap, mapFrameHeight, collapsedHeight) : 0;
  useEffect(() => {
    if (!isFocused || !selectedSlug || viewMode !== 'map') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheetSnap === 'full') setSheetSnap('peek');
      else onSelectSlug(null);
      return true;
    });
    return () => listener.remove();
  }, [isFocused, selectedSlug, viewMode, sheetSnap, onSelectSlug]);
  const hasCustomFilters = countNonDefaultFilters(filters) > 0;
  const userOutOfRange = Boolean(userLocation && !hasCustomFilters && !callRecovery);
  const filterFocusSignature = [
    nationwide,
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
  const cameraContext = `${filterFocusSignature}|${userLocation?.latitude ?? ''}|${userLocation?.longitude ?? ''}`;

  if (viewMode === 'list') {
    return (
      <ExploreListView
        hasRadius={hasRadius}
        locationReady={Boolean(userLocation)}
        preferenceNotice={preferenceNotice}
        scopeControl={scopeControl}
        locationControl={locationControl()}
        previewControl={previewControl}
        callRecovery={callRecovery}
        activeFilterCount={activeFilterCount}
        bottomInset={bottomInset}
        filters={filters}
        searchQuery={searchQuery}
        searchArea={searchArea}
        onRemoveFilter={onRemoveFilter}
        calls={calls}
        onSearchSubmit={onSearchSubmit}
        refreshNotice={refreshNotice}
        groupedResults={groupedResults}
        resultLabel={resultLabel}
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
          previewOpen={Boolean(selectedRiver) && sheetSnap === 'peek'}
          hasFilters={hasCustomFilters || nationwide}
          points={points}
          selectedId={selectedMapPointId}
          canonicalSpans={canonicalSpans}
          exploreTopInset={controlsHeight}
          locateRequest={locateRequest}
          onLocated={onLocated}
          selectedFocusBottomInset={selectedRiver ? trayHeight : dockHeight + spacing.md}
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
            onPress={() => {
              setSheetSnap('peek');
              requestAnimationFrame(() => mapRef.current?.focusSelected());
            }}>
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
        <View pointerEvents="box-none" style={styles.mapToolbar}>
          <View pointerEvents="box-none" style={styles.mapUnderSearchRow}>
            <Pressable
              style={[styles.mapFilterButton, styles.floating, activeFilterCount > 0 && styles.mapFilterButtonActive]}
              onPress={onFilterPress} accessibilityRole="button" accessibilityLabel={filterButtonLabel(activeFilterCount)}>
              <MaterialCommunityIcons name="tune-variant" color={activeFilterCount > 0 ? colors.onAccent : colors.accent} size={17} />
              <Text style={[styles.mapFilterButtonText, activeFilterCount > 0 && styles.mapFilterButtonTextActive]}>Filters</Text>
              {activeFilterCount > 0 && <View style={styles.mapFilterCount}>
                <Text style={styles.mapFilterCountText}>{activeFilterCount}</Text>
              </View>}
            </Pressable>
            {scopeControl}
            <ExploreViewToggle compact mode={viewMode} onChange={onViewModeChange} />
          </View>
          {calls}
          <ActiveFilterStrip filters={{ ...filters, status: 'any', distance: hasRadius ? 'any' : filters.distance }}
            onRemove={onRemoveFilter} locationReady={Boolean(userLocation)} />
        </View>
        </>}
      </View>
      {!results.length && (
        <EmptyPanel style={{ marginTop: spacing.md, maxHeight: scrollControls ? undefined : remainingHeight }}
          {...(scrollControls ? {} : { keyboardShouldPersistTaps: 'handled' as const })}>
          <View style={styles.fullMapEmptyCanvas}>
            <ExploreEmptyResults map callRecovery={callRecovery} query={filters.query} onClear={() => onSearchChange('')} onFilterPress={onFilterPress} />
            {userOutOfRange ? <Text style={styles.coverageBannerText}>Explore supported rivers or request a route near you.</Text> : null}
          </View>
        </EmptyPanel>
      )}
      </Controls>
      {!selectedRiver && <View pointerEvents="box-none" style={[styles.mapLocationDock, { bottom: spacing.md }]}
        onLayout={event => setDockHeight(Math.round(event.nativeEvent.layout.height))}>
        {previewControl}
        <View style={styles.locationRow} pointerEvents="box-none">
          <View style={styles.selectionLocation}>{locationControl(resultLabel)}</View>
          {results.length > 0 && <Pressable style={styles.mapFab}
            onPress={() => mapRef.current?.focusAll()} accessibilityRole="button" accessibilityLabel="Show all rivers">
            <MaterialCommunityIcons name="map-marker-multiple" color={colors.accent} size={20} />
          </Pressable>}
        </View>
      </View>}

      {selectedRiver ? (
        <ExploreRouteDrawer
          selectedRiver={selectedRiver}
          navigation={index < 0 ? undefined : {
            index, count: nearby.length,
            move: delta => onSelectSlug(nearby[(index + delta + nearby.length) % nearby.length]),
          }}
          sheetSnap={sheetSnap}
          collapsedHeight={collapsedHeight}
          onMeasure={setCollapsedHeight}
          outlineStatus={selectedCanonicalSpan ? null : selectedGeometryQuery.isFetching ? 'Loading route outline…' : 'Route outline unavailable'}
          setSheetSnap={setSheetSnap}
          bottomInset={bottomInset}
          availableHeight={mapFrameHeight}
          routeCount={selectedRouteCount}
          isSaved={isSaved}
          onClose={() => {
            setSheetSnap('peek');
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
