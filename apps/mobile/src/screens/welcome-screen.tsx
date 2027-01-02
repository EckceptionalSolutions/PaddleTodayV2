import { signedPoints } from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useRiverSummaryQuery } from '../api/queries';
import { AppButton } from '../components/app-button';
import { WelcomeBrand, WelcomePreview } from '../components/welcome-preview';
import { WebReady } from '../components/web-ready';
import { trackAppEvent } from '../lib/observability';
import { eligibleTodayPick, selectBestNowPicks } from '../lib/ranking';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export default function WelcomeScreen() {
  return <WebReady title="Loading Paddle Today"><WelcomeContent /></WebReady>;
}

function WelcomeContent() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const summaryQuery = useRiverSummaryQuery();
  const carouselIndexRef = useRef(0);
  const carouselTranslateX = useRef(new Animated.Value(0)).current;
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [carouselWidth, setCarouselWidth] = useState(0);
  const availableHeight = windowHeight - insets.top - insets.bottom;
  const compact = availableHeight < 710;
  const slideWidth = carouselWidth || Math.min(540, windowWidth);
  const route = useMemo(() => {
    const rivers = summaryQuery.data?.rivers ?? [];
    return selectBestNowPicks(rivers.filter(row => row.readiness?.status === 'ready' && eligibleTodayPick(row)), undefined, 1)[0];
  }, [summaryQuery.data]);
  const score = route ? route.scoreBreakdown : {
    riverQuality: 90, windAdjustment: -6, temperatureAdjustment: -2,
    rainAdjustment: 0, comfortAdjustment: 0, rawTripScore: 82, finalScore: 82,
  };
  // Never fill gaps in a real route's score with illustrative values.
  const factors = score && (!route || score.finalScore === route.score) ? [
    { icon: 'waves', label: 'Water level and trend', points: score.riverQuality },
    { icon: 'weather-windy', label: 'Wind', points: score.windAdjustment },
    { icon: 'thermometer', label: 'Temperature', points: score.temperatureAdjustment },
    { icon: 'weather-pouring', label: 'Rain and season', points: score.rainAdjustment + score.comfortAdjustment },
    ...(score.finalScore !== score.rawTripScore
      ? [{ icon: 'alert-outline' as const, label: 'Score limit', points: score.finalScore - score.rawTripScore }] : []),
  ] as const : [];

  const carouselPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_event, gesture) => {
          const currentIndex = carouselIndexRef.current;
          const currentOffset = -currentIndex * slideWidth;
          const movingPastStart = currentIndex === 0 && gesture.dx > 0;
          const movingPastEnd = currentIndex === 2 && gesture.dx < 0;
          const resistedDistance = movingPastStart || movingPastEnd ? gesture.dx * 0.2 : gesture.dx;
          carouselTranslateX.setValue(currentOffset + resistedDistance);
        },
        onPanResponderRelease: (_event, gesture) => {
          const currentIndex = carouselIndexRef.current;
          const movedFarEnough = Math.abs(gesture.dx) >= Math.min(56, slideWidth * 0.16);
          const movedFastEnough = Math.abs(gesture.vx) >= 0.35;
          const direction =
            movedFarEnough || movedFastEnough
              ? gesture.dx < 0
                ? 1
                : -1
              : 0;
          showCarouselSlide(currentIndex + direction);
        },
        onPanResponderTerminate: () => {
          showCarouselSlide(carouselIndexRef.current);
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [carouselTranslateX, slideWidth, reducedMotion],
  );

  useEffect(() => {
    trackAppEvent('app_tour_shown', {});
  }, []);

  useEffect(() => {
    carouselTranslateX.stopAnimation();
    carouselTranslateX.setValue(-carouselIndexRef.current * slideWidth);
  }, [carouselTranslateX, slideWidth, reducedMotion]);

  function openPaddleToday() {
    trackAppEvent('app_tour_open_app_tapped', { slide: carouselIndex + 1 });
    router.replace('/' as never);
  }

  function showCarouselSlide(index: number) {
    const nextIndex = Math.max(0, Math.min(2, index));
    updateCarouselIndex(nextIndex);
    carouselTranslateX.stopAnimation();
    if (reducedMotion) {
      carouselTranslateX.setValue(-slideWidth * nextIndex);
      return;
    }
    Animated.timing(carouselTranslateX, {
      toValue: -slideWidth * nextIndex,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }

  function updateCarouselIndex(index: number) {
    const nextIndex = Math.max(0, Math.min(2, index));
    if (nextIndex === carouselIndexRef.current) {
      return;
    }

    carouselIndexRef.current = nextIndex;
    setCarouselIndex(nextIndex);
    trackAppEvent('welcome_slide_viewed', { slide: nextIndex + 1 });
  }

  function slide(index: number, content: ReactNode) {
    const hidden = carouselIndex !== index;
    return (
      <ScrollView style={{ width: slideWidth, flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.slide}
        testID={`welcome-slide-${index + 1}`} accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'} aria-hidden={hidden}>
        {content}
      </ScrollView>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.sm }]}>
      <WelcomeBrand>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to More" style={styles.close}
          onPress={() => router.replace('/more' as never)}>
          <MaterialCommunityIcons name="close" size={24} color={colors.accentDeep} />
        </Pressable>
      </WelcomeBrand>
      <View style={styles.carousel} onLayout={event => setCarouselWidth(event.nativeEvent.layout.width)}
        {...carouselPanResponder.panHandlers}>
        <Animated.View testID="welcome-carousel-track"
          style={[styles.track, { width: slideWidth * 3, transform: [{ translateX: carouselTranslateX }] }]}>
          {slide(0, <>
            <WelcomePreview route={route} photoHeight={Math.min(320, Math.round(availableHeight * (compact ? 0.21 : 0.35)))} />
            <View style={[styles.copy, compact && styles.compactCopy]}>
              <Text accessibilityRole="header" style={[styles.title, compact && styles.compactTitle]}>Read a route card</Text>
              <Text style={styles.body}>Start with Paddle, Watch or Skip. Open the route for the reason, hazards and put-in and take-out details.</Text>
            </View>
          </>)}
          {slide(1, <View style={[styles.copy, compact && styles.compactCopy]}>
            <Text accessibilityRole="header" style={[styles.title, compact && styles.compactTitle]}>How scores work</Text>
            <Text style={styles.body}>Good and Strong are score bands. Warnings or missing readings can change the recommendation.</Text>
            <WelcomePreview route={route} />
            {factors.length ? <View style={styles.group}>
              {factors.map(({ icon, label, points }, index) => (
                <View key={label} style={[styles.row, compact && styles.compactFactor, index > 0 && styles.divider]}>
                  <MaterialCommunityIcons name={icon} color={colors.accent} size={22} accessible={false} />
                  <Text style={styles.label}>{label}</Text>
                  <Text style={styles.points}>{signedPoints(points)}</Text>
                </View>
              ))}
            </View> : <Text style={styles.body}>Check the route page for the latest readings.</Text>}
          </View>)}
          {slide(2, <View style={[styles.copy, compact && styles.compactCopy]}>
            <Text accessibilityRole="header" style={[styles.title, compact && styles.compactTitle]}>Plan your paddle</Text>
            {!compact ? <Text style={styles.body}>Start with a place, a date or a favorite river.</Text> : null}
            <View style={styles.group}>
              {([
                ['map-outline', 'Explore', 'Map and list views', '/explore'],
                ['calendar-weekend-outline', 'Weekend', 'Saturday and Sunday forecasts', '/weekend'],
                ['bookmark-outline', 'Saved', 'Saved routes and alerts', '/saved'],
                ['kayaking', 'Trips', 'Shuttles and paddle logs', '/trips'],
              ] as const).map(([icon, title, detail, href], index) => (
                <Pressable key={title} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail}
                  disabled={carouselIndex !== 2} focusable={carouselIndex === 2}
                  style={[styles.row, compact && styles.compactRow, index > 0 && styles.divider]} onPress={() => router.replace(href)}>
                  <MaterialCommunityIcons name={icon} color={colors.accent} size={24} accessible={false} />
                  <View style={styles.link}>
                    <Text style={styles.linkTitle}>{title}</Text>
                    <Text style={styles.description}>{detail}</Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={22} accessible={false} />
                </Pressable>
              ))}
            </View>
          </View>)}
        </Animated.View>
      </View>
      <View style={styles.footer}>
        <View style={styles.nav}>
          <Text accessibilityLiveRegion="polite" style={styles.count}>{carouselIndex + 1} of 3</Text>
          <View style={styles.dots}>
            {[0, 1, 2].map(index => (
              <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Go to welcome page ${index + 1}`}
                accessibilityState={{ selected: carouselIndex === index }} onPress={() => showCarouselSlide(index)} style={styles.dotButton}>
                <View style={[styles.dot, carouselIndex === index && styles.activeDot]} />
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={carouselIndex === 2 ? 'Previous welcome page' : 'Next welcome page'}
            onPress={() => showCarouselSlide(carouselIndex === 2 ? 1 : carouselIndex + 1)} style={styles.next}>
            {carouselIndex === 2 ? <MaterialCommunityIcons name="chevron-left" size={18} color={colors.accentDeep} /> : null}
            <Text style={styles.nextLabel}>{carouselIndex === 2 ? 'Back' : 'Next'}</Text>
            {carouselIndex !== 2 ? <MaterialCommunityIcons name="chevron-right" size={18} color={colors.accentDeep} /> : null}
          </Pressable>
        </View>
        <View style={styles.note}>
          <MaterialCommunityIcons name="shield-check-outline" size={18} color={colors.accent} accessible={false} />
          <Text style={styles.safety}>Always confirm gauges, weather, access, closures, and hazards before launching.</Text>
        </View>
        <AppButton label="Open PaddleToday" icon="arrow-right" onPress={openPaddleToday} style={styles.open} />
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center', backgroundColor: colors.canvas },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -spacing.sm },
  carousel: { flex: 1, overflow: 'hidden' },
  track: { flex: 1, flexDirection: 'row' },
  slide: { flexGrow: 1, paddingBottom: spacing.sm },
  copy: { padding: spacing.lg, gap: spacing.md },
  compactCopy: { gap: spacing.sm, paddingVertical: spacing.sm },
  compactTitle: { fontSize: 23, lineHeight: 28 },
  compactRow: { paddingVertical: spacing.sm },
  compactFactor: { paddingVertical: 6, minHeight: 36 },
  title: { color: colors.text, fontSize: 27, lineHeight: 33, letterSpacing: -0.6, fontWeight: '800' },
  body: { ...typography.body, color: colors.textMuted },
  group: { backgroundColor: colors.surfaceStrong, borderRadius: radius.lg, paddingHorizontal: spacing.lg },
  row: { minHeight: 44, flexDirection: 'row', gap: spacing.md, alignItems: 'center', paddingVertical: spacing.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.canvasMuted },
  label: { ...typography.body, color: colors.text, flex: 1 },
  points: { ...typography.section, color: colors.accentDeep },
  link: { flex: 1, gap: spacing.xs },
  linkTitle: { ...typography.section, color: colors.text },
  description: { ...typography.supporting, color: colors.textMuted },
  footer: { paddingHorizontal: spacing.lg, gap: spacing.sm, borderTopColor: colors.border, borderTopWidth: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { ...typography.label, color: colors.textMuted, flexShrink: 1 },
  dots: { flexDirection: 'row' },
  dotButton: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { height: 8, width: 8, borderRadius: 4, backgroundColor: colors.border },
  activeDot: { width: 26, backgroundColor: colors.accent },
  next: { flexDirection: 'row', minHeight: 44, alignItems: 'center', flexShrink: 1 },
  nextLabel: { ...typography.label, color: colors.accentDeep, flexShrink: 1 },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  safety: { ...typography.caption, color: colors.textMuted, flex: 1 },
  open: { minHeight: 48 },
});
