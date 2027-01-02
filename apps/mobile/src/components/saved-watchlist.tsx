import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { routeAccessPoints, routeSelectionFacts, type RiverSummaryApiItem, type UnlistedRoute, type savedRouteDelta } from '@paddletoday/api-contract';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoardText as Text } from './board-text';
import { savedCaution, unavailableCopy } from '../lib/saved-display';
import { boardReason } from '../lib/board-reason';
import { normalizeApiText } from '../lib/format';
import { routeDecisionPresentation } from '../lib/map-decision';
import { compactPaddleTime } from '../lib/route-facts';
import { ROUTE_COMPARISON_LIMIT } from '../lib/route-comparison';
import { selectionKeyboardProps } from '../lib/selection-keyboard';
import { useSavedRivers, type SavedRiverRecord } from '../providers/saved-rivers-provider';
import { selectedSegmentLine } from '../river-detail/detail-format';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { foregroundRipple, radius, type AppColors } from '../theme/tokens';
import { ComparisonChoice, type ComparisonActions } from './comparison-choice';
import { decisionColors, ratingColors } from './rating-pill';
import { SavedRouteNotes } from './saved-route-notes';

export type SavedCall = ReturnType<typeof routeDecisionPresentation>['call'];
const names = { paddle: 'Paddle', watch: 'Watch', skip: 'Skip', unavailable: 'No call' };

