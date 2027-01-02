import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useIsFocused } from '@react-navigation/native';
import { callStateForRating, type RankedWeekendRoute } from '@paddletoday/api-contract';
import { ImageBackground, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { BoardText as Text } from './board-text';
import { useRiverDetailQuery } from '../api/queries';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { callForRating } from '../lib/format';
import { campingFact, compactPaddleTime, routeDifficulty } from '../lib/route-facts';
import { dayDifference, dayWeather, weekendDays } from '../lib/weekend-days';
import { matchingRange, weekendBrief } from '../lib/weekend-display';
import { foregroundRipple, radius, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { ratingColors } from './rating-pill';
import { SaveToggleButton } from './save-toggle-button';

const offlinePhoto = require('../../assets/images/welcome-river.jpg');

export function WeekendPhoto({ route, small, children }: {
  route: RankedWeekendRoute;
  small?: boolean;
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(createStyles);
  const { photo, unavailable, onError } = useRoutePhoto(route.river);
  const illustrative = unavailable || photo.isPlaceholder;
  if (small && illustrative) return <View style={[styles.thumb, styles.fallback]}>
    <MaterialCommunityIcons accessible={false} name="waves" size={24} color={styles.link.color} />
  </View>;
  return <ImageBackground source={unavailable ? offlinePhoto : { uri: photo.uri }}
    resizeMethod="resize" fadeDuration={0} onError={unavailable ? undefined : onError}
    style={small ? styles.thumb : styles.media}>
    {children}
    {illustrative && <Text style={styles.caption}>Illustrative photo</Text>}
  </ImageBackground>;
}

export function WeekendCall({ route, stale }: { route: RankedWeekendRoute; stale: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { rating, score } = route.weekend;
  if (stale || !ratedWeekend(route)) return <Text style={styles.muted}>
    {stale ? 'Saved forecast · update needed' : 'Forecast unavailable'}
  </Text>;
  const tone = ratingColors(callStateForRating(rating) === 'paddle' ? 'Strong' : rating, colors);
  return <View style={[styles.badge, { backgroundColor: tone.backgroundColor }]}>
    <Text style={[styles.label, { color: tone.textColor }]}>{callForRating(rating, 'weekend', true)}</Text>
    <Text accessibilityLabel={'Score ' + score + ' out of 100'} style={[styles.score, { color: tone.textColor }]}>{score}</Text>
  </View>;
}

export function ratedWeekend(route: RankedWeekendRoute) {
  return Boolean(route.weekend.rating) && Number.isFinite(route.weekend.score);
}

export function WeekendConfidence({ route }: { route: RankedWeekendRoute }) {
  const styles = useThemedStyles(createStyles);
  const focused = useIsFocused();
  const { weekend, river } = route;
  const { data } = useRiverDetailQuery(focused && ratedWeekend(route) && weekend.label !== 'Weekend' ? river.slug : '');
  const outlook = data?.snapshotStatus !== 'stale' && data?.result.river.slug === river.slug
    ? data.result.outlooks.find(row => row.id === 'weekend') : undefined;
  const range = matchingRange(weekend, outlook);
  return <Text style={styles.confidence}>
    {range && 'Outlook ' + range.min + '–' + range.max + ' · '}{weekend.confidence ? weekend.confidence + ' confidence' : 'Confidence unavailable'}
  </Text>;
}

export function WeekendRiverCard({ river: route, saved, isStale, onToggleSaved, onPress, mode, tag, reason }: {
  reason?: string | null;
  river: RankedWeekendRoute;
  saved: boolean;
  isStale: boolean;
  onToggleSaved: () => void;
  onPress: () => void;
  mode: 'spotlight' | 'compact' | 'map';
  tag?: string;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const { river, weekend } = route;
  const featured = mode !== 'compact';
  const hero = mode === 'spotlight';
  const { weather, caution, recheck } = weekendBrief(weekend);
  const contrast = isStale || !ratedWeekend(route) ? null : dayDifference(weekend.days, weekend.forecastStartDate, weekend.forecastEndDate);
  const label = ratedWeekend(route) ? callForRating(weekend.rating, 'weekend') + ', weekend estimate, score ' + weekend.score : 'Forecast unavailable';
  const duration = compactPaddleTime(river.estimatedPaddleTime);
  const drive = route.travelLabel?.replace(/ away$/, '');
  const camping = campingFact(river);
  const facts = [river.distanceLabel, routeDifficulty(river), camping].filter(Boolean).join(' · ');
  const remind = !isStale && (recheck || weekend.confidence !== 'High' || weekend.rating !== route.current.rating ||
    callStateForRating(weekend.rating) !== 'paddle' || !!caution || weather.includes('Storm risk'));
  return <View style={[styles.card, mode === 'map' && styles.map]}>
    <Pressable onPress={onPress} android_ripple={foregroundRipple} accessibilityRole="button"
      accessibilityLabel={river.name + ', ' + river.reach + ', ' + (isStale ? 'saved forecast, update needed, ' : '') + label}
      accessibilityHint={[drive && 'Drive ' + drive, duration && 'Paddle ' + duration, !isStale && weekend.confidence + ' confidence',
        reason, facts, contrast, !isStale && weekendDays(weekend.days), !isStale && weather, caution, remind && 'Recheck before driving', 'Opens the weekend outlook.'].filter(Boolean).join('. ')}>
      {hero && <WeekendPhoto route={route}><Text style={styles.tag}>{tag}</Text></WeekendPhoto>}
      <View style={styles.body}>
        <View style={styles.row}>
          {!featured && width / fontScale >= 335 && <WeekendPhoto route={route} small />}
          <View style={styles.copy}>
            <View style={[styles.title, !hero && styles.reserve]}>
              <Text style={[styles.name, featured && styles.large]}>{river.name}</Text>
              {featured && <WeekendCall route={route} stale={isStale} />}
            </View>
            <Text style={[styles.reach, !hero && styles.reserve]}>{river.reach}</Text>
          </View>
        </View>
        {reason && <Text style={styles.reason}>{reason}</Text>}
        <View style={styles.details}>
          <View style={styles.facts}>
            {!featured && <WeekendCall route={route} stale={isStale} />}
            {drive && <View style={styles.unit}><MaterialCommunityIcons name="car-outline" size={16} color={colors.accent} /><Text style={styles.value}>{drive}</Text></View>}
            {duration && <View style={styles.unit}><MaterialCommunityIcons name="waves" size={16} color={colors.accent} /><Text style={styles.value}>{featured ? duration : duration.replace(/ or more$/, '+')}</Text></View>}
          </View>
          {!!facts && <Text style={styles.secondary}>{facts}</Text>}
        </View>
        <View style={featured && styles.forecast}>
          {isStale ? <View style={styles.facts}><Text style={styles.value}>Previous outlook</Text>
            {ratedWeekend(route) && <Text style={styles.muted}>Previous estimate {weekend.score}/100</Text>}</View>
            : featured ? <WeekendConfidence route={route} /> : null}
          {contrast && <Text style={styles.daySummary}>{contrast}</Text>}
          {!isStale && (weekend.days?.length ? <View style={styles.daily}>
            {([6, 0] as const).map(day => <View key={day} style={styles.dayLine}>
              <Text accessibilityLabel={day === 6 ? 'Saturday' : 'Sunday'} style={styles.day}>{day === 6 ? 'Sat' : 'Sun'}</Text>
              <Text style={styles.forecastText}>{dayWeather(weekend.days, day)}</Text>
            </View>)}
          </View> : <Text style={styles.muted}>{weekendDays(weekend.days)}</Text>)}
          {weather && (isStale || !weekend.days?.length) && <Text style={styles.muted}>{[!featured && !isStale && weekend.confidence && weekend.confidence + ' confidence', weather.replace(/ (\d+) mph/g, '\u00a0$1\u00a0mph')].filter(Boolean).join(' · ')}</Text>}
          {(!weather || !!weekend.days?.length) && !featured && !isStale && weekend.confidence && <Text style={styles.muted}>{weekend.confidence} confidence</Text>}
          {caution && <Text style={styles.warning}>{caution}</Text>}
        </View>
        {featured && <View style={[styles.title, !remind && styles.actionOnly]}>
          {remind && <Text style={styles.muted}>Recheck before driving</Text>}
          <View style={styles.unit}><Text style={styles.link}>View weekend outlook</Text>
            <MaterialCommunityIcons name="arrow-right" size={16} color={colors.accent} /></View>
        </View>}
      </View>
    </Pressable>
    <View style={styles.save}><SaveToggleButton routeSlug={river.slug} routeLabel={river.name + ': ' + river.reach}
      compact borderless={!hero} saved={saved} onPress={onToggleSaved} /></View>
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: { backgroundColor: colors.surfaceStrong, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  map: { borderWidth: 0, borderRadius: 0 },
  media: { height: 100, padding: 10, justifyContent: 'flex-end', alignItems: 'flex-start' },
  caption: { position: 'absolute', top: 8, left: 10, color: colors.textMuted, backgroundColor: colors.surfaceStrong, padding: 4, fontSize: 11, borderRadius: 5 },
  thumb: { width: 58, height: 54, borderRadius: 10, overflow: 'hidden' },
  fallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  tag: { backgroundColor: colors.surfaceStrong, color: colors.accent, fontWeight: '900', fontSize: 12, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  save: { position: 'absolute', right: 3, top: 3 },
  body: { padding: 12, gap: 8 },
  copy: { flex: 1, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 5 },
  actionOnly: { justifyContent: 'flex-end' },
  reserve: { paddingRight: 35 },
  name: { fontSize: 17, color: colors.text, fontWeight: '900', flexShrink: 1 },
  large: { fontSize: 20, letterSpacing: -0.45 },
  reach: { color: colors.textMuted, fontSize: 13, lineHeight: 17 },
  details: { gap: 5 },
  facts: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 12, rowGap: 5 },
  secondary: { fontSize: 13, lineHeight: 18, color: colors.text },
  reason: { color: colors.accentDeep, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  unit: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', gap: 4 },
  value: { color: colors.text, fontWeight: '700', flexShrink: 1, fontSize: 13 },
  badge: { flexDirection: 'row', gap: 5, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 9, maxWidth: '100%' },
  label: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  score: { fontSize: 15, fontWeight: '900' },
  confidence: { fontSize: 13, color: colors.text, fontWeight: '800' },
  muted: { fontSize: 12, lineHeight: 17, color: colors.textMuted, flexShrink: 1 },
  daySummary: { color: colors.text, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  daily: { gap: 3, marginVertical: 4 },
  dayLine: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  day: { color: colors.accentDeep, fontWeight: '900', fontSize: 13, lineHeight: 18, minWidth: 28 },
  forecastText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.text, fontVariant: ['tabular-nums'] },
  warning: { fontSize: 13, lineHeight: 18, color: colors.text },
  forecast: { backgroundColor: colors.canvas, borderRadius: 10, padding: 9, gap: 3 },
  link: { color: colors.accent, fontSize: 13, fontWeight: '800', flexShrink: 1 },
});
