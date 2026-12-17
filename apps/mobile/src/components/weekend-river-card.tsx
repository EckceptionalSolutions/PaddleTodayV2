import type { WeekendSummaryApiItem } from '@paddletoday/api-contract';
import { formatRouteSegmentLabel, routeSegmentSummary } from '@paddletoday/api-contract';
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import { callForRating, normalizeApiText } from '../lib/format';
import { routeFactItems } from '../lib/route-facts';
import { useRoutePhoto } from '../hooks/use-route-photo';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { SaveToggleButton } from './save-toggle-button';

const offlinePhoto = require('../../assets/images/welcome-river.jpg');

export function WeekendRiverCard({
  river,
  travelLabel,
  saved = false,
  isStale = false,
  onToggleSaved,
  onPress,
}: {
  river: WeekendSummaryApiItem;
  travelLabel?: string | null;
  saved?: boolean;
  isStale?: boolean;
  onToggleSaved?: () => void;
  onPress: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const riskExplanation = cardRiskExplanation(river);
  const segment = routeSegmentSummary(river.river);

  return (
    <Pressable
      style={styles.card}
      onPress={onPress}
      android_ripple={foregroundRipple}
      accessibilityRole="button"
      accessibilityLabel={`${river.river.name}, ${river.river.reach}, ${isStale ? 'saved forecast, update needed, ' : ''}${callForRating(river.weekend.rating, 'weekend')}, score ${river.weekend.score}`}
      accessibilityHint="Opens the weekend route details."
    >
      <WeekendPhoto river={river.river}>
        <View style={[styles.scoreBlock, isStale && styles.savedScore]}>
          <Text style={[styles.callLabel, isStale && styles.savedScoreText]}>{isStale ? 'Saved' : callForRating(river.weekend.rating, 'weekend', true)}</Text>
          <Text style={[styles.score, isStale && styles.savedScoreText]}>{river.weekend.score}</Text>
        </View>
        {onToggleSaved ? <SaveToggleButton routeSlug={river.river.slug} routeLabel={`${river.river.name}: ${river.river.reach}`} compact saved={saved} onPress={onToggleSaved} /> : null}
      </WeekendPhoto>

      {isStale ? <View style={styles.savedNotice}>
        <Text style={styles.savedNoticeTitle}>Saved forecast · update needed</Text>
        <Text style={styles.savedNoticeBody}>This score and outlook are from an older update. Refresh before planning.</Text>
      </View> : null}

      <View style={styles.header}>
        <View style={styles.copy}>
          <View style={styles.topRow}>
            <Text style={styles.name}>{river.river.name}</Text>
          </View>
          <Text style={styles.reach}>{river.river.reach}</Text>
          {segment ? (
            <Text style={styles.segmentLabel} numberOfLines={1}>
              {formatRouteSegmentLabel(segment, null)}
            </Text>
          ) : null}
          {!riskExplanation ? <Text style={styles.summary}>{normalizeApiText(river.weekend.summary)}</Text> : null}
        </View>
      </View>

      {riskExplanation ? (
        <View style={[styles.riskPanel, !isStale && riskToneStyle(river, styles)]}>
          <Text style={styles.riskLabel}>{isStale ? 'Previous outlook' : planRiskLabel(river)}</Text>
          <Text style={styles.explanation}>{riskExplanation}</Text>
        </View>
      ) : null}

      <View style={styles.metaRow}>
        {weekendFactItems(river, travelLabel).map((fact) => (
          <Text key={fact} style={styles.factChip}>{fact}</Text>
        ))}
      </View>

      {river.river.region ? <View style={styles.footer}>
        <Text style={styles.footerText} numberOfLines={1}>
          {river.river.region}
        </Text>
      </View> : null}
    </Pressable>
  );
}

// A late fallback must not resize a row that FlatList already measured.
// Keep photo retries local so they do not rebuild the facts and forecast.
function WeekendPhoto({ river, children }: { river: WeekendSummaryApiItem['river']; children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const { photo, unavailable, onError } = useRoutePhoto(river);
  return (
    <ImageBackground
      source={unavailable ? offlinePhoto : { uri: photo.uri }}
      resizeMethod="resize"
      fadeDuration={0}
      onError={unavailable ? undefined : onError}
      style={styles.media}
    >
      {children}
      {unavailable || photo.isPlaceholder ? <Text style={styles.illustrativeLabel}>Illustrative photo</Text> : null}
    </ImageBackground>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  illustrativeLabel: {
    position: 'absolute', left: spacing.sm, bottom: spacing.sm,
    color: colors.text, backgroundColor: colors.surfaceStrong, fontSize: 11,
    paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.sm,
  },
  savedScore: { backgroundColor: colors.canvasMuted },
  savedScoreText: { color: colors.textMuted },
  savedNotice: { marginHorizontal: spacing.md, padding: spacing.sm, gap: 4, borderRadius: radius.sm, backgroundColor: colors.canvasMuted },
  savedNoticeTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  savedNoticeBody: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  card: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    gap: spacing.sm,
  },
  media: {
    height: 142,
    backgroundColor: colors.canvasMuted,
    padding: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  header: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
  },
  scoreBlock: {
    minWidth: 52,
    minHeight: 48,
    padding: spacing.xs,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  score: {
    color: colors.accentDeep,
    fontSize: 20,
    fontWeight: '800',
  },
  callLabel: {
    color: colors.accentDeep,
    fontSize: 9,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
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
    flex: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  reach: {
    color: colors.textMuted,
    fontSize: 14,
  },
  segmentLabel: {
    color: colors.accentDeep,
    fontSize: 12,
    fontWeight: '800',
  },
  summary: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    paddingHorizontal: spacing.md,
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
  riskPanel: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: 4,
    marginHorizontal: spacing.md,
  },
  riskStable: {
    backgroundColor: colors.strongSoft,
  },
  riskWeather: {
    backgroundColor: colors.fairSoft,
  },
  riskUncertain: {
    backgroundColor: colors.noGoSoft,
  },
  riskLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  explanation: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  footerText: {
    color: colors.textMuted,
    fontSize: 12,
    flex: 1,
    minWidth: 0,
  },
});

function weekendFactItems(river: WeekendSummaryApiItem, travelLabel?: string | null) {
  const facts = routeFactItems(river.river, { includePaddleTime: true }).slice(0, travelLabel ? 3 : 4);
  return travelLabel ? [travelLabel, ...facts] : facts;
}

function planRiskLabel(river: WeekendSummaryApiItem) {
  if (river.weekend.confidence === 'High' && river.weekend.rating === river.current.rating) {
    return 'Looks steady';
  }

  const explanation = normalizeApiText(`${river.weekend.explanation} ${river.weekend.signalLine}`).toLowerCase();
  if (explanation.includes('rain') || explanation.includes('storm') || explanation.includes('wind') || explanation.includes('forecast')) {
    return 'Recheck the forecast';
  }

  return river.weekend.confidence === 'Low' ? 'Recheck the gauge' : 'Recheck before launch';
}

function cardRiskExplanation(river: WeekendSummaryApiItem) {
  const cleaned = normalizeApiText(river.weekend.explanation)
    .replace(/\bWeekend outlooks stay a little more conservative\.\s*/gi, '')
    .replace(/\bWeekend picks stay a little more conservative than today\.\s*/gi, '')
    .trim();

  if (!cleaned || cleaned === normalizeApiText(river.weekend.summary)) {
    return '';
  }

  return cleaned;
}

function riskToneStyle(river: WeekendSummaryApiItem, styles: ReturnType<typeof createStyles>) {
  const label = planRiskLabel(river);
  if (label === 'Looks steady') return styles.riskStable;
  if (label === 'Recheck the forecast' || label === 'Recheck before launch') return styles.riskWeather;
  return styles.riskUncertain;
}
