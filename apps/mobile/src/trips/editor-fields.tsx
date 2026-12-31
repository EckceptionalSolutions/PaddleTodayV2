import { useRef } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { TripTimeField, type TripTimeFieldHandle } from '../components/trip-time-field';
import { createStyles } from './styles';

export function ScheduleField({ label, value, onChange, disabled, optional = false, dateOnly = false }: {
  label: string; value: string; onChange: (value: string) => void; disabled: boolean; optional?: boolean; dateOnly?: boolean;
}) {
  const inputRef = useRef<TripTimeFieldHandle>(null);
  return <TripTimeField label={label} manualLabel={`${label} (${dateOnly ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:MM'})`} value={value} onChange={onChange} editable={!disabled} inputRef={inputRef} optional={optional} dateOnly={dateOnly} />;
}
export function Field({ label, value, onChange, placeholder, multiline = false, hideLabel = false, keyboardType, disabled = false }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean; hideLabel?: boolean; keyboardType?: 'number-pad'; disabled?: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.field}>{!hideLabel && <Text style={styles.label}>{label}</Text>}<TextInput editable={!disabled} accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.textMuted} multiline={multiline} keyboardType={keyboardType} style={[styles.input, multiline && { minHeight: hideLabel ? 64 : 100, textAlignVertical: 'top' }]} /></View>;
}
