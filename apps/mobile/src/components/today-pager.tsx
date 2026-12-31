import { formatTravelDuration } from '@paddletoday/api-contract';
import { boardReason } from '../lib/board-reason';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, useState } from 'react';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
      {best && <RouteCard slide={best} featured active loadPhoto onOpen={onOpen} />}
      {rest.length > 0 && (
        <View style={styles.section} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 && <Pages key={width + pages} width={width} slides={rest} onOpen={onOpen}
            title={best ? 'More trips today' : 'Rivers to watch'} />}
        </View>
      )}
    </>
  );
}

function Pages({ slides, width, title, onOpen }: Props & { width: number; title: string }) {
  const pager = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const reducedMotion = useReducedMotion();
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const multiple = slides.length > 1;
  const cardWidth = multiple ? Math.round(width * 0.76) : width;
  const stride = cardWidth + spacing.sm;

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
        <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
        {multiple && <>{arrow(-1)}{arrow(1)}</>}
      </View>
      <ScrollView ref={pager} testID="today-pager" horizontal directionalLockEnabled
        snapToInterval={stride} decelerationRate="fast" showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.sm, paddingRight: width - cardWidth }}
        scrollEnabled={multiple} bounces={false} scrollEventThrottle={32} onScroll={event => {
          const page = Math.round(event.nativeEvent.contentOffset.x / stride);
          if (page >= 0 && page < slides.length) setIndex(page);
        }}>
        {slides.map((slide, i) => (
          <View key={slide.route.river.slug} style={{ width: cardWidth }} aria-hidden={i !== index}
            accessibilityElementsHidden={i !== index} importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}>
            <RouteCard slide={slide} active={i === index} loadPhoto={Math.abs(index - i) <= 1} onOpen={onOpen} />
          </View>
        ))}
      </ScrollView>
    </>
  );
}

function RouteCard({ slide, featured = false, active, loadPhoto, onOpen }: {
  slide: TodaySlide; featured?: boolean; active: boolean; loadPhoto: boolean; onOpen: Props['onOpen'];
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { isSaved, toggleSavedRiver } = useSavedRivers();
  const { route, label } = slide;
  const { slug, riverId, name, reach, state } = route.river;
  const image = useRoutePhoto(route.river, featured ? 'hero' : 'card');
  const decision = routeDecisionPresentation(route);
  const watch = decision.call === 'watch';
  const reason = boardReason(route, normalizeApiText(route.winter?.reason || (watch && route.readiness?.reason) || route.summary.shortExplanation));
  const category = featured ? 'Best Today' : watch ? 'Conditions only' : label;
  const drive = formatTravelDuration(route.travelMinutes);
  const duration = compactPaddleTime(route.river.estimatedPaddleTime);
  const journey = [drive && 'Drive ' + drive, duration && 'Paddle ' + duration].filter(Boolean).join(', ');
  const displayPhoto = loadPhoto && !image.unavailable && !image.photo.isPlaceholder;
  const stateLabel = stateAbbreviation(state);

  const cover = featured && displayPhoto;
  const badge = <Text style={[styles.badge, featured && styles.best, watch && styles.watch]}>{category}</Text>;

  return (
    <View style={cover ? styles.feature : styles.card}>
      <Pressable accessibilityRole="button" focusable={active} tabIndex={active ? 0 : -1}
        accessibilityLabel={`View conditions for ${name}: ${reach}. ${featured ? category : label}. ${decision.label}. ${decision.scoreLabel}. ${journey}. ${reason}`}
        onLayout={active && nativeTiming ? () => nativeTiming?.finish('home') : undefined}
        style={styles.content} onPress={() => onOpen(route)} android_ripple={foregroundRipple}>
        {displayPhoto ? (
          <ImageBackground style={featured ? styles.cover : styles.thumb} onError={image.onError}
            resizeMethod="resize" fadeDuration={0} source={{ uri: image.photo.uri }} />
        ) : null}
        <View style={cover ? styles.overlay : displayPhoto ? styles.thumbnailLabel : styles.noPhotoLabel}>
          {badge}
        </View>
        <View style={cover ? styles.featureCopy : styles.copy}>
          <View style={styles.row}>
            <Text style={cover ? styles.featureName : styles.name}>{name}</Text>
            {cover && <MaterialCommunityIcons name="chevron-right" color={colors.onImage} size={26} />}
          </View>
          <Text style={cover ? styles.reach : styles.meta}>{[reach, stateLabel].filter(Boolean).join(' · ')}</Text>
          <View style={styles.details}>
            <Text style={cover ? styles.score : watch ? styles.warning : styles.call}>{watch ? 'Watch' : decision.label}</Text>
            {decision.score !== null && <Text style={cover ? styles.score : styles.meta}
              accessibilityLabel={'Score ' + decision.score + ' out of 100'}>{decision.score}/100</Text>}
          </View>
          <View style={featured ? styles.times : styles.details}>
            {drive ? <Text style={cover ? styles.score : styles.meta}>Drive · {drive}</Text> : null}
            {duration ? <Text style={cover ? styles.score : styles.meta}>Paddle · {duration}</Text> : null}
          </View>
          {reason && (featured || watch || route.winter?.reason) ? (
            <Text style={cover ? styles.reach : watch || route.winter?.reason ? styles.warning : styles.meta}>{reason}</Text>
          ) : null}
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
  feature: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.canvasMuted },
  card: {
    flexGrow: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceStrong,
    borderWidth: 1, borderColor: colors.border,
  },
  content: { flexGrow: 1 },
  cover: { ...StyleSheet.absoluteFillObject },
  thumb: { height: 92, backgroundColor: colors.canvasMuted },
  overlay: { backgroundColor: 'rgba(15, 25, 22, 0.43)', minHeight: 90, padding: spacing.md, paddingRight: 64 },
  thumbnailLabel: { position: 'absolute', top: spacing.sm, left: spacing.sm, right: 64 },
  noPhotoLabel: { paddingHorizontal: 12, paddingTop: 8, minHeight: 44, paddingRight: 60 },
  details: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, alignItems: 'center' },
  times: { gap: 2 },
  call: { color: colors.text, fontSize: 13, fontWeight: '700' },
  badge: {
    alignSelf: 'flex-start', color: colors.accentDeep, backgroundColor: colors.surfaceStrong, borderRadius: radius.pill,
    paddingVertical: 6, paddingHorizontal: 10, fontWeight: '800', fontSize: 12,
  },
  best: { backgroundColor: colors.strongSoft, textTransform: 'uppercase', letterSpacing: 0.6 },
  watch: { backgroundColor: colors.fairSoft, color: colors.fair },
  bookmark: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  featureCopy: { backgroundColor: colors.photoScrim, padding: spacing.md, gap: 4 },
  copy: { padding: 12, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  featureName: { flex: 1, color: colors.onImage, fontSize: 27, lineHeight: 32, fontWeight: '900' },
  name: { flex: 1, color: colors.text, fontSize: 16, lineHeight: 21, fontWeight: '800' },
  reach: { color: colors.onImage, fontSize: 14, lineHeight: 19, fontWeight: '700' },
  score: { color: colors.onImage, fontSize: 13, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  warning: { color: colors.fair, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  section: { borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.xs, gap: spacing.xs },
  headingRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  heading: { flex: 1, color: colors.text, fontSize: 20, fontWeight: '800' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  circle: {
    width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceStrong, borderColor: colors.border, borderWidth: 1,
  },
  disabled: { opacity: 0.4 },
});
