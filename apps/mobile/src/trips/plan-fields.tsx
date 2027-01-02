import { type ComponentProps } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { TripTimePicker } from '../components/trip-time-picker';
import { Pressable, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { type TripPlan } from '@paddletoday/api-contract';
import { AppButton } from '../components/app-button';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { tripNotes, withTripNotes } from '@paddletoday/api-contract';
import { parseTripTime } from '../lib/trip-time';
import { PlanZone, zoneName } from './plan-zone';
import { createStyles } from './styles';
import { Field, ScheduleField } from './editor-fields';

function preparationValues(value?: TripPlan['preparation']) {
  return { checkInLocal: '', groupSize: null as number | null, boatDescription: '', vehicleDescription: '', note: '', ...value };
}

export type PlanSection = 'schedule' | 'crew' | 'itinerary';

function PlanTime({ label, value, date = false, busy, onChange, standalone = false }: {
  label: string; value: string; date?: boolean; standalone?: boolean; busy: boolean; onChange: (value: string) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return <View style={standalone ? styles.field : styles.planTime}>
    <View style={styles.timeLabel}>
      <MaterialCommunityIcons name={date ? 'calendar-outline' : 'clock-outline'} color={colors.accentDeep} size={16} />
      <Text style={styles.label}>{label}</Text>
    </View>
    <TripTimePicker label={label} value={value} onChange={onChange} disabled={busy} compact dateOnly={date} timeOnly={!date} />
  </View>;
}

export function PlanFields({ editing, setEditing, busy, planSection, setPlanSection }: {
  editing: TripPlan;
  setEditing: (plan: TripPlan) => void;
  busy: boolean;
  planSection: PlanSection | null;
  setPlanSection: (section: PlanSection | null) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const zone = zoneName(editing.timeZone);
  const returnDay = editing.expectedDate && parseTripTime(editing.expectedDate + ' 12:00');
  const returnTime = editing.expected && parseTripTime('2000-01-15 ' + editing.expected);
  const returnSummary = [
    returnDay ? returnDay.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : editing.expectedDate,
    returnTime ? returnTime.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : editing.expected,
  ].filter(Boolean).join(' · ');
  const toggle = (key: PlanSection, icon: ComponentProps<typeof MaterialCommunityIcons>['name'], title: string, summary?: string) => {
    const open = planSection === key;
    return <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open}
      onPress={() => setPlanSection(open ? null : key)} disabled={busy} style={styles.planToggle}>
      <MaterialCommunityIcons name={icon} size={20} color={colors.accentDeep} />
      <View style={styles.entryCopy}>
        <Text style={styles.linkText}>{title}</Text>
        {!!summary && !open && <Text style={styles.meta}>{summary}</Text>}
      </View>
      <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.accentDeep} />
    </Pressable>;
  };
  return <>
    <View style={styles.planCard}>
      <View style={styles.cardTopline}>
        <Text accessibilityRole="header" style={styles.planHeading}>Timing</Text>
        <Text style={styles.meta}>Optional · {zone} time</Text>
      </View>
      <View style={styles.planTimes}>
        <PlanTime date label="Planned date" value={editing.date} busy={busy} onChange={date => setEditing({ ...editing, date })} />
        <PlanTime label="Launch time" value={editing.launch} busy={busy} onChange={launch => setEditing({ ...editing, launch })} />
      </View>
      {toggle('schedule', 'clock-end', 'Return & time zone', returnSummary)}
      {planSection === 'schedule' && <>
        <View style={styles.planTimes}>
          <PlanTime label="Expected return" value={editing.expected} busy={busy} onChange={expected => setEditing({ ...editing, expected })} />
          <PlanTime date label="Return date" value={editing.expectedDate || ''} busy={busy} onChange={expectedDate => setEditing({ ...editing, expectedDate })} />
        </View>
        <Text style={styles.meta}>Leave the return date blank for a same-day paddle.</Text>
        <PlanZone disabled={busy} value={editing.timeZone} onChange={timeZone => setEditing({ ...editing, timeZone })} />
      </>}
    </View>
    <View style={styles.planCard}>
      <View style={styles.cardTopline}>
        <Text accessibilityRole="header" style={styles.planHeading}>Trip notes</Text>
        <Text style={styles.meta}>Trip members only</Text>
      </View>
      <Field disabled={busy} label="Trip notes (optional)" hideLabel value={tripNotes(editing.preparation)}
        onChange={note => setEditing({ ...editing, preparation: withTripNotes(editing.preparation, note) })} multiline placeholder="Meeting details, gear, reminders…" />
      {toggle('crew', 'account-group-outline', 'Trip name & group', [
        editing.title !== editing.route.name && editing.title !== 'New paddle' ? editing.title : '',
        editing.preparation?.groupSize ? editing.preparation.groupSize + ' in group' : '',
        editing.preparation?.checkInLocal,
      ].filter(Boolean).join(' · '))}
      {planSection === 'crew' && <>
        <Field disabled={busy} label="Trip name" value={editing.title} onChange={title => setEditing({ ...editing, title })} />
        <ScheduleField label="Group check-in" optional value={preparationValues(editing.preparation).checkInLocal} disabled={busy} onChange={checkInLocal => setEditing({ ...editing, preparation: { ...preparationValues(editing.preparation), checkInLocal } })} />
        <Field disabled={busy} label="Group size" value={editing.preparation?.groupSize == null ? '' : String(editing.preparation.groupSize)} onChange={value => {
          if (!/^\d*$/.test(value)) return;
          setEditing({ ...editing, preparation: { ...preparationValues(editing.preparation), groupSize: value ? Number(value) : null } });
        }} placeholder="Number of paddlers" keyboardType="number-pad" />
      </>}
      {toggle('itinerary', 'map-marker-path', 'Meeting stops', editing.itinerary.length ? String(editing.itinerary.length) + ' added' : '')}
      {planSection === 'itinerary' && <>
        <Text style={styles.hint}>Trip members and anyone with a view link can see these stops.</Text>
        {editing.itinerary.map((stop, i) => <View key={stop.id} style={styles.section}>
          <Field disabled={busy} label="Meeting place" value={stop.location} onChange={location => setEditing({ ...editing, itinerary: editing.itinerary.map((s, j) => j === i ? { ...s, location } : s) })} />
          <PlanTime standalone busy={busy} label="Stop time" value={stop.time} onChange={time => setEditing({ ...editing, itinerary: editing.itinerary.map((s, j) => j === i ? { ...s, time } : s) })} />
          <Field disabled={busy} label="Details" value={stop.note} multiline onChange={note => setEditing({ ...editing, itinerary: editing.itinerary.map((s, j) => j === i ? { ...s, note } : s) })} />
          <AppButton disabled={busy} label="Remove stop" variant="secondary" onPress={() => setEditing({ ...editing, itinerary: editing.itinerary.filter(s => s.id !== stop.id) })} />
        </View>)}
        <AppButton disabled={busy || editing.itinerary.length >= 30} label="Add meeting stop" variant="secondary" onPress={() => setEditing({ ...editing, itinerary: [...editing.itinerary, { id: Crypto.randomUUID(), time: '', location: '', note: '' }] })} />
      </>}
    </View>
  </>;
}
