import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MotionPhotoBackground } from './motion-photo-background';
import { normalizeApiText } from '../lib/format';
import { routeDecisionPresentation } from '../lib/map-decision';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { routeDecisionLine, routeFactItems } from '../lib/route-facts';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { decisionColors } from './rating-pill';
import { CallBand } from './board-design';
import { boardReason } from '../lib/board-reason';
import { SaveToggleButton } from './save-toggle-button';

export function RiverCard({
  river,
  compact = false,
  rowAction,
  travelLabel,
  changes,
  saved = false,
  showPhoto = false,
  onToggleSaved,
  onPress,
  onPressIn,
  segmentLabel,
  segmentEndpointLabel,
  showFullRouteEstimates = true,
  routeCount = 1,
}: {
  river: RiverSummaryApiItem;
  compact?: boolean;
  rowAction?: React.ReactNode;
  travelLabel?: string;
  changes?: string[];
  saved?: boolean;
  showPhoto?: boolean;
  onToggleSaved?: () => void;
  onPress: () => void;
  onPressIn?: () => void;
  segmentLabel?: string;
  segmentEndpointLabel?: string;
  showFullRouteEstimates?: boolean;
  routeCount?: number;
}) {
  const styles = useThemedStyles(createStyles);
  const decision = routeDecisionPresentation(river);
  const facts = routeFactItems(river.river, {
    includeDistance: showFullRouteEstimates,
    includePaddleTime: showFullRouteEstimates,
    includeNoCamping: true,
  }).filter((fact) => fact !== river.summary.gaugeNow);
  const reason = boardReason(river, decision.call === 'unavailable'
    ? river.readiness.reason : routeDecisionLine(river.summary.shortExplanation));
  const showDataWarning = river.liveData.overall !== 'live';

  const { colors } = useAppTheme();
  const tone = decisionColors(river.rating, decision.readiness, colors);
  const identity = (
    <View style={compact && styles.copy}>
      <Text style={styles.name}>{river.river.name}</Text>
      <Text style={styles.reach}>
        {routeCount > 1 ? `Best matching route: ${river.river.reach}` : river.river.reach}
      </Text>
    </View>
  );

  return (
    <Pressable
      style={({ pressed }) => [styles.card, compact && styles.compact, pressed ? { opacity: 0.75 } : null]}
      onPress={onPress}
      onPressIn={onPressIn}
      accessibilityRole="button"
      accessibilityLabel={`${routeCount > 1 ? `See all ${routeCount} routes` : 'Open route'}: ${river.river.name}, ${river.river.reach}`}
      accessibilityHint={[decision.description, reason].filter(Boolean).join('. ')}
      android_ripple={foregroundRipple}
    >
      <View style={styles.topRow}>
        {compact ? identity : (
          <View style={styles.actions}>
            <Text style={[styles.callPill, { backgroundColor: tone.backgroundColor, color: tone.textColor }]}>{decision.label}</Text>
            {decision.score !== null && (
              <Text style={styles.scoreLabel} accessibilityLabel={'Score ' + decision.score + ' out of 100'}>
                {decision.scoreLabel}
              </Text>
            )}
          </View>
        )}
        {rowAction}
        {onToggleSaved ? <SaveToggleButton routeSlug={river.river.slug} routeLabel={`${river.river.name}: ${river.river.reach}`} compact saved={saved} onPress={onToggleSaved} /> : null}
      </View>
      {compact ? <CallBand label={decision.label} call={decision.call} score={decision.score} compact /> : identity}
      {segmentLabel ? (
        <View style={styles.segmentContext}>
          <Text style={styles.segmentLabel}>{segmentLabel}</Text>
          {segmentEndpointLabel ? <Text style={styles.segmentEndpoint} numberOfLines={2}>{segmentEndpointLabel}</Text> : null}
        </View>
      ) : null}
      <Text style={styles.explanation}>{reason}</Text>

      {showPhoto ? <RouteCardPhoto river={river} /> : null}
      <View style={styles.factRow}>
        {facts.slice(0, 3).map((fact) => (
          <Text key={fact} style={styles.factChip}>{fact}</Text>
        ))}
      </View>

      {changes?.length ? (
        <View style={styles.changeNotice}>
          <Text style={styles.changeTitle}>Since your last visit</Text>
          {changes.map((change) => <Text key={change} style={styles.changeText}>{change}</Text>)}
        </View>
      ) : null}
      {compact ? (
        <Text style={styles.metaPillValue}>
          Gauge · {river.summary.gaugeNow || river.gaugeBandLabel}  ·  Evidence · {river.confidence.label}
        </Text>
      ) : <View style={styles.metaRow}>
        <View style={styles.metaPill}>
          <Text style={styles.metaPillLabel}>Gauge</Text>
          <Text style={styles.metaPillValue} numberOfLines={1}>{river.summary.gaugeNow || river.gaugeBandLabel}</Text>
        </View>
        <View style={styles.metaPill}>
          <Text style={styles.metaPillLabel}>Evidence</Text>
          <Text style={styles.metaPillValue} numberOfLines={1}>{river.confidence.label}</Text>
        </View>
      </View>}

      {showDataWarning ? (
        <View style={styles.warningRow}>
          <Text style={styles.warningLabel}>Check source</Text>
          <Text style={styles.warningText}>{normalizeApiText(river.liveData.summary)}</Text>
        </View>
      ) : null}

      {!compact ? <View style={styles.footer}>
        <Text style={styles.footerText}>{travelLabel ?? river.river.region}</Text>
        {routeCount > 1 ? <Text style={styles.groupLink}>See all {routeCount} routes ›</Text> : null}
      </View> : null}
    </Pressable>
  );
}

