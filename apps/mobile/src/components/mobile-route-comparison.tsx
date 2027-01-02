import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { BoardText as Text } from './board-text';
import { compactPaddleTime } from '../lib/route-facts';
import type { StoredLocation } from '../lib/location';
import { comparisonHighlights, comparisonDecision, type ComparableRoute, type RouteComparisonFact } from '../lib/route-comparison';
import { foregroundRipple, radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { ratingColors } from './rating-pill';

const routeLetter = (index: number) => String.fromCharCode(65 + index);
const collapsible = new Set(['paddle-time', 'distance', 'difficulty', 'drive', 'offline', 'put-in', 'take-out']);
const metrics = new Set(['gauge', 'confidence', 'distance', 'paddle-time', 'difficulty', 'drive']);

export function MobileRouteComparison<T extends ComparableRoute>({ routes, location, stored, facts, onOpen, onRemove, editing }: {
  location: StoredLocation | null;
  editing: boolean;
  routes: T[];
  stored: boolean[];
  facts: RouteComparisonFact[][];
  onOpen: (route: T) => void;
  onRemove: (slug: string) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const highlights = comparisonHighlights(routes, location, stored);
  const decisions = routes.map((route, index) => comparisonDecision(route, stored[index]));
  const sameRiver = routes.length > 1 && routes.every(r => r.river.name === routes[0].river.name);
  const sameHazards = routes.length > 1 && decisions.every(d => d.hazards === decisions[0].hazards);
  const hazardLists = decisions.map(d => d.hazards.split(' · '));
  const commonHazards = hazardLists[0].filter(h => hazardLists.every(list => list.includes(h)));
  const extraHazards = hazardLists.map(list => list.filter(h => !commonHazards.includes(h)).join(' · '));
  const sameReason = routes.length > 1 && decisions.every(d => d.reason === decisions[0].reason);
  const repeated = decisions.find((d, i) => !sameReason && decisions.some((other, j) => j < i && other.reason === d.reason));
  const repeatedKeys = decisions.flatMap((d, i) => repeated && d.reason === repeated.reason ? [routeLetter(i)] : []);
  const all = routes.length === 2 ? 'Both routes' : 'All three routes';

  // The fact builder returns the same ordered fields for each selected route.
  const rows = facts[0].map((fact, index) => {
    const values = facts.map(items => items[index].value);
    const same = routes.length > 1 && values.every(value => value === fact.value);
    const display = fact.id === 'paddle-time' ? values.map(compactPaddleTime) : values;
    return { ...fact, values, display, same };
  });
  // Keep each warning in view. Only collapse matching logistics, never evidence.
  const shared = rows.filter(row => row.same && collapsible.has(row.id));

  function key(index: number) {
    return <Text style={styles.key}>{routeLetter(index)}</Text>;
  }

  function hazards(value: string) {
    return <Text style={styles.hazards}><Text style={styles.emphasis}>{commonHazards.length ? 'Additional hazards  ' : 'Hazards  '}</Text>{value}</Text>;
  }

  function header(route: T, index: number) {
    const { river } = route;
    const decision = decisions[index];
    const tone = decision.call === 'unavailable'
      ? { backgroundColor: colors.canvasMuted, textColor: colors.textMuted }
      : ratingColors(decision.call === 'paddle' ? 'Strong' : decision.call === 'watch' ? 'Fair' : 'No-go', colors);
    return (
      <View key={river.slug} testID={`comparison-header-${index}`} style={[styles.header, index > 0 && styles.line]}>
        <Pressable disabled={editing} accessibilityRole="button" accessibilityLabel={`Open compared route: ${river.name}: ${river.reach}`}
          accessibilityHint={`Route ${routeLetter(index)}. ${decision.description}. ${decision.reason}. Hazards: ${decision.hazards}`} onPress={() => onOpen(route)} android_ripple={foregroundRipple} style={styles.open}>
          {key(index)}
          <View style={styles.identity}>
            {!sameRiver ? <Text style={styles.river}>{river.name}</Text> : null}
            <Text accessibilityRole="header" style={styles.title}>{river.reach}</Text>
            <Text style={[styles.call, { color: tone.textColor }]}>{decision.label}</Text>
            {decision.score === null ? <Text style={styles.caption}>Current score unavailable</Text> : null}
          </View>
          {decision.score !== null ? (
            <View style={[styles.scoreBox, { backgroundColor: tone.backgroundColor }]}>
              <Text accessibilityLabel={`Score ${decision.score} out of 100`} style={[styles.score, { color: tone.textColor }]}>{decision.score}</Text>
            </View>
          ) : null}
          {!editing ? <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} accessible={false} /> : null}
        </Pressable>
        {editing ? <Pressable accessibilityRole="button" accessibilityLabel={`Remove from comparison: ${river.name}: ${river.reach}`}
          style={styles.remove} onPress={() => onRemove(river.slug)} android_ripple={foregroundRipple}>
          <MaterialCommunityIcons name="minus-circle-outline" size={24} color={colors.noGo} accessible={false} />
        </Pressable> : null}
      </View>
    );
  }

  function section(group: RouteComparisonFact['group']) {
    const visible = rows.filter(row => row.group === group && !['score', 'call', 'reason', 'hazards'].includes(row.id)
      && !shared.includes(row));
    if (!visible.length) return null;
    // Keep short values on a common axis. Prose, unusual estimates and large
    // text need the whole line so warnings and qualifiers stay readable.
    const columns = visible.filter(row => !row.same && metrics.has(row.id)
      && (width - 132) / (routes.length * fontScale) >= 60 && row.display.every(value => value.length <= 13));
    const rest = visible.filter(row => !row.same && !columns.includes(row));
    const common = visible.filter(row => row.same);
    return (
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{group === 'Trip effort' && routes.length > 1 ? 'Trip differences' : group}</Text>
        <View style={styles.card}>
          {columns.length > 0 ? <View style={styles.grid}>
            <View style={styles.gridRow}>
              <View style={styles.field} />
              {routes.map(({ river }, i) => <View key={river.slug} style={styles.cell}>{key(i)}</View>)}
            </View>
            {columns.map(row => (
              <View key={row.id} style={[styles.gridRow, styles.line]}>
                <Text style={[styles.field, styles.label]}>{row.label}</Text>
                {routes.map(({ river }, i) => (
                  <View key={river.slug} testID={`comparison-${row.id}-${i}`} style={styles.cell}
                    accessible accessibilityLabel={`${river.name}, ${river.reach}, ${row.label}: ${row.values[i]}`}>
                    <Text style={styles.number}>{row.display[i]}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View> : null}
          {rest.map((row, index) => (
            <View key={row.id} style={[styles.block, (columns.length > 0 || index > 0) && styles.line]}>
              <Text accessibilityRole="header" style={styles.label}>{row.label}</Text>
              {routes.map(({ river }, i) => (
                <View key={river.slug} testID={`comparison-${row.id}-${i}`} style={styles.pair}
                  accessible accessibilityLabel={`${river.name}, ${river.reach}, ${row.label}: ${row.values[i]}`}>
                  {key(i)}
                  <Text style={[styles.value, styles.fill]}>{row.display[i]}</Text>
                </View>
              ))}
            </View>
          ))}
          {common.length > 0 ? (
            <View style={[styles.block, (columns.length + rest.length > 0) && styles.line]}>
              <Text accessibilityRole="header" style={styles.label}>{common.length === 1 && common[0].id === 'shuttle' ? 'Shuttle · ' : ''}{all}</Text>
              {common.map(row => row.id === 'shuttle' ? <Text key={row.id} style={styles.value}>{row.value}</Text> : (
                <View key={row.id} style={styles.common} accessible accessibilityLabel={`${all}, ${row.label}: ${row.value}`}>
                  <Text style={styles.caption}>{row.label}</Text>
                  <Text style={styles.commonValue}>{row.value}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View testID="route-comparison-cards" style={styles.comparison}>
      <View style={styles.section}>
        {sameRiver ? <Text style={styles.sectionTitle}>{routes[0].river.name}</Text> : null}
        <View style={styles.card}>{routes.map(header)}</View>
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Calls and hazards</Text>
        <View style={styles.card}>
          {commonHazards.length ? <View style={[styles.sharedHazards, decisions[0].hazards === 'None listed' && styles.reviewed]}>
            <Text style={styles.hazards}><Text style={styles.emphasis}>Shared hazards  </Text>{commonHazards.join(' · ')}</Text>
          </View> : null}
          {repeated && <View style={styles.block}>
            <Text style={styles.value}><Text style={styles.emphasis}>{repeatedKeys.join(' + ')} · </Text>{repeated.reason}</Text>
          </View>}
          {sameReason ? <View style={styles.block}><Text style={styles.value}>{all} · {decisions[0].reason}</Text></View> : null}
          {!sameReason || !sameHazards ? decisions.map((decision, i) => (sameReason || decision.reason === repeated?.reason) && !extraHazards[i] ? null : (
            <View key={routes[i].river.slug} style={[styles.block, (i > 0 || sameReason) && styles.line]}>
              <View style={styles.pair}>
                {key(i)}
                <View style={styles.identity} accessible accessibilityLabel={[
                  routes[i].river.name, routes[i].river.reach, !sameReason && decision.reason, !sameHazards && 'Hazards: ' + decision.hazards,
                ].filter(Boolean).join('. ')}>
                  {!sameReason && decision.reason !== repeated?.reason ? <Text style={styles.value}>{decision.reason}</Text> : null}
                  {extraHazards[i] ? hazards(extraHazards[i]) : null}
                </View>
              </View>
            </View>
          )) : null}
        </View>
      </View>
      {!!highlights.length && <View style={styles.section} testID="comparison-highlights">
        <Text accessibilityRole="header" style={styles.sectionTitle}>At a glance</Text>
        <View style={[styles.card, styles.block]}>
          {highlights.map(({ label, index, value }) => {
            const { river } = routes[index];
            return <View key={label} style={styles.pair} accessible
              accessibilityLabel={`${label}, route ${routeLetter(index)}, ${river.name}, ${river.reach}, ${value}`}>
              {key(index)}
              <Text style={[styles.fill, styles.value]}><Text style={styles.emphasis}>{label}</Text> · {value}</Text>
            </View>;
          })}
          {highlights.some(row => row.label === 'Least time') && <Text style={styles.caption}>
            Includes both estimated drives and the longer paddle estimate. Allow extra time for shuttle and stops.
          </Text>}
        </View>
      </View>}
      {section('Trip effort')}
      {section('Conditions')}
      {section('Access')}
      {shared.length > 0 ? <View style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded}
          style={styles.toggle} onPress={() => setExpanded(value => !value)}>
          <Text style={styles.link}>{routes.length === 2 ? 'Same on both' : 'Same on all three'} ({shared.length})</Text>
          <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} color={colors.accent} size={22} accessible={false} />
        </Pressable>
        {expanded ? <View style={[styles.block, styles.line]}>
          {shared.map(fact => <Text key={fact.id} style={styles.value}>{fact.label}: {fact.value}</Text>)}
        </View> : null}
      </View> : null}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  comparison: { gap: spacing.lg },
  section: { gap: spacing.sm },
  sectionTitle: { ...typography.section, color: colors.accentDeep, paddingHorizontal: spacing.xs },
  card: { borderRadius: radius.lg, backgroundColor: colors.surfaceStrong, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center' },
  open: { flex: 1, flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 10, alignItems: 'center' },
  identity: { flex: 1, gap: 3 },
  river: { ...typography.supporting, color: colors.textMuted, fontWeight: '600' },
  title: { fontSize: 16, lineHeight: 22, color: colors.text, fontWeight: '700' },
  call: { ...typography.label },
  caption: { ...typography.caption, color: colors.textMuted },
  scoreBox: { borderRadius: radius.md, minWidth: 46, paddingHorizontal: 6, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  score: { ...typography.title, fontVariant: ['tabular-nums'] },
  remove: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  line: { borderTopWidth: 1, borderColor: colors.canvasMuted },
  key: { ...typography.label, color: colors.accentDeep, backgroundColor: colors.accentSoft, borderRadius: radius.sm,
    minWidth: 26, textAlign: 'center', paddingVertical: 2, paddingHorizontal: spacing.xs, overflow: 'hidden' },
  emphasis: { fontWeight: '700' },
  sharedHazards: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.fairSoft },
  reviewed: { backgroundColor: colors.canvasMuted },
  hazards: { ...typography.supporting, color: colors.fair },
  grid: { paddingHorizontal: spacing.md },
  gridRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: spacing.sm },
  field: { width: 84 },
  cell: { flex: 1, alignItems: 'center', paddingHorizontal: 1 },
  number: { ...typography.label, fontVariant: ['tabular-nums'], color: colors.text, textAlign: 'center' },
  common: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: spacing.sm },
  commonValue: { ...typography.supporting, color: colors.text, fontWeight: '600' },
  label: { ...typography.supporting, color: colors.textMuted, fontWeight: '700' },
  block: { padding: spacing.md, gap: spacing.sm },
  pair: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  fill: { flex: 1 },
  value: { ...typography.body, color: colors.text },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52, padding: spacing.md },
  link: { ...typography.label, flex: 1, color: colors.accentDeep },
});
