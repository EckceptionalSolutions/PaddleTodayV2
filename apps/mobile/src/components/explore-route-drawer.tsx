import { exploreSegmentLabel } from '../lib/explore-segments';
import {
  type RiverSummaryApiItem,
  type RouteSegment,
} from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { boardReason } from '../lib/board-reason';
import { routeDecisionPresentation } from '../lib/map-decision';
import { mapUrlForAccessPoint } from '../lib/maps';
import { openExternalUrl } from '../lib/external-links';
import { compactPaddleTime, routeDecisionLine } from '../lib/route-facts';
import { formatPaddleTimeRange } from '../lib/format';
import { RoutePhotoCard } from './route-photo-card';
import { decisionColors } from './rating-pill';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export type MapSheetSnap = 'peek' | 'full';

export interface ExploreDrawerRiver extends RiverSummaryApiItem {
  distanceMiles: number | null;
  travelLabel: string | null;
  selectedSegment?: RouteSegment | null;
}

interface ExploreRouteDrawerProps {
  selectedRiver: ExploreDrawerRiver;
  navigation?: { index: number; count: number; move: (delta: 1 | -1) => void };
  sheetSnap: MapSheetSnap;
  setSheetSnap: Dispatch<SetStateAction<MapSheetSnap>>;
  bottomInset?: number;
  availableHeight?: number;
  routeCount?: number;
  outlineStatus: string | null;
  collapsedHeight: number;
  onMeasure: (height: number) => void;
  isSaved: (slug: string) => boolean;
  onClose: () => void;
  onOpenRoute: () => void;
  onOpenRiverRoutes?: () => void;
  onContributePhotos: (slug: string) => void;
  onToggleSaved: (river: RiverSummaryApiItem) => void;
}

