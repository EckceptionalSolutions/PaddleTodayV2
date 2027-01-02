import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sawtoothPermitNote, routeWindowRestriction, routeRestrictionNow } from '@paddletoday/api-contract';
import { meetingLine } from '../lib/group-plan';
import { offlineSchedule } from '../lib/trip-time';
import { needsFlowRefresh } from '../lib/offline-flow-review';
import { projectOfflineOutline } from '../lib/offline-route-outline';
import { notesOnly, offlineOutlineNotice, reviewMessage, reviewTitle } from '../lib/offline-trip-review';
import { type OfflineTrip } from '../lib/offline-trips';
import { offlineTripDraftFreshnessLabel, type OfflineTripDraftFreshness } from '../lib/offline-trip-freshness';
import { openExternalUrl } from '../lib/external-links';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { AppButton } from './app-button';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BoardHeader } from './board-design';
import { androidBottomInset } from '../lib/safe-area';
import { SectionCard } from './section-card';

export function OfflineTripView({ packet, bytes, freshness, onClose }: { packet: OfflineTrip; bytes: number; freshness?: OfflineTripDraftFreshness; onClose: () => void }) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const [shareText, setShareText] = useState('');
  const [showFullRoute, setShowFullRoute] = useState(!packet.segment?.geometry);
  const [showConditions, setShowConditions] = useState(false);
  const slug = packet.target.routeSlug;
  const permits = sawtoothPermitNote(slug);
  const { problem, fields } = offlineSchedule(packet.draft);
  const start = fields.launch?.split(/[ T]/)[0];
  const end = fields.expected?.split(/[ T]/)[0] || start;
  const access = start ? routeWindowRestriction(slug, start, end) : routeRestrictionNow(slug);
  const draftFields = [ ['Launch (local time)', fields.launch], ['Expected take-out (local time)', fields.expected],
    ['Check-in (local time)', fields.checkIn], ['Group size', fields.groupSize], ['Boat / gear', fields.boat],
    ['Meet at', meetingLine(fields)], ['Shuttle driver', fields.driver ?? ''],
    ['Vehicle / shuttle notes', fields.vehicle], ['Group note', fields.note] ];
  const outlineNotice = offlineOutlineNotice(packet.target.routeSlug);
  const restricted = notesOnly(packet.review);
  async function share() {
    if (restricted || problem) return;
    const text = [packet.name, `${packet.putIn.name} to ${packet.takeOut.name}`,
      ...[packet.putIn, packet.takeOut].map(p => `${p.name}: ${p.latitude}, ${p.longitude}`),
      ...[access, permits, outlineNotice].filter(Boolean),
      ...(packet.review ? [reviewMessage[packet.review]] : []),
      ...draftFields.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
      `Offline plan saved ${packet.savedAt}. Current conditions unavailable. PaddleToday does not monitor this trip.`].join('\n');
    try { await Share.share({ title: `Float plan - ${packet.name}`, message: text }); }
    catch { setShareText(text); }
  }
  return <Modal visible animationType="none" presentationStyle="pageSheet" onRequestClose={onClose}>
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <MaterialCommunityIcons name="map-marker-path" size={22} accessible={false} color={colors.accent} />
      <Text style={styles.title}>Offline trip</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close offline trip" onPress={onClose} style={styles.close}>
        <MaterialCommunityIcons name="close" size={24} color={colors.text} accessible={false} />
      </Pressable>
    </View>
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: spacing.lg + androidBottomInset(insets.bottom) }}>
      <BoardHeader title={packet.name} subtitle={packet.putIn.name + ' to ' + packet.takeOut.name} />
      <View style={styles.content}>
        {freshness && freshness.state !== 'matches' ? <Text accessibilityLiveRegion="polite" style={styles.freshness}>{offlineTripDraftFreshnessLabel(freshness)}</Text> : null}
        {packet.review ? <SectionCard title={reviewTitle[packet.review]} subtitle={reviewMessage[packet.review]}>
          {restricted ? <Text style={styles.body}>Your timing and notes are still available below. Directions, maps and sharing are unavailable for this copy.</Text> : null}
        </SectionCard> : null}
        {!restricted ? <>
          <View style={styles.warning}>
            <Text accessibilityRole="header" style={styles.warningTitle}>Current conditions unavailable</Text>
            <Text style={styles.warningText}>This copy doesn’t update automatically. Check gauge, weather, closures and access before launch. PaddleToday doesn’t monitor trips or check-ins.</Text>
            {access ? <Text style={styles.label}>{access}</Text> : null}
            {permits ? <Text style={styles.warningText}>{permits}</Text> : null}
          </View>
          {packet.missing.length ? <SectionCard title="Download incomplete" subtitle={`Missing: ${packet.missing.join(', ')}. Available details are saved; this packet is not complete.`} /> : null}
          {outlineNotice ? <SectionCard title="Offline map unavailable" subtitle={outlineNotice} /> : null}
          <SectionCard title="Your selected segment">
            {packet.segment?.distanceMiles ? <Text style={styles.metric}>Distance: {packet.segment.distanceMiles} miles</Text> : <Text style={styles.body}>Selected segment distance is unavailable for this route.</Text>}
            {packet.segment?.estimatedPaddleMinutes ? <Text style={styles.body}>Estimated paddle time: {formatMinutes(packet.segment.estimatedPaddleMinutes.min)}–{formatMinutes(packet.segment.estimatedPaddleMinutes.max)}. Allow extra time for the shuttle and staging.</Text> : <Text style={styles.body}>Selected segment time estimate is unavailable; confirm timing with the group.</Text>}
            {outlineNotice ? null : packet.segment?.geometry ? <>
              <OfflineRouteOutline packet={packet} segmentOnly />
              <Text style={styles.body}>A to B · Route outline only, no navigation</Text>
            </> : <Text style={styles.body}>{packet.geometry ? 'The available map does not confirm a continuous line between these landings.' : 'The selected outline was not downloaded. Retry the offline download when connected.'}</Text>}
            {packet.segment?.missing.length ? <Text style={styles.body}>Unavailable here: {packet.segment.missing.join(', ')}.</Text> : null}
          </SectionCard>
          <SectionCard title="Selected landings">
            {[['Put-in', packet.putIn], ['Take-out', packet.takeOut]].map(([label, value], index) => {
              const p = value as OfflineTrip['putIn'];
              return <View key={p.id} style={[styles.landing, index === 1 && styles.lastLanding]}>
                <View style={styles.row}>
                  <View style={styles.badge}><Text maxFontSizeMultiplier={1.25} style={styles.markerText}>{index ? 'B' : 'A'}</Text></View>
                  <Text style={styles.landingName}>{String(label)}: {p.name}</Text>
                </View>
                <Text selectable style={styles.coordinates}>{p.latitude.toFixed(6)}, {p.longitude.toFixed(6)}</Text>
                {p.note ? <Text style={styles.body}>{p.note}</Text> : null}
                {p.noVehicleAccess ? <Text style={styles.body}>River camp · No guest vehicle access</Text> : <AppButton icon="directions" label={index ? 'Take-out directions' : 'Put-in directions'} accessibilityLabel={`Directions to ${p.name}`} variant="secondary" hint="Opens an external map app; directions may require a connection or downloaded maps."
                  onPress={() => void openExternalUrl(`https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}`, 'Directions')} />}
              </View>;
            })}
            <Text style={styles.body}>Directions open another app and may need a connection or previously downloaded maps.</Text>
          </SectionCard>
        </> : null}
        <SectionCard title="Your saved plan" subtitle={restricted ? 'Your saved details.' : 'Timing and notes saved on this device. Use Update offline copy to include later draft edits, even without a connection.'}>
          {problem ? <Text accessibilityLiveRegion="polite" style={styles.warningTitle}>Timing hidden. {problem.message} Correct the draft and update this copy before sharing.</Text> : null}
          {!problem && freshness?.state === 'matches' ? <Text style={styles.body}>{offlineTripDraftFreshnessLabel(freshness)}</Text> : null}
          {!draftFields.some(([, value]) => value) ? <Text style={styles.body}>No timing or notes saved.</Text> : null}
          {draftFields.filter(([, value]) => value).map(([label, value]) => <View style={styles.group} key={label}>
            <Text style={styles.label}>{label}</Text><Text selectable style={styles.body}>{value}</Text>
          </View>)}
          {!problem && !restricted ? <AppButton label="Share saved float plan" onPress={() => void share()} /> : null}
          {!problem && !restricted && shareText ? <Text selectable style={styles.body}>{shareText}</Text> : null}
        </SectionCard>
        {!restricted ? <>
          {!outlineNotice ? <SectionCard title="Reference route geometry" subtitle="Full route outline with your selected launch and landing. No background map or live navigation.">
            <AppButton label={showFullRoute ? 'Hide full route outline' : 'Show full route outline'} variant="secondary" expanded={showFullRoute} onPress={() => setShowFullRoute(value => !value)} />
            {showFullRoute ? <OfflineRouteOutline packet={packet} /> : null}
            {packet.geometry ? <Text style={styles.body}>Source: {packet.geometry.source}. This is full-route context; the selected segment is shown above when available.</Text> : <Text style={styles.body}>Route geometry was not downloaded. Retry from Saved when connected.</Text>}
          </SectionCard> : null}
          <SectionCard title="Conditions saved at download" subtitle="Historical reference only — these conditions are not current.">
            {needsFlowRefresh(packet.target.routeSlug, packet.conditions?.conditionZoneId) ? (
              <Text style={styles.body}>The gauge or flow guidance changed for this launch. The previous reading and call are hidden. Download the trip again when connected. Your saved plan and notes are still available.</Text>
            ) : packet.conditions ? <>
              <Text style={styles.label}>Downloaded: {new Date(packet.conditions.downloadedAt).toLocaleString()}</Text>
              <Text style={styles.body}>Conditions generated: {packet.conditions.generatedAt ? new Date(packet.conditions.generatedAt).toLocaleString() : 'time unavailable'}. Readings may already have been old when downloaded.</Text>
              <AppButton label={showConditions ? 'Hide downloaded conditions' : 'Show downloaded conditions'} variant="secondary" expanded={showConditions} onPress={() => setShowConditions(value => !value)} />
              {showConditions ? packet.conditions.facts.map(fact => <View key={fact.label} style={styles.group}>
                <Text style={styles.label}>{fact.label}</Text><Text style={styles.body}>{fact.text}</Text>
                {fact.source ? <Text style={styles.body}>Source: {fact.source}</Text> : null}
                {fact.observedAt ? <Text style={styles.body}>Observed / issued: {new Date(fact.observedAt).toLocaleString()}</Text> : null}
              </View>) : null}
              <Text style={styles.body}>Forecast periods refer to the original data time. Updating timing or notes does not refresh these conditions.</Text>
            </> : <Text style={styles.body}>This older download has no conditions snapshot. Refresh the offline download from the route page when connected to include one.</Text>}
          </SectionCard>
          <SectionCard title="Route and shuttle reference" subtitle={packet.reach}>
            {packet.facts.filter(fact => !permits || fact.label !== 'Permits').map(fact => <View key={fact.label} style={styles.group}><Text style={styles.label}>{fact.label}</Text><Text style={styles.body}>{fact.text}</Text></View>)}
            <Text style={styles.body}>Full-route distance and time may differ from your selected access segment.</Text>
            <Text style={styles.body}>Route reference: {packet.referenceGeneratedAt ? new Date(packet.referenceGeneratedAt).toLocaleString() : 'date unavailable'}. Access information may have changed.</Text>
          </SectionCard>
        </> : null}
        <Text style={styles.body}>Saved {new Date(packet.savedAt).toLocaleString()} · {Math.ceil(bytes / 1024)} KB on this device</Text>
      </View>
    </ScrollView>
  </Modal>;
}
export function offlineStatus(packet: Pick<OfflineTrip, 'target' | 'missing' | 'review'>) {
  if (packet.review) return reviewTitle[packet.review];
  if (packet.missing.length) return 'Incomplete offline trip';
  return offlineOutlineNotice(packet.target.routeSlug) ? 'Saved without a route outline' : 'Ready for offline reference';
}
function formatMinutes(minutes: number) { return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60 ? `${minutes % 60}m` : ''}`.trim() : `${minutes} min`; }

// Platform-independent coordinate drawing: no map SDK, tiles, fonts or network
// requests are needed to display the saved route after an offline cold start.
function OfflineRouteOutline({ packet, segmentOnly = false }: { packet: OfflineTrip; segmentOnly?: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [width, setWidth] = useState(300);
  const height = segmentOnly ? 196 : 280;
  const { path, markers } = useMemo(() => {
    const lines = segmentOnly ? packet.segment?.geometry?.lines ?? [] : packet.geometry?.lines ?? [];
    return projectOfflineOutline(lines, packet.putIn, packet.takeOut, width, height);
  }, [packet, segmentOnly, width]);
  return <View accessibilityLabel={`${segmentOnly ? 'Selected segment' : 'Saved full route'} outline. A is your put-in; B is your take-out. North is up.`} accessibilityRole="image"
    style={[styles.outline, { height }]} onLayout={e => setWidth(Math.max(100, e.nativeEvent.layout.width))}>
    <Text style={styles.north}>N ↑</Text>
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={path} fill="none" stroke={colors.accent} strokeWidth={3} strokeLinejoin="round" />
    </Svg>
    {markers.map((point, index) =>
      <View key={point.id} style={[styles.marker, { left: point.x - 12, top: point.y - 12 }]}><Text maxFontSizeMultiplier={1.25} style={styles.markerText}>{index ? 'B' : 'A'}</Text></View>
    )}
  </View>;
}
const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.md, gap: spacing.md },
  bar: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.lg, paddingRight: spacing.xs, gap: spacing.sm, backgroundColor: colors.surfaceStrong },
  close: { width: 48, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.section, color: colors.text, flex: 1 },
  warning: { gap: spacing.xs, backgroundColor: colors.fairSoft, padding: spacing.md, borderRadius: radius.md },
  warningTitle: { ...typography.label, color: colors.fair },
  warningText: { ...typography.supporting, color: colors.text },
  metric: { ...typography.section, color: colors.accentDeep },
  landing: { gap: spacing.sm, paddingVertical: spacing.xs },
  lastLanding: { paddingTop: spacing.md, borderTopColor: colors.border, borderTopWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  landingName: { ...typography.label, color: colors.text, flex: 1 },
  coordinates: { ...typography.label, color: colors.accentDeep, fontVariant: ['tabular-nums'] },
  badge: { minWidth: 24, minHeight: 24, borderRadius: 14, paddingHorizontal: spacing.xs, backgroundColor: colors.accentDeep, alignItems: 'center', justifyContent: 'center' },
  freshness: { ...typography.label, padding: spacing.md, color: colors.text, backgroundColor: colors.fairSoft, borderRadius: radius.md },
  body: { ...typography.supporting, color: colors.textMuted },
  label: { ...typography.label, color: colors.text }, group: { gap: spacing.xs, marginBottom: spacing.sm },
  outline: { width: '100%', backgroundColor: colors.accentSoft, borderRadius: radius.md, overflow: 'hidden' },
  north: { position: 'absolute', top: 6, right: 10, color: colors.text },
  marker: { position: 'absolute', width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accentDeep, alignItems: 'center', justifyContent: 'center' },
  markerText: { color: colors.onAccent, fontWeight: '700' },
});
