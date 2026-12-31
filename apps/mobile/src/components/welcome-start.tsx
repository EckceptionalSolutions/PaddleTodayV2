import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStoredLocation } from '../hooks/use-stored-location';
import { spacing, typography, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { AppButton } from './app-button';
import { ManualLocationModal } from './manual-location-modal';
import { WelcomeBrand, WelcomePreview } from './welcome-preview';

export function WelcomeStart({ busy, message, hasDestination, onContinue, onSignIn }: {
  busy: boolean;
  message: string;
  hasDestination: boolean;
  onContinue: (browse?: boolean) => void;
  onSignIn?: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const available = height - insets.top - insets.bottom;
  const compact = available < 680;
  const { location, searchLocations, selectPlanningLocation, cancelLocationRequest } = useStoredLocation();
  const [choosing, setChoosing] = useState(false);
  const photoHeight = Math.round(Math.min(360, available * (hasDestination ? 0.48 : compact ? 0.30 : 0.40)));
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <WelcomeBrand>
          {onSignIn ? <Pressable accessibilityRole="button" style={styles.signIn} disabled={busy} onPress={onSignIn}>
            <Text style={styles.link}>Sign in</Text>
          </Pressable> : null}
        </WelcomeBrand>
        <WelcomePreview photoHeight={photoHeight} photoOnly={hasDestination} />
        <View style={[styles.intro, compact && styles.short]}>
          <Text accessibilityRole="header" style={[styles.title, compact && styles.smallTitle]}>Find your next paddle</Text>
          {available >= 530 ? <Text style={styles.body}>
            {hasDestination || location ? 'Compare river levels, weather and access before you head out.'
              : 'Check river conditions and weather by city, ZIP code or current location.'}
          </Text> : null}
        </View>
      </ScrollView>
      <View style={styles.actions}>
        {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
        {hasDestination ? <AppButton label="Explore PaddleToday" icon="arrow-right" busy={busy}
          style={styles.primary} onPress={() => onContinue()} /> : <>
          <AppButton label={location ? 'See nearby routes' : 'Find nearby routes'}
            hint={location ? 'Open Today for ' + location.label : 'Choose a city, ZIP code or device location.'}
            icon="map-marker-outline" busy={busy}
            style={styles.primary} onPress={() => location ? onContinue() : setChoosing(true)} />
          <Pressable accessibilityRole="button" style={styles.browse} disabled={busy} onPress={() => onContinue(true)}>
            <Text style={styles.link}>Browse all routes</Text>
          </Pressable>
        </>}
      </View>
      {choosing ? <ManualLocationModal visible
        subtitle="Choose a city or ZIP, or use your location to see nearby routes."
        onSearch={searchLocations}
        onDismiss={() => { cancelLocationRequest(); setChoosing(false); }}
        onDeviceSelected={() => onContinue()}
        onSelect={candidate => {
          if (!selectPlanningLocation(candidate)) return false;
          onContinue();
          return true;
        }} /> : null}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { backgroundColor: colors.canvas, flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center' },
  content: { flexGrow: 1 },
  signIn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.xs },
  intro: { flexGrow: 1, justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  short: { padding: spacing.md, gap: spacing.xs },
  title: { color: colors.text, fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.7, textAlign: 'center' },
  smallTitle: { fontSize: 24, lineHeight: 29 },
  body: { color: colors.textMuted, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  actions: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.xs },
  primary: { minHeight: 52 },
  browse: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  link: { color: colors.accentDeep, ...typography.label },
  error: { ...typography.supporting, textAlign: 'center', color: colors.noGo, paddingBottom: spacing.sm },
});