export function ExploreRouteDrawer({
  selectedRiver,
  navigation,
  sheetSnap,
  setSheetSnap,
  bottomInset = 0,
  availableHeight,
  routeCount = 1,
  outlineStatus, collapsedHeight, onMeasure,
  isSaved,
  onClose,
  onOpenRoute,
  onOpenRiverRoutes,
  onContributePhotos,
  onToggleSaved,
}: ExploreRouteDrawerProps) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { isUpdatingSavedRiver } = useSavedRivers();
  const saving = isUpdatingSavedRiver(selectedRiver.river.slug);
  const { height: windowHeight } = useWindowDimensions();
  const maxSheetHeight = Math.max(0, availableHeight ?? Math.round((windowHeight - bottomInset) * 0.86));
  const sheetGesture = useMapSheetPanResponder(sheetSnap, setSheetSnap, maxSheetHeight, collapsedHeight);
  const selectedPutIn = selectedRiver.selectedSegment?.putIn ?? selectedRiver.river.putIn;
  const selectedDirectionsUrl = mapUrlForAccessPoint(selectedPutIn);
  const full = sheetSnap === 'full';
  const decision = routeDecisionPresentation(selectedRiver);
  const tone = decisionColors(selectedRiver.rating, decision.readiness, colors);
  const segmentLabel = exploreSegmentLabel(selectedRiver.river, selectedRiver.selectedSegment ?? null);
  const segment = selectedRiver.selectedSegment;
  const distance = segment ? `${segment.distanceMiles.toFixed(1)} mi` : selectedRiver.river.distanceLabel;
  const duration = segment
    ? segment.estimatedHours ? formatPaddleTimeRange(segment.estimatedHours.min, segment.estimatedHours.max) : null
    : selectedRiver.river.estimatedPaddleTime;
  const openButton = (
    <Pressable
      style={({ pressed }) => [styles.mapPreviewOpenButton, pressed ? { opacity: 0.75 } : null]}
      onPress={onOpenRoute}
      accessibilityRole="button"
      accessibilityLabel={`Open route: ${selectedRiver.river.name}, ${selectedRiver.river.reach}`}
    >
      <Text style={styles.mapPreviewOpenText}>Open this route</Text>
    </Pressable>
  );
  const groupButton = routeCount > 1 && onOpenRiverRoutes && !selectedRiver.selectedSegment ? (
    <Pressable
      style={styles.drawerCompareButton}
      onPress={onOpenRiverRoutes}
      accessibilityRole="button"
      accessibilityLabel={`See all ${routeCount} ${selectedRiver.river.name} routes`}
    >
      <MaterialCommunityIcons name="map-marker-path" color={colors.accent} size={18} />
      <Text style={styles.drawerCompareText}>See all {routeCount} routes</Text>
    </Pressable>
  ) : null;
  const photo = <RoutePhotoCard key={`photo:${selectedRiver.river.slug}`} river={selectedRiver.river} compact
    height={86} onContributePhotos={() => onContributePhotos(selectedRiver.river.slug)} />;

  return (
    <Animated.View style={[styles.mapSheet, styles.fullMapSheet, sheetGesture.animatedStyle]}>
      <View style={styles.preview} onLayout={event => { if (!full) onMeasure(Math.ceil(event.nativeEvent.layout.height) + 1); }}>
        {!full && navigation ? (
          <View style={styles.browseRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous route" style={styles.browseButton}
              onPress={() => navigation.move(-1)}>
              <MaterialCommunityIcons name="chevron-left" color={colors.accent} size={23} />
            </Pressable>
            <View style={styles.browseCenter} collapsable={false} {...sheetGesture.panHandlers}>
              <View style={styles.mapSheetHandle} />
              <Text accessibilityLiveRegion="polite" style={styles.snapLabel}>Route {navigation.index + 1} of {navigation.count}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Next route" style={styles.browseButton}
              onPress={() => navigation.move(1)}>
              <MaterialCommunityIcons name="chevron-right" color={colors.accent} size={23} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.mapSheetHandleWrap} collapsable={false} {...sheetGesture.panHandlers}>
            <View style={styles.mapSheetHandle} />
          </View>
        )}
        <View style={styles.mapPreviewHeader}>
          <View style={styles.mapPreviewDragRegion} collapsable={false} {...sheetGesture.panHandlers}>
            <View style={[styles.mapPreviewScore, { backgroundColor: tone.backgroundColor }]}>
              <Text style={[styles.mapPreviewScoreText, { color: tone.textColor }]} accessibilityLabel={decision.description} selectable={false}>{decision.score ?? '—'}</Text>
            </View>
            <View style={styles.mapPreviewCopy}>
              <Text style={styles.mapPreviewLabel} selectable={false}>
                {decision.label}
              </Text>
              <Text style={styles.mapPreviewTitle} numberOfLines={1} selectable={false}>
                {selectedRiver.river.name}
              </Text>
            </View>
          </View>
          <Pressable
            style={styles.mapSheetSnapButton}
            onPress={() => setSheetSnap(full ? 'peek' : 'full')}
            accessibilityRole="button"
            accessibilityLabel={full ? 'Collapse route drawer' : 'Expand route drawer'}
            accessibilityState={{ expanded: full }}
            aria-expanded={full}
          >
            <MaterialCommunityIcons name={full ? 'chevron-down' : 'chevron-up'} color={colors.accent} size={20} />
            <Text style={styles.snapLabel}>{full ? 'Map' : 'Details'}</Text>
          </Pressable>
          <Pressable
            style={styles.mapPreviewClose}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close route drawer"
          >
            <MaterialCommunityIcons name="close" color={colors.textMuted} size={21} />
          </Pressable>
        </View>
        <View collapsable={false} {...sheetGesture.panHandlers}>
          <Text style={styles.mapPreviewMeta} numberOfLines={2}>
            {selectedRiver.selectedSegment ? `${selectedRiver.selectedSegment.putIn.name} → ${selectedRiver.selectedSegment.takeOut.name}` : selectedRiver.river.reach}
          </Text>
          {!full && <Text style={styles.mapPreviewReason} numberOfLines={maxSheetHeight >= 480 ? 2 : 1}>{drawerDecisionLine(selectedRiver)}</Text>}
          {outlineStatus ? <Text accessibilityLiveRegion="polite" style={styles.mapPreviewMeta}>{outlineStatus}</Text> : null}
        </View>
        {!full && maxSheetHeight >= 360 ? (
          <>
            <View style={styles.mapSheetPrimaryActions}>
              <Text style={styles.quickFacts} numberOfLines={2}>
                {[distance, duration && compactPaddleTime(duration)].filter(Boolean).join(' · ')}
              </Text>
              {openButton}
            </View>
            {groupButton}
          </>
        ) : null}
      </View>
      {full ? (
        <ScrollView
          key={`details:${selectedRiver.river.slug}`}
          style={styles.drawerContentScroll}
          showsVerticalScrollIndicator
          persistentScrollbar
          contentContainerStyle={[styles.drawerContent, { paddingBottom: spacing.sm + bottomInset }]}
        >
          <View style={styles.mapSheetActions}>
            <View style={styles.mapSheetPrimaryActions}>
              {openButton}
              <Pressable
                style={[styles.mapDirectionsButton, selectedDirectionsUrl ? null : styles.mapDirectionsButtonDisabled]}
                disabled={!selectedDirectionsUrl}
                onPress={() => selectedDirectionsUrl ? void openExternalUrl(selectedDirectionsUrl, 'Directions') : undefined}
                accessibilityRole="button"
                accessibilityLabel={selectedPutIn?.noVehicleAccess ? `Locate ${selectedPutIn.name} on map` : `Directions to ${selectedPutIn?.name ?? selectedRiver.river.name} put-in`}
              >
                <MaterialCommunityIcons name="directions" color={selectedDirectionsUrl ? colors.accent : colors.textMuted} size={18} />
                <Text style={[styles.mapDirectionsText, selectedDirectionsUrl ? null : styles.mapDirectionsTextDisabled]} numberOfLines={1}>
                  {selectedPutIn?.noVehicleAccess ? 'Map pin' : 'Directions'}
                </Text>
              </Pressable>
              <Pressable
                style={styles.mapPreviewSave}
                onPress={() => onToggleSaved(selectedRiver)}
                accessibilityRole="button"
                accessibilityLabel={isSaved(selectedRiver.river.slug) ? 'Remove saved route' : 'Save route'}
                accessibilityHint={isSaved(selectedRiver.river.slug) ? 'Removes this route from Saved routes.' : 'Adds this route to Saved routes.'}
                disabled={saving}
                aria-busy={saving}
                accessibilityState={{ selected: isSaved(selectedRiver.river.slug), disabled: saving, busy: saving }}
              >
                {saving ? <ActivityIndicator size="small" color={colors.accent} /> : <MaterialCommunityIcons
                  name={isSaved(selectedRiver.river.slug) ? 'bookmark' : 'bookmark-outline'}
                  color={colors.accent}
                  size={22}
                />}
              </Pressable>
            </View>
            {groupButton}
          </View>
          {segmentLabel ? <Text style={styles.mapPreviewSegment}>{segmentLabel}</Text> : null}
          <Text style={styles.mapPreviewReason}>
            {drawerDecisionLine(selectedRiver)}
          </Text>
          {selectedRiver.selectedSegment ? (
            <View style={styles.selectedNote}>
              <Text style={styles.selectedNoteTitle}>Selected segment</Text>
              <Text style={styles.selectedNoteText}>
                {selectedRiver.selectedSegment.putIn.name} to {selectedRiver.selectedSegment.takeOut.name} · {selectedRiver.selectedSegment.distanceMiles.toFixed(1)} mi
              </Text>
            </View>
          ) : null}
          <View style={styles.drawerDetailGrid}>
            <DrawerDetailItem
              icon="map-marker-distance"
              label={selectedRiver.selectedSegment ? 'Selected distance' : 'Distance'}
              value={selectedRiver.selectedSegment ? `${selectedRiver.selectedSegment.distanceMiles.toFixed(1)} mi` : selectedRiver.river.distanceLabel || 'Unknown'}
            />
            <DrawerDetailItem
              icon="clock-outline"
              label={selectedRiver.selectedSegment ? 'Selected paddle time' : 'Paddle time'}
              value={selectedRiver.selectedSegment
                ? selectedRiver.selectedSegment.estimatedHours
                  ? formatPaddleTimeRange(selectedRiver.selectedSegment.estimatedHours.min, selectedRiver.selectedSegment.estimatedHours.max)
                  : 'Unknown for this segment'
                : selectedRiver.river.estimatedPaddleTime || 'Unknown'}
            />
            <DrawerDetailItem
              icon="waves"
              label="Difficulty"
              value={selectedRiver.river.difficulty ? capitalize(selectedRiver.river.difficulty) : 'Unknown'}
            />
          </View>
          <View style={styles.conditionChipRow}>
            {drawerConditionItems(selectedRiver).map((item) => (
              <View key={item.label} style={styles.conditionChip}>
                <Text style={styles.conditionChipLabel}>{item.label}</Text>
                <Text style={styles.conditionChipValue} numberOfLines={1}>{item.value}</Text>
              </View>
            ))}
          </View>
          {photo}
        </ScrollView>
      ) : null}
    </Animated.View>
  );
}

