import { useState } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { compactPaddleTime } from '../lib/route-facts';
import type { RoutePreview } from './route-preview';
import { type RiverDetailApiResult } from '@paddletoday/api-contract';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MotionReveal } from '../components/motion-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { foregroundRipple, spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles, routeInk, routeTint } from './styles';
import { capitalize, selectionLabels } from './detail-format';
import { routeCampingLabel } from './route-camping';
import type { useDetailAccess } from './use-detail-access';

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
    .replace(/\briver miles?\b/gi, 'mi')
    .replace(/\s+for the full corridor/i, ' full corridor')
    .trim();
}

function compactHeroPaddleTime(value: string) {
  const compact = compactPaddleTime(value);
  if (!compact) {
    return null;
  }

  // Keep the complete logistics in About. Only shorten recognized itineraries.
  const itinerary = compact.match(/^Plan (\d+ days? \/ \d+ nights?)\s+with confirmed camps\b/i);
  if (itinerary) return itinerary[1];
  if (/^Full corridor is /i.test(compact) && compact.length > 70) {
    const firstSentence = compact.split(/[.!?]\s/)[0];
    return `${firstSentence.replace(/^Full corridor is /i, '')}; shorter segments in Access`;
  }
  return compact;
}

export function RouteBar({ river, siblingRouteCount, compact, onAccess }: {
  river: RiverDetailApiResult['river'];
  siblingRouteCount: number;
  compact: boolean;
  onAccess: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { name, riverId, slug } = river;
  const { width, fontScale } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const availableWidth = width / Math.max(1, fontScale);
  const showCompare = riverId && siblingRouteCount > 1;
  const showBackLabel = !compact && (!showCompare || availableWidth >= 370);
  return (
    <SafeAreaView edges={['top']} style={styles.routeBackground}>
      <View style={styles.routeBar} testID="route-bar">
        <Pressable accessibilityRole={Platform.OS === 'web' ? 'link' : 'button'} accessibilityLabel="Go back"
          style={styles.routeBarAction} android_ripple={foregroundRipple}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/explore')}>
          <MaterialCommunityIcons name="arrow-left" size={23} color={routeInk} />
          {showBackLabel ? <Text style={styles.routeBarLabel}>Back</Text> : null}
        </Pressable>
        {compact ? (
          <MotionReveal reducedMotion={reducedMotion} style={styles.compactName}>
            <Text numberOfLines={1} style={styles.compactTitle}>{name}</Text>
          </MotionReveal>
        ) : null}
        {showCompare ? (
          <Pressable style={[styles.routeBarAction, styles.compareAction]} accessibilityRole="button" android_ripple={foregroundRipple}
            accessibilityLabel={`Compare ${siblingRouteCount} routes on ${name}`}
            onPress={() => router.push({ pathname: '/river-hub/[riverId]', params: { riverId, reach: slug, compare: '1' } })}>
            <MaterialCommunityIcons name="sign-direction" color={routeInk} size={19} />
            {!compact && availableWidth >= 225 ? (
              <MotionReveal reducedMotion={reducedMotion}>
                <Text style={styles.routeBarLabel}>{availableWidth >= 310 ? `Compare ${siblingRouteCount} routes` : 'Compare'}</Text>
              </MotionReveal>
            ) : null}
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Jump to route access"
          style={styles.routeBarAction} android_ripple={foregroundRipple} onPress={onAccess}>
          <MaterialCommunityIcons name="map-marker-outline" size={19} color={routeInk} />
          <Text style={styles.routeBarLabel}>Access</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export function RouteIdentity({ detail, segmentFacts, segmentEndpoints, needsReview, onTitleLayout }: {
  detail: RiverDetailApiResult;
  segmentFacts: ReturnType<typeof useDetailAccess>['segmentFacts'];
  segmentEndpoints?: [string, string];
  needsReview: boolean;
  onTitleLayout: (height: number) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { name, logistics, profile } = detail.river;
  const reach = segmentEndpoints ? segmentEndpoints.join(' to ') : detail.river.reach;
  // Keep the first warning and safety labels in view on short phones.
  const { height } = useWindowDimensions();
  const compact = height < 600;
  const selected = segmentFacts ? selectionLabels(segmentFacts) : null;
  const distance = selected?.distanceLabel ?? compactRouteDistanceLabel(detail.river.distanceLabel);
  const time = compactHeroPaddleTime(selected?.paddleTime ?? detail.river.estimatedPaddleTime);
  // Use the published reach, including qualifiers. Loop routes and ambiguous names stay intact.
  const points = segmentEndpoints ?? reach.split(' to ');
  return (
    <View style={[styles.routeIdentity, compact && styles.shortIdentity]} testID="route-identity">
      <Text accessibilityRole="header" style={styles.routeName}
        onLayout={event => onTitleLayout(event.nativeEvent.layout.height)}>{name}</Text>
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
      <View style={[styles.factGrid, compact && styles.shortGrid]} testID="route-facts">
        {needsReview ? <Text style={styles.factLabel}>Full route</Text> : null}
        <View style={styles.factRow}>
          <RouteFact compact={compact} icon="map-marker-distance" label={selected ? 'Segment distance' : 'Distance'} value={distance || 'Unknown'} />
          <RouteFact compact={compact} second icon="clock-outline" label={selected ? 'Segment time' : 'Paddle time'} value={time || 'Unknown'} />
        </View>
        <View style={styles.factRow}>
          <RouteFact compact={compact} icon="signal-cellular-3" label="Difficulty" value={capitalize(profile.difficulty)} />
          <RouteFact compact={compact} second icon="tent" label="Camping" value={routeCampingLabel(logistics)} />
        </View>
      </View>
    </View>
  );
}

function RouteFact({ icon, label, value, second, compact }: {
  compact: boolean;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  value: string;
  second?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View accessible accessibilityLabel={label + ', ' + value} style={[styles.factCell, second && styles.factDivider, compact && styles.shortCell]}>
      <MaterialCommunityIcons name={icon} size={compact ? 14 : 17} color={routeTint} style={styles.factIcon} />
      <View style={styles.factText}>
        {!compact ? <Text style={styles.factLabel}>{label}</Text> : null}
        <Text style={[styles.factValue, compact && styles.shortValue]}>{value}</Text>
      </View>
    </View>
  );
}

export function RouteActions({ children, onAlert, onShare, sharePending }: {
  children: React.ReactNode;
  onAlert?: () => void;
  onShare?: () => void;
  sharePending: boolean;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [expanded, setExpanded] = useState(false);
  const available = onAlert || onShare;
  return (
    <>
      <View style={styles.heroActions}>
        {children}
        {available ? (
          <Pressable accessibilityRole="button" accessibilityLabel="More route actions"
            accessibilityState={{ expanded }} aria-expanded={expanded}
            style={[styles.moreButton, expanded && styles.moreButtonOpen]}
            onPress={() => setExpanded(open => !open)} android_ripple={foregroundRipple}>
            <MaterialCommunityIcons name={expanded ? 'close' : 'dots-horizontal'} size={24} color={colors.accentDeep} />
          </Pressable>
        ) : null}
      </View>
      {available && expanded ? (
        <View style={styles.routeMenu}>
          {onAlert ? (
            <Pressable style={styles.routeMenuItem} accessibilityRole="button" accessibilityLabel="Set route alert"
              onPress={() => { setExpanded(false); onAlert(); }}>
              <MaterialCommunityIcons name="bell-outline" color={colors.accentDeep} size={18} />
              <Text style={styles.menuLabel}>Set alert</Text>
            </Pressable>
          ) : null}
          {onShare ? (
            <Pressable style={styles.routeMenuItem} accessibilityRole="button" accessibilityLabel="Share route"
              disabled={sharePending} aria-busy={sharePending} accessibilityState={{ disabled: sharePending, busy: sharePending }}
              onPress={onShare}>
              <MaterialCommunityIcons name="share-variant-outline" color={colors.accentDeep} size={18} />
              <Text style={styles.menuLabel}>{sharePending ? 'Sharing…' : 'Share route'}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </>
  );
}
