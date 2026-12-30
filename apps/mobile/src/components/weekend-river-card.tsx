import { CallBand } from './board-design';
import type { WeekendSummaryApiItem } from '@paddletoday/api-contract';
import { callStateForRating, formatRouteSegmentLabel, routeSegmentSummary } from '@paddletoday/api-contract';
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
  const explanation = cardRiskExplanation(river);
  const rated = Boolean(river.weekend.rating) && Number.isFinite(river.weekend.score);
  const call = rated ? callStateForRating(river.weekend.rating) : 'unavailable';
  const callLabel = rated ? callForRating(river.weekend.rating, 'weekend') : 'Forecast unavailable';
  const scoreLabel = rated ? ', weekend estimate, score ' + river.weekend.score : '';
  const duration = river.river.estimatedPaddleTime;
  const segment = routeSegmentSummary(river.river);

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onPress}
        android_ripple={foregroundRipple}
        accessibilityRole="button"
        accessibilityLabel={`${river.river.name}, ${river.river.reach}, ${isStale ? 'saved forecast, update needed, ' : ''}${callLabel}${scoreLabel}`}
        accessibilityHint="Opens the weekend outlook for this route."
        style={styles.content}
      >
        <View style={styles.header}>
          <Text style={styles.name}>{river.river.name}</Text>
          <Text style={styles.reach}>{river.river.reach}</Text>
          {segment ? <Text style={styles.segmentLabel}>{formatRouteSegmentLabel(segment, null)}</Text> : null}
        </View>
        <CallBand call={isStale ? 'unavailable' : call}
          label={isStale ? 'Saved forecast · update needed' : rated ? callForRating(river.weekend.rating, 'weekend', true) : callLabel}
          score={isStale || !rated ? null : river.weekend.score}
          caption={isStale ? (rated ? 'Previous estimate ' + river.weekend.score + '/100' : undefined) : rated ? 'Weekend estimate' : undefined} />
        <View style={styles.times}>
          {travelLabel ? <View style={styles.timing}>
            <Text style={styles.timeLabel}>Drive</Text>
            <Text style={styles.time}>{travelLabel}</Text>
          </View> : null}
          {duration ? <View style={styles.timing}>
            <Text style={styles.timeLabel}>Paddle time</Text>
            <Text style={styles.time}>{duration}</Text>
          </View> : null}
        </View>
        {explanation ? (
          <View style={styles.riskPanel}>
            <Text style={styles.riskLabel}>{isStale ? 'Previous outlook' : planRiskLabel(river)}</Text>
            <Text style={styles.explanation}>{explanation}</Text>
          </View>
        ) : <Text style={styles.explanation}>{normalizeApiText(river.weekend.summary)}</Text>}
        <View style={styles.metaRow}>
          {routeFactItems(river.river).map(fact => <Text key={fact} style={styles.factChip}>{fact}</Text>)}
        </View>
        <WeekendPhoto river={river.river} />
        {river.river.region ? <Text style={styles.footerText}>{river.river.region}</Text> : null}
      </Pressable>
      {onToggleSaved ? <View style={styles.bookmark}>
        <SaveToggleButton routeSlug={river.river.slug} routeLabel={`${river.river.name}: ${river.river.reach}`} compact saved={saved} onPress={onToggleSaved} />
      </View> : null}
    </View>
  );
}

// A late fallback must not resize a row that FlatList already measured.
// Keep photo retries local so they do not rebuild the facts and forecast.
function WeekendPhoto({ river }: { river: WeekendSummaryApiItem['river'] }) {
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
  card: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  content: { gap: spacing.sm, padding: spacing.md },
  media: { height: 82, backgroundColor: colors.canvasMuted, borderRadius: radius.md, overflow: 'hidden' },
  header: { gap: 3, minHeight: 44, paddingRight: 48, justifyContent: 'center' },
  bookmark: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  name: { color: colors.text, fontSize: 20, fontWeight: '800', lineHeight: 25 },
  times: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  timing: { flexBasis: 105, flexGrow: 1, gap: 2 },
  timeLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  time: { fontSize: 14, color: colors.accentDeep, fontWeight: '700' },
  reach: {
    color: colors.textMuted,
    fontSize: 14,
  },
  segmentLabel: {
    color: colors.accentDeep,
    fontSize: 12,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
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
  footerText: {
    color: colors.textMuted,
    fontSize: 12,
  },
});

function planRiskLabel(river: WeekendSummaryApiItem) {
  if (river.weekend.confidence === 'High' && river.weekend.rating === river.current.rating) {
    return river.weekend.rating === 'No-go' ? 'Unfavorable conditions persist' : 'Looks steady';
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