function DrawerDetailItem({
  icon,
  label,
  value,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.drawerDetailItem}>
      <MaterialCommunityIcons name={icon} color={colors.accent} size={16} />
      <Text style={styles.drawerDetailLabel}>{label}</Text>
      <Text style={styles.drawerDetailValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

function useMapSheetPanResponder(
  sheetSnap: MapSheetSnap,
  setSheetSnap: Dispatch<SetStateAction<MapSheetSnap>>,
  maxSheetHeight: number,
  collapsedHeight: number
) {
  const reducedMotion = useReducedMotion();
  const animatedHeight = useSharedValue(sheetHeightValue(sheetSnap, maxSheetHeight, collapsedHeight));
  const animatedStyle = useAnimatedStyle(() => ({ height: animatedHeight.value }));
  const currentSnapRef = useRef(sheetSnap);

  useEffect(() => {
    currentSnapRef.current = sheetSnap;
    const target = sheetHeightValue(sheetSnap, maxSheetHeight, collapsedHeight);
    animatedHeight.value = reducedMotion ? target : withSpring(target, SHEET_SPRING);
    return () => cancelAnimation(animatedHeight);
  }, [animatedHeight, maxSheetHeight, collapsedHeight, sheetSnap, reducedMotion]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gestureState) => Math.abs(gestureState.dy) > 3,
        onMoveShouldSetPanResponderCapture: (_event, gestureState) => Math.abs(gestureState.dy) > 3,
        onPanResponderGrant: () => {
          cancelAnimation(animatedHeight);
        },
        onPanResponderMove: (_event, gestureState) => {
          const baseHeight = sheetHeightValue(currentSnapRef.current, maxSheetHeight, collapsedHeight);
          animatedHeight.value = clampSheetHeight(baseHeight - gestureState.dy, maxSheetHeight, collapsedHeight);
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_event, gestureState) => {
          const nextSnap = snapSheetAfterDrag(currentSnapRef.current, gestureState.dy);
          const changed = currentSnapRef.current !== nextSnap;
          currentSnapRef.current = nextSnap;
          setSheetSnap(nextSnap);
          // A changed snap starts its spring in the effect. A short drag back
          // to the same snap still needs to settle, without two competing springs.
          if (!changed) {
            const target = sheetHeightValue(nextSnap, maxSheetHeight, collapsedHeight);
            animatedHeight.value = reducedMotion ? target : withSpring(target, SHEET_SPRING);
          }
        },
        onPanResponderTerminate: () => {
          const target = sheetHeightValue(currentSnapRef.current, maxSheetHeight, collapsedHeight);
          animatedHeight.value = reducedMotion ? target : withSpring(target, SHEET_SPRING);
        },
      }),
    [animatedHeight, maxSheetHeight, collapsedHeight, setSheetSnap, reducedMotion]
  );

  return { panHandlers: panResponder.panHandlers, animatedStyle };
}

