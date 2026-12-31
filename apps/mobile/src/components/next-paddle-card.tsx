import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Trip } from '@paddletoday/api-contract';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { tripCoordinationSummary } from '../lib/trip-dashboard';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { nextPaddleSchedule } from '../lib/trip-library-rows';
import { AppButton } from './app-button';

const river = require('../../assets/images/welcome-river.jpg');

function TripBanner({ slug }: { slug: string }) {
  const styles = useThemedStyles(createStyles);
  const { photo, unavailable, onError } = useRoutePhoto({ slug });
  const illustrative = !slug || unavailable || photo.isPlaceholder;
  return <View>
    <Image source={illustrative ? river : { uri: photo.uri }} resizeMethod="resize" style={styles.image}
      onError={illustrative ? undefined : onError} accessible={false} />
    {illustrative && <Text style={styles.caption}>Illustrative photo</Text>}
  </View>;
}

export function PlanPaddleCard({ children, guest = false }: { children: ReactNode; guest?: boolean }) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.card}>
    <Image source={river} resizeMethod="resize" style={styles.image} accessible={false} />
    <View style={styles.body}>
      <Text accessibilityRole="header" style={styles.title}>Where will you paddle next?</Text>
      {guest && <Text style={styles.hint}>Choose a route or enter your own. Your draft stays on this device.</Text>}
      {children}
    </View>
  </View>;
}

export function NextPaddleCard({ trip, onOpen, disabled, update, now }: { trip: Trip; onOpen: () => void; disabled: boolean; update?: string; now: Date }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const coordination = tripCoordinationSummary(trip);
  const { countdown, when } = nextPaddleSchedule(trip, now);
  const crew = [trip.members.length > 1 ? coordination.crew : null, trip.shuttle.length ? coordination.shuttle : null].filter(Boolean).join(' · ');
  return <View style={styles.card}>
    <TripBanner slug={trip.route.slug} />
    <View style={styles.body}>
      <View style={styles.topline}>
        <View style={styles.kicker}>
          <MaterialCommunityIcons name="calendar-arrow-right" size={17} color={colors.accentDeep} />
          <Text style={styles.kickerText}>Next paddle · {countdown}</Text>
        </View>
        {update && <Text style={styles.updated}>{update}</Text>}
      </View>
      <Text accessibilityRole="header" style={styles.title}>{trip.title}</Text>
      {!!trip.route.name && trip.title !== trip.route.name && <Text style={styles.hint}>{trip.route.name}</Text>}
      <Text style={styles.route}>{trip.route.putInName || 'Put-in to be decided'} → {trip.route.takeOutName || 'Take-out to be decided'}</Text>
      <Text style={styles.hint}>{when}</Text>
      {!!crew && <Text style={styles.hint}>{crew}</Text>}
      <AppButton label="Open trip" icon="arrow-right" onPress={onOpen} disabled={disabled} />
    </View>
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: { overflow: 'hidden', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong },
  image: { height: 112, width: '100%', backgroundColor: colors.accentSoft },
  caption: { position: 'absolute', bottom: 8, left: 10, color: colors.textMuted, backgroundColor: colors.surfaceStrong, padding: 5, fontSize: 11, borderRadius: radius.sm },
  body: { gap: 9, padding: spacing.md },
  topline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  updated: { color: colors.fair, backgroundColor: colors.fairSoft, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.pill, fontSize: 11, fontWeight: '700' },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  kickerText: { flexShrink: 1, color: colors.accentDeep, fontSize: 13, fontWeight: '800' },
  title: { color: colors.text, fontSize: 22, letterSpacing: -0.5, fontWeight: '800' },
  route: { color: colors.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  hint: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
});
