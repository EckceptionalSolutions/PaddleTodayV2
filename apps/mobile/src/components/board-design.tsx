import type { DecisionCallState } from '@paddletoday/api-contract';
import type { ReactNode } from 'react';
import { BoardText } from './board-text';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { radius, spacing } from '../theme/tokens';
import { ratingColors } from './rating-pill';

export const boardGreen = '#164F42';
export const boardInk = '#FFFFFF';
export const boardTint = '#C5EDDB';

export function BoardHeader({ title, subtitle, actions, compact, children }: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.header, compact && { paddingVertical: spacing.xs }]}>
      <View style={styles.bar}>
        <BoardText accessibilityRole="header" style={styles.title}>{title}</BoardText>
        {actions}
      </View>
      {subtitle ? <BoardText style={styles.subtitle}>{subtitle}</BoardText> : null}
      {children}
    </View>
  );
}

export function CallBand({ label, call, score, compact, caption }: {
  label: string;
  call: DecisionCallState;
  score: number | null;
  compact?: boolean;
  caption?: string;
}) {
  const { colors } = useAppTheme();
  const tone = call === 'unavailable' ? { backgroundColor: colors.canvasMuted, textColor: colors.textMuted }
    : ratingColors(call === 'paddle' ? 'Strong' : call === 'watch' ? 'Fair' : 'No-go', colors);
  const value = call !== 'unavailable' && score !== null && Number.isFinite(score) ? score : null;
  const ink = { color: tone.textColor };
  return (
    <View style={[styles.band, compact && styles.dense, { backgroundColor: tone.backgroundColor }]}>
      <View style={styles.copy}>
        <Text style={[styles.label, compact && styles.smallLabel, ink]}>{label}</Text>
        {caption ? <Text style={[styles.caption, ink]}>{caption}</Text> : null}
      </View>
      {value !== null ? (
        <Text accessibilityLabel={'Score ' + value + ' out of 100'} style={[styles.score, compact && styles.smallScore, ink]}>
          {value}<Text style={styles.scale}>/100</Text>
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: boardGreen, paddingHorizontal: 16, paddingVertical: spacing.md, gap: spacing.xs },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, color: boardInk, fontSize: 25, lineHeight: 31, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: boardTint, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  band: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48, paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm, borderRadius: radius.md,
  },
  dense: { minHeight: 36, paddingVertical: 4, paddingHorizontal: spacing.sm },
  copy: { flex: 1, minWidth: 0 },
  label: { fontWeight: '800', fontSize: 17, lineHeight: 22 },
  smallLabel: { fontSize: 14, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  score: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  smallScore: { fontSize: 19 },
  scale: { fontSize: 11, fontWeight: '600' },
});
