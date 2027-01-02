import { formatTravelDuration } from '@paddletoday/api-contract';
import { boardReason } from '../lib/board-reason';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, useState } from 'react';
import { BoardText as Text } from './board-text';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { normalizeApiText } from '../lib/format';
import { routeDecisionPresentation } from '../lib/map-decision';
import { nativeTiming } from '../lib/native-timing';
import type { NearbyRiverPick } from '../lib/ranking';
import { compactPaddleTime } from '../lib/route-facts';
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
  const styles = useThemedStyles(createStyles);
  const best = slides[0]?.label === 'Recommended' ? slides[0] : undefined;
  const rest = best ? slides.slice(1) : slides;
  // Reset snap offsets when changing location, cold-water preferences or screen size.
  const pages = rest.map(({ route, label }) => label + '/' + route.river.slug).join('|');
  return (
    <>
      {best && (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>Best Today</Text>
          <RouteCard slide={best} spotlight active loadPhoto onOpen={onOpen} />
        </View>
      )}
      {rest.length > 0 && (
        <View style={styles.section} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 && <Pages key={width + pages} width={width} slides={rest} onOpen={onOpen}
            spotlight={!best} />}
        </View>
      )}
    </>
  );
}

function Pages({ slides, width, spotlight, onOpen }: Props & { width: number; spotlight: boolean }) {
  const pager = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const reducedMotion = useReducedMotion();
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const multiple = slides.length > 1;
  const stride = width + spacing.sm;

  function arrow(step: -1 | 1) {
    const target = index + step;
    const disabled = !slides[target];
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={step < 0 ? 'Previous river' : 'Next river'}
        disabled={disabled} accessibilityState={{ disabled }} style={styles.arrow}
        onPress={() => pager.current?.scrollTo({ x: target * stride, animated: !reducedMotion })}>
        <View style={[styles.circle, disabled && styles.disabled]}>
          <MaterialCommunityIcons name={step < 0 ? 'chevron-left' : 'chevron-right'} size={22} color={colors.accent} />
        </View>
      </Pressable>
    );
  }

  return (
    <>
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={styles.heading}>{spotlight ? 'Rivers to watch' : 'More trips today'}</Text>
        {multiple && <>
          {arrow(-1)}
          <Text style={styles.counter} accessibilityLiveRegion="polite">{index + 1} / {slides.length}</Text>
          {arrow(1)}
        </>}
      </View>
      <ScrollView ref={pager} testID="today-pager" horizontal directionalLockEnabled
        snapToInterval={stride} decelerationRate="fast" showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.sm }}
        scrollEnabled={multiple} bounces={false} scrollEventThrottle={32} onScroll={event => {
          const page = Math.round(event.nativeEvent.contentOffset.x / stride);
          if (page >= 0 && page < slides.length) setIndex(page);
        }}>
        {slides.map((slide, i) => (
          <View key={slide.route.river.slug} style={{ width }} aria-hidden={i !== index}
            accessibilityElementsHidden={i !== index} importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}>
            <RouteCard slide={slide} spotlight={spotlight} active={i === index} loadPhoto={Math.abs(index - i) <= 1} onOpen={onOpen} />
          </View>
        ))}
      </ScrollView>
    </>
  );
}

