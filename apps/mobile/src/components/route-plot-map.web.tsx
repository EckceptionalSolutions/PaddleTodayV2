import { ProjectedRouteSpan } from './projected-route-span';
import { useRoutePlotGeometry } from './use-route-plot-geometry';
import { RouteMapFooter } from './route-map-footer';
import type { RoutePlotMapHandle, RoutePlotMapProps } from './route-plot-map.types';
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { nearestMapPoints } from '../lib/nearest-map-points';
import { mapScoreLayout } from '../lib/map-viewport';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import {
  boundsWithLocation, routeExtents, type MapBounds,
  markerTextForPoint,
  markerAccessibilityLabelForPoint,
  projectPoint,
  routeSpanSegments,
  shouldShowProjectedScoreMarkers,
  toneForRating,
} from './route-plot-map-model';

const SELECTED_MARKER_COLOR = '#2563EB';

export type { RoutePlotMapHandle } from './route-plot-map.types';

export const RoutePlotMap = forwardRef<RoutePlotMapHandle, RoutePlotMapProps>(function RoutePlotMap({
  points,
  onReady, initialViewport, onViewportChange,
  selectedId,
  exploreTopInset,
  userLocation,
  backgroundSpanCoordinates,
  backgroundSpanSegments,
  canonicalSpans,
  onSelectPoint,
  onViewSelected,
  height = 290,
  showFooter = true,
  showAllControl = false,
  interactive = true,
  fullBleed = false,
  refitOnPointChanges = true,
  dimUnselectedMarkers = true,
  declutterScores = false,
  focusOnSelect: _focusOnSelect = false,
  fitToAllOnReady: _fitToAllOnReady = false,
  fitToSelectedOnReady: _fitToSelectedOnReady = false,
  selectedFocusBottomInset = 0,
}, ref) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { visiblePoints, backgroundSpans, bounds: defaultBounds } = useRoutePlotGeometry({
    points, userLocation, backgroundSpanCoordinates, backgroundSpanSegments, canonicalSpans, refitOnPointChanges,
  });
  const selectedPoint = visiblePoints.find((point) => point.id === selectedId) ?? visiblePoints[0] ?? null;
  const selectedSpans = selectedId && selectedPoint && (exploreTopInset === undefined || canonicalSpans?.has(selectedId)) ? routeSpanSegments(selectedPoint, canonicalSpans) : [];
  const { width: windowWidth } = useWindowDimensions();
  const [mapWidth, setMapWidth] = useState(windowWidth);
  const explore = exploreTopInset !== undefined;
  const [camera, setCamera] = useState<MapBounds | null>(() => initialViewport ? {
    minLat: initialViewport.latitude - initialViewport.latitudeDelta / 2,
    maxLat: initialViewport.latitude + initialViewport.latitudeDelta / 2,
    minLon: initialViewport.longitude - initialViewport.longitudeDelta / 2,
    maxLon: initialViewport.longitude + initialViewport.longitudeDelta / 2,
  } : null);
  const bounds = camera ?? defaultBounds;
  const inFrame = (point: { latitude: number; longitude: number }) =>
    point.latitude >= bounds.minLat && point.latitude <= bounds.maxLat &&
    point.longitude >= bounds.minLon && point.longitude <= bounds.maxLon;
  function move(next: MapBounds) {
    setCamera(next);
    onViewportChange?.({
      latitude: (next.minLat + next.maxLat) / 2, longitude: (next.minLon + next.maxLon) / 2,
      latitudeDelta: next.maxLat - next.minLat, longitudeDelta: next.maxLon - next.minLon,
    });
  }
  function frame(area: MapBounds) {
    const scale = Math.min(1, Math.max(0, height - 100) / Math.max(1, (exploreTopInset ?? 0) + selectedFocusBottomInset));
    const top = scale * (exploreTopInset ?? 0);
    const bottom = scale * selectedFocusBottomInset;
    const perPixel = (area.maxLat - area.minLat) / Math.max(1, height - top - bottom);
    move({ ...area, minLat: area.minLat - bottom * perPixel, maxLat: area.maxLat + top * perPixel });
  }
  function focusAll() {
    const all = routeExtents(visiblePoints, backgroundSpans, canonicalSpans);
    frame(boundsWithLocation(all, explore && all ? null : userLocation));
  }
  const scoreLayout = declutterScores ? mapScoreLayout(visiblePoints, {
    latitude: (bounds.minLat + bounds.maxLat) / 2, longitude: (bounds.minLon + bounds.maxLon) / 2,
    latitudeDelta: bounds.maxLat - bounds.minLat, longitudeDelta: bounds.maxLon - bounds.minLon,
  }, mapWidth, height, selectedId) : null;

  useImperativeHandle(ref, () => ({
    focusAll,
    focusSelected() {
      if (selectedPoint) frame(boundsWithLocation(routeExtents([selectedPoint], [], canonicalSpans), selectedPoint));
    },
    focusUserArea() {
      if (!userLocation) return focusAll();
      frame(boundsWithLocation(routeExtents(nearestMapPoints(visiblePoints, userLocation), []), userLocation));
    },
    locate() {
      if (userLocation) frame(boundsWithLocation(null, userLocation));
    },
    revealSelected() {
      if (!selectedPoint) return;
      const perPixel = (bounds.maxLat - bounds.minLat) / Math.max(1, height);
      const y = (bounds.maxLat - selectedPoint.latitude) / perPixel;
      const offset = (Math.min(height - selectedFocusBottomInset - 24, Math.max((exploreTopInset ?? 0) + 24, y)) - y) * perPixel;
      if (height > (exploreTopInset ?? 0) + selectedFocusBottomInset + 48 && offset) {
        move({ ...bounds, minLat: bounds.minLat + offset, maxLat: bounds.maxLat + offset });
      }
    },
  }));
  useEffect(() => { onReady?.(); }, [onReady]);

  return (
    <View style={[styles.shell, fullBleed ? styles.fullBleedShell : null]}>
      <View style={[styles.mapCanvas, { height }]} onLayout={(event) => setMapWidth(event.nativeEvent.layout.width)}>
        {explore ? (
          <svg width="100%" height="100%" aria-hidden="true" style={{ position: 'absolute', pointerEvents: 'none' }}>
            <defs>
              <pattern id="preview-grid" width="48" height="48" patternUnits="userSpaceOnUse">
                <path d="M48 0H0V48" fill="none" stroke={colors.textMuted} strokeOpacity="0.16" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#preview-grid)" />
          </svg>
        ) : <>
          <View style={styles.mapLandPatchNorth} />
          <View style={styles.mapLandPatchSouth} />
          <View style={styles.mapLakeWest} />
          <View style={styles.mapLakeEast} />
          <View style={styles.riverRibbonOne} />
          <View style={styles.riverRibbonTwo} />
          <View style={styles.riverRibbonThree} />
          <View style={styles.primaryRoadNorth} />
          <View style={styles.primaryRoadCentral} />
          <View style={styles.primaryRoadSouth} />
          <View style={styles.secondaryRoadOne} />
          <View style={styles.secondaryRoadTwo} />
          <View style={styles.secondaryRoadThree} />
          <View style={styles.secondaryRoadFour} />
        </>}

        {userLocation && inFrame(userLocation) && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude) ? (
          <View testID="projected-map-origin"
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
        {selectedSpans.map((span, index) => explore ? (
          <svg key={index} aria-hidden="true" width="100%" height="100%" style={{ position: 'absolute', pointerEvents: 'none' }}>
            <polyline fill="none" stroke={SELECTED_MARKER_COLOR} strokeWidth={4} points={span.map(point => [
              mapWidth * (point.longitude - bounds.minLon) / (bounds.maxLon - bounds.minLon),
              height * (bounds.maxLat - point.latitude) / (bounds.maxLat - bounds.minLat),
            ].join(',')).join(' ')} />
          </svg>
        ) : (
          <ProjectedRouteSpan key={`selected-span-${index}`} coordinates={span} bounds={bounds} tone="selected" />
        ))}

        {visiblePoints.map((point) => {
          if (!inFrame(point)) return null;
          const selected = point.id === selectedId;
          const dimmed = dimUnselectedMarkers && Boolean(selectedId && !selected);
          const showScore = scoreLayout ? scoreLayout.scoreIds.has(point.id) : selected || shouldShowProjectedScoreMarkers(bounds, visiblePoints.length);
          return (
            <Pressable
              key={point.id}
              style={[
                styles.markerTarget,
                projectPoint(point.latitude, point.longitude, bounds),
                { zIndex: selected ? 10 : showScore ? 3 : 1 },
              ]}
              disabled={!interactive}
              onPress={() => onSelectPoint?.(point)}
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

      {showAllControl && interactive ? <ShowAllButton onPress={focusAll} /> : null}
      {showFooter ? (
        <RouteMapFooter
          points={visiblePoints}
          selectedPoint={selectedPoint}
          onViewSelected={onViewSelected}
        />
      ) : null}
    </View>
  );
});


function ShowAllButton({ onPress }: { onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={styles.showAllButton}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Show all routes on map"
    >
      <Text style={styles.showAllButtonText}>Show all</Text>
    </Pressable>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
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
  mapCanvas: {
    backgroundColor: colors.mapLand,
    position: 'relative',
    overflow: 'hidden',
  },
  mapLandPatchNorth: {
    position: 'absolute',
    left: '-12%',
    right: '-18%',
    top: '-8%',
    height: '34%',
    borderRadius: 999,
    backgroundColor: colors.mapLandTint,
    transform: [{ rotate: '-7deg' }],
  },
  mapLandPatchSouth: {
    position: 'absolute',
    left: '-15%',
    right: '-12%',
    bottom: '-7%',
    height: '29%',
    borderRadius: 999,
    backgroundColor: colors.mapLandTint,
    transform: [{ rotate: '9deg' }],
  },
  mapLakeWest: {
    position: 'absolute',
    left: '-18%',
    top: '19%',
    width: '42%',
    height: '19%',
    borderRadius: 999,
    backgroundColor: colors.mapWater,
    transform: [{ rotate: '-16deg' }],
  },
  mapLakeEast: {
    position: 'absolute',
    right: '-14%',
    bottom: '18%',
    width: '36%',
    height: '17%',
    borderRadius: 999,
    backgroundColor: colors.mapWater,
    transform: [{ rotate: '13deg' }],
  },
  riverRibbonOne: {
    position: 'absolute',
    left: '-18%',
    right: '-12%',
    top: '28%',
    height: 24,
    borderRadius: 999,
    backgroundColor: colors.mapWater,
    transform: [{ rotate: '-18deg' }],
  },
  riverRibbonTwo: {
    position: 'absolute',
    left: '-12%',
    right: '-16%',
    top: '55%',
    height: 20,
    borderRadius: 999,
    backgroundColor: colors.mapWater,
    transform: [{ rotate: '15deg' }],
  },
  riverRibbonThree: {
    position: 'absolute',
    left: '38%',
    top: '-6%',
    width: 22,
    height: '120%',
    borderRadius: 999,
    backgroundColor: colors.mapWater,
    transform: [{ rotate: '3deg' }],
  },
  primaryRoadNorth: {
    position: 'absolute',
    left: '-8%',
    right: '-6%',
    top: '22%',
    height: 10,
    borderRadius: 999,
    backgroundColor: colors.mapLabelSurface,
    borderWidth: 1,
    borderColor: 'rgba(200, 184, 141, 0.65)',
    transform: [{ rotate: '8deg' }],
  },
  primaryRoadCentral: {
    position: 'absolute',
    left: '-10%',
    right: '-8%',
    top: '47%',
    height: 12,
    borderRadius: 999,
    backgroundColor: colors.mapLabelSurface,
    borderWidth: 1,
    borderColor: 'rgba(200, 184, 141, 0.7)',
    transform: [{ rotate: '-9deg' }],
  },
  primaryRoadSouth: {
    position: 'absolute',
    left: '-14%',
    right: '-12%',
    top: '72%',
    height: 9,
    borderRadius: 999,
    backgroundColor: colors.mapLabelSurface,
    borderWidth: 1,
    borderColor: 'rgba(200, 184, 141, 0.55)',
    transform: [{ rotate: '16deg' }],
  },
  secondaryRoadOne: {
    position: 'absolute',
    top: '-4%',
    bottom: '-6%',
    left: '23%',
    width: 4,
    borderRadius: 999,
    backgroundColor: colors.mapLabelSurface,
    transform: [{ rotate: '-11deg' }],
  },
  secondaryRoadTwo: {
    position: 'absolute',
    top: '-8%',
    bottom: '-10%',
    left: '61%',
    width: 5,
    borderRadius: 999,
    backgroundColor: colors.mapLabelSurface,
    transform: [{ rotate: '10deg' }],
  },
  secondaryRoadThree: {
    position: 'absolute',
    left: '-8%',
    right: '-8%',
    top: '36%',
    height: 5,
    borderRadius: 999,
    backgroundColor: colors.mapLabelSurface,
    transform: [{ rotate: '-2deg' }],
  },
  secondaryRoadFour: {
    position: 'absolute',
    left: '-8%',
    right: '-8%',
    top: '63%',
    height: 5,
    borderRadius: 999,
    backgroundColor: colors.mapLabelSurface,
    transform: [{ rotate: '-13deg' }],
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
    minWidth: 32,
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
  showAllButton: {
    position: 'absolute',
    top: spacing.sm,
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
});
