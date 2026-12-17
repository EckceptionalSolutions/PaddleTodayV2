import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, useState } from 'react';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { normalizeApiText } from '../lib/format';
import { formatTravelTime } from '../lib/location';
import { routeDecisionPresentation } from '../lib/map-decision';
import { nativeTiming } from '../lib/native-timing';
import type { NearbyRiverPick } from '../lib/ranking';
import { stateAbbreviation } from '../lib/state-labels';
import type { TodaySlide } from '../lib/today-slides';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { decisionColors } from './rating-pill';
import { SaveToggleButton } from './save-toggle-button';

type Props = { slides: TodaySlide[]; onOpen: (route: NearbyRiverPick) => void };

export function TodayPager({ slides, onOpen }: Props) {
  const [width, setWidth] = useState(0);
  // A change to the set of rivers or the available width invalidates page offsets.
  const pages = slides.map(({ route, label }) => label + '/' + route.river.slug).join('|');
  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ minHeight: 196 }}>
      {width > 0 && <Pages key={width + pages} width={width} slides={slides} onOpen={onOpen} />}
    </View>
  );
}

function Pages({ slides, width, onOpen }: Props & { width: number }) {
  const pager = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const reducedMotion = useReducedMotion();
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  function goTo(page: number) {
    pager.current?.scrollTo({ x: page * width, animated: !reducedMotion });
  }

  function arrow(step: -1 | 1) {
    const target = index + step;
    const disabled = !slides[target];
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={step < 0 ? 'Previous river' : 'Next river'}
        disabled={disabled} accessibilityState={{ disabled }} style={styles.arrow} onPress={() => goTo(target)}>
        <MaterialCommunityIcons name={step < 0 ? 'chevron-left' : 'chevron-right'} size={24}
          color={disabled ? colors.border : colors.accent} />
      </Pressable>
    );
  }

  return (
    <>
      <ScrollView ref={pager} testID="today-pager" horizontal pagingEnabled directionalLockEnabled
        showsHorizontalScrollIndicator={false} scrollEnabled={slides.length > 1} bounces={false}
        scrollEventThrottle={32} onScroll={event => {
          const page = Math.round(event.nativeEvent.contentOffset.x / width);
          if (page >= 0 && page < slides.length) setIndex(page);
        }}>
        {slides.map((slide, i) => (
          <View key={slide.route.river.slug} style={{ width }} aria-hidden={i !== index}
            accessibilityElementsHidden={i !== index} importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}>
            <RouteSlide slide={slide} active={i === index} loadPhoto={Math.abs(index - i) <= 1} onOpen={onOpen} />
          </View>
        ))}
      </ScrollView>
      {slides.length > 1 && (
        <View style={styles.pagination}>
          {arrow(-1)}
          <View style={styles.dots}>
            {slides.map(({ route, label }, i) => (
              <Pressable key={route.river.slug} accessibilityRole="button" style={styles.dotTarget}
                accessibilityLabel={`${label}, ${route.river.name}, ${i + 1} of ${slides.length}`}
                accessibilityState={{ selected: index === i }} aria-pressed={index === i} onPress={() => goTo(i)}>
                <View style={[styles.dot, index === i && styles.activeDot]} />
              </Pressable>
            ))}
          </View>
          {arrow(1)}
        </View>
      )}
    </>
  );
}

function RouteSlide({ slide, active, loadPhoto, onOpen }: {
  slide: TodaySlide; active: boolean; loadPhoto: boolean; onOpen: Props['onOpen'];
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { isSaved, toggleSavedRiver } = useSavedRivers();
  const { route, label } = slide;
  const { slug, riverId, name, reach, state } = route.river;
  const image = useRoutePhoto(route.river, 'hero');
  const decision = routeDecisionPresentation(route);
  const badge = decisionColors(route.rating, decision.readiness, colors);
  const watch = decision.call === 'watch';
  const reason = normalizeApiText(route.winter?.reason || (watch && route.readiness?.reason) || route.summary.shortExplanation);

  return (
    <ImageBackground style={styles.image} onError={image.onError} resizeMethod="resize" fadeDuration={0}
      source={loadPhoto && !image.unavailable ? { uri: image.photo.uri } : undefined}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" disabled={!active}
          accessibilityLabel={`View conditions for ${name}: ${reach}. ${label}. ${decision.label}. ${decision.scoreLabel}. ${reason}`}
          onLayout={active && nativeTiming ? () => nativeTiming?.finish('home') : undefined}
          style={styles.content} onPress={() => onOpen(route)} android_ripple={foregroundRipple}>
          <View style={[styles.score, { backgroundColor: badge.backgroundColor }]}>
            <Text style={[styles.verdict, { color: badge.textColor }]}>{decision.label}</Text>
            <Text style={[styles.value, { color: badge.textColor }]}>{decision.scoreLabel}</Text>
          </View>
          <View style={styles.copy}>
            <Text style={styles.category}>{label}</Text>
            <View style={styles.row}>
              <Text style={styles.name}>{name}</Text>
              <MaterialCommunityIcons name="chevron-right" color={colors.onImage} size={26} />
            </View>
            <Text style={styles.reach}>
              {[reach, stateAbbreviation(state), formatTravelTime(route.travelMinutes)].filter(Boolean).join(' · ')}
            </Text>
            {watch || route.winter?.reason ? <Text style={styles.warning}>{reason}</Text> : null}
          </View>
        </Pressable>
        {active && <View style={styles.bookmark}>
          <SaveToggleButton routeSlug={slug} routeLabel={name + ': ' + reach} compact saved={isSaved(slug)}
            onPress={() => void toggleSavedRiver({ slug, riverId, name, reach })} />
        </View>}
      </View>
    </ImageBackground>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  image: { flexGrow: 1, backgroundColor: colors.canvasMuted },
  overlay: { flexGrow: 1, backgroundColor: colors.photoScrim },
  content: { flexGrow: 1, justifyContent: 'space-between', minHeight: 196, gap: spacing.lg, padding: spacing.md },
  bookmark: { position: 'absolute', top: spacing.md, right: spacing.md },
  score: {
    alignSelf: 'flex-start', alignItems: 'center', maxWidth: '75%', paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm, borderRadius: radius.md, gap: 2, backgroundColor: colors.surfaceOverlay,
  },
  verdict: { fontSize: 16, fontWeight: '900' },
  value: { fontSize: 11, fontWeight: '800' },
  copy: { gap: 4 },
  category: { color: colors.onImage, textTransform: 'uppercase', fontWeight: '800', fontSize: 12, letterSpacing: 1.2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  name: { flex: 1, color: colors.onImage, fontSize: 28, lineHeight: 32, fontWeight: '900' },
  reach: { color: colors.onImage, fontSize: 14, fontWeight: '700' },
  warning: { color: colors.onImage, fontSize: 13, lineHeight: 19, fontWeight: '700' },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', flexShrink: 1 },
  dotTarget: { width: 44, height: 44, flexShrink: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.textMuted },
  activeDot: { width: 22, backgroundColor: colors.accent },
});
