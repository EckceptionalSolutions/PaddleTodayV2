import { darkMapStyle } from '../theme/native-map-style';
import type { default as NativeMapView } from 'react-native-maps';
import { useIsFocused } from '@react-navigation/native';
import { distanceMiles } from '@paddletoday/api-contract';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { clusterFocusRegion, isMapCluster, mapViewportPoints, mapScoreLayout, type MapViewport } from '../lib/map-viewport';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { androidMarkerImage, androidUserMarkerImage } from '../lib/android-map-marker-images';
import { mapMarkerBatch } from '../lib/map-marker-batch';
import {
  finiteSpanCoordinates,
  getBounds,
  isFinitePoint,
  markerTextForPoint,
  markerAccessibilityLabelForPoint,
  nativeMarkerLabelsForPoint,
  projectPoint,
  projectPointNumber,
  routeSpanSegments,
  shouldShowProjectedScoreMarkers,
  shouldShowScoreMarkers,
  toneForRating,
  legendItemsForPoints,
  type RoutePlotPoint,
  type RouteSpanCoordinate,
} from './route-plot-map-model';

declare const require: <T = unknown>(moduleName: string) => T;

const SELECTED_MARKER_COLOR = '#2563EB';
const ROUTE_SPAN_COLOR = '#2563EB';
const EMPTY_SPANS: RouteSpanCoordinate[][] = [];

export type { RoutePlotPoint, RouteSpanCoordinate } from './route-plot-map-model';

export interface RoutePlotMapHandle {
  focusSelected: () => void;
  focusAll: () => void;
  focusUserArea: () => void;
}

