import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import type { ReactNode } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { compactPaddleTime, routeDifficulty } from '../lib/route-facts';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { ratingColors } from './rating-pill';

const logo = require('../../assets/images/welcome-logo.png');
const riverPhoto = require('../../assets/images/welcome-river.jpg');

export function WelcomeBrand({ children }: { children?: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.brand}>
      <Image source={logo} accessible={false} style={styles.logo} resizeMode="contain" />
      <Text style={styles.name}>PaddleToday</Text>
      {children}
    </View>
  );
}

function RoutePhoto({ route, height }: { route: RiverSummaryApiItem; height: number }) {
  const { photo, unavailable, onError } = useRoutePhoto(route.river);
  const illustrative = unavailable || photo.isPlaceholder;
  const styles = useThemedStyles(createStyles);
  return (
    <View>
      <Image source={illustrative ? riverPhoto : { uri: photo.uri }} accessible={false}
        resizeMode="cover" onError={illustrative ? undefined : onError} style={{ width: '100%', height }} />
      {illustrative ? <Text style={styles.photoLabel}>Illustrative photo</Text> : null}
    </View>
  );
}

// A bundled example keeps first launch independent of network and location.
// Only the optional tour can supply a current, eligible route.
export function WelcomePreview({ route, photoHeight, photoOnly = false }: {
  route?: RiverSummaryApiItem;
  photoHeight?: number;
  photoOnly?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const rating = route?.rating ?? 'Good';
  const tone = ratingColors(rating, colors);
  const facts = [
    { icon: 'map-marker-distance', value: route ? route.river.distanceLabel : '8.4 mi' },
    { icon: 'clock-outline', value: route ? compactPaddleTime(route.river.estimatedPaddleTime) : '2–3 hr' },
    { icon: 'kayaking', value: route ? routeDifficulty(route.river) : 'Easy' },
  ] as const;
  return (
    <View>
      {photoHeight ? route ? <RoutePhoto route={route} height={photoHeight} /> : (
        <Image source={riverPhoto} accessible={false} resizeMode="cover" style={{ height: photoHeight, width: '100%' }} />
      ) : null}
      {!photoOnly ? (
        <View style={[styles.card, photoHeight ? styles.overlap : null]}>
          <View style={styles.row}>
            <View style={styles.route}>
              <Text style={styles.kicker}>{route ? 'CURRENT ROUTE PREVIEW' : 'SAMPLE ROUTE'}</Text>
              <Text style={styles.river}>{route ? route.river.name : 'Willow River'}</Text>
              <Text style={styles.detail}>{route ? route.river.reach : 'Cedar Landing to Mill Park'}</Text>
            </View>
            <View accessible accessibilityLabel={`${route ? 'Score' : 'Sample score'} ${route?.score ?? 82} out of 100, ${rating}`}
              style={[styles.badge, { backgroundColor: tone.backgroundColor }]}>
              <Text style={[styles.score, { color: tone.textColor }]}>{route?.score ?? 82}</Text>
              <Text style={[styles.rating, { color: tone.textColor }]}>{rating}</Text>
            </View>
          </View>
          {photoHeight && facts.some(fact => fact.value) ? (
            <View style={styles.facts}>
              {facts.map(({ icon, value }) => value ? (
                <View key={icon} style={styles.fact}>
                  <MaterialCommunityIcons name={icon} size={18} color={colors.accent} accessible={false} />
                  <Text style={styles.factValue}>{value}</Text>
                </View>
              ) : null)}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  photoLabel: { position: 'absolute', left: spacing.md, top: spacing.sm, borderRadius: radius.sm,
    backgroundColor: colors.photoScrim, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    color: colors.onImage, overflow: 'hidden', ...typography.caption },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 52, paddingHorizontal: spacing.lg },
  logo: { width: 36, height: 36 },
  name: { flex: 1, fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }),
    color: colors.accentDeep, fontSize: 21, fontWeight: '700' },
  card: { backgroundColor: colors.surfaceStrong, padding: spacing.lg, gap: spacing.md, borderRadius: radius.lg },
  overlap: { marginTop: -36, marginHorizontal: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  route: { flex: 1, gap: 2 },
  kicker: { color: colors.accentDeep, fontSize: 11, lineHeight: 15, letterSpacing: 1, fontWeight: '800' },
  river: { ...typography.title, color: colors.text, letterSpacing: -0.4 },
  detail: { ...typography.supporting, color: colors.textMuted },
  badge: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, minWidth: 64, padding: spacing.sm },
  score: { fontSize: 28, lineHeight: 31, fontWeight: '800' },
  rating: { ...typography.supporting, fontWeight: '700' },
  facts: { borderTopColor: colors.canvasMuted, borderTopWidth: 1, paddingTop: spacing.md, flexDirection: 'row',
    flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'space-between' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '100%' },
  factValue: { ...typography.label, color: colors.text, flexShrink: 1 },
});
