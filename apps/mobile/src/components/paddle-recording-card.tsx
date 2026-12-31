import { useCallback, useReducer } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PaddleTrackingSession } from '../lib/paddle-tracking';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { AppButton } from './app-button';
import { trackingElapsedSeconds, pointAge } from '../lib/recording-display';
import { tripRowTitle } from '../lib/trip-library-rows';
import { PaddleStats } from './paddle-stats';

export function PaddleRecordingCard({ session, busy, onPause, onResume, onFinish, onDiscard, onOpen, isFallback }: {
  session: PaddleTrackingSession; busy: boolean;
  onPause: () => void; onResume: () => void; onFinish: () => void; onDiscard: () => void; onOpen?: () => void; isFallback: boolean;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const recording = session.status === 'recording', finished = session.status === 'finished';
  const { title, subtitle } = tripRowTitle({ title: session.route.name, route: session.route });
  const interrupted = !finished && !!session.interruptedAt;
  const status = recording ? 'Recording' : finished ? 'Ready to save' : 'Paused';
  return <View style={styles.card}>
    <View style={styles.topline}>
      <View style={[styles.status, !recording && styles.statusQuiet]}>
        <MaterialCommunityIcons name={recording ? 'record-circle' : finished ? 'check-circle-outline' : 'pause-circle-outline'} size={18} color={recording ? colors.noGo : colors.accentDeep} />
        <Text accessibilityLiveRegion="polite" style={styles.statusText}>{status}</Text>
      </View>
      <View style={styles.privacy}><MaterialCommunityIcons name="lock-outline" size={14} color={colors.textMuted} /><Text style={styles.privacyText}>Only you</Text></View>
    </View>
    {onOpen ? <Pressable accessibilityRole="button" accessibilityLabel={`Open recording, ${session.route.name}`}
      disabled={busy} onPress={onOpen} style={[styles.topline, { minHeight: 44 }]}>
      <Text style={[styles.route, { flex: 1 }]} numberOfLines={2}>{title}</Text>
      <MaterialCommunityIcons name="chevron-right" color={colors.accentDeep} size={24} />
    </Pressable> : <View>
      <Text accessibilityRole="header" style={styles.route}>{title}</Text>
      {!!subtitle && <Text style={styles.copy}>{subtitle}</Text>}
    </View>}
    <RecordingStats session={session} compact={!!onOpen || isFallback} />
    {interrupted && <View style={styles.interruption} accessibilityRole="alert">
      <MaterialCommunityIcons name="information-outline" size={20} color={colors.accentDeep} />
      <Text style={styles.copy}>Recording was interrupted. No location was recorded while the app was closed.</Text>
    </View>}
    <View style={styles.actions}>
      {!finished && <AppButton label={recording ? 'Pause' : 'Resume'} icon={recording ? 'pause' : 'play'}
        disabled={busy} onPress={recording ? onPause : onResume} style={styles.action} />}
      <AppButton label={finished ? 'Save paddle' : 'Finish'} accessibilityLabel={finished ? 'Save paddle' : 'Finish paddle'}
        variant={finished ? 'primary' : 'secondary'} icon={finished ? 'check' : 'stop'} disabled={busy} onPress={onFinish} style={styles.action} />
    </View>
    {onOpen ? null : isFallback ?
      <Pressable accessibilityRole="button" accessibilityLabel="Discard unsaved recording" disabled={busy} onPress={onDiscard}
        style={styles.discard}><Text style={styles.discardText}>Discard recording</Text></Pressable>
      : <Text style={styles.copy}>{recording ? 'You can leave this screen or lock your phone while recording.'
      : finished ? 'GPS is off. Your track stays on this device until you save or discard it.'
      : 'GPS is paused. Breaks don’t count toward paddle time.'}</Text>}
  </View>;
}
function RecordingStats({ session, compact }: { session: PaddleTrackingSession; compact: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useFocusEffect(useCallback(() => {
    if (session.status !== 'recording') return;
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session.status]));
  const now = Date.now();
  return <>
    <PaddleStats distanceMeters={session.distanceMeters} elapsedSeconds={trackingElapsedSeconds(session, now)} live expanded={!compact} />
    {!compact && session.status === 'recording' && <View style={styles.gps}>
      <MaterialCommunityIcons name="crosshairs-gps" size={18} color={colors.accentDeep} />
      <Text style={styles.copy}>{pointAge(session.lastPoint?.timestamp, now)}</Text>
    </View>}
  </>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong },
  topline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.noGoSoft },
  statusQuiet: { backgroundColor: colors.accentSoft },
  statusText: { ...typography.label, color: colors.text },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  privacyText: { ...typography.caption, color: colors.textMuted },
  route: { ...typography.title, color: colors.text },
  copy: { ...typography.supporting, color: colors.textMuted, flexShrink: 1 },
  interruption: { flexDirection: 'row', gap: 8, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.canvas },
  gps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flex: 1, minWidth: 115, minHeight: 58 },
  discard: { minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.md },
  discardText: { ...typography.supporting, color: colors.textMuted, textDecorationLine: 'underline' },
});
