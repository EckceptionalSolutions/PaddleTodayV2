import { nativeTiming } from '../lib/native-timing';
import { TodayPager } from '../components/today-pager';
import { todaySlides, type TodaySlide } from '../lib/today-slides';
import { HomeRouteSearch } from '../components/home-route-search';
import { LocationStorageNotice } from '../components/location-storage-notice';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import type { ComponentProps } from 'react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { riverDetailQueryOptions, useRiverSummaryQuery } from '../api/queries';
import { useBoardQueryState } from '../hooks/use-board-query-state';
import { AppLoadingState } from '../components/app-state';
import { boardPlaceholder, BoardRefreshNotice, refreshBoard } from '../components/board-state';
import { ManualLocationModal } from '../components/manual-location-modal';
import { AppButton } from '../components/app-button';
import { useStoredLocation } from '../hooks/use-stored-location';
import { trackAppEvent } from '../lib/observability';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { normalizeApiText } from '../lib/format';
import { routeDecisionPresentation } from '../lib/map-decision';
import { type ExploreIntentId } from '../lib/explore-intents';
import { androidBottomInset } from '../lib/safe-area';
import {
  buildBoardSnapshot,
  HOME_NEARBY_DISTANCE_MILES,
  nearbyBoardRoutes,
  selectSkipExample,
  type NearbyRiverPick,
} from '../lib/ranking';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { MotionReveal } from '../components/motion-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';

const ANDROID_NAV_CONTROL_MIN_INSET = 40;
const TAB_BAR_SAFE_SPACE = 72;
type BoardItem = RiverSummaryApiItem | NearbyRiverPick;

export default function HomeScreen() {
  const isFocused = useIsFocused();
  const { location } = useStoredLocation();
  const summaryQuery = useRiverSummaryQuery(isFocused && Boolean(location));
  const board = useBoardQueryState(summaryQuery);
  return <HomeContent summaryQuery={board} />;
}

