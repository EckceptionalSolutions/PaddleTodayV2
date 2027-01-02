import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState, type RefObject } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { listOfflineTrips } from '../lib/offline-trips';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { comparisonNeedsUpdate, type ComparisonSnapshot } from '../lib/cached-snapshot';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import type { StoredLocation } from '../lib/location';
import { comparisonDecision, comparisonDownloads, comparisonKeyNames, routeComparisonFacts, type ComparableRoute, type ComparisonFactGroup } from '../lib/route-comparison';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { boardGreen, boardInk } from './board-design';
import { MobileRouteComparison } from './mobile-route-comparison';
import { AppButton } from './app-button';

export function RouteComparisonSheet<T extends ComparableRoute>({ visible, routes, location, snapshot, onClose, onRemove, onOpen, selectionRef }: {
  selectionRef: RefObject<View | null>;
  visible: boolean; routes: T[]; location: StoredLocation | null; snapshot: ComparisonSnapshot | undefined;
  onClose: () => void; onRemove: (slug: string) => void; onOpen: (route: T) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const mobileCards = Platform.OS !== 'web' || width / fontScale < 720;
  const scrollRef = useRef<ScrollView>(null);
  const [editing, setEditing] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [offline, setOffline] = useState<{ labels: Map<string, string>; unreadable: boolean }>();
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setOffline(undefined);
    setShowKey(false);
    setEditing(false);
    void listOfflineTrips(AsyncStorage).then(({ records, unreadable }) => {
      if (!active) return;
      setOffline({ labels: comparisonDownloads(records), unreadable: unreadable > 0 });
    }).catch(() => { if (active) setOffline({ labels: new Map(), unreadable: true }); });
    return () => { active = false; };
  }, [visible]);
  const stored = routes.map(route => comparisonNeedsUpdate(snapshot, route.river.slug) || route.liveData?.overall === 'offline');
  const refreshable = routes.map((route, index) => comparisonDecision(route, stored[index]).label === 'Update needed');
  const routeFacts = routes.map((route, index) => {
    const status = !offline ? 'Checking device…' : offline.labels.get(route.river.slug)
      ?? (offline.unreadable ? 'Could not verify' : 'No saved trip');
    return routeComparisonFacts(route, location, stored[index], status);
  });
  const reducedMotion = useReducedMotion();
  const closeRef = useRef<View>(null);
  const dismissedByUser = useRef(false);
  function dismiss() {
    dismissedByUser.current = true;
    onClose();
  }
  function restoreFocus() {
    if (!dismissedByUser.current) return;
    dismissedByUser.current = false;
    // Escape can arrive during removal. Check the final selection after dismissal,
    // when the Compare button is disabled or gone below two routes.
    if (Platform.OS === 'web' && routes.length < 2) {
      requestAnimationFrame(() => selectionRef.current?.focus());
    }
  }
  function removeRoute(slug: string) {
    // Move focus before unmounting the button. Avoid focusing another destructive action.
    if (Platform.OS === 'web') closeRef.current?.focus();
    onRemove(slug);
  }
  const keyNames = comparisonKeyNames(routes.map(route => route.river));
  const different = (id: string) => new Set(routeFacts.map(facts => facts.find(f => f.id === id)?.comparableValue)).size > 1;
  const groupFacts = (group: ComparisonFactGroup) => routeFacts[0]
    .filter(fact => fact.group === group && !['call', 'reason', 'hazards'].includes(fact.id))
    .sort((a, b) => Number(different(b.id)) - Number(different(a.id)));
  function routeHeader(route: T, index: number) {
    const decision = comparisonDecision(route, stored[index]);
    const tone = decision.call === 'unavailable' ? styles.neutral
      : decision.call === 'paddle' ? styles.good : decision.call === 'skip' ? styles.skip : styles.watch;
    return <View key={route.river.slug} testID={`comparison-header-${index}`}
      role="columnheader"
      accessibilityLabel={`${route.river.name}: ${route.river.reach}`}
      style={styles.routeHeader}>
      <View style={styles.routeIdentity}>
        <Text style={styles.riverName}>{route.river.name}</Text>
        <Text style={[styles.call, tone]}>{decision.label}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.routeTitle}>{route.river.reach}</Text>
      <View style={styles.reason}>
        <Text style={styles.reasonTitle}>Why this call?</Text>
        <Text style={styles.reasonBody}>{decision.reason}</Text>
      </View>
      <Text style={styles.reasonBody}><Text style={styles.reasonTitle}>Hazards  </Text>{decision.hazards}</Text>
      <View style={styles.actions}>
        <AppButton label="Open" accessibilityLabel={`Open compared route: ${route.river.name}: ${route.river.reach}`} onPress={() => onOpen(route)} />
        <AppButton label="Remove" accessibilityLabel={`Remove from comparison: ${route.river.name}: ${route.river.reach}`} variant="secondary" onPress={() => removeRoute(route.river.slug)} />
      </View>
    </View>;
  }
  return <Modal accessibilityLabel="Your route comparison" onDismiss={restoreFocus} visible={visible} animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={dismiss} presentationStyle="pageSheet" statusBarTranslucent navigationBarTranslucent>
    <SafeAreaProvider style={styles.screen}><SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        {mobileCards && showKey && !editing && routes.length > 1 ? (
          <Pressable style={styles.key} accessibilityRole="button" accessibilityLabel="Back to route names and scores"
            accessibilityHint={routes.map(({ river }, i) => `${String.fromCharCode(65 + i)}. ${river.name}, ${river.reach}`).join('. ')}
            onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion })}>
            <MaterialCommunityIcons name="arrow-up" color={boardInk} size={18} accessible={false} />
            {routes.map(({ river }, index) => (
              <Text key={river.slug} numberOfLines={2} style={styles.keyText}>
                {String.fromCharCode(65 + index)} · {keyNames[index]}
              </Text>
            ))}
          </Pressable>
        ) : <Text accessibilityRole="header" accessibilityLabel="Your route comparison" style={styles.title}>Compare routes</Text>}
        {mobileCards && (!showKey || editing) && routes.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={editing ? 'Done editing comparison' : 'Edit comparison'}
            style={styles.edit} onPress={() => setEditing(value => !value)}>
            <Text style={styles.editText}>{editing ? 'Done' : 'Edit'}</Text>
          </Pressable>
        ) : null}
        <Pressable ref={closeRef} accessibilityRole="button" accessibilityLabel="Close comparison" style={styles.close} onPress={dismiss}>
          <MaterialCommunityIcons name="close" size={24} color={boardInk} accessible={false} />
        </Pressable>
      </View>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} scrollEventThrottle={64}
        onScroll={mobileCards ? event => {
          const pastNames = event.nativeEvent.contentOffset.y > 104;
          if (pastNames !== showKey) setShowKey(pastNames);
        } : undefined}>
        {refreshable.some(Boolean) ? <Text accessibilityLiveRegion="polite" style={styles.warning}>
          {refreshable.every(Boolean) ? 'Saved conditions need an update. These stored calls are not a current recommendation.'
            : "Refresh routes marked 'Update needed' before relying on their conditions."}
        </Text> : null}
        {routes.length < 2 ? <Text accessibilityLiveRegion="polite" style={styles.body}>Close this comparison to choose {routes.length ? 'another route' : 'two or three routes'}.</Text> : null}
        {routes.length > 0 && mobileCards ? (
          <MobileRouteComparison location={location} editing={editing} routes={routes} stored={stored} facts={routeFacts}
            onOpen={onOpen} onRemove={removeRoute} />
        ) : routes.length > 0 ? <ScrollView horizontal contentContainerStyle={styles.tableScroll} showsHorizontalScrollIndicator accessibilityLabel="Horizontally scrollable route comparison">
          <View role="table" accessibilityLabel="Route comparison" testID="route-comparison-table" style={[styles.table, { width: routes.length * 190 + 114 }]}>
            <View role="row" style={styles.routeHeaders}>
              <View role="columnheader" style={styles.labelColumn}><Text style={styles.label}>Detail</Text></View>
              {routes.map(routeHeader)}
            </View>
            {(['Conditions', 'Trip effort', 'Access'] as ComparisonFactGroup[]).map(group => {
              const facts = groupFacts(group);
              return <View role="rowgroup" key={group} style={styles.group}>
                <View role="row">
                  <View role="cell" aria-colspan={routes.length + 1}>
                    <Text accessibilityRole="header" style={styles.groupTitle}>{group}</Text>
                  </View>
                </View>
                {facts.map(fact => {
                  const values = routeFacts.map(routeFact => routeFact.find(item => item.id === fact.id)?.value ?? 'Not listed');
                  const differs = different(fact.id);
                  return <View role="row" key={fact.id} style={[styles.factRow, differs ? styles.factRowDifferent : null]}>
                    <View role="rowheader" style={styles.labelColumn}><Text style={styles.label}>{fact.label}</Text>{differs ? <Text style={styles.differs}>Differs</Text> : null}</View>
                    {values.map((value, index) => <View role="cell" key={`${routes[index].river.slug}-${fact.id}`} testID={`comparison-${fact.id}-${index}`} style={styles.valueCell}><Text style={styles.value}>{value}</Text></View>)}
                  </View>;
                })}
              </View>;
            })}
          </View>
        </ScrollView> : null}
        <Text style={styles.body}>{location ? `Drive estimates from ${location.label} use approximate route distance, without traffic or road routing.` : 'Set a planning location on Today to include approximate drive estimates.'}</Text>
      </ScrollView>
    </SafeAreaView></SafeAreaProvider>
  </Modal>;
}
const createStyles = (colors: AppColors) => StyleSheet.create({
  routeIdentity: { alignItems: 'flex-start', gap: spacing.xs },
  call: { color: colors.text, paddingVertical: 4, paddingHorizontal: spacing.sm, fontSize: 14, fontWeight: '800', lineHeight: 19, borderRadius: radius.sm },
  neutral: { backgroundColor: colors.canvasMuted },
  good: { backgroundColor: colors.strongSoft },
  watch: { backgroundColor: colors.fairSoft },
  skip: { backgroundColor: colors.noGoSoft },
  reason: { paddingVertical: spacing.xs, borderTopWidth: 1, borderColor: colors.border },
  reasonTitle: { color: colors.text, fontSize: 14, fontWeight: '800', lineHeight: 20 },
  reasonBody: { color: colors.text, fontSize: 14, lineHeight: 20 },
  screen: { flex: 1, backgroundColor: colors.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs,
    paddingLeft: spacing.lg, paddingRight: spacing.sm, backgroundColor: boardGreen },
  title: { flex: 1, color: boardInk, fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.4 },
  edit: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  editText: { color: boardInk, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  close: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  key: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: spacing.sm },
  keyText: { flex: 1, color: boardInk, fontSize: 12, lineHeight: 16, fontWeight: '700' },
  content: { width: '100%', maxWidth: 960, alignSelf: 'center', padding: spacing.md, gap: spacing.md },
  body: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  warning: { color: colors.text, backgroundColor: colors.canvasMuted, padding: spacing.sm, borderRadius: radius.md, fontSize: 13, lineHeight: 18 },
  tableScroll: { flexGrow: 1, justifyContent: 'center', paddingBottom: spacing.sm },
  table: { backgroundColor: colors.surfaceStrong, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  routeHeaders: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.canvasMuted },
  routeHeader: { width: 190, flexShrink: 0, minWidth: 0, padding: spacing.sm, gap: spacing.xs, borderLeftWidth: 1, borderColor: colors.border },
  labelColumn: { width: 112, flexShrink: 0, padding: spacing.sm, justifyContent: 'center' },
  riverName: { flexShrink: 1, color: colors.accentDeep, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  routeTitle: { color: colors.text, fontSize: 19, lineHeight: 25, fontWeight: '800' },
  label: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  valueCell: { width: 190, flexShrink: 0, minWidth: 0, padding: spacing.sm, borderLeftWidth: 1, borderColor: colors.border },
  value: { color: colors.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  actions: { marginTop: 'auto', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingTop: spacing.xs },
  group: { borderBottomWidth: 1, borderColor: colors.border },
  groupTitle: { padding: spacing.sm, color: colors.accentDeep, fontSize: 13, lineHeight: 18, fontWeight: '800' },
  factRow: { flexDirection: 'row', minHeight: 48, borderTopWidth: 1, borderColor: colors.border },
  factRowDifferent: { backgroundColor: colors.canvasMuted },
  differs: { color: colors.accentDeep, fontSize: 10, lineHeight: 14, fontWeight: '800' },
});
