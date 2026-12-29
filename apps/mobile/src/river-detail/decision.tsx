import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { MotionReveal } from '../components/motion-reveal';
import { MotionChevron } from '../components/motion-chevron';
import {
  buildScoreBreakdownViewModel,
  callStateForDecision,
  signedPoints,
  type DecisionCallState,
  type DecisionChecklistItem,
  type LiveDataStatus,
  type DecisionReadinessStatus,
  type RiverDetailApiResult,
  type RiverOutlook,
  type ScoreBreakdown,
} from '@paddletoday/api-contract';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ratingColors } from '../components/rating-pill';
import { resolveWebUrl } from '../lib/api-base-url';
import { qualityForRating, formatTemperature, formatTimestamp, normalizeApiText } from '../lib/format';
import { openExternalUrl } from '../lib/external-links';
import { type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { forecastLines } from './forecast-lines';
import { ratingBackground } from './detail-format';

type DecisionSummaryProps = {
  detail: RiverDetailApiResult;
  stale: boolean;
  call: DecisionCallState;
  liveData: LiveDataStatus;
};

function decisionSummaryItems({ detail, call, liveData }: DecisionSummaryProps, expanded: boolean, styles: ReturnType<typeof createStyles>) {
  const warning = detail.checklist.find(item => item.status !== 'go');
  const gated = detail.readiness.status !== 'ready';
  const caution = call !== 'paddle' || gated || Boolean(warning);
  const weather = detail.checklist.find(item => item.label === 'Weather window')
    ?? detail.checklist.find(item => item.label === 'Temperature');
  let reason = detail.readiness.reason;
  if (!gated) {
    if (liveData.overall !== 'live') reason = liveData.summary;
    else if (warning) reason = warning.detail;
    else if (call === 'paddle') reason = weather?.detail ?? liveData.summary;
  }
  const conditionItem = {
    label: call === 'unavailable' ? 'Why no call' : call === 'skip' ? 'Why skip' : caution ? 'Main concern' : 'Weather check',
    text: normalizeApiText(reason),
    tone: conditionToneForStatus(call === 'skip' ? 'skip' : caution ? 'watch' : 'go', styles),
  };
  const items = [conditionItem];
  const winterReason = normalizeApiText(detail.winter?.reason ?? '');
  if (winterReason && !conditionItem.text.includes(winterReason)) {
    items.push({ label: 'Winter conditions', text: winterReason, tone: styles.conditionWatch });
  }
  // Positive context belongs in Details. Keep every warning and timestamp in the summary.
  if (expanded && liveData.overall === 'live' && (call === 'paddle' || call === 'watch')) {
    const supporting = detail.checklist.find(item => item.status === 'go' && item.detail.trim()
      && !items.some(shown => shown.text.includes(normalizeApiText(item.detail))));
    if (supporting) items.push({ label: supporting.label, text: normalizeApiText(supporting.detail), tone: styles.conditionGood });
  }
  return items.filter(item => item.text.trim());
}

export function verdictIconForDecision(rating: RiverDetailApiResult['rating'], readiness: DecisionReadinessStatus) {
  const call = callStateForDecision(rating, readiness);
  if (call === 'unavailable') return 'help-circle-outline';
  if (call === 'paddle') return 'check-circle-outline';
  if (call === 'watch') return 'alert-circle-outline';
  return 'close-circle-outline';
}

export function checklistStatusForLabel(checklist: DecisionChecklistItem[], label: string) {
  return checklist.find((item) => item.label === label)?.status ?? 'watch';
}

export function conditionToneForStatus(status: DecisionChecklistItem['status'], styles: ReturnType<typeof createStyles>) {
  if (status === 'go') return styles.conditionGood;
  if (status === 'watch') return styles.conditionWatch;
  return styles.conditionSkip;
}

function conditionFreshnessText(detail: RiverDetailApiResult) {
  if (detail.gauge?.observedAt && detail.gauge.observedAt === detail.weather?.observedAt) {
    return `Gauge and weather observed ${formatTimestamp(detail.gauge.observedAt)}`;
  }
  const updates = [
    detail.gauge?.observedAt ? `Gauge observed ${formatTimestamp(detail.gauge.observedAt)}` : null,
    detail.weather?.observedAt ? `Weather observed ${formatTimestamp(detail.weather.observedAt)}` : null,
  ].filter(Boolean);

  return updates.length > 0 ? updates.join(' · ') : 'Update timing unavailable';
}

export function DecisionSummary(props: DecisionSummaryProps) {
  const { detail, stale } = props;
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [showPrevious, setShowPrevious] = useState(false);
  const [expanded, setExpanded] = useState(false);
  if (stale) return <View style={styles.decisionSummary}>
    <Text style={styles.decisionSummaryLabel}>Saved conditions</Text>
    <Text style={styles.decisionBulletText}>These observations are from an older snapshot. Refresh before relying on them.</Text>
    {detail.readiness.status === 'skip' || detail.readiness.status === 'verify' ? <Text style={styles.decisionBulletText}>Last recorded caution: {normalizeApiText(detail.readiness.reason)}</Text> : null}
    <Text style={styles.conditionFreshness}>{conditionFreshnessText(detail)}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPrevious }} aria-expanded={showPrevious}
      style={styles.decisionDisclosure} onPress={() => setShowPrevious(current => !current)}>
      <Text style={styles.decisionBulletLabel}>{showPrevious ? 'Hide saved explanation' : 'Show saved explanation'}</Text>
    </Pressable>
    {showPrevious ? <Text style={styles.decisionBulletText}>{normalizeApiText(detail.explanation)}</Text> : null}
  </View>;
  const items = decisionSummaryItems(props, expanded, styles);
  return (
    <View testID="route-decision-summary" style={styles.decisionSummary}>
      <View style={styles.decisionHeadingRow}>
        <Text accessibilityRole="header" style={styles.decisionHeading}>Why this call?</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Hide call details' : 'Show call details'}
          accessibilityState={{ expanded }} aria-expanded={expanded} style={styles.decisionDetails}
          onPress={() => setExpanded(current => !current)}>
          <Text style={styles.decisionDetailsLabel}>{expanded ? 'Less' : 'Details'}</Text>
          <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.accentDeep} />
        </Pressable>
      </View>
      <View style={styles.decisionBulletList}>
        {items.map((item) => (
          <View key={item.label + item.text} style={styles.decisionBullet}>
            <View style={[styles.decisionBulletDot, item.tone]} />
            <View style={styles.decisionBulletCopy}>
              <Text style={styles.decisionBulletLabel}>{item.label}</Text>
              <Text style={styles.decisionBulletText}>{item.text}</Text>
            </View>
          </View>
        ))}
      </View>
      {expanded ? (
        <>
          <Text style={styles.decisionBulletText}>{normalizeApiText(detail.explanation)}</Text>
          <ScoreExplanationCard inline breakdown={detail.scoreBreakdown} isStale={false} unavailable={props.call === 'unavailable'} />
        </>
      ) : null}
      <Text style={styles.conditionFreshness}>{conditionFreshnessText(detail)}</Text>
    </View>
  );
}

