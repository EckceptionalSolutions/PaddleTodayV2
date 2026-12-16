import { SharedTripPlan } from '../components/shared-trip-plan';
import { LaunchReadyContext, readSharedTrip, type SharedEntry } from '../lib/shared-trip-entry';
import { useContext, useEffect, useState } from 'react';
import { AppState, ScrollView, Text } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams } from 'expo-router';
import { AppButton } from '../components/app-button';
import { spacing } from '../theme/tokens';
import { useAppTheme } from '../theme/theme-provider';
import { TripWorkspace } from '../trips/trip-workspace';

export default function TripsScreen() {
  const params = useLocalSearchParams<{ id?: string; incoming?: string; shared?: string; view?: string; invite?: string }>();
  const ready = useContext(LaunchReadyContext);
  if (params.incoming || params.view || params.invite) return null;
  if (params.shared) return ready ? <SharedTripEntry key={params.shared} handle={params.shared} /> : null;
  return <TripWorkspace params={{ id: params.id }} />;
}

function SharedTripEntry({ handle }: { handle: string }) {
  const { colors } = useAppTheme();
  const focused = useIsFocused();
  const [entry, setEntry] = useState<SharedEntry | null | 'retry'>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    // A different link can replace the handle while this screen is behind
    // route detail or Account. Resolve it again before any new lookup.
    if (!focused) { setEntry(undefined); return; }
    let version = 0;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const reset = () => { version++; clearTimeout(timeout); };
    const load = () => {
      reset();
      const current = version;
      void readSharedTrip(handle).then(value => {
        if (current !== version) return;
        setEntry(value === undefined ? 'retry' : value);
        if (value) timeout = setTimeout(load, Math.max(0, value.expires - Date.now()));
      });
    };
    load();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') load();
      else { reset(); setEntry(undefined); }
    });
    return () => { reset(); subscription.remove(); };
  }, [handle, focused, attempt]);
  if (!focused) return null;
  if (entry === 'retry') return <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}>
    <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Couldn’t read the saved trip link. Try again or reopen the original link.</Text>
    <AppButton label="Retry trip link" onPress={() => { setEntry(undefined); setAttempt(n => n + 1); }} />
  </ScrollView>;
  if (entry?.mode === 'invite') return <TripWorkspace params={{ id: entry.id, invite: entry.token, shared: handle }} />;
  return <ScrollView contentContainerStyle={{ padding: spacing.md }}>
    {entry ? <SharedTripPlan id={entry.id} token={entry.token} handle={handle} /> :
      <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{entry === undefined ? 'Opening trip…'
        : 'This link is unavailable or has expired. Ask the organizer for a new link.'}</Text>}
  </ScrollView>;
}
