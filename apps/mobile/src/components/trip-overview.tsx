import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BoardText as Text } from './board-text';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Trip } from '@paddletoday/api-contract';
import { AppButton } from './app-button';
import { SectionCard } from './section-card';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { shuttlePlan } from '../lib/shuttle-plan';
import { isActivePlan, tripClock, tripDay, type TripPhase } from '../lib/trip-presentation';
import { tripRowTitle } from '../lib/trip-library-rows';
import type { MenuAction } from '../trips/library-tools';
import { TripRoutePreview } from './trip-route-preview';
import { useRiverDetailQuery } from '../api/queries';
import { routeWindowRestriction, tripNotes, tripWinterMessage } from '@paddletoday/api-contract';

export type TripPanel = 'crew' | 'shuttle' | 'sharing' | 'activity' | 'manage';
type Icon = ComponentProps<typeof MaterialCommunityIcons>['name'];
export function TripScreenHeader({ title, context, backLabel, onBack, disabled }: {
  title: string; context?: string; backLabel: string; onBack: () => void; disabled: boolean;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.screenHeader}>
    <Pressable accessibilityRole="button" accessibilityLabel={backLabel} disabled={disabled} onPress={onBack} style={styles.back}>
      <MaterialCommunityIcons name="arrow-left" size={22} color={colors.accentDeep} /><Text style={styles.backText}>{backLabel}</Text>
    </Pressable>
    {context ? <Text numberOfLines={2} style={styles.context}>{context}</Text> : null}
    <Text accessibilityRole="header" style={styles.screenTitle}>{title}</Text>
  </View>;
}
export function TripActionRow({ icon, title, detail, onPress, disabled, compact = false }: {
  icon: Icon; title: string; detail?: string; onPress: () => void; disabled?: boolean; compact?: boolean;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <Pressable accessibilityRole="button" disabled={disabled} accessibilityLabel={detail ? `${title}. ${detail}` : title} accessibilityState={{ disabled: !!disabled }} onPress={onPress} style={({ pressed }) => [styles.actionRow, compact && styles.compactRow, pressed && !disabled && styles.pressed]}>
    <View style={[styles.actionIcon, compact && styles.compactIcon]}><MaterialCommunityIcons name={icon} size={compact ? 20 : 22} color={colors.accentDeep} /></View>
    <View style={styles.actionCopy}><Text style={styles.actionTitle}>{title}</Text>{detail ? <Text style={styles.supporting}>{detail}</Text> : null}</View>
    <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
  </Pressable>;
}
export function TripFact({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.fact}><Text style={styles.factLabel}>{label}</Text><Text style={styles.factValue}>{value}</Text></View>;
}
const phaseLabels: Record<TripPhase, string> = {
  undated: 'Date open', today: 'Today', overnight: 'Multi-day trip', upcoming: 'Upcoming', past: 'Past plan', completed: 'Completed', cancelled: 'Cancelled',
};

export function LandingPair({ route }: { route: Trip['route'] }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  if (!route.putInName && !route.takeOutName) return null;
  return <View style={styles.routeStops}>
    {(['putIn', 'takeOut'] as const).map(key => route[`${key}Name`] ? <View key={key} style={styles.endpoint}>
      <MaterialCommunityIcons name={key === 'putIn' ? 'circle-outline' : 'flag-checkered'} size={18} color={colors.accentDeep} />
      <TripFact label={key === 'putIn' ? 'PUT-IN' : 'TAKE-OUT'} value={route[`${key}Name`]} />
    </View> : null)}
  </View>;
}

export function TripOverview({ trip, uid, disabled, primary, phase, onPanel, onRoute }: {
  trip: Trip; uid: string; disabled: boolean; primary: MenuAction; phase: TripPhase;
  onPanel: (panel: TripPanel) => void; onRoute: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { title, subtitle } = tripRowTitle(trip);
  const end = trip.expectedDate || trip.date;
  const launch = tripClock(trip.date, trip.launch, trip.timeZone);
  const finish = tripClock(end, trip.expected, trip.timeZone);
  const detail = useRiverDetailQuery(trip.route.slug);
  const accessWarning = routeWindowRestriction(trip.route.slug, trip.date, trip.expectedDate || trip.date);
  const organizing = isActivePlan(phase);
  const winter = !organizing ? null : detail.data?.snapshotStatus === 'stale' && detail.data.result.winterTrip
    ? 'Saved winter conditions. Reconnect and refresh before launch.' : tripWinterMessage(trip, detail.data?.result);
  const rides = shuttlePlan(trip, uid);
  const going = trip.members.filter(m => m.rsvp === 'going');
  const undecided = trip.members.filter(m => m.rsvp === 'maybe').length;
  const missing = [
    (!trip.date || !trip.launch) && 'launch time', !trip.expected && 'return time',
    !trip.itinerary.some(stop => stop.location.trim()) && !trip.shuttle.some(v => v.meeting.trim())
      && !trip.preparation?.note.includes('Meet at ') && 'meeting place',
    trip.shuttle.length > 0 && rides.summary && 'shuttle assignments',
    undecided && (undecided === 1 ? '1 tentative RSVP' : undecided + ' tentative RSVPs'),
  ].filter(Boolean);
  const me = trip.members.find(m => m.uid === uid);
  const preparation = trip.preparation;
  return <>
    <View style={styles.summary}>
      <View style={styles.line}>
        <Text style={styles.status}>{phaseLabels[phase]}</Text>
        {!!trip.date && <Text style={styles.day}>{tripDay(trip.date)}</Text>}
      </View>
      <View style={styles.actionCopy}>
        <Text accessibilityRole="header" style={styles.tripTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.routeName}>{subtitle}</Text>}
      </View>
      {(launch || finish) ? <View style={styles.facts}>
        {!!launch && <View style={styles.time}><TripFact label="LAUNCH" value={launch} /></View>}
        {!!finish && <View style={styles.time}><TripFact label="RETURN" value={end !== trip.date ? tripDay(end) + ' · ' + finish : finish} /></View>}
      </View> : null}
      {[accessWarning, winter].map((warning, index) => warning ? <View key={index} style={styles.warning}>
        <MaterialCommunityIcons name="alert-outline" size={18} color={colors.fair} />
        <Text accessibilityRole="alert" style={styles.warningText}>{warning}</Text>
      </View> : null)}
      {organizing && trip.status === 'planned' && trip.members.length > 1 && missing.length > 0 &&
        <Text style={styles.body}>Check with the group · {missing.join(', ')}</Text>}
      <AppButton {...primary} disabled={disabled} />
    </View>
    {(trip.route.slug || trip.route.putInName || trip.route.takeOutName) ? <View style={styles.summary}>
      {trip.route.slug ? <TripRoutePreview route={trip.route} onOpenRoute={onRoute} disabled={disabled}>
        <LandingPair route={trip.route} />
      </TripRoutePreview> : <LandingPair route={trip.route} />}
    </View> : null}
    {(organizing || trip.members.length > 1 || trip.shuttle.length > 0) && <View style={styles.utilities}>
      {trip.members.length > 1 && <TripActionRow compact icon="account-group-outline" title={`${going.length} going · ${trip.members.length} in crew`}
        detail={me ? 'Your RSVP · ' + rsvpLabel(me.rsvp) : undefined} onPress={() => onPanel('crew')} disabled={disabled} />}
      {organizing && trip.ownerUid === uid && <TripActionRow compact icon="account-plus-outline" title={trip.members.length > 1 ? 'Invite & share' : 'Invite paddlers'}
        onPress={() => onPanel('sharing')} disabled={disabled} />}
      {(organizing || trip.shuttle.length > 0) && <TripActionRow compact icon="car-outline" title={trip.shuttle.length ? 'Shuttle' : 'Add shuttle'}
        detail={trip.shuttle.map(v => [v.label, 'Driver ' + rides.name(v.driverUid), rides.seats(v), v.meeting, v.time, v.parkedAt && 'Park at ' + v.parkedAt].filter(Boolean).join(' · ')).join('\n')} onPress={() => onPanel('shuttle')} disabled={disabled} />}
      {trip.members.length > 1 && trip.activity.length > 0 && <TripActionRow compact icon="history" title="Recent changes"
        detail={trip.activity[trip.activity.length - 1].action} disabled={disabled} onPress={() => onPanel('activity')} />}
    </View>}
    {preparation && (preparation.checkInLocal || preparation.groupSize || tripNotes(preparation)) ? <SectionCard title="Trip notes" subtitle="Shared only with trip members">
      {preparation.checkInLocal ? <TripFact label="GROUP CHECK-IN" value={`${preparation.checkInLocal} (${trip.timeZone})`} /> : null}
      {preparation.groupSize ? <TripFact label="GROUP SIZE" value={`${preparation.groupSize} paddlers`} /> : null}
      {tripNotes(preparation) ? <Text style={styles.body}>{tripNotes(preparation)}</Text> : null}
    </SectionCard> : null}
    {trip.itinerary.length ? <SectionCard title="Itinerary">{trip.itinerary.map((stop, index) => <View key={stop.id} style={styles.stop}>
      <Text style={styles.stopNumber}>{index + 1}</Text><View style={styles.actionCopy}><Text style={styles.actionTitle}>{stop.location || 'Meeting stop'}{stop.time ? ` · ${tripClock(trip.date, stop.time, trip.timeZone)}` : ''}</Text>{stop.note ? <Text style={styles.body}>{stop.note}</Text> : null}</View>
    </View>)}</SectionCard> : null}
  </>;
}
export function rsvpLabel(value: Trip['members'][number]['rsvp']) { return value === 'going' ? 'Going' : value === 'maybe' ? 'Maybe' : 'Not going'; }
export function readableTripDate(date: string) {
  if (!date) return 'To be decided';
  const value = new Date(`${date}T12:00:00`);
  return Number.isNaN(value.getTime()) ? date : value.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
const createStyles = (colors: AppColors) => StyleSheet.create({
  screenHeader: { gap: 4 }, back: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' }, backText: { color: colors.accentDeep, fontSize: 14, fontWeight: '700' },
  context: { color: colors.textMuted, fontSize: 13, lineHeight: 19 }, screenTitle: { ...typography.title, color: colors.text },
  summary: { padding: spacing.md, gap: 11, borderRadius: radius.lg, backgroundColor: colors.surfaceStrong, borderWidth: 1, borderColor: colors.border },
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  day: { color: colors.textMuted, fontWeight: '700', fontSize: 14 },
  warning: { flexDirection: 'row', gap: 7, padding: 10, backgroundColor: colors.fairSoft, borderRadius: radius.md },
  warningText: { flex: 1, color: colors.fair, fontWeight: '600', fontSize: 14, lineHeight: 20 },
  status: { fontSize: 13, fontWeight: '800', color: colors.accentDeep, backgroundColor: colors.accentSoft, paddingVertical: 5, paddingHorizontal: 10, borderRadius: radius.pill },
  tripTitle: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: colors.text }, routeName: { fontSize: 16, color: colors.textMuted },
  routeStops: { gap: 10, paddingVertical: 4 },
  endpoint: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { flexGrow: 1, flexBasis: 112 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 10, backgroundColor: colors.accentSoft, borderRadius: radius.md }, fact: { gap: 3, flexShrink: 1 }, factLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }, factValue: { color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: '600' },
  utilities: { gap: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.border },
  actionRow: { minHeight: 72, padding: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surfaceStrong },
  compactRow: { minHeight: 56, borderRadius: 0, paddingHorizontal: spacing.md }, compactIcon: { width: 28, height: 28, backgroundColor: 'transparent' }, pressed: { backgroundColor: colors.accentSoft },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  actionCopy: { flex: 1, gap: 4 }, actionTitle: { fontSize: 15, lineHeight: 21, fontWeight: '800', color: colors.text }, supporting: { fontSize: 14, lineHeight: 20, color: colors.textMuted }, body: { fontSize: 15, lineHeight: 23, color: colors.text },
  stop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: spacing.sm }, stopNumber: { width: 30, height: 30, borderRadius: 15, textAlign: 'center', textAlignVertical: 'center', backgroundColor: colors.accentSoft, color: colors.accentDeep, fontWeight: '800' },
});