export function ScoreExplanationCard({ breakdown, isStale, unavailable, inline }: { inline?: boolean; breakdown: ScoreBreakdown; isStale: boolean; unavailable: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const model = buildScoreBreakdownViewModel(breakdown);
  const labels = {
    riverQuality: 'River',
    wind: 'Wind',
    temperature: 'Temp',
    rain: 'Rain',
    comfort: 'Other',
    limit: 'Limit applied',
  };

  return (
    <View style={inline ? styles.scoreWhyInline : styles.scoreWhyCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        accessibilityLabel={expanded ? 'Collapse score explanation' : 'Expand score explanation'}
        onPress={() => setExpanded((current) => !current)}
        style={styles.scoreWhyHeader}
      >
        <View style={styles.scoreWhyHeaderCopy}>
          <Text style={styles.scoreWhyTitle}>{isStale ? 'Saved score calculation' : unavailable ? 'Score calculation' : 'Why this score?'}</Text>
          <Text style={styles.scoreWhySubtitle}>{isStale ? 'Reference from the saved update, not current conditions.' : unavailable ? 'These factors do not establish a current call.' : 'How today’s score was calculated.'}</Text>
        </View>
        <View style={styles.scoreWhyToggle}>
          <MotionChevron
            expanded={expanded}
            color={colors.accentDeep}
            size={18}
          />
        </View>
      </Pressable>
      {expanded ? (
        <>
          <MotionReveal reducedMotion={reducedMotion} style={styles.scoreWhyRows}>
            {model.rows.map((row) => (
              <View key={row.key} style={styles.scoreWhyRow}>
                <Text style={styles.scoreWhyLabel}>{labels[row.key]}</Text>
                <Text style={[styles.scoreWhyValue, scoreBreakdownValueTone(row.value, colors)]}>{signedPoints(row.value)}</Text>
              </View>
            ))}
          </MotionReveal>
          {model.capReasons.length > 0 ? (
            <View style={styles.scoreCapList}>
              {model.capReasons.slice(0, 2).map((reason) => (
                <Text key={reason} style={styles.scoreCapText}>- {reason}</Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function dedupeSourceLabels(sources: RiverDetailApiResult['sources'] = []) {
  return [...new Set(sources.map((source) => source.label).filter(Boolean))];
}

export function routeSourceLabels(detail: RiverDetailApiResult) {
  const labels = dedupeSourceLabels(detail.sources ?? []);
  if (labels.length > 0) {
    return labels;
  }

  return [detail.river.gaugeSource.display.shortLabel || detail.river.gaugeSource.display.label];
}

function scoreBreakdownValueTone(value: number, colors: AppColors) {
  if (value > 0) {
    return { color: colors.accentDeep };
  }

  if (value < 0) {
    return { color: colors.noGo };
  }

  return { color: colors.textMuted };
}

export function ConditionRow({
  icon,
  label,
  value,
  subvalue,
  detail,
  tone,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
  subvalue: string;
  detail: string;
  tone: object;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.conditionRow}>
      <View style={[styles.conditionIcon, tone]}>
        <MaterialCommunityIcons name={icon} color={colors.onAccent} size={18} />
      </View>
      <View style={styles.conditionCopy}>
        <Text style={styles.conditionLabel}>{label}</Text>
        <Text style={styles.conditionValue}>{value}</Text>
        <Text style={styles.conditionSubvalue}>{subvalue}</Text>
        {detail ? <Text style={styles.conditionDetail}>{detail}</Text> : null}
      </View>
    </View>
  );
}

export function OutlookRows({ outlooks, isStale }: { outlooks: RiverOutlook[]; isStale: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  if (outlooks.length === 0) {
    return <Text style={styles.emptyText}>No forecasts are available for this route yet.</Text>;
  }

  return (
    <View style={styles.outlookList}>
      {[...outlooks].sort((a, b) => Number(b.id === 'tomorrow') - Number(a.id === 'tomorrow')).map((outlook, index) => (
        <View key={outlook.id} style={[styles.outlookCard, index > 0 && styles.outlookDivider]}>
          <View style={styles.outlookHeader}>
            <View style={styles.outlookTitleWrap}>
              <Text style={styles.outlookLabel}>{outlook.label}</Text>
              {outlook.availability !== 'available' ? <Text style={styles.outlookAvailability}>No forecast</Text> : null}
            </View>
            {outlook.availability === 'available' ? (
              <View style={[styles.outlookScore, !isStale && outlook.rating ? ratingBackground(outlook.rating, colors) : styles.outlookScoreMuted]}>
                <Text style={[styles.outlookScoreValue, !isStale && outlook.rating ? { color: ratingColors(outlook.rating, colors).textColor } : null]}>
                  {outlook.scoreRange ? `${outlook.scoreRange.min}–${outlook.scoreRange.max}` : (outlook.score ?? '--')}
                </Text>
                <Text style={[styles.outlookScoreLabel, !isStale && outlook.rating ? { color: ratingColors(outlook.rating, colors).textColor } : null]}>
                  {isStale ? 'Saved forecast score' : outlook.rating ? qualityForRating(outlook.rating) : 'Rating unavailable'}
                </Text>
              </View>
            ) : null}
          </View>
          <ForecastSummary outlook={outlook} />
        </View>
      ))}
    </View>
  );
}

function ForecastSummary({ outlook }: { outlook: RiverOutlook }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const explanation = normalizeApiText(outlook.explanation);
  const lines = forecastLines(outlook);
  const direction = { improving: 'Trending better', worsening: 'Trending worse', stable: 'Holding steady', uncertain: 'Direction uncertain' };
  const evidence = [
    outlook.availability === 'available' ? direction[outlook.direction] : null,
    outlook.confidence ? `Forecast evidence: ${outlook.confidence}` : null,
  ].filter(Boolean).join(' · ');
  return (
    <>
      {(expanded ? [explanation] : lines).map((line, i) => <Text key={i} style={styles.outlookText}>{line}</Text>)}
      {evidence ? <Text style={styles.outlookMeta}>{evidence}</Text> : null}
      {lines.join(' ') !== explanation ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded}
          accessibilityLabel={`${expanded ? 'Hide' : 'Show'} full forecast for ${outlook.label}`}
          onPress={() => setExpanded(current => !current)} style={styles.decisionDetails}>
          <Text style={styles.decisionDetailsLabel}>{expanded ? 'Summary' : 'Full forecast'}</Text>
          <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} color={colors.accentDeep} size={18} />
        </Pressable>
      ) : null}
    </>
  );
}

export function PlanningStatusCard({ detail, referenceWeather }: { detail: RiverDetailApiResult; referenceWeather: boolean }) {
  const styles = useThemedStyles(createStyles);
  const weather = detail.weather;
  const weatherSummary = weather
    ? [
        formatTemperature(weather.temperatureF),
        weather.windMph !== null ? `${Math.round(weather.windMph)} mph wind` : null,
        referenceWeather ? null : weather.rainTimingLabel,
      ].filter(Boolean).join(' · ')
    : 'Check the local forecast before launching.';

  return (
    <View style={styles.planningStatusCard}>
      <View style={styles.planningWeatherBox}>
        <Text accessibilityRole="header" style={styles.planningWeatherLabel}>
          {referenceWeather ? 'Reference weather' : 'Local weather'}
        </Text>
        <Text style={styles.planningWeatherCondition}>{weather?.conditionLabel ?? 'Forecast unavailable'}</Text>
        <Text style={styles.planningWeatherSummary}>{weatherSummary}</Text>
        {referenceWeather ? <Text style={styles.planningWeatherSummary}>Refresh the forecast before timing your trip.</Text> : null}
      </View>
      <Pressable
        style={styles.planningPrimaryAction}
        accessibilityRole="button"
        onPress={() => void openExternalUrl(detail.river.gaugeSource.detailUrl ?? resolveWebUrl('/about/#proxy-gauges'), 'Source gauge')}
      >
        <Text style={styles.planningPrimaryActionText}>Open source gauge</Text>
      </Pressable>
      <Pressable
        style={styles.planningMethodologyAction}
        accessibilityRole="button"
        onPress={() => void openExternalUrl(resolveWebUrl('/about/#proxy-gauges'), 'Gauge methodology')}
      >
        <Text style={styles.planningMethodologyActionText}>Why proxy routes are not scored</Text>
      </Pressable>
    </View>
  );
}
