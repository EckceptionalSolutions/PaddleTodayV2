import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SettingsRow } from './settings-row';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import type { AppearancePreference } from '../theme/appearance';
import { radioKeyboardProps } from '../lib/selection-keyboard';

const choices = [
  { value: 'system', label: 'System', detail: 'Follow your device', icon: 'theme-light-dark' },
  { value: 'light', label: 'Light', detail: 'Warm and bright', icon: 'white-balance-sunny' },
  { value: 'dark', label: 'Dark', detail: 'Easy on the eyes', icon: 'weather-night' },
] as const;

export function AppearanceSettings({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const { preference, setPreference, ready, storageError } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 310;
  const current = choices.find(choice => choice.value === preference);
  return <View>
    <SettingsRow icon="theme-light-dark" title="Appearance" value={current?.label} expanded={expanded} onPress={onToggle} />
    {expanded ? <View accessibilityRole="radiogroup" accessibilityLabel="Appearance" style={[styles.choices, stacked && styles.stacked]}>
      {choices.map((choice, index) => <AppearanceChoice stacked={stacked} key={choice.value} {...choice} selected={preference === choice.value}
        disabled={!ready} index={index} onSelectIndex={next => { if (ready) setPreference(choices[next].value); }}
        onSelect={() => setPreference(choice.value)} />)}
    </View> : null}
    {storageError ? <Text accessibilityLiveRegion="polite" style={styles.notice}>Your choice works for this session. It could not be saved on this device; select it again to retry.</Text> : null}
  </View>;
}

function AppearanceChoice({ stacked, label, detail, icon, selected, disabled, onSelect, index, onSelectIndex }: {
  stacked: boolean; value: AppearancePreference; label: string; detail: string;
  icon: typeof choices[number]['icon']; selected: boolean; disabled: boolean; onSelect: () => void;
  index: number; onSelectIndex: (index: number) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <Pressable accessibilityRole="radio" accessibilityLabel={`${label} appearance`}
    accessibilityHint={detail} accessibilityState={{ checked: selected, disabled }} aria-checked={selected} disabled={disabled}
    {...radioKeyboardProps(index, selected, choices.length, onSelectIndex)}
    onPress={onSelect} style={[styles.choice, stacked && styles.stackedChoice, selected && styles.selected]}>
    <MaterialCommunityIcons name={selected ? 'check-circle' : icon} size={20}
      color={selected ? colors.onAccent : colors.textMuted} accessible={false} />
    <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
  </Pressable>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  choices: { flexDirection: 'row', gap: spacing.xs, padding: spacing.sm },
  stacked: { flexDirection: 'column' },
  choice: {
    flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.sm,
    borderRadius: radius.sm, backgroundColor: colors.surface,
  },
  stackedChoice: { flex: 0, flexDirection: 'row', minHeight: 48, gap: spacing.sm },
  selected: { backgroundColor: colors.accent },
  label: { ...typography.label, color: colors.text },
  selectedLabel: { color: colors.onAccent },
  notice: { ...typography.supporting, color: colors.fair, padding: spacing.md },
});
