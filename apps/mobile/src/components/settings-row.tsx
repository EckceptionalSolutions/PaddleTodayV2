import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { foregroundRipple, radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <>
      <Text accessibilityRole="header" style={styles.groupTitle}>{title}</Text>
      <View style={styles.group}>{children}</View>
    </>
  );
}

export function SettingsDivider() {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.divider} />;
}

type SettingsRowProps = {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  hint?: string;
  accessibilityLabel?: string;
  subtitle?: string;
  external?: boolean;
  value?: string;
  expanded?: boolean;
  onPress: () => void;
};

export function SettingsRow({
  icon, title, hint, accessibilityLabel, subtitle, external, value, expanded, onPress,
}: SettingsRowProps) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const arrow = external ? 'open-in-new' : expanded === undefined ? 'chevron-right' : expanded ? 'chevron-up' : 'chevron-down';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? (value ? `${title}, ${value}` : title)}
      accessibilityHint={hint ?? subtitle} accessibilityState={{ expanded }} aria-expanded={expanded}
      onPress={onPress} android_ripple={foregroundRipple}
      style={({ pressed }) => [styles.row, (expanded || pressed) && styles.active]}>
      <MaterialCommunityIcons name={icon} color={colors.accent} size={22} accessible={false} />
      <View style={[styles.copy, subtitle && styles.withSubtitle]}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        {value ? <Text style={styles.value}>{value}</Text> : null}
      </View>
      <MaterialCommunityIcons name={arrow} color={colors.textMuted} size={external ? 18 : 22} accessible={false} />
    </Pressable>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  groupTitle: {
    color: colors.accentDeep, fontSize: 16, lineHeight: 22, fontWeight: '800',
    marginTop: spacing.md, paddingHorizontal: spacing.xs,
  },
  group: { borderRadius: radius.lg, backgroundColor: colors.surfaceStrong, overflow: 'hidden' },
  divider: { height: 1, marginLeft: 46, marginRight: spacing.md, backgroundColor: colors.canvasMuted },
  row: {
    minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surfaceStrong,
  },
  active: { backgroundColor: colors.accentSoft },
  copy: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm },
  withSubtitle: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch', gap: 2, paddingVertical: spacing.xs },
  subtitle: { ...typography.supporting, color: colors.textMuted },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: colors.text, flexGrow: 1 },
  value: { ...typography.label, color: colors.textMuted, fontWeight: '500' },
});
