import { StyleSheet, Text, View } from 'react-native';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';

export function PaddleStats({ distanceMeters, elapsedSeconds, live = false, expanded = false }: { distanceMeters: number; elapsedSeconds: number; live?: boolean; expanded?: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { hours, minutes, seconds, duration, miles } = paddleStats(distanceMeters, elapsedSeconds, live);
  const distance = miles > 0 && miles < 0.05 ? '<0.1' : miles < 10 ? miles.toFixed(1) : String(Math.round(miles));
  return <View style={expanded ? styles.dashboard : styles.row}>
    <View style={expanded ? styles.metric : styles.stat} accessible accessibilityLabel={`Recorded distance: ${distance === '<0.1' ? 'less than 0.1' : distance} miles`}>
      <Text style={[styles.value, expanded && styles.distance]}>{distance}<Text style={styles.unit}> mi</Text></Text>
      <Text style={styles.label}>Recorded distance</Text>
    </View>
    <View style={expanded ? styles.metric : styles.stat} accessible accessibilityLabel={`Paddle time: ${hours} hours, ${minutes} minutes, ${seconds % 60} seconds`}>
      <Text adjustsFontSizeToFit={expanded} numberOfLines={expanded ? 1 : undefined} style={[styles.value, live && styles.clock, expanded && styles.timer]}>{!live && hours ? `${hours}h ${minutes}m` : duration}</Text>
      <Text style={styles.label}>Paddle time</Text>
    </View>
  </View>;
}

export function paddleStats(distanceMeters: number, elapsedSeconds: number, live = false) {
  const seconds = Math.max(0, Math.floor(elapsedSeconds));
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60;
  const duration = live ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
    : hours ? `${hours} hr ${minutes} min` : seconds < 60 ? `${seconds} sec` : `${minutes} min`;
  const miles = distanceMeters / 1609.344;
  return { hours, minutes, seconds, duration, miles };
}
const createStyles = (colors: AppColors) => StyleSheet.create({
  dashboard: { backgroundColor: colors.accentSoft, padding: spacing.md, borderRadius: radius.lg, gap: spacing.md, flexDirection: 'column-reverse' },
  metric: { alignItems: 'center' },
  timer: { fontSize: 46, lineHeight: 56, letterSpacing: -1.2 },
  distance: { fontSize: 32, lineHeight: 39 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: { flex: 1, minWidth: 110, padding: spacing.sm, gap: 4, borderRadius: radius.md, backgroundColor: colors.canvas },
  value: { color: colors.accentDeep, fontSize: 26, lineHeight: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
  clock: { fontSize: 23 },
  unit: { ...typography.label, color: colors.textMuted },
  label: { ...typography.caption, color: colors.textMuted },
});
