import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { compactPaddleTime } from '../lib/route-facts';
import type { RoutePreview } from './route-preview';
import { type RiverDetailApiResult } from '@paddletoday/api-contract';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { foregroundRipple, spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles, routeInk, routeTint } from './styles';
import { capitalize } from './detail-format';

export function routePhotoHeight(width: number) {
  // Use the content width for a 16:9 photo on phones and cap the height on wider displays.
  return Math.min(320, Math.round((width - 2 * spacing.md) * 9 / 16));
}

export function RouteDetailLoadingState({ river, bottomInset }: {
  river?: RoutePreview;
  bottomInset: number;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <SafeAreaView edges={['bottom']} style={styles.screenSafeArea}>
      <Stack.Screen options={{ title: river?.name ?? 'River detail' }} />
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + bottomInset }]}>
        <View style={styles.hero} accessibilityState={{ busy: true }}>
          <View style={styles.heroHeader}>
            <View style={styles.heroScore}><ActivityIndicator color={colors.accent} /></View>
            <View style={styles.heroCopy}>
              <Text style={styles.kicker}>{river?.name ?? 'Route conditions'}</Text>
              <Text accessibilityRole="header" testID="route-detail-title" style={styles.title}>{river?.reach ?? 'Loading route'}</Text>
              <Text style={styles.emptyText} accessibilityLiveRegion="polite">Loading current conditions…</Text>
            </View>
          </View>
          {river ? <Text style={styles.routeMetaLine} testID="route-preview">
            {[river.state, compactRouteDistanceLabel(river.distanceLabel), compactHeroPaddleTime(river.estimatedPaddleTime)].filter(Boolean).join(' · ')}
          </Text> : <View style={[styles.loadingPlaceholder, { height: 42 }]} />}
        </View>
        <View style={[styles.loadingPlaceholder, { height: 110 }]} />
        <View style={[styles.loadingPlaceholder, { height: 180 }]} />
      </ScrollView>
    </SafeAreaView>
  );
}

export function routeDifficulty(detail: RiverDetailApiResult) {
  return `${capitalize(detail.river.profile.difficulty)} difficulty`;
}

export function routeHeroLine(detail: RiverDetailApiResult) {
  const distance = compactRouteDistanceLabel(detail.river.distanceLabel);
  const paddleTime = compactHeroPaddleTime(detail.river.estimatedPaddleTime);
  return [
    distance,
    paddleTime,
    routeDifficulty(detail),
  ].filter(Boolean).join(' · ');
}

function compactRouteDistanceLabel(value: string) {
  if (!value) return null;

  return value
    .replace(/;.*$/i, '')
    .replace(/\s+for the full corridor/i, ' full corridor')
    .trim();
}

function compactHeroPaddleTime(value: string) {
  const compact = compactPaddleTime(value);
  if (!compact) {
    return null;
  }

  if (compact.length <= 70) {
    return compact;
  }

  const firstSentence = compact.split(/[.!?]/)[0]?.trim() ?? compact;
  if (/^Full corridor is /i.test(firstSentence)) {
    return `${firstSentence.replace(/^Full corridor is /i, '')}; shorter segments in Access`;
  }

  return `${compact.slice(0, 67).trimEnd()}…`;
}

export function RouteBar({ name, compact, onAccess }: {
  name: string;
  compact: boolean;
  onAccess: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  return (
    <SafeAreaView edges={['top']} style={styles.routeBackground}>
      <View style={styles.routeBar} testID="route-bar">
        <Pressable accessibilityRole={Platform.OS === 'web' ? 'link' : 'button'} accessibilityLabel="Go back"
          style={styles.routeBarAction} android_ripple={foregroundRipple}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/explore')}>
          <MaterialCommunityIcons name="arrow-left" size={23} color={routeInk} />
          {!compact ? <Text style={styles.routeBarLabel}>Back</Text> : null}
        </Pressable>
        {compact ? <Text numberOfLines={1} style={styles.compactTitle}>{name}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Jump to route access"
          style={styles.routeBarAction} android_ripple={foregroundRipple} onPress={onAccess}>
          <MaterialCommunityIcons name="map-marker-outline" size={19} color={routeInk} />
          <Text style={styles.routeBarLabel}>Access</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export function RouteIdentity({ detail, siblingRouteCount, hasSelection, onTitleLayout }: {
  detail: RiverDetailApiResult;
  siblingRouteCount: number;
  hasSelection: boolean;
  onTitleLayout: (height: number) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { name, reach, riverId, slug } = detail.river;
  // Use the published reach, including qualifiers. Loop routes and ambiguous names stay intact.
  const points = reach.split(' to ');
  return (
    <View style={styles.routeIdentity} testID="route-identity">
      <View style={styles.routeTitleRow} onLayout={event => onTitleLayout(event.nativeEvent.layout.height)}>
        <Text accessibilityRole="header" style={styles.routeName}>{name}</Text>
        {riverId && siblingRouteCount > 1 ? (
          <Pressable style={styles.riverHubLink} accessibilityRole="button" android_ripple={foregroundRipple}
            accessibilityLabel={`Compare ${siblingRouteCount} routes on ${name}`}
            onPress={() => router.push({ pathname: '/river-hub/[riverId]', params: { riverId, reach: slug, compare: '1' } })}>
            <MaterialCommunityIcons name="sign-direction" color={routeTint} size={18} />
            <Text style={styles.riverHubLinkTitle}>Compare {siblingRouteCount} routes</Text>
          </Pressable>
        ) : null}
      </View>
      {points.length === 2 && points.every(point => point.trim()) ? (
        <View accessible accessibilityRole="header" accessibilityLabel={reach} testID="route-detail-title">
          <View style={styles.endpoint}>
            <View style={styles.endpointLine} />
            <View style={styles.endpointDot} />
            <Text style={styles.endpointLabel}>{points[0]}</Text>
          </View>
          <View style={styles.endpoint}>
            <View style={[styles.endpointDot, styles.endpointFinish]} />
            <Text style={styles.endpointLabel}>{points[1]}</Text>
          </View>
        </View>
      ) : <Text accessibilityRole="header" testID="route-detail-title" style={styles.endpointLabel}>{reach}</Text>}
      <Text style={styles.routeFacts}>{hasSelection ? 'Full route · ' : ''}{routeHeroLine(detail)}</Text>
    </View>
  );
}

export function MetricPill({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.metricPill}>
      <Text style={styles.metricPillLabel}>{label}</Text>
      <Text style={styles.metricPillValue}>{value}</Text>
    </View>
  );
}

export function HeroIconButton({
  icon,
  pending = false,
  selected = false,
  accessibilityLabel,
  onPress,
}: {
  icon: string;
  pending?: boolean;
  selected?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={[styles.heroIconButton, selected ? styles.heroIconButtonSelected : null]}
      onPress={onPress}
      disabled={pending}
      aria-busy={pending}
      accessibilityState={{ disabled: pending, busy: pending }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      android_ripple={foregroundRipple}
    >
      <MaterialCommunityIcons name={icon as never} size={20} color={selected ? colors.onAccent : colors.accent} />
    </Pressable>
  );
}
