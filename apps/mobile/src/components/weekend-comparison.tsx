import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { RankedWeekendRoute } from '@paddletoday/api-contract';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { BoardText as Text } from './board-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { campingFact, compactPaddleTime, routeDifficulty } from '../lib/route-facts';
import { weekendBrief, weekendDriveDifference } from '../lib/weekend-display';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { radius, type AppColors } from '../theme/tokens';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { dayDifference, dayWeather } from '../lib/weekend-days';
import { callForRating } from '../lib/format';
import { ratedWeekend, WeekendCall, WeekendConfidence, WeekendPhoto } from './weekend-river-card';

export function WeekendComparison({ routes, onOpen, onClose, choices, setChoices }: {
  choices: string[];
  setChoices: (slugs: string[]) => void;
  routes: RankedWeekendRoute[];
  onOpen: (route: RankedWeekendRoute) => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const inset = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const singleColumn = (width - 24) / fontScale < 280;
  const column = Math.floor((width - 24) / (singleColumn ? 1 : 2));
  const [picker, setPicker] = useState<number | null>(null);
  // Resolve against current rows on every refresh so scores can't be frozen in local state.
  const selected = choices.map(slug => routes.find(r => r.river.slug === slug)).filter((r): r is RankedWeekendRoute => !!r);
  const pair = [...new Set([...selected, ...routes])].slice(0, Math.max(2, selected.length));
  const [first, second] = pair;
  if (!first || !second) return null;
  const swipe = singleColumn || pair.length === 3;
  const contrast = (r: RankedWeekendRoute) => ratedWeekend(r) ? dayDifference(r.weekend.days, r.weekend.forecastStartDate, r.weekend.forecastEndDate) : null;
  const difference = weekendDriveDifference(first.travelMinutes, second.travelMinutes);
  const showSavings = pair.length === 2 && difference && !pair.some(r => r.weekend.rating === 'No-go');
  const shorter = (first.travelMinutes ?? Infinity) < (second.travelMinutes ?? Infinity) ? first : second;
  const shorterName = first.river.name === second.river.name ? shorter.river.reach : shorter.river.name;
  const label = (r: RankedWeekendRoute) => r.river.name + ', ' + r.river.reach;
  function close() {
    if (picker !== null) setPicker(null);
    else onClose();
  }
  function row(children: (r: RankedWeekendRoute, i: number) => ReactNode) {
    return <View style={styles.row}>{pair.map((r, i) => <View key={i} style={styles.cell}>{children(r,i)}</View>)}</View>;
  }
  function metric(title: string, get: (route: RankedWeekendRoute) => string | null | undefined, advantage?: RankedWeekendRoute) {
    return row(r => {
      const value = get(r) || 'Unavailable';
      return <View accessible accessibilityLabel={`${label(r)}, ${title}, ${value}`}
        style={[styles.metric, r === advantage && styles.highlight]}>
        <Text style={styles.muted}>{title}</Text>
        <Text style={[styles.value, r === advantage && styles.best]}>{value}</Text>
      </View>;
    });
  }
  return <Modal visible animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={close}>
    <View testID="weekend-comparison" style={[styles.page, { paddingTop: inset.top + 8, paddingBottom: inset.bottom }]}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>{picker === null ? 'Compare weekend routes' : 'Choose a route'}</Text>
        <Pressable accessibilityRole="button" onPress={close} style={styles.close}>
          <Text style={styles.link}>{picker === null ? 'Done' : 'Cancel'}</Text>
        </Pressable>
      </View>
      {picker !== null ? <ScrollView key="picker" contentContainerStyle={styles.picker}>
        {routes.filter(r => !pair.some((p, i) => p !== undefined && i !== picker && p === r)).map(r =>
          <Pressable key={r.river.slug} accessibilityRole="button" accessibilityLabel={'Choose ' + label(r)}
            accessibilityState={{ selected: r === pair[picker] }} style={styles.option}
            onPress={() => { const next = pair.map(p => p.river.slug); next[picker] = r.river.slug; setChoices(next); setPicker(null); }}>
            <View style={styles.flex}><Text style={styles.value}>{r.river.name}</Text>
              <Text style={styles.muted}>{r.river.reach}</Text></View>
            <WeekendCall route={r} stale={false} />
          </Pressable>)}
      </ScrollView> : <ScrollView key="pair" contentContainerStyle={styles.scroll}>
        <Text style={styles.note}>{pair.every(r => r.weekend.label === first.weekend.label) ? first.weekend.label : 'Different forecast dates'} · Scores cover the weekend. Recheck before driving.</Text>
        {routes.length > 2 && <Pressable accessibilityRole="button" style={styles.close}
          onPress={() => pair.length === 3 ? setChoices(pair.slice(0, 2).map(p => p.river.slug)) : setPicker(2)}>
          <Text style={styles.link}>{pair.length === 3 ? 'Remove third route' : 'Add third route'}</Text>
        </Pressable>}
        {swipe && <Text style={styles.muted}>{pair.length === 3 ? 'Swipe across to compare all three routes.' : 'Swipe across to compare both routes.'}</Text>}
        <ScrollView horizontal snapToInterval={swipe ? column : undefined} decelerationRate="fast"
          scrollEnabled={swipe} contentContainerStyle={swipe ? undefined : styles.fullWidth}>
        <View style={[styles.frame, swipe ? { width: column * pair.length } : styles.fullWidth]}>
          {row((r, i) => <Pressable onPress={() => setPicker(i)} disabled={routes.length < 3} accessibilityRole="button"
            accessibilityLabel={(routes.length > 2 ? 'Change route ' : 'Route ') + (i + 1) + ', ' + label(r)}>
            {!singleColumn && <WeekendPhoto route={r} />}
            <View style={styles.name}><Text style={[styles.value, styles.flex]}>{r.river.name}</Text>
              {routes.length > 2 && <MaterialCommunityIcons name="chevron-down" size={18} color={colors.accent} />}</View>
            <Text style={styles.reach}>{r.river.reach}</Text>
            {pair.some(p => p.weekend.label !== first.weekend.label) && <Text style={styles.reach}>{r.weekend.label}</Text>}
          </Pressable>)}
          {row(r => <View accessible accessibilityLabel={label(r) + ', ' + (ratedWeekend(r) ? callForRating(r.weekend.rating, 'weekend') + ', weekend score ' + r.weekend.score : 'Forecast unavailable')} style={styles.rating}><WeekendCall route={r} stale={false} /></View>)}
          {pair.some(p => p.travelLabel) ? metric('Drive', r => r.travelLabel?.replace(/ away$/, ''), showSavings ? shorter : undefined) : null}
          {row(r => <View style={styles.metric}><WeekendConfidence route={r} /></View>)}
          {pair.some(contrast) && metric('Day differences', contrast)}
          {metric('Saturday', r => dayWeather(r.weekend.days, 6))}
          {metric('Sunday', r => dayWeather(r.weekend.days, 0))}
          {metric('Paddle time', r => compactPaddleTime(r.river.estimatedPaddleTime))}
          {metric('Distance', r => r.river.distanceLabel)}
          {metric('Difficulty', r => routeDifficulty(r.river))}
          {metric('Camping', r => campingFact(r.river, { includeNoCamping: true }))}
          {row(r => {
            const { weather, caution } = weekendBrief(r.weekend);
            return <View style={styles.metric}>
              {!!weather && !r.weekend.days?.length && <Text style={styles.muted}>{weather}</Text>}
              {!!caution && <Text style={styles.reason}>{caution}</Text>}
            </View>;
          })}
          <View style={styles.buttons}>{pair.map(r => <Pressable key={r.river.slug} accessibilityRole="button"
            accessibilityLabel={'Open weekend outlook for ' + label(r)} onPress={() => onOpen(r)} style={styles.action}>
            <Text style={styles.open}>Outlook</Text><MaterialCommunityIcons name="arrow-right" size={17} color={colors.onAccent} />
          </Pressable>)}</View>
        </View>
        </ScrollView>
        {showSavings && <Text style={styles.difference}>
          {shorterName} saves {difference} each way.
        </Text>}
      </ScrollView>}
    </View>
  </Modal>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 23, fontWeight: '900', color: colors.text, flex: 1 },
  close: { minHeight: 48, minWidth: 48, paddingHorizontal: 6, justifyContent: 'center' },
  link: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  scroll: { gap: 10, paddingBottom: 24 },
  note: { fontSize: 13, color: colors.textMuted },
  fullWidth: { width: '100%' },
  frame: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceStrong, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', gap: 1, backgroundColor: colors.border },
  cell: { flex: 1, minWidth: 0, backgroundColor: colors.surfaceStrong },
  name: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 10, paddingVertical: 6 },
  flex: { flex: 1, minWidth: 0 },
  reach: { fontSize: 13, color: colors.textMuted, paddingHorizontal: 10 },
  rating: { padding: 8, alignItems: 'flex-start' },
  highlight: { backgroundColor: colors.accentSoft },
  best: { color: colors.accentDeep },
  metric: { flexGrow: 1, paddingHorizontal: 10, paddingVertical: 5, gap: 1, borderTopWidth: 1, borderColor: colors.border },
  muted: { fontSize: 13, color: colors.textMuted, lineHeight: 17 },
  value: { fontSize: 15, fontWeight: '800', color: colors.text },
  reason: { fontSize: 13, color: colors.text },
  difference: { fontSize: 14, fontWeight: '700', color: colors.accentDeep, backgroundColor: colors.accentSoft, padding: 12, borderRadius: radius.md },
  picker: { gap: 9, paddingBottom: 20 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 13, borderRadius: radius.md, backgroundColor: colors.surfaceStrong },
  buttons: { flexDirection: 'row', gap: 9 },
  action: { flex: 1, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.accent, minHeight: 48, padding: 8 },
  open: { fontSize: 14, fontWeight: '800', color: colors.onAccent, flexShrink: 1 },
});
