import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { RankedWeekendRoute } from '@paddletoday/api-contract';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { campingFact, compactPaddleTime, routeDifficulty } from '../lib/route-facts';
import { weekendBrief, weekendDriveDifference } from '../lib/weekend-display';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { radius, type AppColors } from '../theme/tokens';
import { WeekendCall, WeekendConfidence, WeekendPhoto } from './weekend-river-card';

export function WeekendComparison({ routes, onOpen, onClose }: {
  routes: RankedWeekendRoute[];
  onOpen: (route: RankedWeekendRoute) => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const inset = useSafeAreaInsets();
  const [choices, setChoices] = useState(() => routes.slice(0, 2).map(r => r.river.slug));
  const [picker, setPicker] = useState<number | null>(null);
  // Resolve against current rows on every refresh so scores can't be frozen in local state.
  const first = routes.find(r => r.river.slug === choices[0]) ?? routes[0];
  const second = routes.find(r => r.river.slug === choices[1] && r !== first) ?? routes.find(r => r !== first);
  if (!first || !second) return null;
  const pair = [first, second];
  const difference = weekendDriveDifference(first.travelMinutes, second.travelMinutes);
  const showSavings = difference && !pair.some(r => r.weekend.rating === 'No-go');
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
    return row(r => <View style={[styles.metric, r === advantage && styles.highlight]}>
      <Text style={styles.muted}>{title}</Text>
      <Text style={[styles.value, r === advantage && styles.best]}>{get(r) || 'Unavailable'}</Text>
    </View>);
  }
  return <Modal visible animationType="slide" onRequestClose={close}>
    <View style={[styles.page, { paddingTop: inset.top + 8, paddingBottom: inset.bottom }]}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>{picker === null ? 'Compare trips' : 'Choose a route'}</Text>
        <Pressable accessibilityRole="button" onPress={close} style={styles.close}>
          <Text style={styles.link}>{picker === null ? 'Done' : 'Cancel'}</Text>
        </Pressable>
      </View>
      {picker !== null ? <ScrollView key="picker" contentContainerStyle={styles.picker}>
        {routes.filter(r => r !== pair[1 - picker]).map(r =>
          <Pressable key={r.river.slug} accessibilityRole="button" accessibilityLabel={'Choose ' + label(r)}
            accessibilityState={{ selected: r === pair[picker] }} style={styles.option}
            onPress={() => { setChoices(pair.map((p, i) => (i === picker ? r : p).river.slug)); setPicker(null); }}>
            <View style={styles.flex}><Text style={styles.value}>{r.river.name}</Text>
              <Text style={styles.muted}>{r.river.reach}</Text></View>
            <WeekendCall route={r} stale={false} />
          </Pressable>)}
      </ScrollView> : <ScrollView key="pair" contentContainerStyle={styles.scroll}>
        <Text style={styles.note}>{first.weekend.label === second.weekend.label ? first.weekend.label : 'Different forecast dates'} · Recheck before driving</Text>
        <View style={styles.frame}>
          {row((r, i) => <Pressable onPress={() => setPicker(i)} disabled={routes.length < 3} accessibilityRole="button"
            accessibilityLabel={(routes.length > 2 ? 'Change route ' : 'Route ') + (i + 1) + ', ' + label(r)}>
            <WeekendPhoto route={r} />
            <View style={styles.name}><Text style={[styles.value, styles.flex]}>{r.river.name}</Text>
              {routes.length > 2 && <MaterialCommunityIcons name="chevron-down" size={18} color={colors.accent} />}</View>
            <Text style={styles.reach}>{r.river.reach}</Text>
            {first.weekend.label !== second.weekend.label && <Text style={styles.reach}>{r.weekend.label}</Text>}
          </Pressable>)}
          {row(r => <View style={styles.rating}><WeekendCall route={r} stale={false} /></View>)}
          {first.travelLabel || second.travelLabel ? metric('Drive', r => r.travelLabel?.replace(/ away$/, ''), showSavings ? shorter : undefined) : null}
          {metric('Paddle time', r => compactPaddleTime(r.river.estimatedPaddleTime))}
          {metric('Distance', r => r.river.distanceLabel)}
          {metric('Difficulty', r => routeDifficulty(r.river))}
          {metric('Camping', r => campingFact(r.river, { includeNoCamping: true }))}
          {row(r => {
            const { weather, caution } = weekendBrief(r.weekend);
            return <View style={styles.metric}>
              <WeekendConfidence route={r} />
              {!!weather && <Text style={styles.muted}>{weather}</Text>}
              {!!caution && <Text style={styles.reason}>{caution}</Text>}
            </View>;
          })}
        </View>
        {showSavings && <Text style={styles.difference}>
          {shorterName} saves {difference} each way.
        </Text>}
        <View style={styles.buttons}>{pair.map(r => <Pressable key={r.river.slug} accessibilityRole="button"
          accessibilityLabel={'Open weekend outlook for ' + label(r)} onPress={() => onOpen(r)} style={styles.action}>
          <Text style={styles.open}>Outlook</Text><MaterialCommunityIcons name="arrow-right" size={17} color={colors.onAccent} />
        </Pressable>)}</View>
      </ScrollView>}
    </View>
  </Modal>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 23, fontWeight: '900', color: colors.text, flex: 1 },
  close: { minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' },
  link: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  scroll: { gap: 10, paddingBottom: 24 },
  note: { fontSize: 13, color: colors.textMuted },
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
  action: { flex: 1, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.accent, minHeight: 46, padding: 8 },
  open: { fontSize: 14, fontWeight: '800', color: colors.onAccent, flexShrink: 1 },
});