export function SavedCallFilters({ counts, active, onChange }: {
  counts: Record<SavedCall, number>;
  active: SavedCall | null;
  onChange: (value: SavedCall | null) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const columns = counts.unavailable ? 4 : 3;
  const twoRows = columns === 4 && width / fontScale < 265;
  const stack = !twoRows && width / fontScale < 114 * columns;
  return <View style={[styles.filters, twoRows && styles.wrap]}>
    {(['paddle', 'watch', 'skip', 'unavailable'] as const).map(call => {
      const count = counts[call];
      if (call === 'unavailable' && !count && active !== call) return null;
      const tone = call === 'unavailable' ? { backgroundColor: colors.canvasMuted, textColor: colors.text }
        : ratingColors(call === 'paddle' ? 'Strong' : call === 'watch' ? 'Fair' : 'No-go', colors);
      const selected = active === call;
      const disabled = !count && !selected;
      return <Pressable key={call} accessibilityRole="button" accessibilityLabel={names[call] + ', ' + count + (count === 1 ? ' route' : ' routes')}
        disabled={disabled} accessibilityState={{ selected, disabled }} aria-pressed={selected}
        accessibilityHint={selected ? 'Show all saved routes' : 'Filter saved routes'}
        style={[styles.filter, stack && styles.stack, twoRows && styles.half, { backgroundColor: tone.backgroundColor, borderColor: selected ? tone.textColor : 'transparent' }]}
        onPress={() => onChange(selected ? null : call)}>
        <Text style={[styles.count, { color: tone.textColor }]}>{count}</Text>
        <Text style={[styles.label, { color: tone.textColor }]}>{names[call]}</Text>
      </Pressable>;
    })}
  </View>;
}

export function SavedWatchRow({ item, unlisted, loading, record, change, comparison, onOpen, onMenu, first, last }: {
  item?: RiverSummaryApiItem;
  unlisted?: UnlistedRoute;
  loading: boolean;
  record: SavedRiverRecord;
  change: ReturnType<typeof savedRouteDelta>;
  comparison?: { actions: ComparisonActions; slugs: string[]; toggle: (slug: string) => void };
  onOpen: () => void;
  onMenu: () => void;
  first: boolean;
  last: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 300;
  const scoreStyle = [styles.score, stacked && styles.wideScore];
  const menu = (label: string) => !comparison && <Pressable style={styles.corner} accessibilityRole="button"
    accessibilityLabel={'Route options: ' + label} onPress={onMenu}>
    <MaterialCommunityIcons name="dots-horizontal" size={23} color={colors.textMuted} />
  </Pressable>;
  const note = !comparison && !!record.notes && <View style={styles.note}><SavedRouteNotes river={record} /></View>;
  if (!item) {
    const status = loading ? 'Loading route details…' : unavailableCopy(unlisted);
    const description = comparison ? 'Unavailable for comparison' : status;
    return <View style={[styles.row, first && styles.first, last && styles.last]}>
      <Pressable style={[styles.main, stacked && styles.stacked]} accessibilityRole={comparison ? 'button' : 'link'}
        disabled={!!comparison} accessibilityState={{ disabled: !!comparison }}
        accessibilityLabel={`${comparison ? 'Unavailable for comparison' : unlisted ? 'Browse alternatives for' : 'Open'} ${record.name}: ${record.reach}`}
        accessibilityHint={description} onPress={onOpen} android_ripple={foregroundRipple}>
        <View style={[scoreStyle, { backgroundColor: colors.canvasMuted }]}>
          <Text style={[styles.value, { color: colors.text }]}>—</Text>
          <Text style={[styles.call, { color: colors.text }]}>{loading ? 'Loading' : 'No call'}</Text>
        </View>
        <View style={[styles.copy, stacked && { flex: 0 }]}>
          <Text style={styles.name}>{record.name}</Text>
          <Text style={styles.reach}>{record.reach}</Text>
          <Text style={styles.reason}>{description}</Text>
        </View>
      </Pressable>
      {comparison && <View style={styles.corner}><MaterialCommunityIcons name="minus-circle-outline" size={21} color={colors.textMuted} /></View>}
      {menu(record.name + ', ' + record.reach)}{note}
    </View>;
  }
  const river = item.river;
  const decision = routeDecisionPresentation(item);
  const tone = decisionColors(item.rating, decision.readiness, colors);
  const pair = record.landings;
  const points = pair ? routeAccessPoints(river) : [];
  const facts = pair ? routeSelectionFacts(river, points, pair.putin, pair.takeout) : null;
  const reach = pair && facts?.connected
    ? points.find(point => point.id === pair.putin)?.name + ' to ' + points.find(point => point.id === pair.takeout)?.name
    : river.reach;
  const segment = facts ? facts.connected ? selectedSegmentLine(facts) : 'Review saved access points' : '';
  const time = pair ? '' : compactPaddleTime(river.estimatedPaddleTime);
  const reading = item.summary.gaugeNow || item.gaugeBandLabel;
  const noCall = decision.call === 'unavailable';
  const gauge = noCall && /^(?:gauge )?unavailable$/i.test(reading?.trim()) ? '' : reading;
  const score = decision.score === null ? null : change?.score;
  const rise = change?.gauge;
  const delta = score ? 'Score ' + (score.delta > 0 ? '+' : '') + score.delta : '';
  const increase = rise ? '↑ ' + Number((rise.to - rise.from).toPrecision(10)) + ' ' + rise.unit : '';
  const warning = item.liveData.overall !== 'live' ? normalizeApiText(item.liveData.summary) || 'Check source' : '';
  // Only collapse the standard missing-reading pair. Keep custom warnings and winter timing.
  const duplicate = noCall && warning.startsWith('Direct gauge data is unavailable') &&
    item.readiness.reason === 'A current gauge reading is required before Paddle Today issues launch readiness.';
  const reason = boardReason(item, duplicate ? '' : noCall || comparison ? item.readiness.reason : normalizeApiText(item.summary.shortExplanation));
  const caution = change?.cautions ?? [];
  const showReason = reason && !caution.includes(reason) && (noCall || !!item.winter?.reason ||
    (decision.call !== 'paddle' && (!comparison || item.readiness.status !== 'ready')));
  const selected = !!comparison?.slugs.includes(river.slug);
  const disabled = !!comparison && !selected && comparison.slugs.length >= ROUTE_COMPARISON_LIMIT;
  const press = () => comparison ? comparison.toggle(river.slug) : onOpen();
  const label = river.name + ', ' + reach;
  const hint = [decision.description, segment, gauge, time, delta, rise && 'Gauge higher by ' + increase.slice(2),
    ...caution, showReason && reason, warning, item.confidence?.label && 'Evidence ' + item.confidence.label].filter(Boolean).join('. ');
  const row = <View style={[styles.row, first && styles.first, last && styles.last, selected && styles.selected, disabled && styles.disabled]}>
    <Pressable onPress={press} android_ripple={foregroundRipple} style={[styles.main, stacked && styles.stacked]}
      accessibilityRole={comparison ? 'checkbox' : 'button'}
      accessibilityLabel={comparison ? 'Compare route: ' + river.name + ': ' + reach : 'Open route: ' + label}
      accessibilityHint={disabled ? 'Remove a route from the comparison to choose another.' : hint}
      disabled={disabled} accessibilityState={comparison ? { checked: selected, disabled } : undefined}
      aria-checked={comparison ? selected : undefined} {...(comparison ? selectionKeyboardProps(press, disabled) : {})}>
      <View style={[scoreStyle, { backgroundColor: tone.backgroundColor }]}>
        <Text style={[styles.value, { color: tone.textColor }]}>{decision.score ?? '—'}</Text>
        <Text style={[styles.call, { color: tone.textColor }]}>{names[decision.call]}</Text>
      </View>
      <View style={[styles.copy, stacked && { flex: 0 }]}>
        <Text style={styles.name}>{river.name}</Text>
        <Text style={styles.reach}>{reach}</Text>
        {!!segment && <Text style={styles.segment}>{segment}</Text>}
        <View style={styles.facts}>
          {!!gauge && <View style={styles.fact}><MaterialCommunityIcons name="waves" size={15} color={colors.accent} /><Text style={styles.meta}>{gauge}</Text></View>}
          {!!increase && <Text style={styles.delta}>{increase}</Text>}
          {!!time && <View style={styles.fact}><MaterialCommunityIcons name="clock-outline" size={14} color={colors.accent} /><Text style={styles.meta}>{time}</Text></View>}
          {score && <Text style={[styles.delta, styles.scoreDelta, score.delta < 0 ? styles.down : decision.call === 'skip' ? styles.neutral : styles.up]}>{delta}</Text>}
        </View>
        {river.scoreEligibility === 'planning' && <Text style={styles.segment}>Planning only</Text>}
        {caution.length > 0 && <Text style={styles.caution}>New {caution.length === 1 ? 'caution' : 'cautions'} · {caution.map(savedCaution).join(' · ')}</Text>}
        {!!showReason && <Text style={styles.reason}>{savedCaution(reason)}</Text>}
        {!!warning && (!showReason || warning !== reason) && !caution.includes(warning) && <Text style={styles.caution}>{savedCaution(warning)}</Text>}
      </View>
      {comparison && <View style={styles.corner}><MaterialCommunityIcons name={selected ? 'checkbox-marked-outline' : 'checkbox-blank-outline'} size={22} color={colors.accent} /></View>}
    </Pressable>
    {menu(label)}{note}
  </View>;
  return comparison ? <ComparisonChoice actions={comparison.actions}>{row}</ComparisonChoice> : row;
}

export function SavedOptions({ route, unlisted, onClose, onEdit, onOpen }: {
  route: SavedRiverRecord;
  unlisted?: UnlistedRoute;
  onClose: () => void;
  onEdit: () => void;
  onOpen: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { isUpdatingSavedRiver, toggleSavedRiver } = useSavedRivers();
  const pending = isUpdatingSavedRiver(route.slug);
  const label = route.name + (route.reach ? ', ' + route.reach : '');
  const note = route.notes ? 'Edit personal note' : 'Add personal note';
  return <Modal transparent visible animationType="none" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <ScrollView style={styles.sheet} contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) }}>
        <View style={styles.heading}>
          <Text style={styles.title} accessibilityRole="header">{route.name}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close route options" style={styles.close} onPress={onClose}>
            <MaterialCommunityIcons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>
        <Text style={styles.subtitle}>{route.reach}</Text>
        <Pressable style={styles.action} accessibilityRole="button" disabled={pending} onPress={onOpen}>
          <MaterialCommunityIcons name="routes" size={21} color={colors.accent} /><Text style={styles.actionText}>{unlisted ? 'Browse current routes' : 'Route details'}</Text>
        </Pressable>
        <Pressable style={styles.action} accessibilityRole="button" disabled={pending} accessibilityLabel={note + ': ' + label} onPress={onEdit}>
          <MaterialCommunityIcons name="note-edit-outline" size={21} color={colors.accent} /><Text style={styles.actionText}>{note}</Text>
        </Pressable>
        <Pressable style={styles.action} accessibilityRole="button" accessibilityLabel={'Remove saved route: ' + route.name + ': ' + route.reach}
          disabled={pending} aria-busy={pending} accessibilityState={{ busy: pending, disabled: pending }}
          onPress={() => { void toggleSavedRiver(route).then(onClose); }}>
          <MaterialCommunityIcons name="bookmark-remove-outline" size={21} color={colors.noGo} />
          <Text style={[styles.actionText, { color: colors.noGo }]}>{pending ? 'Removing…' : 'Remove from Saved'}</Text>
        </Pressable>
      </ScrollView>
    </View>
  </Modal>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  filters: { flexDirection: 'row', gap: 6, marginVertical: 2 },
  filter: { flex: 1, minHeight: 49, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', gap: 3, borderRadius: 13, borderWidth: 2, paddingHorizontal: 5 },
  wrap: { flexWrap: 'wrap' },
  half: { flexBasis: '46%', flexGrow: 1, justifyContent: 'center', gap: 8 },
  stack: { flexDirection: 'column', justifyContent: 'center', paddingVertical: 5, gap: 1 },
  count: { fontSize: 20, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  row: { position: 'relative', borderColor: colors.border, borderWidth: 1, borderTopWidth: 0, backgroundColor: colors.surfaceStrong, overflow: 'hidden' },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  last: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  selected: { backgroundColor: colors.accentSoft, borderColor: colors.accent, borderTopWidth: 1 },
  disabled: { opacity: 0.6 },
  main: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, padding: 12 },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  wideScore: { width: 'auto', maxWidth: '80%', alignSelf: 'flex-start', flexDirection: 'row', gap: 9, paddingHorizontal: 12, minHeight: 44 },
  score: { alignItems: 'center', justifyContent: 'center', width: 58, minHeight: 59, borderRadius: 13, paddingVertical: 6 },
  value: { fontWeight: '800', fontSize: 25 },
  call: { flexShrink: 1, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  copy: { flex: 1, gap: 4 },
  name: { fontSize: 17, fontWeight: '800', color: colors.text, paddingRight: 32 },
  reach: { fontSize: 13, color: colors.textMuted, paddingRight: 20 },
  segment: { fontSize: 13, color: colors.accent, fontWeight: '700' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 2 },
  fact: { flexDirection: 'row', gap: 4, alignItems: 'center', maxWidth: '100%' },
  meta: { fontSize: 12, color: colors.textMuted, fontWeight: '600', flexShrink: 1 },
  delta: { fontSize: 12, color: colors.text, fontWeight: '700' },
  scoreDelta: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, fontWeight: '800' },
  neutral: { backgroundColor: colors.canvasMuted, color: colors.textMuted },
  up: { backgroundColor: colors.strongSoft, color: colors.accentDeep },
  down: { backgroundColor: colors.noGoSoft, color: colors.noGo },
  reason: { fontSize: 14, lineHeight: 20, color: colors.text },
  caution: { fontSize: 13, fontWeight: '600', color: colors.degraded },
  corner: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  note: { marginLeft: 81, marginRight: 12, paddingBottom: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10, 28, 21, 0.38)', justifyContent: 'flex-end' },
  sheet: { flexGrow: 0, maxHeight: '90%', backgroundColor: colors.surfaceStrong, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  heading: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 19, fontWeight: '800', color: colors.text, flex: 1 },
  close: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  subtitle: { color: colors.textMuted, marginBottom: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 51, borderTopWidth: 1, borderColor: colors.border },
  actionText: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.accent },
});