function RouteCard({ slide, spotlight, active, loadPhoto, onOpen }: {
  slide: TodaySlide; spotlight: boolean; active: boolean; loadPhoto: boolean; onOpen: Props['onOpen'];
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { isSaved, toggleSavedRiver } = useSavedRivers();
  const { route, label } = slide;
  const { slug, riverId, name, reach, state } = route.river;
  const image = useRoutePhoto(route.river, spotlight ? 'hero' : 'card');
  const decision = routeDecisionPresentation(route);
  const watch = decision.call === 'watch';
  const reason = boardReason(route, normalizeApiText(route.winter?.reason || (watch && route.readiness?.reason) || route.summary.shortExplanation));
  const { height, width, fontScale } = useWindowDimensions();
  const short = height / fontScale < 620;
  const narrow = width / fontScale < 290;
  const tone = decisionColors(route.rating, decision.readiness, colors);
  const drive = formatTravelDuration(route.travelMinutes);
  const duration = compactPaddleTime(route.river.estimatedPaddleTime);
  const journey = [drive && 'Drive ' + drive, duration && 'Paddle ' + duration].filter(Boolean).join(', ');
  const displayPhoto = loadPhoto && !image.unavailable && !image.photo.isPlaceholder;
  const stateLabel = stateAbbreviation(state);

  const call = (
    <View style={styles.call}>
      <Text style={[styles.pill, { backgroundColor: tone.backgroundColor, color: tone.textColor }]}>
        {watch ? 'Watch' : decision.label}
      </Text>
      {decision.score !== null && (
        <Text style={[styles.score, { color: tone.textColor }]} accessibilityLabel={'Score ' + decision.score + ' out of 100'}>
          {decision.score}/100
        </Text>
      )}
    </View>
  );
  const photo = displayPhoto ? (
    <Image style={StyleSheet.absoluteFill} resizeMode="cover"
      onError={image.onError} resizeMethod="resize" fadeDuration={0} source={{ uri: image.photo.uri }} />
  ) : null;

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" focusable={active} tabIndex={active ? 0 : -1}
        accessibilityLabel={`View conditions for ${name}: ${reach}. ${label === 'Recommended' ? 'Best Today' : label}. ${decision.label}. ${decision.scoreLabel}. ${journey}. ${reason}`}
        onLayout={active && nativeTiming ? () => nativeTiming?.finish('home') : undefined}
        style={spotlight ? styles.feature : styles.quick} onPress={() => onOpen(route)} android_ripple={foregroundRipple}>
        {spotlight ? (
          <View style={[styles.banner, displayPhoto && (short ? styles.shortPhoto : styles.fullPhoto)]}>
            {photo}
            {call}
          </View>
        ) : !narrow && photo ? <View style={styles.thumbnail}>{photo}</View> : null}
        <View style={[styles.copy, spotlight && styles.featureCopy]}>
          {watch ? <Text style={styles.emphasis}>Conditions only</Text>
            : !spotlight && <Text style={styles.category}>{label}</Text>}
          <Text style={spotlight ? styles.featureName : styles.name}>{name}</Text>
          <Text style={styles.meta}>{[reach, stateLabel].filter(Boolean).join(' · ')}</Text>
          {!spotlight && call}
          <View style={styles.times}>
            {drive ? (
              <View style={styles.time}>
                <MaterialCommunityIcons name="car-outline" size={17} color={colors.accent} />
                <Text style={styles.meta} accessibilityLabel={'Drive · ' + drive}>{drive}</Text>
              </View>
            ) : null}
            {duration ? (
              <View style={styles.time}>
                <MaterialCommunityIcons name="waves" size={17} color={colors.accent} />
                <Text style={styles.meta} accessibilityLabel={'Paddle · ' + duration}>{duration}</Text>
              </View>
            ) : null}
          </View>
          {reason ? <Text style={watch || route.winter?.reason ? styles.warning : styles.reason}>{reason}</Text> : null}
        </View>
      </Pressable>
      {active && <View style={styles.bookmark}>
        <SaveToggleButton routeSlug={slug} routeLabel={name + ': ' + reach} compact saved={isSaved(slug)}
          onPress={() => void toggleSavedRiver({ slug, riverId, name, reach })} />
      </View>}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  section: { gap: spacing.sm },
  headingRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  heading: { flex: 1, color: colors.text, fontSize: 18, lineHeight: 22, fontWeight: '800' },
  counter: { fontSize: 12, fontWeight: '600', color: colors.textMuted, fontVariant: ['tabular-nums'] },
  card: {
    flexGrow: 1, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceStrong,
    borderWidth: 1, borderColor: colors.border,
  },
  feature: { flexGrow: 1 },
  quick: { flexGrow: 1, flexDirection: 'row', gap: spacing.md, padding: 10 },
  banner: { minHeight: 58, padding: 10, paddingRight: 64, alignItems: 'flex-start' },
  shortPhoto: { minHeight: 84 },
  fullPhoto: { minHeight: 132 },
  thumbnail: { width: '25%', borderRadius: radius.md, overflow: 'hidden' },
  bookmark: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  copy: { flex: 1, gap: 4 },
  featureCopy: { padding: spacing.md },
  featureName: { color: colors.text, fontSize: 22, lineHeight: 26, fontWeight: '800' },
  category: { paddingRight: 48, color: colors.accentDeep, fontWeight: '700', fontSize: 12, lineHeight: 16 },
  name: { paddingRight: 48, color: colors.text, fontSize: 18, lineHeight: 22, fontWeight: '800' },
  call: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6,
    borderRadius: radius.lg, backgroundColor: colors.surfaceStrong, padding: 3,
  },
  pill: { overflow: 'hidden', borderRadius: radius.pill, paddingVertical: 4, paddingHorizontal: 9, fontSize: 13, fontWeight: '800' },
  score: { fontWeight: '800', fontSize: 14, paddingRight: 6 },
  meta: { color: colors.textMuted, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  times: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: 4, marginVertical: 2 },
  time: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5 },
  reason: { color: colors.text, fontSize: 14, lineHeight: 19 },
  warning: { color: colors.fair, fontSize: 14, lineHeight: 19 },
  emphasis: { paddingRight: 44, color: colors.fair, fontSize: 13, fontWeight: '700' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  circle: {
    width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceStrong, borderColor: colors.border, borderWidth: 1,
  },
  disabled: { opacity: 0.4 },
});
