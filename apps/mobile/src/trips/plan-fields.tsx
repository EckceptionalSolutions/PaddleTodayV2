import { Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { type TripPlan } from '@paddletoday/api-contract';
import { AppButton } from '../components/app-button';
import { useThemedStyles } from '../theme/theme-provider';
import { tripNotes, withTripNotes } from '@paddletoday/api-contract';
import { createStyles } from './styles';
import { Field, ScheduleField } from './editor-fields';

function preparationValues(value?: TripPlan['preparation']) {
  return { checkInLocal: '', groupSize: null as number | null, boatDescription: '', vehicleDescription: '', note: '', ...value };
}

export function PlanFields({ editing, setEditing, busy, planSection, setPlanSection }: {
  editing: TripPlan;
  setEditing: (plan: TripPlan) => void;
  busy: boolean;
  planSection: 'schedule' | 'itinerary' | null;
  setPlanSection: (section: 'schedule' | 'itinerary' | null) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return <>
    <ScheduleField label="Planned date" value={editing.date} dateOnly optional disabled={busy} onChange={date => setEditing({ ...editing, date })} />
    <Field disabled={busy} label="Trip notes (optional)" value={tripNotes(editing.preparation)} onChange={note => setEditing({ ...editing, preparation: withTripNotes(editing.preparation, note) })} multiline placeholder="Meeting details, gear, or anything your group should know" />
    <Text style={styles.hint}>Shared only with trip members. A route is enough to save; add the rest when you need it.</Text>
    <AppButton label="More details" icon="tune-variant" variant="secondary" disabled={busy} expanded={planSection === 'schedule'} onPress={() => setPlanSection(planSection === 'schedule' ? null : 'schedule')} />
    {planSection === 'schedule' ? <>
    <Field disabled={busy} label="Trip name" value={editing.title} onChange={title => setEditing({ ...editing, title })} />
    <Field disabled={busy} label="Launch time (HH:MM, optional)" value={editing.launch} onChange={launch => setEditing({ ...editing, launch })} placeholder="09:00" />
    <Text style={styles.hint}>Times in {editing.timeZone}</Text>
    <Field disabled={busy} label="Expected return (HH:MM, optional)" value={editing.expected} onChange={expected => setEditing({ ...editing, expected })} />
    <ScheduleField label="Return date if different from launch" value={editing.expectedDate || ''} dateOnly optional disabled={busy} onChange={expectedDate => setEditing({ ...editing, expectedDate })} />
    <ScheduleField label="Group check-in" optional value={preparationValues(editing.preparation).checkInLocal} disabled={busy} onChange={checkInLocal => setEditing({ ...editing, preparation: { ...preparationValues(editing.preparation), checkInLocal } })} />
    <Field disabled={busy} label="Trip time zone" value={editing.timeZone} onChange={timeZone => setEditing({ ...editing, timeZone })} />
    <Field disabled={busy} label="Group size" value={editing.preparation?.groupSize == null ? '' : String(editing.preparation.groupSize)} onChange={value => {
      if (!/^\d*$/.test(value)) return;
      setEditing({ ...editing, preparation: { ...preparationValues(editing.preparation), groupSize: value ? Number(value) : null } });
    }} placeholder="Number of paddlers" keyboardType="number-pad" />
    </> : null}
    <AppButton label={editing.itinerary.length ? `Stops · ${editing.itinerary.length}` : 'Add stops'} icon="map-marker-plus-outline" variant="secondary" disabled={busy} expanded={planSection === 'itinerary'} onPress={() => setPlanSection(planSection === 'itinerary' ? null : 'itinerary')} />
    {planSection === 'itinerary' ? <>
    <Text style={styles.heading}>Shared itinerary</Text><Text style={styles.hint}>Meeting stops are visible to members and people with a view link.</Text>
    {editing.itinerary.map((stop, i) => <View key={stop.id} style={styles.section}>
      <Field disabled={busy} label="Meeting place" value={stop.location} onChange={location => setEditing({ ...editing, itinerary: editing.itinerary.map((s, j) => j === i ? { ...s, location } : s) })} />
      <Field disabled={busy} label="Time (HH:MM)" value={stop.time} onChange={time => setEditing({ ...editing, itinerary: editing.itinerary.map((s, j) => j === i ? { ...s, time } : s) })} />
      <Field disabled={busy} label="Details" value={stop.note} multiline onChange={note => setEditing({ ...editing, itinerary: editing.itinerary.map((s, j) => j === i ? { ...s, note } : s) })} />
      <AppButton disabled={busy} label="Remove stop" variant="secondary" onPress={() => setEditing({ ...editing, itinerary: editing.itinerary.filter(s => s.id !== stop.id) })} />
    </View>)}
    <AppButton disabled={busy} label="Add meeting stop" variant="secondary" onPress={() => setEditing({ ...editing, itinerary: [...editing.itinerary, { id: Crypto.randomUUID(), time: '', location: '', note: '' }] })} />
    </> : null}
  </>;
}