export const RoutePlotMap = forwardRef<RoutePlotMapHandle, {
  points: RoutePlotPoint[];
  onReady?: () => void;
  initialViewport?: MapViewport;
  onViewportChange?: (viewport: MapViewport) => void;
  selectedId?: string | null;
  userLocation?: { latitude: number; longitude: number; label?: string | null } | null;
  backgroundSpanCoordinates?: RouteSpanCoordinate[] | null;
  backgroundSpanSegments?: RouteSpanCoordinate[][];
  canonicalSpans?: ReadonlyMap<string, RouteSpanCoordinate[]>;
  onSelectPoint?: (point: RoutePlotPoint) => void;
  onViewSelected?: (point: RoutePlotPoint) => void;
  onZoomLevelChange?: (zoomLevel: number) => void;
  height?: number;
  showFooter?: boolean;
  showAllControl?: boolean;
  interactive?: boolean;
  fullBleed?: boolean;
  markerMode?: 'score' | 'pin';
  fitToAllOnReady?: boolean;
  fitToAllEdgePadding?: number;
  fitToSelectedOnReady?: boolean;
  focusOnSelect?: boolean;
  selectedFocusBottomInset?: number;
  refitOnPointChanges?: boolean;
  clusterMarkers?: boolean;
  declutterScores?: boolean;
  dimUnselectedMarkers?: boolean;
}>(function RoutePlotMap({
  points,
  onReady,
  initialViewport,
  onViewportChange,
  selectedId,
  userLocation,
  backgroundSpanCoordinates,
  backgroundSpanSegments = EMPTY_SPANS,
  canonicalSpans,
  onSelectPoint,
  onViewSelected,
  onZoomLevelChange,
  height = 290,
  showFooter = true,
  showAllControl = false,
  interactive = true,
  fullBleed = false,
  markerMode = 'score',
  fitToAllOnReady = false,
  fitToAllEdgePadding,
  fitToSelectedOnReady = false,
  focusOnSelect = false,
  selectedFocusBottomInset = 0,
  refitOnPointChanges = true,
  clusterMarkers = false,
  declutterScores = false,
  dimUnselectedMarkers = true,
}, ref) {
  const { colors, colorScheme } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const backgroundSpans = useMemo(() => {
    const span = finiteSpanCoordinates(backgroundSpanCoordinates);
    return [
      ...(span.length >= 2 ? [span] : []),
      ...backgroundSpanSegments.map(finiteSpanCoordinates).filter((segment) => segment.length >= 2),
    ];
  }, [backgroundSpanCoordinates, backgroundSpanSegments]);
  const boundsSpans = refitOnPointChanges ? canonicalSpans : undefined;
  const bounds = useMemo(
    () => getBounds(points, userLocation, backgroundSpans.flat(), boundsSpans),
    [points, userLocation, backgroundSpans, boundsSpans]
  );
  const visiblePoints = useMemo(() => points.filter(isFinitePoint), [points]);
  const nativeMarkerPoints = useMemo(
    () => [...visiblePoints].sort(compareMapPointIds),
    [visiblePoints]
  );
  const selectedPoint = useMemo(
    () => visiblePoints.find((point) => point.id === selectedId) ?? visiblePoints[0] ?? null,
    [selectedId, visiblePoints]
  );
  const selectedSpans = useMemo(
    () => (selectedId && selectedPoint ? routeSpanSegments(selectedPoint, canonicalSpans) : []),
    [canonicalSpans, selectedId, selectedPoint]
  );
  const nativeMaps = getNativeMaps();
  const mapRef = useRef<NativeMapView | null>(null);
  const previousPointSignatureRef = useRef<string | null>(null);
  const didFitAllOnReadyRef = useRef(false);
  const initialRegion = initialViewport ?? regionFromBounds(bounds);
  // Route geometry can arrive after the summary markers. Updating that overlay
  // should not change the user's camera position.
  const pointSignature = useMemo(() => nativeMarkerPoints.map(mapPointSignature).join('|'), [nativeMarkerPoints]);
  const hasUserLocation = Boolean(
    userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude)
  );
  const nativeUserLocation = hasUserLocation ? userLocation : null;
  const nativeUserImage = androidUserMarkerImage();
  const [regionDelta, setRegionDelta] = useState<MapViewport>(initialRegion);
  const { width: windowWidth } = useWindowDimensions();
  const [mapWidth, setMapWidth] = useState(windowWidth);
  const [clusterChoices, setClusterChoices] = useState<RoutePlotPoint[] | null>(null);
  // Explore keeps individual score markers at local zoom. At wider zoom levels
  // the grid replaces overlapping routes before the native map attaches its markers.
  const clustering = clusterMarkers && (!declutterScores || regionDelta.longitudeDelta >= 12);
  const markerPoints = useMemo(
    () => clustering ? mapViewportPoints(nativeMarkerPoints, regionDelta, mapWidth, height) : nativeMarkerPoints,
    [clustering, nativeMarkerPoints, regionDelta, mapWidth, height]
  );
  const scoreLayout = useMemo(
    () => declutterScores ? mapScoreLayout(markerPoints, regionDelta, mapWidth, height, selectedId) : null,
    [declutterScores, markerPoints, regionDelta, mapWidth, height, selectedId]
  );
  const viewportPoints = scoreLayout?.points ?? markerPoints;
  // Retain a selected marker even when its location is inside a cluster. The
  // cluster itself stays unchanged when opening/closing the preview.
  const renderedMarkerPoints = useMemo(() => {
    if (clustering && selectedPoint && selectedPoint.id === selectedId && !viewportPoints.some((point) => point.id === selectedId)) {
      return [...viewportPoints, selectedPoint];
    }
    return viewportPoints;
  }, [clustering, selectedId, selectedPoint, viewportPoints]);
  const isFocused = useIsFocused();
  const [nativeReady, setNativeReady] = useState(false);
  const [nativeMarkerLimit, setNativeMarkerLimit] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android' || !nativeReady || !isFocused || nativeMarkerLimit >= renderedMarkerPoints.length) return;
    // Let the SDK attach its surface first, then yield between small marker
    // commits. A nationwide view must not monopolize the Android UI thread.
    const frame = requestAnimationFrame(() => setNativeMarkerLimit(limit => Math.min(limit + 32, renderedMarkerPoints.length)));
    return () => cancelAnimationFrame(frame);
  }, [isFocused, nativeReady, nativeMarkerLimit, renderedMarkerPoints.length]);
  const scheduledMarkerPoints = useMemo(() => Platform.OS === 'android'
    ? mapMarkerBatch(renderedMarkerPoints, nativeMarkerLimit, selectedId) : renderedMarkerPoints,
  [renderedMarkerPoints, nativeMarkerLimit, selectedId]);
  const handleNativeMapReady = useCallback(() => {
    if (Platform.OS === 'android') setNativeReady(true);
    onReady?.();
  }, [onReady]);
  const showScoreMarkers = shouldShowScoreMarkers(regionDelta.latitudeDelta, visiblePoints.length);
  const selectPointRef = useRef(selectPoint);
  selectPointRef.current = selectPoint;
  const handleSelectPoint = useCallback((point: RoutePlotPoint) => selectPointRef.current(point), []);

  function focusSelected() {
    if (!nativeMaps || !selectedPoint) {
      return;
    }

    const selectedCoordinates = selectedSpans.flat();
    if (selectedCoordinates.length >= 2) {
      mapRef.current?.fitToCoordinates?.(selectedCoordinates, {
        animated: true,
        edgePadding: mapEdgePadding(height, showFooter, 'selected', selectedFocusBottomInset),
      });
      return;
    }

    mapRef.current?.animateToRegion?.(regionAroundPoint(selectedPoint, selectedFocusBottomInset, height), 260);
  }

  function selectPoint(point: RoutePlotPoint) {
    if (!interactive) return;
    if (isMapCluster(point)) {
      if (regionDelta.longitudeDelta <= 0.005) setClusterChoices(point.members);
      else mapRef.current?.animateToRegion?.(clusterFocusRegion(point, regionDelta), 260);
      return;
    }
    onSelectPoint?.(point);
    if (!focusOnSelect || !nativeMaps) {
      return;
    }

    const pointSpans = routeSpanSegments(point, canonicalSpans);
    const pointCoordinates = pointSpans.flat();
    if (pointCoordinates.length >= 2) {
      mapRef.current?.fitToCoordinates?.(pointCoordinates, {
        animated: true,
        edgePadding: mapEdgePadding(height, showFooter, 'selected', selectedFocusBottomInset),
      });
      return;
    }

    mapRef.current?.animateToRegion?.(regionAroundPoint(point, selectedFocusBottomInset, height), 260);
  }

  function focusAll() {
    if (!nativeMaps || visiblePoints.length === 0) {
      return;
    }

    const coordinates = [
      ...backgroundSpans.flat(),
      ...visiblePoints.flatMap((point) => routeSpanSegments(point, canonicalSpans).flat()),
    ];

    if (userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude)) {
      coordinates.push({ latitude: userLocation.latitude, longitude: userLocation.longitude });
    }

    mapRef.current?.fitToCoordinates?.(coordinates, {
      animated: true,
      edgePadding: mapEdgePadding(height, showFooter, 'all', 0, fitToAllEdgePadding),
    });
  }

  function focusUserArea() {
    if (!nativeMaps) {
      return;
    }

    if (!userLocation || !Number.isFinite(userLocation.latitude) || !Number.isFinite(userLocation.longitude)) {
      focusAll();
      return;
    }

    const nearbyPoints = visiblePoints
      .map((point) => ({
        point,
        miles: distanceMiles(userLocation.latitude, userLocation.longitude, point.latitude, point.longitude),
      }))
      .sort((left, right) => left.miles - right.miles)
      .slice(0, 12)
      .map(({ point }) => point);

    const coordinates = [
      { latitude: userLocation.latitude, longitude: userLocation.longitude },
      ...nearbyPoints.map((point) => ({ latitude: point.latitude, longitude: point.longitude })),
    ];

    if (coordinates.length === 1) {
      mapRef.current?.animateToRegion?.(
        {
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
          latitudeDelta: 2.6,
          longitudeDelta: 2.6,
        },
        260
      );
      return;
    }

    mapRef.current?.fitToCoordinates?.(coordinates, {
      animated: true,
      edgePadding: mapEdgePadding(height, showFooter, 'user'),
    });
  }

  useImperativeHandle(ref, () => ({ focusSelected, focusAll, focusUserArea }), [canonicalSpans, fitToAllEdgePadding, height, selectedFocusBottomInset, selectedPoint, nativeMaps, visiblePoints, userLocation, showFooter]);

  useEffect(() => {
    if (!nativeMaps) onReady?.();
  }, [nativeMaps, onReady]);

  useEffect(() => {
    const previousPointSignature = previousPointSignatureRef.current;
    previousPointSignatureRef.current = pointSignature;

    if (!refitOnPointChanges || !nativeMaps || selectedId || !previousPointSignature || previousPointSignature === pointSignature) {
      return;
    }

    focusAll();
  }, [nativeMaps, pointSignature, refitOnPointChanges, selectedId, userLocation]);

  useEffect(() => {
    if (!fitToAllOnReady) {
      didFitAllOnReadyRef.current = false;
      return;
    }

    if (didFitAllOnReadyRef.current || !nativeMaps || visiblePoints.length === 0) {
      return;
    }

    didFitAllOnReadyRef.current = true;
    const timeout = setTimeout(() => focusAll(), 120);
    return () => clearTimeout(timeout);
  }, [fitToAllOnReady, nativeMaps, visiblePoints.length]);

  useEffect(() => {
    if (!fitToSelectedOnReady || !selectedId || !nativeMaps || !selectedPoint) {
      return;
    }

    const timeout = setTimeout(() => focusSelected(), 120);
    return () => clearTimeout(timeout);
  }, [fitToSelectedOnReady, height, nativeMaps, pointSignature, selectedId, selectedPoint, showFooter]);

  if (nativeMaps && visiblePoints.length > 0) {
    const MapView = nativeMaps.default;
    const Marker = nativeMaps.Marker;
    const Polyline = nativeMaps.Polyline;

    return (
      <View
        style={[styles.shell, fullBleed ? styles.fullBleedShell : null]}
        // MKMapView is a UIView, not RCTView. React Native 0.81's legacy
        // pointerEvents="auto" setter falls through to disabling that view.
        // Keep hit testing on the React Native wrapper so iOS map gestures work.
        pointerEvents={interactive ? 'auto' : 'none'}
        accessibilityElementsHidden={!interactive}
        importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'}
        onLayout={(event) => setMapWidth(event.nativeEvent.layout.width)}
      >
        <MapView
          userInterfaceStyle={colorScheme}
          customMapStyle={colorScheme === 'dark' ? darkMapStyle : []}
          ref={mapRef}
          scrollEnabled={interactive}
          zoomEnabled={interactive}
          style={[styles.nativeMap, { height }]}
          initialRegion={initialRegion}
          onMapReady={handleNativeMapReady}
          moveOnMarkerPress={false}
          // Region-based screen placement assumes a north-up, flat map.
          rotateEnabled={interactive && !declutterScores}
          pitchEnabled={interactive && !declutterScores}
          onRegionChangeComplete={(region) => {
            onViewportChange?.(region);
            onZoomLevelChange?.(Math.log2(360 / Math.max(region.longitudeDelta, 0.0001)));
            setRegionDelta((current) => {
              if (
                Math.abs(current.latitude - region.latitude) < region.latitudeDelta * 0.01 &&
                Math.abs(current.longitude - region.longitude) < region.longitudeDelta * 0.01 &&
                Math.abs(current.latitudeDelta - region.latitudeDelta) < region.latitudeDelta * 0.01 &&
                Math.abs(current.longitudeDelta - region.longitudeDelta) < region.longitudeDelta * 0.01
              ) {
                return current;
              }

              return region;
            });
          }}
          showsUserLocation={false}
          showsCompass
          showsScale
          toolbarEnabled={false}
        >
          {nativeUserLocation ? (
            <Marker
              coordinate={{ latitude: nativeUserLocation.latitude, longitude: nativeUserLocation.longitude }}
              title={nativeUserLocation.label ?? 'Current location'}
              accessibilityLabel={nativeUserLocation.label ?? 'Current location'}
              accessible
              image={nativeUserImage}
              tracksViewChanges={Platform.OS !== 'android'}
              zIndex={999}
            >
              {nativeUserImage === undefined ? <View style={styles.nativeUserMarker} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <View style={styles.nativeUserMarkerDot} />
              </View> : null}
            </Marker>
          ) : null}

          {backgroundSpans.map((span, index) => (
            <Polyline
              key={`background-span-${index}`}
              coordinates={span}
              strokeColor="rgba(37, 99, 235, 0.28)"
              strokeWidth={4}
              lineCap="round"
              lineJoin="round"
              zIndex={0}
            />
          ))}

          {selectedSpans.map((span, index) => span.length >= 2 ? (
            <Polyline
              key={`selected-span-${index}`}
              coordinates={span}
              strokeColor={ROUTE_SPAN_COLOR}
              strokeWidth={5}
              lineCap="round"
              lineJoin="round"
              zIndex={0}
            />
          ) : null)}

          {scheduledMarkerPoints.map((point) => {
            const selected = point.id === selectedId;
            const dimmed = dimUnselectedMarkers && Boolean(selectedId && !selected);
            const showScore = isMapCluster(point) || selected || (scoreLayout ? scoreLayout.scoreIds.has(point.id) : showScoreMarkers);
            if (markerMode === 'pin') {
              const pinColor = pinColorForPoint(point, selected, colors);

              return (
                <Marker
                  key={point.id}
                  coordinate={{ latitude: point.latitude, longitude: point.longitude }}
                  {...nativeMarkerLabelsForPoint(point, selected, Platform.OS)}
                  accessible
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: !interactive }}
                  onPress={() => selectPoint(point)}
                  zIndex={selected ? 10 : 1}
                  pinColor={pinColor}
                  tracksViewChanges={false}
                />
              );
            }

            return (
              <NativeScoreMarker
                key={point.id}
                point={point}
                selected={selected}
                dimmed={dimmed}
                showScore={showScore}
                onSelect={handleSelectPoint}
              />
            );
          })}

        </MapView>

        <Modal visible={Boolean(clusterChoices)} transparent animationType="fade" onRequestClose={() => setClusterChoices(null)}>
          <View style={styles.clusterBackdrop}>
            <View style={styles.clusterSheet} accessibilityViewIsModal>
              <Text style={styles.footerTitle}>Choose a map location</Text>
              <Pressable onPress={() => setClusterChoices(null)} accessibilityRole="button" accessibilityLabel="Close map locations" style={styles.clusterChoice}>
                <Text style={styles.showAllButtonText}>Close</Text>
              </Pressable>
              <FlatList
                data={clusterChoices ?? []}
                keyExtractor={(point) => point.id}
                renderItem={({ item }) => (
                  <Pressable style={styles.clusterChoice} accessibilityRole="button"
                    accessibilityLabel={markerAccessibilityLabelForPoint(item, item.id === selectedId)}
                    accessibilityState={{ selected: item.id === selectedId }}
                    onPress={() => { setClusterChoices(null); selectPoint(item); }}>
                    <Text style={styles.footerTitle}>{item.label}</Text>
                    <Text style={styles.footerMeta}>{item.markerAccessibilityLabel ?? item.meta}</Text>
                  </Pressable>
                )}
              />
            </View>
          </View>
        </Modal>

        {showAllControl && interactive ? <ShowAllButton onPress={focusAll} mapHeight={height} /> : null}
        {showFooter ? (
          <MapFooter
            points={visiblePoints}
            selectedPoint={selectedPoint}
            onViewSelected={onViewSelected}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.shell, fullBleed ? styles.fullBleedShell : null]}>
      <View style={[styles.mapCanvas, { height }]}>
        <View style={styles.gridLineHorizontal} />
        <View style={styles.gridLineVertical} />
        <View style={styles.riverRibbonOne} />
        <View style={styles.riverRibbonTwo} />

        {userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude) ? (
          <View
            style={[
              styles.userMarker,
              projectPoint(userLocation.latitude, userLocation.longitude, bounds),
            ]}
          >
            <View style={styles.userMarkerDot} />
          </View>
        ) : null}

        {backgroundSpans.map((span, index) => (
          <ProjectedRouteSpan key={`background-span-${index}`} coordinates={span} bounds={bounds} tone="background" />
        ))}
        {selectedSpans.map((span, index) => (
          span.length >= 2
            ? <ProjectedRouteSpan key={`selected-span-${index}`} coordinates={span} bounds={bounds} tone="selected" />
            : null
        ))}

        {visiblePoints.map((point) => {
          const selected = point.id === selectedId;
          const dimmed = dimUnselectedMarkers && Boolean(selectedId && !selected);
          const showScore = selected || shouldShowProjectedScoreMarkers(bounds, visiblePoints.length);
          return (
            <Pressable
              key={point.id}
              style={[
                styles.markerTarget,
                projectPoint(point.latitude, point.longitude, bounds),
              ]}
              disabled={!interactive}
              onPress={() => selectPoint(point)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={markerAccessibilityLabelForPoint(point, selected)}
              accessibilityState={{ selected, disabled: !interactive }}
            >
              {selected ? <View style={styles.markerSelectedRing} /> : null}
              <View
                style={[
                  showScore ? styles.marker : styles.dotMarker,
                  dimmed ? styles.markerDimmed : null,
                  toneForRating(point.rating, colors),
                  selected ? styles.markerSelectedTone : null,
                ]}
              >
                {showScore ? (
                  <Text style={[styles.markerText, selected ? styles.markerTextSelected : null]}>
                    {markerTextForPoint(point)}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}

      </View>

      {showAllControl && interactive ? <ShowAllButton onPress={focusAll} mapHeight={height} /> : null}
      {showFooter ? (
        <MapFooter
          points={visiblePoints}
          selectedPoint={selectedPoint}
          onViewSelected={onViewSelected}
        />
      ) : null}
    </View>
  );
});

// Keep native snapshot tracking local to the markers whose appearance changed.
// Switching between selected routes should not re-snapshot the entire map.
const NativeScoreMarker = memo(function NativeScoreMarker({
  point, selected, dimmed, showScore, onSelect,
}: {
  point: RoutePlotPoint;
  selected: boolean;
  dimmed: boolean;
  showScore: boolean;
  onSelect: (point: RoutePlotPoint) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const markerRef = useRef<import('react-native-maps').MapMarker | null>(null);
  const image = Platform.OS === 'android' && !selected
    ? androidMarkerImage(point.rating, showScore ? markerTextForPoint(point) : 'dot') : undefined;
  const [tracking, setTracking] = useState(Platform.OS !== 'android');
  useEffect(() => {
    if (Platform.OS === 'android') {
      if (image !== undefined) return;
      // Fabric layout snapshots the initial view. Refresh a changed badge once
      // after its children commit instead of redrawing it every 40ms for 450ms.
      let second = 0;
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => markerRef.current?.redraw());
      });
      return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
    }
    setTracking(true);
    const timeout = setTimeout(() => setTracking(false), 450);
    return () => clearTimeout(timeout);
  }, [colors, image, selected, dimmed, showScore, point.score, point.rating, point.markerLabel]);
  const Marker = getNativeMaps()!.Marker;
  // Reuse SDK images for ordinary Android dots and score badges. A selected
  // marker and unusual labels retain the custom view and selection border.
  if (image !== undefined) {
    return <Marker
      coordinate={{ latitude: point.latitude, longitude: point.longitude }}
      {...nativeMarkerLabelsForPoint(point, false, Platform.OS)}
      image={image}
      opacity={dimmed ? 0.58 : 1}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={false}
      onPress={() => onSelect(point)}
      zIndex={showScore ? 3 : 1}
      accessible accessibilityRole="button" accessibilityState={{ selected: false }}
    />;
  }
  return (
    <Marker
      ref={markerRef}
      coordinate={{ latitude: point.latitude, longitude: point.longitude }}
      {...nativeMarkerLabelsForPoint(point, selected, Platform.OS)}
      onPress={() => onSelect(point)}
      zIndex={selected ? 10 : showScore ? 3 : 1}
      anchor={{ x: 0.5, y: 0.5 }}
      centerOffset={{ x: 0, y: 0 }}
      tracksViewChanges={tracking}
      accessible
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <View style={styles.nativeMarkerFrame} collapsable={false}
        accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={[
          styles.nativeMarker,
          showScore ? styles.nativeScoreMarker : styles.nativeDotMarker,
          dimmed ? styles.nativeMarkerDimmed : null,
          selected ? styles.nativeMarkerSelected : null,
          toneForRating(point.rating, colors),
          selected ? styles.nativeMarkerSelectedTone : null,
          isMapCluster(point) ? styles.nativeClusterMarker : null,
        ]} collapsable={false}>
          {showScore ? <Text style={styles.nativeMarkerText} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit>{markerTextForPoint(point)}</Text> : null}
        </View>
      </View>
    </Marker>
  );
});

function getNativeMaps(): typeof import('react-native-maps') | null {
  if (Platform.OS === 'web') {
    return null;
  }

  return require<typeof import('react-native-maps')>('react-native-maps');
}

function ShowAllButton({ onPress, mapHeight }: { onPress: () => void; mapHeight: number }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={[styles.showAllButton, { top: Math.max(spacing.sm, mapHeight - spacing.sm - 48) }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Show all routes on map"
    >
      <Text style={styles.showAllButtonText}>Show all</Text>
    </Pressable>
  );
}

function MapFooter({
  points,
  selectedPoint,
  onViewSelected,
}: {
  points: RoutePlotPoint[];
  selectedPoint: RoutePlotPoint | null;
  onViewSelected?: (point: RoutePlotPoint) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const legendItems = legendItemsForPoints(points, colors);

  return (
    <View style={styles.footer}>
      <View style={styles.footerCopy}>
        <Text style={styles.footerLabel}>Map view</Text>
        <Text style={styles.footerTitle} numberOfLines={1}>
          {selectedPoint?.label ?? 'No routes to show'}
        </Text>
        {selectedPoint?.meta ? (
          <Text style={styles.footerMeta} numberOfLines={1}>
            {selectedPoint.meta}
          </Text>
        ) : null}
      </View>
      <View style={styles.footerActions}>
        <View style={styles.legend}>
          {legendItems.map((item) => (
            <LegendDot key={item.label} color={item.color} label={item.label} />
          ))}
        </View>
        {selectedPoint && onViewSelected ? (
          <Pressable
            style={styles.viewCardButton}
            onPress={() => onViewSelected(selectedPoint)}
            accessibilityRole="button"
            accessibilityLabel={`View card for ${selectedPoint.label}`}
          >
            <Text style={styles.viewCardButtonText}>View card</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}



function LegendDot({ color, label }: { color: string; label: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function ProjectedRouteSpan({
  coordinates,
  bounds,
  tone,
}: {
  coordinates: RouteSpanCoordinate[];
  bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number };
  tone: 'background' | 'selected';
}) {
  const styles = useThemedStyles(createStyles);
  const projected = coordinates.map((point) => projectPointNumber(point.latitude, point.longitude, bounds));
  const left = Math.min(...projected.map((point) => point.left));
  const right = Math.max(...projected.map((point) => point.left));
  const top = Math.min(...projected.map((point) => point.top));
  const bottom = Math.max(...projected.map((point) => point.top));

  return (
    <View
      pointerEvents="none"
      style={[
        tone === 'selected' ? styles.projectedRouteSpanSelected : styles.projectedRouteSpanBackground,
        {
          left: `${left}%`,
          top: `${top}%`,
          width: `${Math.max(right - left, 3)}%`,
          height: `${Math.max(bottom - top, 3)}%`,
        },
      ]}
    />
  );
}

function compareMapPointIds(left: RoutePlotPoint, right: RoutePlotPoint) {
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function mapPointSignature(point: RoutePlotPoint) {
  const spanSignature = routeSpanSegments(point)
    .map((span) => span
      .map((coordinate) => `${coordinate.latitude.toFixed(4)},${coordinate.longitude.toFixed(4)}`)
      .join(';'))
    .join('/');

  return `${point.id}:${point.latitude.toFixed(4)},${point.longitude.toFixed(4)}:${spanSignature}`;
}

function regionFromBounds(bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number }) {
  const latitudeDelta = Math.max(bounds.maxLat - bounds.minLat, 0.12);
  const longitudeDelta = Math.max(bounds.maxLon - bounds.minLon, 0.12);

  return {
    latitude: (bounds.minLat + bounds.maxLat) / 2,
    longitude: (bounds.minLon + bounds.maxLon) / 2,
    latitudeDelta,
    longitudeDelta,
  };
}

function regionAroundPoint(point: RoutePlotPoint, bottomInset = 0, height = 0) {
  const latitudeDelta = 0.35;
  return {
    latitude: point.latitude + latitudeDelta * Math.min(Math.max(bottomInset / Math.max(height, 1), 0), 0.32),
    longitude: point.longitude,
    latitudeDelta,
    longitudeDelta: 0.35,
  };
}

function mapEdgePadding(
  height: number,
  showFooter: boolean,
  mode: 'selected' | 'all' | 'user',
  selectedFocusBottomInset = 0,
  fitToAllEdgePadding?: number
) {
  if (mode === 'all' && fitToAllEdgePadding !== undefined) {
    const padding = Math.max(0, fitToAllEdgePadding);
    return { top: padding, right: padding, bottom: padding, left: padding };
  }

  const compact = height <= 230;

  if (compact) {
    return {
      top: mode === 'user' ? 40 : 32,
      right: 34,
      bottom: (showFooter ? 92 : 32) + (mode === 'selected' ? selectedFocusBottomInset : 0),
      left: 34,
    };
  }

  return {
    top: mode === 'user' ? 108 : mode === 'selected' ? 96 : 88,
    right: mode === 'user' ? 74 : mode === 'selected' ? 72 : 64,
    bottom: (showFooter ? (mode === 'all' ? 140 : 150) : 64) + (mode === 'selected' ? selectedFocusBottomInset : 0),
    left: mode === 'user' ? 74 : mode === 'selected' ? 72 : 64,
  };
}

function pinColorForPoint(point: RoutePlotPoint, selected: boolean, colors: AppColors) {
  if (selected) {
    return SELECTED_MARKER_COLOR;
  }

  return toneForRating(point.rating, colors).backgroundColor;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  clusterBackdrop: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0,0,0,0.4)' },
  clusterSheet: { maxHeight: '75%', padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surfaceStrong },
  clusterChoice: { minHeight: 48, justifyContent: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  nativeClusterMarker: { backgroundColor: colors.accent, minWidth: 42, height: 36, borderRadius: 18 },
  shell: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  fullBleedShell: {
    borderRadius: 0,
    borderWidth: 0,
  },
  nativeMap: {
    width: '100%',
  },
  // Android captures custom markers into a bitmap. A fixed root frame avoids
  // reusing a narrow dot snapshot when a wider score badge appears.
  nativeMarkerFrame: {
    width: 48, height: 48, alignItems: 'center', justifyContent: 'center',
  },
  nativeMarker: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surfaceStrong,
  },
  nativeScoreMarker: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  nativeDotMarker: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  nativeMarkerSelected: {
    borderColor: colors.surfaceStrong,
  },
  nativeMarkerSelectedTone: {
    borderColor: SELECTED_MARKER_COLOR,
    borderWidth: 3,
  },
  nativeMarkerDimmed: {
    opacity: 0.58,
  },
  nativeMarkerText: {
    color: colors.onAccent,
    fontSize: 11,
    fontWeight: '900',
    lineHeight: 14,
    includeFontPadding: false,
  },
  nativeUserMarker: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(47, 107, 89, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceStrong,
  },
  nativeUserMarkerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
  },
  mapCanvas: {
    backgroundColor: colors.mapLand,
    position: 'relative',
    overflow: 'hidden',
  },
  gridLineHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1,
    backgroundColor: colors.mapGrid,
  },
  gridLineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 1,
    backgroundColor: colors.mapGrid,
  },
  riverRibbonOne: {
    position: 'absolute',
    left: '-10%',
    right: '-8%',
    top: '34%',
    height: 40,
    borderRadius: 999,
    backgroundColor: 'rgba(77, 132, 159, 0.18)',
    transform: [{ rotate: '-12deg' }],
  },
  riverRibbonTwo: {
    position: 'absolute',
    left: '-8%',
    right: '-12%',
    top: '58%',
    height: 32,
    borderRadius: 999,
    backgroundColor: 'rgba(77, 132, 159, 0.14)',
    transform: [{ rotate: '17deg' }],
  },
  markerTarget: {
    position: 'absolute',
    width: 50,
    height: 50,
    marginLeft: -25,
    marginTop: -25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  projectedRouteSpanBackground: {
    position: 'absolute',
    minWidth: 26,
    minHeight: 26,
    borderRadius: 999,
    borderWidth: 3,
    borderColor: 'rgba(37, 99, 235, 0.24)',
    backgroundColor: 'rgba(37, 99, 235, 0.06)',
  },
  projectedRouteSpanSelected: {
    position: 'absolute',
    minWidth: 26,
    minHeight: 26,
    borderRadius: 999,
    borderWidth: 3,
    borderColor: 'rgba(37, 99, 235, 0.42)',
    backgroundColor: 'rgba(37, 99, 235, 0.1)',
  },
  markerSelectedRing: {
    position: 'absolute',
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 4,
    borderColor: SELECTED_MARKER_COLOR,
    backgroundColor: 'transparent',
  },
  marker: {
    minWidth: 36,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surfaceStrong,
    paddingHorizontal: 4,
  },
  dotMarker: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.surfaceStrong,
  },
  markerText: {
    color: colors.onAccent,
    fontSize: 11,
    fontWeight: '900',
  },
  markerTextSelected: {
    color: colors.onImage,
    fontSize: 13,
  },
  markerDimmed: {
    opacity: 0.58,
  },
  markerSelectedTone: {
    backgroundColor: SELECTED_MARKER_COLOR,
  },
  userMarker: {
    position: 'absolute',
    width: 22,
    height: 22,
    marginLeft: -11,
    marginTop: -11,
    borderRadius: 11,
    backgroundColor: 'rgba(47, 107, 89, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userMarkerDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.accent,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  footerCopy: {
    flex: 1,
    gap: 2,
  },
  footerLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  footerTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  footerMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  footerActions: {
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  legend: {
    gap: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  showAllButton: {
    position: 'absolute',
    minHeight: 48,
    justifyContent: 'center',
    right: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceOverlay,
  },
  showAllButtonText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  viewCardButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  viewCardButtonText: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '900',
  },
});