const HomeContent = memo(function HomeContent({ summaryQuery }: {
  summaryQuery: ReturnType<typeof useBoardQueryState<ReturnType<typeof useRiverSummaryQuery>>>;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom, ANDROID_NAV_CONTROL_MIN_INSET);
  const { location, status, requestLocation, searchLocations, selectPlanningLocation, cancelLocationRequest } = useStoredLocation();
  const [coldWaterOuting, setColdWaterOuting] = useState<string | null>(null);
  const outing = [location?.latitude, location?.longitude, summaryQuery.data?.generatedAt?.slice(0, 10)].join('/');
  const includeColdWaterTrips = coldWaterOuting === outing;
  useFocusEffect(useCallback(() => () => setColdWaterOuting(null), []));
  // Before the first open, skip modal hooks and query observers. After that,
  // keep the native modal mounted for dismissal animations and focus return.
  const [searchOpen, setSearchOpen] = useState<boolean>();
  const [locationSearchOpen, setLocationSearchOpen] = useState<boolean>();
  const rivers = summaryQuery.data?.rivers ?? [];
  const focused = useIsFocused();
  const nearbyPicks = useMemo(
    () => (location ? nearbyBoardRoutes(rivers, location) : []),
    [rivers, location]
  );
  const snapshotRoutes = location ? nearbyPicks : rivers;

  const snapshot = useMemo(() => buildBoardSnapshot(snapshotRoutes), [snapshotRoutes]);
  const snapshotContext = location
    ? `Within ${HOME_NEARBY_DISTANCE_MILES} mi of ${location.label}`
    : 'Across available routes';
  const slides = useMemo(() => todaySlides(nearbyPicks, includeColdWaterTrips), [nearbyPicks, includeColdWaterTrips]);
  const headline = slides[0]?.route;
  const featuredWatch = headline != null && routeDecisionPresentation(headline).call === 'watch';
  const locationOutOfRange = Boolean(location && summaryQuery.data && nearbyPicks.length === 0);
  const showNextSteps = snapshotRoutes.length > 0 && (featuredWatch || !headline);
  const emptyHeadline = useMemo(
    () => !headline && snapshotRoutes.length ? emptyBoardHeadline(snapshot, snapshotRoutes) : undefined,
    [headline, snapshot, snapshotRoutes]
  );

  const timing = useRef<{ scope: string; start: number; reported: boolean } | null>(null);
  useEffect(() => {
    if (!focused || !location) {
      timing.current = null;
      return;
    }
    const scope = `${location.latitude},${location.longitude}`;
    if (timing.current?.scope !== scope) timing.current = { scope, start: Date.now(), reported: false };
    const attempt = timing.current;
    if (attempt.reported || status === 'loading' || (!summaryQuery.data && !summaryQuery.isError)) return;
    const outcome = summaryQuery.data ? (headline ? 'routes' : 'empty')
      : summaryQuery.error instanceof PaddleTodayApiError && summaryQuery.error.code === 'request_timeout' ? 'timeout' : 'error';
    const frame = requestAnimationFrame(() => {
      attempt.reported = true;
      trackAppEvent('today_board_load', {
        elapsed_ms: Date.now() - attempt.start,
        cached: Boolean(summaryQuery.data && summaryQuery.dataUpdatedAt <= attempt.start),
        outcome,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focused, location, status, summaryQuery, headline]);

  if (status === 'loading') {
    return <AppLoadingState title="Checking your starting point" body="Looking for a saved location for Today." />;
  }

  if (location) {
    const placeholder = boardPlaceholder(summaryQuery, 'Loading today’s routes', 'Checking river conditions.', 'Today’s routes did not load');
    if (placeholder) return placeholder;
  }

  return (
    <ScrollView
      onScrollBeginDrag={nativeTiming?.scroll}
      style={styles.screen}
      contentContainerStyle={[
        styles.listContent,
        {
          paddingTop: spacing.md + Math.max(insets.top, 0),
          paddingBottom: spacing.xl + TAB_BAR_SAFE_SPACE + bottomContentInset,
        },
      ]}
      keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}
      keyboardShouldPersistTaps="handled"
      refreshControl={location ?
        <RefreshControl
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor={colors.surfaceStrong}
          refreshing={summaryQuery.isRefetching}
          onRefresh={() => refreshBoard(summaryQuery)}
        /> : undefined}
    >
      <View style={styles.headerStack}>
        <LocationStorageNotice />
        {location ? (
          <BoardRefreshNotice query={summaryQuery} />
        ) : null}
        {location ? <>
          <MotionReveal key={headline?.river.slug ?? 'no-headline'} reducedMotion={reducedMotion}>
            <BoardHero
              emptyHeadline={emptyHeadline}
              refreshNotice={summaryQuery.isRefetchError || summaryQuery.data?.snapshotStatus === 'stale'}
              slides={slides}
              snapshot={snapshot}
              snapshotContext={snapshotContext}
              onOpen={openBoardRoute}
              onOpenStatus={(statusIntent) => openExploreIntent(statusIntent)}
              onSetLocation={() => setLocationSearchOpen(true)}
              onSearch={() => setSearchOpen(true)}
            />
          </MotionReveal>
          {showNextSteps && (
            <View style={styles.zeroReadyActions}>
              <AppButton label="Check Weekend" variant={snapshot.watch ? 'secondary' : 'primary'} onPress={() => router.push('/weekend')} />
              {!snapshot.watch && !snapshot.skip && <AppButton label="Review routes without a call"
                variant="secondary" onPress={() => openExploreIntent('no-call')} />}
            </View>
          )}
          {locationOutOfRange && (
            <OutOfRangeState
              locationLabel={location.label}
              onRequestRoute={() => router.push('/request-route')}
              onBrowseRoutes={() => router.push('/explore')}
            />
          )}
          {snapshotRoutes.some(row => row.winterValidUntil || row.winter) && (
            <View style={styles.coldWaterOption}>
              <Pressable accessibilityRole="checkbox" aria-checked={includeColdWaterTrips} accessibilityState={{ checked: includeColdWaterTrips }}
                accessibilityLabel="Include cold-water trips" style={styles.coldWaterToggle}
                onPress={() => setColdWaterOuting(includeColdWaterTrips ? null : outing)}>
                <MaterialCommunityIcons name={includeColdWaterTrips ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={colors.accent} />
                <Text style={styles.coldWaterToggleText}>Include cold-water trips</Text>
              </Pressable>
              <Text style={styles.optionNote}>Changes trip suggestions only. Watch warnings stay visible.</Text>
            </View>
          )}
          <ExploreActionStrip hasPaddle={snapshot.paddleable > 0} onOpenIntent={openExploreIntent} />
        </> : <>
          <AppButton label="Search for a river or route" icon="magnify" variant="secondary" onPress={() => setSearchOpen(true)} />
          <FirstLocationSetup
            status={status}
            onUseLocation={() => void requestLocation()}
            onChooseLocation={() => setLocationSearchOpen(true)}
            onBrowseRoutes={() => router.push({
              pathname: '/explore',
              params: { intent: 'all-routes', transientIntent: '1', intentKey: Date.now().toString() },
            })}
          />
        </>}
      </View>
      {searchOpen !== undefined && <HomeRouteSearch visible={searchOpen} focused={focused}
        states={summaryQuery.data?.states} topInset={Math.max(insets.top, 0)}
        bottomInset={bottomContentInset} onClose={() => setSearchOpen(false)} />}
      {locationSearchOpen !== undefined && <ManualLocationModal
        visible={locationSearchOpen}
        onDismiss={() => {
          cancelLocationRequest();
          setLocationSearchOpen(false);
        }}
        onSearch={searchLocations}
        onSelect={selectPlanningLocation}
      />}
    </ScrollView>
  );

  function openBoardRoute(river: BoardItem) {
    nativeTiming?.start('detail', river.river.slug);
    void queryClient.prefetchQuery(riverDetailQueryOptions(river.river.slug));
    router.push({ pathname: '/river/[slug]', params: { slug: river.river.slug, source: 'today' } });
  }

  function openExploreIntent(intent: ExploreIntentId) {
    router.push({ pathname: '/explore', params: { intent, intentKey: Date.now().toString() } });
  }
});

function BoardHero({
  emptyHeadline,
  refreshNotice,
  slides,
  snapshot,
  snapshotContext,
  onOpen,
  onOpenStatus,
  onSetLocation,
  onSearch,
}: {
  refreshNotice: boolean;
  emptyHeadline?: { title: string; reason: string };
  slides: TodaySlide[];
  snapshot: ReturnType<typeof buildBoardSnapshot>;
  snapshotContext: string;
  onOpen: (river: NearbyRiverPick) => void;
  onOpenStatus: (intent: ExploreIntentId) => void;
  onSetLocation: () => void;
  onSearch: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const hasCalls = snapshot.paddleable + snapshot.watch + snapshot.skip > 0;

  return (
    <View style={styles.heroShell}>
      <View style={styles.heroTitleRow}>
        <Text accessibilityRole="header" style={styles.appName}>{emptyHeadline?.title ?? 'Today'}</Text>
        <AppButton label="Search" accessibilityLabel="Search for a river or route" icon="magnify" variant="secondary" onPress={onSearch} />
      </View>
      {emptyHeadline && (!refreshNotice || snapshot.skip > 0) && <Text style={styles.freshness}>{emptyHeadline.reason}</Text>}
      {slides.length > 0 && <TodayPager slides={slides} onOpen={onOpen} />}
      <View style={styles.snapshotSummary}>
        <View style={styles.snapshotContextRow}>
          <Text style={styles.snapshotContext}>{snapshotContext}</Text>
          <AppButton label="Change" accessibilityLabel="Change planning location" variant="secondary" onPress={onSetLocation} />
        </View>
        {slides.length > 0 && snapshot.paddleable === 0 && <Text style={styles.snapshotNote}>No Paddle calls nearby today</Text>}
        {(hasCalls || snapshot.unavailable > 0) && (
          <View style={styles.snapshotRow}>
            <SnapshotPill label="Paddle" value={hasCalls ? snapshot.paddleable : null} tone={styles.snapshotStrong} onPress={() => onOpenStatus('clean-now')} />
            <SnapshotPill label="Watch" value={hasCalls ? snapshot.watch : null} tone={styles.snapshotFair} onPress={() => onOpenStatus('watch')} />
            <SnapshotPill label="Skip" value={hasCalls ? snapshot.skip : null} tone={styles.snapshotNoGo} onPress={() => onOpenStatus('skip')} />
          </View>
        )}
      </View>
    </View>
  );
}

function FirstLocationSetup({
  status,
  onUseLocation,
  onChooseLocation,
  onBrowseRoutes,
}: {
  status: string;
  onUseLocation: () => void;
  onChooseLocation: () => void;
  onBrowseRoutes: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const supportingCopy = status === 'denied'
    ? 'Location access is off. Choose a city or ZIP to set your starting point.'
    : status === 'error'
      ? 'We couldn’t get your current location. Choose a city or ZIP instead.'
      : 'Choose a starting point to see river recommendations near you.';

  return (
    <View style={styles.locationSetup}>
      <View style={styles.locationSetupIcon}>
        <MaterialCommunityIcons name="map-marker-radius-outline" color={colors.accentDeep} size={30} />
      </View>
      <View style={styles.locationSetupCopy}>
        <Text style={styles.locationSetupEyebrow}>Make Today yours</Text>
        <Text accessibilityRole="header" style={styles.locationSetupTitle}>Where do you want to paddle?</Text>
        <Text style={styles.locationSetupBody}>{supportingCopy} Today will use it to rank routes within 100 miles.</Text>
      </View>
      <AppButton
        label="Use my location"
        busy={status === 'requesting'}
        busyLabel="Finding you…"
        icon="crosshairs-gps"
        onPress={onUseLocation}
        style={styles.locationSetupButton}
      />
      <AppButton
        label="Choose a city or ZIP"
        variant="secondary"
        onPress={onChooseLocation}
        style={styles.locationSetupButton}
      />
      <Pressable accessibilityRole="button" onPress={onBrowseRoutes} style={styles.locationSetupBrowse}>
        <Text style={styles.locationSetupBrowseText}>Browse all routes without setting a location</Text>
      </Pressable>
    </View>
  );
}

function ExploreActionStrip({ hasPaddle, onOpenIntent }: {
  hasPaddle: boolean;
  onOpenIntent: (intent: ExploreIntentId) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.exploreActions}>
      <AppButton label="Find a different trip" icon={expanded ? 'chevron-up' : 'chevron-down'} variant="secondary"
        expanded={expanded} onPress={() => setExpanded(value => !value)} />
      {expanded ? <View style={styles.exploreActionGrid}>
        <ExploreActionChip label="Best nearby" icon="crosshairs-gps" onPress={() => onOpenIntent('best-nearby')} />
        {hasPaddle ? <ExploreActionChip label="Paddle now" icon="check-circle-outline" onPress={() => onOpenIntent('clean-now')} /> : null}
        <ExploreActionChip label="Camping" icon="tent" onPress={() => onOpenIntent('camping')} />
        <ExploreActionChip label="Quick float" icon="timer-outline" onPress={() => onOpenIntent('quick-float')} />
        <ExploreActionChip label="Full day" icon="sun-clock-outline" onPress={() => onOpenIntent('full-day')} />
        <ExploreActionChip label="All routes" icon="map-search-outline" onPress={() => onOpenIntent('all-routes')} />
      </View> : null}
    </View>
  );
}

function ExploreActionChip({
  label,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={[styles.exploreActionChip, disabled ? styles.exploreActionDisabled : null]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(disabled) }}
      aria-busy={Boolean(disabled)}
      disabled={disabled}
      onPress={onPress}
      android_ripple={foregroundRipple}
    >
      <MaterialCommunityIcons name={icon} color={colors.accent} size={16} />
      <Text style={styles.exploreActionText}>{label}</Text>
    </Pressable>
  );
}

function OutOfRangeState({
  locationLabel,
  onRequestRoute,
  onBrowseRoutes,
}: {
  locationLabel: string;
  onRequestRoute: () => void;
  onBrowseRoutes: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.outOfRangeCard}>
      <Text style={styles.emptyTitle}>No routes near {locationLabel}</Text>
      <Text style={styles.emptyText}>
        Browse supported rivers or request a route near you.
      </Text>
      <View style={styles.emptyActions}>
        <Pressable accessibilityRole="button" style={styles.emptyPrimaryButton} onPress={onRequestRoute}>
          <Text style={styles.emptyPrimaryButtonText}>Request a Route</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.emptySecondaryButton} onPress={onBrowseRoutes}>
          <Text style={styles.emptySecondaryButtonText}>Browse all rivers</Text>
        </Pressable>
      </View>
    </View>
  );
}

function SnapshotPill({ label, value, tone, onPress }: { label: string; value: number | null; tone: object; onPress: () => void }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const muted = !value && styles.snapshotMuted;
  const description = value === null ? `${label} count unavailable` : `${value} ${label} ${value === 1 ? 'route' : 'routes'}`;
  const content = (
    <View style={styles.snapshotCopy}>
      <Text style={[styles.snapshotValue, muted]}>{value ?? '—'}</Text>
      <Text style={[styles.snapshotLabel, muted]}>{label}</Text>
    </View>
  );
  if (!value) {
    return <View style={styles.snapshotPill} accessible accessibilityRole="text" accessibilityLabel={description}>{content}</View>;
  }
  return (
    <Pressable style={[styles.snapshotPill, tone]} onPress={onPress} android_ripple={foregroundRipple}
      accessibilityRole="button" accessibilityLabel={description} accessibilityHint={`Show ${label.toLowerCase()} routes in Explore.`}>
      {content}
      <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={17} />
    </Pressable>
  );
}

function emptyBoardHeadline(snapshot: ReturnType<typeof buildBoardSnapshot>, routes: BoardItem[]) {
  if (snapshot.skip && !snapshot.watch && !snapshot.paddleable) {
    const example = selectSkipExample(routes);
    const reason = example && (example.winter?.reason || example.readiness?.reason || example.summary.shortExplanation);
    if (example && reason) return { title: 'Skip paddling nearby today', reason: `${example.river.name}: ${normalizeApiText(reason)}` };
  }
  return { title: 'Current conditions need a recheck', reason: 'Check the latest readings before choosing a nearby route.' };
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  listContent: {
    padding: spacing.md,
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  headerStack: {
    gap: spacing.sm,
  },
  heroShell: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  locationSetup: {
    alignItems: 'center',
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  locationSetupIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.strongSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationSetupCopy: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  locationSetupEyebrow: {
    color: colors.accentDeep,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  locationSetupTitle: {
    color: colors.text,
    fontSize: 25,
    lineHeight: 30,
    fontWeight: '900',
    textAlign: 'center',
  },
  locationSetupBody: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  locationSetupButton: {
    alignSelf: 'stretch',
  },
  locationSetupBrowse: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  locationSetupBrowseText: {
    color: colors.accentDeep,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  heroTitleRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  appName: { flex: 1, color: colors.text, fontSize: 28, lineHeight: 33, fontWeight: '900' },
  freshness: { color: colors.textMuted, fontSize: 14, paddingHorizontal: spacing.md, lineHeight: 20 },
  snapshotSummary: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  snapshotContext: {
    flexGrow: 1,
    flexBasis: 140,
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  snapshotContextRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  snapshotNote: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  snapshotRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  snapshotPill: {
    flex: 1,
    minWidth: 0,
    borderRadius: radius.md,
    paddingHorizontal: 6,
    paddingVertical: spacing.sm,
    minHeight: 48,
    borderWidth: 1,
    borderColor: 'rgba(21, 49, 43, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  snapshotCopy: { flexShrink: 1 },
  snapshotMuted: { color: colors.textMuted },
  snapshotStrong: {
    backgroundColor: colors.strongSoft,
  },
  snapshotFair: {
    backgroundColor: colors.fairSoft,
  },
  snapshotNoGo: {
    backgroundColor: colors.noGoSoft,
  },
  snapshotValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
  },
  snapshotLabel: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  exploreActions: { gap: spacing.sm },
  coldWaterOption: { gap: spacing.xs },
  optionNote: { color: colors.textMuted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  exploreActionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  exploreActionChip: {
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  exploreActionDisabled: {
    opacity: 0.65,
  },
  exploreActionText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '900',
  },
  zeroReadyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  coldWaterToggle: {
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  coldWaterToggleText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  outOfRangeCard: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  emptyPrimaryButton: {
    minHeight: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    paddingHorizontal: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPrimaryButtonText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '900',
  },
  emptySecondaryButton: {
    minHeight: 42,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySecondaryButtonText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
  },
});
