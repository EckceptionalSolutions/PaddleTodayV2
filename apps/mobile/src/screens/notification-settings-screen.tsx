import { LocationStorageNotice } from '../components/location-storage-notice';
import { WebReady } from '../components/web-ready';
import { useRouter } from 'expo-router';
import { AppButton } from '../components/app-button';
import { SettingsDivider, SettingsGroup, SettingsRow } from '../components/settings-row';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AreaNotificationCard } from '../components/area-notification-card';
import { ManualLocationModal } from '../components/manual-location-modal';
import { useStoredLocation } from '../hooks/use-stored-location';
import { androidBottomInset } from '../lib/safe-area';
import { openNotificationSettings } from '../lib/external-links';
import { spacing, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';

export default function NotificationSettingsScreen() {
  return <WebReady title="Loading notification settings"><NotificationSettingsContent /></WebReady>;
}

function NotificationSettingsContent() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom);
  const { location, status, requestLocation, searchLocations, selectPlanningLocation, cancelLocationRequest } = useStoredLocation();
  const [locationSearchOpen, setLocationSearchOpen] = useState(false);
  const requestingLocation = status === 'requesting';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: spacing.xl + bottomContentInset },
      ]}
    >
      <AreaNotificationCard location={location}>
        <LocationStorageNotice />
        {location ? (
          <SettingsRow icon="map-marker-outline" title="Planning location" subtitle={location.label}
            accessibilityLabel="Change planning location" hint={`${location.label}. Choose a city or ZIP.`}
            onPress={() => setLocationSearchOpen(true)} />
        ) : (
          <View style={styles.locationChoices}>
            <AppButton icon="crosshairs-gps" label="Use my location" busyLabel="Finding you…"
              accessibilityLabel={requestingLocation ? 'Finding your location' : 'Use my location'}
              busy={requestingLocation} onPress={() => void requestLocation()} />
            <AppButton icon="magnify" label="Choose city or ZIP" variant="secondary" onPress={() => setLocationSearchOpen(true)} />
            <Text accessibilityLiveRegion="polite" style={styles.locationHint}>
              {status === 'denied' ? 'Location access is off. Choose a city or ZIP instead.'
                : status === 'error' ? 'Location unavailable. Try again or choose a city or ZIP.'
                : 'You can choose a city or ZIP without GPS access.'}
            </Text>
          </View>
        )}
      </AreaNotificationCard>

      <SettingsGroup title="More settings">
        <SettingsRow icon="bookmark-outline" title="Route alerts" subtitle="Manage alerts for individual routes in Saved."
          accessibilityLabel="Manage route alerts" onPress={() => router.push({ pathname: '/saved', params: { tab: 'alerts' } })} />
        <SettingsDivider />
        <SettingsRow icon="cellphone-cog" title="Device settings" subtitle="Permissions, sounds and delivery."
          accessibilityLabel="Open device notification settings" external
          hint="If App info opens, choose Notifications." onPress={() => void openNotificationSettings()} />
      </SettingsGroup>

      <ManualLocationModal
        visible={locationSearchOpen}
        subtitle="Choose a planning location for nearby routes. You can move existing alerts separately."
        onDismiss={() => { cancelLocationRequest(); setLocationSearchOpen(false); }}
        onSearch={searchLocations}
        onSelect={selectPlanningLocation}
      />
    </ScrollView>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.md, gap: spacing.sm },
  locationChoices: { padding: spacing.md, gap: spacing.sm },
  locationHint: { fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
});
