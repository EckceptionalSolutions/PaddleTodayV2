import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { Field } from './editor-fields';
import { createStyles } from './styles';

const zones = new Map([
  ['America/New_York', 'Eastern'], ['America/Chicago', 'Central'],
  ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona'],
  ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'],
  ['Pacific/Honolulu', 'Hawaii'],
]);

export function zoneName(id: string) {
  return zones.get(id) ?? (id.split('/').pop()?.replaceAll('_', ' ') || 'Choose zone');
}

export function PlanZone({ value, onChange, disabled }: {
  value: string; onChange: (value: string) => void; disabled: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const options = new Map(zones);
  if (deviceZone && !options.has(deviceZone)) options.set(deviceZone, zoneName(deviceZone));
  return <View>
    <Pressable disabled={disabled} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open}
      style={styles.planToggle} onPress={() => setOpen(!open)}>
      <Text style={styles.linkText}>Time zone</Text>
      <Text style={[styles.meta, { flex: 1, textAlign: 'right' }]}>{zoneName(value)}</Text>
      <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} color={colors.accentDeep} size={20} />
    </Pressable>
    {open && <>
      {Array.from(options, ([id, name]) => <Pressable key={id} accessibilityRole="button" disabled={disabled}
        accessibilityState={{ selected: id === value }} style={styles.planToggle}
        onPress={() => { onChange(id); setManual(false); setOpen(false); }}>
        <MaterialCommunityIcons name={id === value ? 'radiobox-marked' : 'radiobox-blank'} size={19} color={colors.accentDeep} />
        <Text style={styles.body}>{name}</Text>
        {id === deviceZone && <Text style={styles.meta}>Device</Text>}
      </Pressable>)}
      <Pressable accessibilityRole="button" disabled={disabled} style={styles.planToggle} onPress={() => setManual(!manual)}>
        <Text style={styles.linkText}>Other time zone</Text>
      </Pressable>
      {(manual || !options.has(value)) && <Field disabled={disabled} label="Trip time zone" value={value}
        placeholder="Europe/London" onChange={onChange} />}
    </>}
  </View>;
}
