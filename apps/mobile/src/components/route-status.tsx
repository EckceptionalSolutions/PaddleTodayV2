import { StyleSheet, Text, View } from 'react-native';
import { radius, spacing, typography } from '../theme/tokens';

// Callers supply the gated decision, or the explicitly dated weekend forecast.
// Never reconstruct a recommendation from a numeric score here.
export function RouteStatus({ label, score, tone, scoreLabel }: {
  scoreLabel?: string;
  label: string;
  score: number | null;
  tone: { backgroundColor: string; textColor: string };
}) {
  const ink = { color: tone.textColor };
  return (
    <View style={[styles.badge, { backgroundColor: tone.backgroundColor }]}>
      <Text style={[styles.status, ink]}>{label}</Text>
      {score !== null && <Text accessibilityLabel={scoreLabel ?? 'Score ' + score + ' out of 100'}
        style={[styles.score, ink]}>{score}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap',
    maxWidth: '100%', columnGap: 6, borderRadius: radius.md,
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
  },
  status: { ...typography.supporting, fontWeight: '800', flexShrink: 1 },
  score: { ...typography.label, fontVariant: ['tabular-nums'] },
});