function RouteCardPhoto({ river }: { river: RiverSummaryApiItem }) {
  const styles = useThemedStyles(createStyles);
  const { photo, unavailable, onError } = useRoutePhoto(river.river);
  if (unavailable) return null;

  return (
    <MotionPhotoBackground uri={photo.uri} onError={onError} style={styles.photo} imageStyle={styles.photoImage}>
      <View style={styles.photoScrim} />
      {photo.sourceKind !== 'route' ? (
        <View style={styles.photoBadge}>
          <Text style={styles.photoBadgeText}>{photo.isPlaceholder ? 'Illustrative photo' : 'River photo'}</Text>
        </View>
      ) : null}
    </MotionPhotoBackground>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  changeNotice: { padding: 12, backgroundColor: colors.accentSoft, borderRadius: 8, gap: 4 },
  changeTitle: { color: colors.accentDeep, fontSize: 12, fontWeight: '700' },
  changeText: { color: colors.accentDeep, fontSize: 13, lineHeight: 19 },
  card: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  photo: {
    height: 104,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.canvasMuted,
  },
  photoImage: {
    borderRadius: radius.md,
  },
  photoScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 24, 29, 0.08)',
  },
  photoBadge: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    minHeight: 26,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(10, 24, 29, 0.58)',
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBadgeText: {
    color: colors.onImage,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.2,
  },
  compact: { gap: 6, padding: spacing.md },
  groupLink: { color: colors.accentDeep, fontWeight: '700', fontSize: 14 },
  callPill: { borderRadius: radius.pill, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5, fontSize: 12, fontWeight: '700' },
  scoreLabel: { color: colors.textMuted, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 },
  actions: { flex: 1, flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  copy: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  name: {
    color: colors.text,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
  },
  reach: {
    color: colors.textMuted,
    fontSize: 13,
  },
  segmentContext: {
    gap: 2,
    marginTop: 2,
  },
  segmentLabel: {
    color: colors.accentDeep,
    fontSize: 12,
    fontWeight: '900',
  },
  segmentEndpoint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  explanation: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '400',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'center',
  },
  metaPill: {
    flex: 1,
    minWidth: 110,
    paddingVertical: spacing.xs,
    gap: 2,
  },
  metaPillLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  metaPillValue: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '500',
  },
  factRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  factChip: {
    maxWidth: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.canvasMuted,
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  warningRow: {
    borderRadius: radius.md,
    backgroundColor: colors.fairSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  warningLabel: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  warningText: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  footerText: {
    color: colors.textMuted,
    fontSize: 12,
    flex: 1,
  },
});
