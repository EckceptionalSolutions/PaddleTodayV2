import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { foregroundRipple, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

type SettingsRowProps = {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  hint?: string;
  value?: string;
  expanded?: boolean;
  onPress: () => void;
};

export function SettingsRow({ icon, title, hint, value, expanded, onPress }: SettingsRowProps) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityHint={hint} accessibilityState={{ expanded }} aria-expanded={expanded}
      onPress={onPress} android_ripple={foregroundRipple}
      style={({ pressed }) => [styles.row, (expanded || pressed) && styles.active]}>
      <MaterialCommunityIcons name={icon} color={colors.accent} size={22} accessible={false} />
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        {value ? <Text style={styles.value}>{value}</Text> : null}
      </View>
      <MaterialCommunityIcons name={expanded === undefined ? 'chevron-right' : expanded ? 'chevron-up' : 'chevron-down'}
        color={colors.textMuted} size={22} accessible={false} />
    </Pressable>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  row: {
    minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surfaceStrong,
  },
  active: { backgroundColor: colors.accentSoft },
  copy: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: colors.text, flexGrow: 1 },
  value: { ...typography.label, color: colors.textMuted, fontWeight: '500' },
});