// The live preference hook owns reduced motion, including changes after launch.
const SHEET_SPRING = { damping: 22, stiffness: 210, mass: 0.75, reduceMotion: ReduceMotion.Never };

export function sheetHeightValue(value: MapSheetSnap, maxHeight: number, collapsedHeight: number) {
  const expanded = Math.max(430, collapsedHeight + 240);
  return Math.min(maxHeight, value === 'full' ? expanded : collapsedHeight);
}

export function snapSheetAfterDrag(value: MapSheetSnap, dragY: number): MapSheetSnap {
  if (dragY < -28) return 'full';
  if (dragY > 28) return 'peek';
  return value;
}

function clampSheetHeight(height: number, maxSheetHeight: number, collapsedHeight: number) {
  return Math.min(sheetHeightValue('full', maxSheetHeight, collapsedHeight), Math.max(sheetHeightValue('peek', maxSheetHeight, collapsedHeight), height));
}

function drawerDecisionLine(river: ExploreDrawerRiver) {
  return boardReason(river, routeDecisionPresentation(river).call === 'unavailable'
    ? river.readiness.reason : routeDecisionLine(river.summary.shortExplanation));
}

function drawerConditionItems(river: ExploreDrawerRiver) {
  return [
    { label: 'Gauge', value: river.gaugeBandLabel },
    { label: 'Drive', value: river.travelLabel ?? river.river.region },
  ];
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  fullMapSheet: {
    bottom: 0,
  },
  mapSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surfaceStrong,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 16,
    zIndex: 20,
  },
  preview: { gap: 3, paddingBottom: 8, flexShrink: 0 },
  browseRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  browseCenter: { flex: 1, gap: 5, alignItems: 'center', paddingVertical: 6 },
  browseButton: { minWidth: 48, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  mapSheetHandleWrap: { alignItems: 'center', paddingTop: 9, paddingBottom: 5 },
  snapLabel: { fontSize: 12, fontWeight: '800', color: colors.accent },
  mapSheetHandle: {
    width: 42,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  mapPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mapPreviewDragRegion: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mapPreviewScore: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPreviewScoreText: {
    color: colors.accentDeep,
    fontSize: 17,
    fontWeight: '900',
  },
  mapPreviewCopy: {
    flex: 1,
    gap: 2,
  },
  mapPreviewLabel: {
    color: colors.accentDeep,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  mapPreviewTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  mapPreviewMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  mapPreviewSegment: {
    color: colors.accentDeep,
    fontSize: 11,
    fontWeight: '900',
  },
  mapPreviewSave: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.canvasMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPreviewClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPreviewReason: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '800',
  },
  conditionChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  conditionChip: {
    flexGrow: 1,
    minWidth: '47%',
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    gap: 2,
  },
  conditionChipLabel: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.25,
  },
  conditionChipValue: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '900',
  },
  quickFacts: { flex: 1, alignSelf: 'center', fontSize: 14, fontWeight: '700', color: colors.text },
  mapPreviewOpenButton: {
    flex: 1,
    minWidth: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPreviewOpenText: {
    color: colors.onAccent,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '900',
  },
  mapDirectionsButton: {
    flex: 1,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.surfaceStrong,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: spacing.sm,
  },
  mapDirectionsButtonDisabled: {
    borderColor: colors.border,
    backgroundColor: colors.canvasMuted,
  },
  mapDirectionsText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '900',
  },
  mapDirectionsTextDisabled: {
    color: colors.textMuted,
  },
  mapSheetActions: {
    gap: 8,
  },
  mapSheetPrimaryActions: {
    flexDirection: 'row',
    gap: 8,
  },
  mapSheetSnapButton: {
    minWidth: 62,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.canvasMuted,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerContentScroll: {
    flex: 1,
    minHeight: 0,
  },
  drawerContent: {
    gap: spacing.sm,
    paddingBottom: spacing.lg,
  },
  drawerDetailGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  drawerDetailItem: {
    flex: 1,
    minHeight: 76,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.sm,
    justifyContent: 'center',
    gap: 3,
  },
  drawerDetailLabel: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.25,
  },
  drawerDetailValue: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '900',
  },
  drawerCompareButton: {
    width: '100%',
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.surfaceStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 5,
  },
  drawerCompareText: {
    color: colors.accent,
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '900',
  },
  selectedNote: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: 4,
  },
  selectedNoteTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  selectedNoteText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
});
