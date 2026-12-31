import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { radius, spacing, type AppColors } from '../theme/tokens';

export function ContributionHeading({ title, closeLabel, onClose, disabled = false, onBack, icon }: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  disabled?: boolean;
  onBack?: () => void;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.row}>
    {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back to feedback choices"
      disabled={disabled} accessibilityState={{ disabled }} style={styles.action} onPress={onBack}>
      <MaterialCommunityIcons name="arrow-left" color={colors.accentDeep} size={22} accessible={false} />
    </Pressable> : <MaterialCommunityIcons name={icon} color={colors.accent} size={24} accessible={false} />}
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose}
      disabled={disabled} accessibilityState={{ disabled }} style={styles.action}>
      <MaterialCommunityIcons name="close" color={colors.text} size={22} accessible={false} />
    </Pressable>
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, fontSize: 20, lineHeight: 26, fontWeight: '800', color: colors.text },
  action: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
});
