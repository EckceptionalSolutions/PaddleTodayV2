import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { exploreWarning } from '../explore/caution';
import type { ExploreRiver } from '../lib/explore-map-model';
import { formatPaddleTimeRange } from '../lib/format';
import { routeDecisionPresentation } from '../lib/map-decision';
import { compactPaddleTime } from '../lib/route-facts';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { decisionColors } from './rating-pill';

export function ExploreRoutePreview({
  selectedRiver: route, navigation, onMeasure, outlineStatus, routeCount,
  availableHeight, onClose, onOpenRoute, onOpenRiverRoutes,
}: {
  selectedRiver: ExploreRiver;
  navigation?: { index: number; count: number; move: (delta: 1 | -1) => void };
  onMeasure: (height: number) => void;
  outlineStatus: string | null;
  routeCount: number;
  availableHeight: number;
  onClose: () => void;
  onOpenRoute: () => void;
  onOpenRiverRoutes: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const decision = routeDecisionPresentation(route);
  const tone = decisionColors(route.rating, decision.readiness, colors);
  const { river, selectedSegment: segment } = route;
  const duration = segment ? (segment.estimatedHours
    ? formatPaddleTimeRange(segment.estimatedHours.min, segment.estimatedHours.max) : null) : river.estimatedPaddleTime;
  const distance = segment ? segment.distanceMiles.toFixed(1) + ' mi' : river.distanceLabel;
  const reach = segment ? segment.putIn.name + ' → ' + segment.takeOut.name : river.reach;
  const warning = exploreWarning(route, decision.call === 'unavailable' && river.scoreEligibility !== 'planning'
    ? route.readiness.reason : undefined);
  const arrow = (delta: 1 | -1) => (
    <Pressable accessibilityRole="button" accessibilityLabel={delta === 1 ? 'Next route' : 'Previous route'}
      style={styles.icon} onPress={() => navigation?.move(delta)}>
      <MaterialCommunityIcons name={delta === 1 ? 'chevron-right' : 'chevron-left'} size={23} color={colors.accent} />
    </Pressable>
  );

  return (
    <View style={[styles.preview, { maxHeight: Math.max(156, availableHeight * 0.58) }]}
      onLayout={event => onMeasure(Math.ceil(event.nativeEvent.layout.height))}>
      <View style={styles.heading}>
        {navigation ? <>
          {arrow(-1)}
          <Text style={styles.counter} accessibilityLiveRegion="polite">Route {navigation.index + 1} of {navigation.count}</Text>
          {arrow(1)}
        </> : <Text style={styles.counter}>Selected route</Text>}
        <Pressable style={[styles.icon, styles.close]} accessibilityRole="button" accessibilityLabel="Close route preview" onPress={onClose}>
          <MaterialCommunityIcons name="close" color={colors.textMuted} size={21} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.details} showsVerticalScrollIndicator>
        <View style={styles.identity}>
          <Text style={[styles.score, { backgroundColor: tone.backgroundColor, color: tone.textColor }]}
            accessibilityLabel={decision.description}>{decision.score ?? '—'}</Text>
          <View style={styles.copy}>
            <Text style={[styles.call, { color: tone.textColor }]}>{decision.label}</Text>
            <Text accessibilityRole="header" style={styles.title}>{river.name}</Text>
          </View>
        </View>
        <Text style={styles.reach}>{reach}</Text>
        <Text style={styles.facts}>{[distance, route.travelLabel && 'Drive ' + route.travelLabel.replace(/ away$/, ''), compactPaddleTime(duration)].filter(Boolean).join(' · ')}</Text>
        {!!route.timeNote && <Text style={styles.facts}>{route.timeNote}</Text>}
        {!!warning && <Text style={styles.warning}>{warning}</Text>}
        {outlineStatus && <Text accessibilityLiveRegion="polite" style={styles.reach}>{outlineStatus}</Text>}
      </ScrollView>
      <View style={styles.actions}>
        {routeCount > 1 && !segment && (
          <Pressable style={styles.group} accessibilityRole="button" onPress={onOpenRiverRoutes}
            accessibilityLabel={'See all ' + routeCount + ' ' + river.name + ' routes'}>
            <Text style={styles.link}>See all {routeCount} routes ›</Text>
          </Pressable>
        )}
        <Pressable style={styles.open} accessibilityRole="button" onPress={onOpenRoute}
          accessibilityLabel={'Open route: ' + river.name + ', ' + reach}>
          <Text style={styles.openText}>Open route</Text>
          <MaterialCommunityIcons name="arrow-right" color={colors.onAccent} size={18} />
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  preview: { position: 'absolute', bottom: 0, left: 0, right: 0, borderTopLeftRadius: 22, borderTopRightRadius: 22,
    backgroundColor: colors.surfaceStrong, paddingHorizontal: spacing.md, elevation: 12, shadowColor: colors.shadow,
    shadowRadius: 10, shadowOpacity: 1, borderWidth: 1, borderColor: colors.border },
  heading: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 4 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  close: { marginLeft: 'auto' },
  counter: { fontSize: 13, color: colors.accent, fontWeight: '700', flexShrink: 1 },
  details: { gap: 4, paddingBottom: 4 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  score: { minWidth: 44, textAlign: 'center', padding: 9, borderRadius: radius.md, fontSize: 20, fontWeight: '900' },
  copy: { flex: 1 },
  call: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  title: { fontSize: 18, color: colors.text, fontWeight: '900' },
  reach: { fontSize: 13, color: colors.textMuted },
  facts: { fontSize: 13, fontWeight: '700', color: colors.text },
  warning: { fontSize: 12, color: colors.text, borderLeftColor: colors.warningBorder, borderLeftWidth: 2, paddingLeft: 6 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  group: { minHeight: 44, justifyContent: 'center', flexShrink: 1 },
  link: { color: colors.accent, fontSize: 14, fontWeight: '800' },
  open: { flexGrow: 1, flexShrink: 1, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', minHeight: 44, gap: 6, borderRadius: radius.pill },
  openText: { fontSize: 15, fontWeight: '800', color: colors.onAccent, flexShrink: 1 },
});
