import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppButton } from './app-button';
import { BoardHeader, boardGreen, boardTint } from './board-design';
import { SettingsDivider, SettingsGroup, SettingsRow } from './settings-row';
import { useCreateAreaNotificationSubscriptionMutation, useUpdateAreaNotificationSubscriptionMutation } from '../api/queries';
import type { StoredLocation } from '../lib/location';
import { openDeviceSettings } from '../lib/external-links';
import { selectionKeyboardProps } from '../lib/selection-keyboard';
import { registerForAreaNotificationPushNotifications } from '../lib/native-notifications';
import { captureAppException, trackAppEvent } from '../lib/observability';
import { useAreaNotificationPreferences, areaNotificationPreferencesFromResponse } from '../providers/area-notification-preferences-provider';
import { foregroundRipple, radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

const DEFAULT_TRAVEL_MINUTES = 120;

export function AreaNotificationCard({ location: selectedLocation, children }: {
  location: StoredLocation | null;
  children: ReactNode;
}) {
  const styles = useThemedStyles(createStyles);
  const createMutation = useCreateAreaNotificationSubscriptionMutation();
  const updateMutation = useUpdateAreaNotificationSubscriptionMutation();
  const { preferences, isHydrated, storageError, loadError, loadingPreferences, retryLoad, savePreferences } = useAreaNotificationPreferences();
  const [message, setMessage] = useState('');
  const [operationPending, setOperationPending] = useState(false);
  const operationInFlight = useRef(false);
  const promptTracked = useRef(false);
  const [areaExpanded, setAreaExpanded] = useState(false);
  const active = preferences?.isActive;
  const [failedArea, setFailedArea] = useState<StoredLocation | null>(null);
  const busy = operationPending || createMutation.isPending || updateMutation.isPending;

  useEffect(() => {
    if (isHydrated && !loadError && selectedLocation && !preferences?.isActive && !promptTracked.current) {
      promptTracked.current = true;
      trackAppEvent('area_notification_prompt_shown', { source: 'settings' });
    }
  }, [isHydrated, loadError, preferences?.isActive, selectedLocation]);

  if (!isHydrated) return <View style={styles.header}><BoardHeader title="Nearby alerts" subtitle="Loading settings…" /></View>;

  async function enable() {
    if (operationInFlight.current || loadError) return;
    setMessage('');
    trackAppEvent('area_notification_prompt_accepted', { source: 'settings', has_location: Boolean(selectedLocation) });
    if (!selectedLocation) {
      setMessage('Set a planning location before turning on nearby alerts.');
      return;
    }
    operationInFlight.current = true;
    setOperationPending(true);
    try {
      const registration = await registerForAreaNotificationPushNotifications();
      if (!registration.ok || !registration.expoPushToken) {
        setMessage(registration.message);
        trackAppEvent('area_notification_permission_result', { result: 'denied' });
        if (registration.message.toLowerCase().includes('settings')) void openDeviceSettings();
        return;
      }
      trackAppEvent('area_notification_permission_result', { result: 'granted' });
      const response = await createMutation.mutateAsync({
        expoPushToken: registration.expoPushToken,
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
        locationLabel: selectedLocation.label,
        maxTravelMinutes: DEFAULT_TRAVEL_MINUTES,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        todayEnabled: true,
        weekendEnabled: true,
      });
      await rememberPreferences(areaNotificationPreferencesFromResponse(response));
      trackAppEvent('area_notification_subscription_created', { created: response.created });
      setMessage('Nearby paddle alerts are on.');
    } catch (error) {
      captureAppException(error, { name: 'area_notification_subscription_failed' });
      setMessage(error instanceof PaddleTodayApiError ? error.message : 'Nearby alerts could not be enabled right now.');
    } finally {
      operationInFlight.current = false;
      setOperationPending(false);
    }
  }

  async function update(patch: { todayEnabled?: boolean; weekendEnabled?: boolean; isActive?: boolean }, area?: StoredLocation) {
    if (!preferences || operationInFlight.current) return;
    operationInFlight.current = true;
    setOperationPending(true);
    setMessage('');
    try {
      const response = await updateMutation.mutateAsync({
        subscriptionId: preferences.id,
        managementToken: preferences.managementToken,
        ...patch,
        ...(area && { latitude: area.latitude, longitude: area.longitude, locationLabel: area.label }),
      });
      await rememberPreferences(areaNotificationPreferencesFromResponse(response));
      if (area) {
        setFailedArea(null);
        setAreaExpanded(false);
        setMessage('Alert area updated.');
        trackAppEvent('area_notification_location_updated', { source: 'planning_location' });
        return;
      }
      if (patch.isActive === false) {
        setAreaExpanded(false);
        setFailedArea(null);
      }
      setMessage(patch.isActive === false ? 'Nearby paddle alerts are off.' : 'Nearby alert settings updated.');
      trackAppEvent('area_notification_subscription_updated', patch.isActive === false ? { active: false } : patch);
    } catch (error) {
      if (area) { setFailedArea(area); return; }
      setMessage(error instanceof PaddleTodayApiError ? error.message : 'Nearby alert settings could not be updated.');
    } finally {
      operationInFlight.current = false;
      setOperationPending(false);
    }
  }

  async function rememberPreferences(value: NonNullable<typeof preferences>) {
    try {
      await savePreferences(value);
      return true;
    } catch {
      // The server already accepted the change. The provider exposes a local
      // persistence warning so the user can retry without another API update.
      return false;
    }
  }

  async function retryDeviceSave() {
    if (!preferences || operationInFlight.current) return;
    operationInFlight.current = true;
    setOperationPending(true);
    try {
      if (await rememberPreferences(preferences)) setMessage('Alert settings saved on this device.');
    } finally {
      operationInFlight.current = false;
      setOperationPending(false);
    }
  }

  const paused = active && !preferences?.todayEnabled && !preferences?.weekendEnabled;
  const state = !active ? 'Off' : paused ? 'Paused' : 'On';
  const unsubscribeLabel = paused ? 'Unsubscribe from nearby alerts' : 'Turn off nearby alerts';
  const minutes = active ? preferences.maxTravelMinutes : DEFAULT_TRAVEL_MINUTES;
  const hours = Math.round((minutes / 60) * 10) / 10;
  const range = hours === 1 ? '1 hour' : `${hours} hours`;
  const area = active ? preferences?.locationLabel || 'your saved alert area' : selectedLocation?.label;
  const subtitle = area ? `Routes within about ${range} of ${area}` : `Get updates for routes within about ${range} of you.`;
  // The subscription only stores a label here. Two GPS fixes can share a name.
  const sameLabel = active && selectedLocation && preferences?.locationLabel === selectedLocation.label;
  const retryMove = failedArea !== null && failedArea === selectedLocation;
  const locationSection = (
    <SettingsGroup title={selectedLocation ? 'Location' : 'Choose a planning location'}>
      {children}
      {active && selectedLocation ? <>
        <SettingsDivider />
        {sameLabel ? <SettingsRow icon="map-marker-radius-outline" title="Alert area"
          expanded={areaExpanded} onPress={() => setAreaExpanded(value => !value)} /> : null}
        {!sameLabel || areaExpanded ? (
          <View style={styles.panel}>
            <Text style={styles.body}>Your alert area stays fixed when you travel.</Text>
            {retryMove ? (
              <Text accessibilityLiveRegion="polite" style={styles.warning}>Could not update the alert area. Alerts still use {preferences?.locationLabel}.</Text>
            ) : null}
            <AppButton variant="secondary" disabled={busy} onPress={() => void update({}, selectedLocation)}
              label={retryMove ? 'Retry alert area update' : sameLabel ? 'Update from planning location' : `Move alerts to ${selectedLocation.label}`} />
          </View>
        ) : null}
      </> : null}
    </SettingsGroup>
  );

  if (loadError) return (
    <>
      <View style={styles.header}><BoardHeader title="Nearby alerts" /></View>
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>Alert settings could not load</Text>
        <Text style={styles.body} accessibilityLiveRegion="polite">This device could not read your saved alert settings. Retry to manage your existing alerts.</Text>
        <AppButton label="Retry loading" accessibilityLabel="Retry loading alert settings" busy={loadingPreferences}
          busyLabel="Loading…" onPress={() => void retryLoad()} />
      </View>
      {locationSection}
    </>
  );

  return (
    <>
      <View style={styles.header}>
        <BoardHeader title="Nearby alerts" subtitle={subtitle}
          actions={<Text style={[styles.badge, state === 'On' && styles.badgeOn]}>{state}</Text>} />
      </View>

      {!active ? locationSection : null}
      <SettingsGroup title={active ? 'Schedule' : 'What you’ll get'}>
        <ScheduleRow label="Today" icon="weather-sunny" detail="Up to once a day"
          control={active ? {
            value: preferences.todayEnabled, disabled: busy,
            onPress: () => void update({ todayEnabled: !preferences.todayEnabled }),
          } : undefined} />
        <SettingsDivider />
        <ScheduleRow label="Weekend" icon="calendar-weekend-outline" detail="Up to once a week, Thursday afternoon or Friday morning"
          control={active ? {
            value: preferences.weekendEnabled, disabled: busy,
            onPress: () => void update({ weekendEnabled: !preferences.weekendEnabled }),
          } : undefined} />
        {active ? <>
          {paused ? <Text accessibilityLiveRegion="polite" style={[styles.body, styles.guidance]}>
            Turn on either schedule to resume nearby alerts.
          </Text> : null}
          <SettingsDivider />
          <Pressable style={styles.disableButton} android_ripple={foregroundRipple} accessibilityRole="button"
            accessibilityLabel={unsubscribeLabel} aria-busy={busy} accessibilityState={{ disabled: busy, busy }}
            disabled={busy} onPress={() => void update({ isActive: false })}>
            <Text style={styles.disableText}>{unsubscribeLabel}</Text>
          </Pressable>
        </> : selectedLocation ? (
          <View style={styles.enroll}>
            <Text style={styles.body}>Both start on. You can turn either off.</Text>
            <AppButton icon="bell-outline" label="Turn on alerts" busy={busy} busyLabel="Turning on…"
              onPress={() => void enable()} />
          </View>
        ) : null}
      </SettingsGroup>

      {(operationPending && active) || message ? <Text accessibilityLiveRegion="polite" style={styles.message}>
        {operationPending ? 'Saving your alert settings…' : message}
      </Text> : null}
      {storageError ? (
        <View style={styles.panel}>
          <Text accessibilityLiveRegion="polite" style={styles.warning}>
            Your alert change was received, but this device could not remember it. Retry saving before closing the app so you can manage these alerts later.
          </Text>
          <AppButton label="Retry saving on device" accessibilityLabel="Retry saving alert settings on this device"
            busy={busy} busyLabel="Saving…" onPress={() => void retryDeviceSave()} />
        </View>
      ) : null}
      {active ? locationSection : null}
    </>
  );
}

function ScheduleRow({ label, icon, detail, control }: {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  detail: string;
  control?: { value: boolean; disabled: boolean; onPress: () => void };
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const content = (
    <>
      <MaterialCommunityIcons name={icon} size={22} color={colors.accent} accessible={false} />
      <View style={styles.copy}>
        <Text style={styles.title}>{label}</Text>
        <Text style={styles.body}>{detail}</Text>
      </View>
    </>
  );
  if (!control) return <View style={styles.scheduleRow}>{content}</View>;
  const { value, disabled, onPress } = control;
  return (
    <Pressable style={styles.scheduleRow} android_ripple={foregroundRipple} disabled={disabled} onPress={onPress}
      accessibilityRole="switch" accessibilityLabel={`${label} alerts`} accessibilityHint={detail}
      aria-checked={value} aria-busy={disabled} accessibilityState={{ checked: value, disabled, busy: disabled }}
      {...selectionKeyboardProps(onPress, disabled)}>
      {content}
      <View style={[styles.track, value && styles.trackOn]}>
        <View style={[styles.thumb, value && styles.thumbOn]} />
        <Text style={[styles.stateText, value && styles.stateOn]}>{value ? 'On' : 'Off'}</Text>
      </View>
    </Pressable>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  header: { marginHorizontal: -spacing.md },
  badge: {
    ...typography.label, color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, overflow: 'hidden',
  },
  badgeOn: { backgroundColor: boardTint, color: boardGreen },
  panel: { gap: spacing.md, padding: spacing.md, backgroundColor: colors.surfaceStrong, borderRadius: radius.lg },
  enroll: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  title: { color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  body: { ...typography.supporting, color: colors.textMuted },
  guidance: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  scheduleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, minHeight: 68 },
  copy: { flex: 1, gap: 2 },
  track: {
    flexDirection: 'row', alignItems: 'center', gap: 5, padding: 4, borderRadius: radius.pill,
    backgroundColor: colors.canvasMuted, paddingRight: spacing.sm,
  },
  trackOn: { flexDirection: 'row-reverse', paddingRight: 4, paddingLeft: spacing.sm, backgroundColor: colors.accent },
  thumb: { width: 21, height: 21, borderRadius: radius.pill, backgroundColor: colors.textMuted },
  thumbOn: { backgroundColor: colors.onAccent },
  stateText: { color: colors.text, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  stateOn: { color: colors.onAccent },
  disableButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: spacing.sm },
  disableText: { ...typography.label, color: colors.noGo },
  message: { ...typography.supporting, color: colors.text, paddingHorizontal: spacing.xs },
  warning: { ...typography.supporting, color: colors.fair },
});
