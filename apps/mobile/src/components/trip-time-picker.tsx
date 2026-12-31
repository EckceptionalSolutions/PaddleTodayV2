import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { localTripTime, mergeTripTime, parseTripTime } from '../lib/trip-time';
import type { TripTimePickerProps } from './trip-time-picker.types';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

export function TripTimePicker({ label, value, onChange, disabled, dateOnly = false, timeOnly = false, compact = false }: TripTimePickerProps) {
  const { colorScheme } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [mode, setMode] = useState<'date' | 'time' | null>(null);
  const [error, setError] = useState(false);
  const request = useRef<object | null>(null);
  const androidMode = useRef<'date' | 'time'>('date');
  // A time-only field is a wall clock in the trip zone, independent of the phone's date.
  const date = parseTripTime(timeOnly ? '2000-01-15 ' + value : dateOnly ? `${value} 12:00` : value);
  const commit = (next: string) => onChange(timeOnly ? next.slice(11) : dateOnly ? next.slice(0, 10) : next);
  function dismissOwnedPicker() {
    if (Platform.OS === 'android' && request.current) {
      request.current = null;
      void DateTimePickerAndroid.dismiss(androidMode.current).catch(() => {});
    }
  }
  useEffect(() => () => { dismissOwnedPicker(); }, []);
  useEffect(() => { if (disabled) { dismissOwnedPicker(); setMode(null); } }, [disabled]);
  function open(nextMode: 'date' | 'time') {
    if (disabled || request.current) return;
    const initial = date ?? (timeOnly ? new Date(2000, 0, 15, 9) : new Date());
    setError(false);
    if (Platform.OS !== 'android') { setMode(nextMode); return; }
    const token = {}; request.current = token;
    androidMode.current = nextMode;
    try {
      DateTimePickerAndroid.open({ value: initial, mode: nextMode,
        neutralButton: compact && value ? { label: 'Clear' } : undefined,
        onChange: (event, selected) => {
          if (request.current !== token) return;
          request.current = null;
          if (compact && event.type === 'neutralButtonPressed') onChange('');
          if (event.type === 'set' && selected) commit(mergeTripTime(initial, selected, nextMode));
        },
        onError: () => { if (request.current === token) { request.current = null; setError(true); } },
      });
    } catch { request.current = null; setError(true); }
  }
  return <View style={styles.container}>
    <View style={styles.row}>
      {!timeOnly && <Pressable accessibilityRole="button" accessibilityLabel={`Choose ${label.toLowerCase()}${dateOnly ? '' : ' date'}`} accessibilityValue={{ text: value }} disabled={disabled} accessibilityState={{ disabled }} style={[styles.button, compact && styles.compact]} onPress={() => open('date')}>
        {!compact && <Text style={styles.caption}>Date</Text>}<Text style={styles.value}>{date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : value || 'Choose date'}</Text>
      </Pressable>}
      {!dateOnly ? <Pressable accessibilityRole="button" accessibilityLabel={`Choose ${label.toLowerCase()}${timeOnly ? '' : ' time'}`} accessibilityValue={{ text: value }} disabled={disabled} accessibilityState={{ disabled }} style={[styles.button, compact && styles.compact]} onPress={() => open('time')}>
        {!compact && <Text style={styles.caption}>Time</Text>}<Text style={styles.value}>{date ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : value || 'Choose time'}</Text>
      </Pressable> : null}
    </View>
    {mode && Platform.OS === 'ios' ? <View>
      <DateTimePicker value={date ?? (timeOnly ? new Date(2000, 0, 15, 9) : new Date())} mode={mode} display="spinner" themeVariant={colorScheme} onChange={(event, selected) => {
        if (!disabled && event.type === 'set' && selected) commit(date ? mergeTripTime(date, selected, mode) : localTripTime(selected));
      }} />
      <View style={styles.actions}>
        {compact && !!value && <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label.toLowerCase()}`} style={styles.done}
          onPress={() => { onChange(''); setMode(null); }}><Text style={styles.value}>Clear</Text></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={`Done choosing ${label.toLowerCase()}`} style={styles.done}
          onPress={() => {
            if (compact && !date) commit(localTripTime(timeOnly ? new Date(2000, 0, 15, 9) : new Date()));
            setMode(null);
          }}><Text style={styles.value}>Done</Text></Pressable>
      </View>
    </View> : null}
    {error ? <Text accessibilityLiveRegion="polite" style={styles.caption}>The picker could not open. Use manual entry below.</Text> : null}
    {error && compact && <TextInput accessibilityLabel={label} editable={!disabled} value={value} onChangeText={onChange}
      placeholder={timeOnly ? 'HH:MM' : 'YYYY-MM-DD'} style={[styles.value, styles.compact]} />}
  </View>;
}
const createStyles = (colors: AppColors) => StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.md },
  compact: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 10 },
  container: { gap: spacing.xs }, row: { flexDirection: 'row', gap: spacing.sm },
  button: { flex: 1, minHeight: 56, gap: 4, padding: spacing.sm, backgroundColor: colors.surfaceStrong, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  caption: { color: colors.textMuted, fontSize: 12 }, value: { color: colors.accentDeep, fontSize: 15, fontWeight: '700' },
  done: { minHeight: 44, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: spacing.sm },
});
