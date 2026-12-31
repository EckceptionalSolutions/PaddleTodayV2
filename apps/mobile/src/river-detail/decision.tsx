import { pastWindowDriver } from '../lib/board-reason';
import { AppButton } from '../components/app-button';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { decisionCopy, observationTimes, routeConditionText } from './decision-copy';
import { useFreshnessClock } from '../hooks/use-freshness-clock';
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
import { qualityForRating, formatTemperature, normalizeApiText } from '../lib/format';
import { openExternalUrl } from '../lib/external-links';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { forecastCopy, forecastDates, forecastLines, weekendRatingReason } from './forecast-lines';
import { ratingBackground } from './detail-format';

type DecisionSummaryProps = {
  detail: RiverDetailApiResult;
  stale: boolean;
  onOutlook: () => void;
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
  // An expired window is timing information, even when it is the entire readiness reason.
  const past = detail.winter?.code === 'past';
  const timing = past ? decisionCopy(detail.winter?.reason ?? '') : '';
  const conditionItem = {
    label: '',
    text: decisionCopy(reason, [timing]),
    tone: conditionToneForStatus(call === 'skip' ? 'skip' : caution ? 'watch' : 'go', styles),
  };
  const items = [conditionItem];
  if (past && !conditionItem.text && liveData.overall === 'live' && call !== 'unavailable') {
    conditionItem.text = pastWindowDriver(detail, timing);
  }
  const winterReason = decisionCopy(detail.winter?.reason ?? '', [conditionItem.text]);
  if (winterReason) {
    items.push({ label: past ? 'Paddle window' : 'Winter conditions', text: winterReason, tone: styles.conditionWatch });
  }
  // An expired assessment can share its source warning with the call and a prior skip reason.
  if (gated && liveData.overall !== 'live') {
    const text = decisionCopy(liveData.summary, items.map(item => item.text));
    if (text) items.push({ label: '', text, tone: styles.conditionWatch });
  }
  // Supporting context belongs in Details. Keep all distinct cautions visible.
  if (expanded && liveData.overall === 'live' && (call === 'paddle' || call === 'watch')) {
    const supporting = detail.checklist.find(item => item.status === 'go' && item.detail.trim()
      && !items.some(shown => shown.text.includes(normalizeApiText(item.detail))));
    if (supporting) {
      const text = decisionCopy(supporting.detail, items.map(item => item.text));
      if (text) items.push({ label: supporting.label, text, tone: styles.conditionGood });
    }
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

export function SavedRouteNotice({ generatedAt, failed, offline, refreshing, onRefresh }: {
  generatedAt?: string | null;
  failed: boolean;
  offline: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const time = generatedAt ? Date.parse(generatedAt) : NaN;
  const saved = Number.isFinite(time) && time <= Date.now()
    ? 'Saved ' + new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : 'Saved update · time unavailable';
  const message = offline ? 'Offline. Reconnect to check current conditions.'
    : failed ? 'Refresh failed. Check conditions before launching.' : 'Refresh before relying on these readings.';
  return (
    <View style={styles.savedNotice} testID="saved-route-notice">
      <View style={styles.savedNoticeCopy} accessibilityLiveRegion="polite">
        <Text style={styles.decisionBulletLabel}>{saved}</Text>
        <Text style={styles.decisionBulletText}>{message}</Text>
      </View>
      <AppButton label={failed ? 'Retry' : 'Refresh'} accessibilityLabel={failed ? 'Retry route details' : 'Refresh cached conditions'}
        onPress={onRefresh} busy={refreshing} busyLabel={failed ? 'Retrying…' : 'Refreshing…'} />
    </View>
  );
}

export function PaddleWindowNotice({ text, onOutlook }: { text: string; onOutlook?: () => void }) {
  const styles = useThemedStyles(createStyles);
  const prompt = 'Check the next outlook.';
  if (!onOutlook || !text.endsWith(prompt)) return <Text style={styles.decisionBulletText}>{text}</Text>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={text} onPress={onOutlook} style={styles.outlookLinkTarget}>
      <Text style={styles.decisionBulletText}>
        {text.slice(0, -prompt.length)}<Text style={styles.outlookLink}>{prompt}</Text>
      </Text>
    </Pressable>
  );
}

export function DecisionSummary(props: DecisionSummaryProps) {
  const { detail, stale } = props;
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [showPrevious, setShowPrevious] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const now = useFreshnessClock();
  const times = observationTimes(detail.gauge?.observedAt, detail.weather?.observedAt, now,
    stale || expanded || props.liveData.overall !== 'live');
  if (stale) {
    const caution = detail.readiness.status === 'skip' || detail.readiness.status === 'verify'
      ? decisionCopy(detail.readiness.reason) : '';
    const winter = decisionCopy(detail.winter?.reason ?? '', [caution]);
    const warning = [caution, winter].filter(Boolean).join(' ');
    return <View style={styles.decisionSummary}>
      {warning ? <Text style={styles.decisionBulletText}>Last recorded caution: {routeConditionText(warning)}</Text> : null}
      <Text style={styles.conditionFreshness}>{times}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPrevious }} aria-expanded={showPrevious}
        style={styles.decisionDisclosure} onPress={() => setShowPrevious(current => !current)}>
        <Text style={styles.decisionBulletLabel}>{showPrevious ? 'Hide saved explanation' : 'Show saved explanation'}</Text>
      </Pressable>
      {showPrevious ? <Text style={styles.decisionBulletText}>{routeConditionText(decisionCopy(detail.explanation))}</Text> : null}
    </View>;
  }
  const items = decisionSummaryItems(props, expanded, styles);
  const explanation = expanded ? decisionCopy(detail.explanation, items.map(item => item.text)) : '';
  return (
    <View testID="route-decision-summary" style={styles.decisionSummary}>
      <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Hide call details' : 'Show call details'}
        accessibilityState={{ expanded }} aria-expanded={expanded} style={styles.decisionHeadingRow}
        onPress={() => setExpanded(current => !current)}>
        <Text accessibilityRole="header" style={styles.decisionHeading}>Why this call?</Text>
        <MotionChevron expanded={expanded} size={18} color={colors.accentDeep} />
      </Pressable>
      <View style={styles.decisionBulletList}>
        {items.map((item) => (
          <View key={item.label + item.text} style={styles.decisionBullet}>
            <View style={[styles.decisionRule, item.tone]} />
            <View style={styles.decisionBulletCopy}>
              {item.label ? <Text style={styles.decisionBulletLabel}>{item.label}</Text> : null}
              {item.label === 'Paddle window'
                ? <PaddleWindowNotice text={item.text} onOutlook={props.onOutlook} />
                : <Text style={styles.decisionBulletText}>{routeConditionText(item.text)}</Text>}
            </View>
          </View>
        ))}
      </View>
      {expanded ? (
        <>
          <ScoreExplanationCard inline breakdown={detail.scoreBreakdown} isStale={false}
            unavailable={props.call === 'unavailable'} shownWarnings={items.map(item => item.text)} />
          {explanation ? <Text style={styles.decisionBulletText}>{routeConditionText(explanation)}</Text> : null}
        </>
      ) : null}
      <Text style={styles.conditionFreshness}>{times}</Text>
    </View>
  );
}

export function ScoreExplanationCard({ breakdown, isStale, unavailable, inline, shownWarnings }: {
  inline?: boolean;
  breakdown: ScoreBreakdown;
  isStale: boolean;
  unavailable: boolean;
  shownWarnings?: string[];
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const model = buildScoreBreakdownViewModel(breakdown);
  const reasons = new Set(model.capReasons.map(reason => decisionCopy(reason, shownWarnings)).filter(Boolean));
  const labels = {
    wind: 'Wind',
    temperature: 'Temperature',
    rain: 'Rain',
    comfort: 'Comfort',
  };
  const adjustments = model.rows.flatMap(({ key, value }) =>
    key === 'riverQuality' || key === 'limit' ? [] : [{ key, value, label: labels[key] }]);
  const unchanged = adjustments.filter(row => row.value === 0).map(row => row.label);
  const limit = model.rows.find(row => row.key === 'limit');
  const groups = [
    { title: 'Added points', rows: adjustments.filter(row => row.value > 0), color: colors.accentDeep },
    { title: 'Reduced the score', rows: adjustments.filter(row => row.value < 0), color: colors.noGo },
  ];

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
        <MotionReveal reducedMotion={reducedMotion} style={styles.scoreWhyRows}>
          <View style={styles.scoreWhyRow}>
            <Text style={styles.scoreWhyLabel}>River starting score</Text>
            <Text style={styles.scoreWhyValue}>{breakdown.riverQuality}</Text>
          </View>
          {groups.map(group => group.rows.length ? (
            <View key={group.title} style={styles.scoreGroup}>
              <Text style={[styles.scoreGroupTitle, { color: group.color }]}>{group.title}</Text>
              {group.rows.map(row => (
                <View key={row.key} style={styles.scoreWhyRow}>
                  <Text style={styles.scoreWhyLabel}>{row.label}</Text>
                  <Text style={[styles.scoreWhyValue, { color: group.color }]}>{signedPoints(row.value)}</Text>
                </View>
              ))}
            </View>
          ) : null)}
          {unchanged.length ? <Text style={styles.scoreWhySubtitle}>No change · {unchanged.join(', ')}</Text> : null}
          {limit ? (
            <View style={styles.scoreWhyRow}>
              <Text style={styles.scoreWhyLabel}>{limit.value > 0 ? 'Minimum score of zero' : 'Score limit'}</Text>
              <Text style={styles.scoreWhyValue}>{signedPoints(limit.value)}</Text>
            </View>
          ) : null}
          {[...reasons].map(reason => (
            <Text key={reason} style={styles.scoreCapText}>{routeConditionText(reason)}</Text>
          ))}
          {!isStale && !unavailable ? (
            <View style={[styles.scoreWhyRow, styles.scoreTotal]}>
              <Text style={styles.scoreWhyTitle}>Today’s score</Text>
              <Text style={styles.scoreWhyValue}>{model.finalScore}/100</Text>
            </View>
          ) : null}
        </MotionReveal>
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

function dateKey(label: string) {
  return label.toLowerCase().replace(/weekend|[\s()–—-]/g, '');
}

export function OutlookRows({ outlooks, isStale, weekendLabel }: {
  outlooks: RiverOutlook[];
  isStale: boolean;
  weekendLabel?: string;
}) {
  const styles = useThemedStyles(createStyles);
  const weekend = outlooks.find(row => row.id === 'weekend');
  const weekendFirst = weekendLabel !== undefined;
  const requested = dateKey(weekendLabel ?? '');
  const preferred = weekendFirst ? 'weekend' : 'tomorrow';
  const changed = weekendFirst && (!weekend || (requested && requested !== dateKey(weekend.label)));
  return (
    <View style={styles.outlookList}>
      {changed ? (
        <Text accessibilityLiveRegion="polite" style={styles.heroFooterWarning}>
          The weekend you selected is no longer available. Check the dates before planning.
        </Text>
      ) : null}
      {!outlooks.length && !weekendFirst ? <Text style={styles.emptyText}>No forecasts are available for this route yet.</Text> : null}
      {[...outlooks].sort((a, b) => Number(b.id === preferred) - Number(a.id === preferred)).map(outlook => (
        <ForecastSummary key={outlook.id} outlook={outlook} isStale={isStale} />
      ))}
    </View>
  );
}

function ForecastSummary({ outlook, isStale }: { outlook: RiverOutlook; isStale: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const explanation = forecastCopy(normalizeApiText(outlook.explanation));
  const label = forecastDates(outlook.label);
  const lines = forecastLines(outlook);
  const reason = weekendRatingReason(outlook);
  const direction = { improving: 'Rating improving', worsening: 'Rating worsening', stable: 'Rating steady', uncertain: 'Trend uncertain' };
  const evidence = [
    outlook.availability === 'available' ? direction[outlook.direction] : null,
    outlook.confidence ? outlook.confidence + ' confidence' : null,
  ].filter(Boolean).join(' · ');
  const available = outlook.availability === 'available';
  const tone = !isStale && available && outlook.rating ? { color: ratingColors(outlook.rating, colors).textColor } : null;
  const hasDetails = lines.join(' ') !== explanation;
  const header = (
    <>
      <View style={styles.outlookTitleWrap}>
        <Text accessibilityRole="header" style={styles.outlookLabel}>{label}</Text>
        {available && !isStale ? <Text style={styles.outlookCaption}>
          {outlook.id === 'tomorrow' ? 'Early estimate' : 'Recheck before driving'}
        </Text> : null}
      </View>
      <View style={[styles.outlookScore, tone && outlook.rating ? ratingBackground(outlook.rating, colors) : styles.outlookScoreMuted]}>
        {available ? (
          <Text style={[styles.outlookScoreValue, tone]}>
            {outlook.scoreRange ? `${outlook.scoreRange.min}–${outlook.scoreRange.max}` : (outlook.score ?? '--')}
          </Text>
        ) : null}
        <Text style={[styles.outlookScoreLabel, tone]}>
          {!available ? 'Paddling rating unavailable' : isStale ? 'Saved forecast score'
            : outlook.rating ? qualityForRating(outlook.rating) : 'Rating unavailable'}
        </Text>
      </View>
      {hasDetails ? <MotionChevron expanded={expanded} color={colors.accentDeep} size={20} /> : null}
    </>
  );
  return (
    <View style={styles.outlookCard}>
      {hasDetails ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded}
          accessibilityLabel={`${expanded ? 'Hide' : 'Show'} full forecast for ${label}`}
          accessibilityHint={available ? [outlook.scoreRange ? outlook.scoreRange.min + ' to ' + outlook.scoreRange.max : outlook.score,
            isStale ? 'Saved forecast score' : outlook.rating ? qualityForRating(outlook.rating) : 'Rating unavailable'].join(', ')
            : 'Paddling rating unavailable'}
          onPress={() => setExpanded(current => !current)} style={styles.outlookHeader}>
          {header}
        </Pressable>
      ) : <View style={styles.outlookHeader}>{header}</View>}
      {reason ? <Text style={styles.outlookText}>{reason}</Text> : null}
      {expanded ? <Text style={styles.outlookText}>{explanation}</Text> : lines.map((line, i) => {
        const day = /^([A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}) [—–-] (.+)$/.exec(line);
        if (day) return (
          <View key={i} style={styles.outlookDay}>
            <Text style={styles.outlookDayLabel}>{day[1]}</Text>
            <Text style={styles.outlookText}>{day[2]}</Text>
          </View>
        );
        const weather = /^(No thunderstorm signal|Storm risk)\b/.test(line);
        return <Text key={i} style={[styles.outlookText, weather && styles.outlookWeather]}>{line}</Text>;
      })}
      {evidence ? <Text style={styles.outlookMeta}>{evidence}</Text> : null}
    </View>
  );
}

export function PlanningStatusCard({ detail, referenceWeather, children }: { detail: RiverDetailApiResult; referenceWeather: boolean; children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const { colorScheme } = useAppTheme();
  const weather = detail.weather;
  const weatherSummary = weather
    ? [
        formatTemperature(weather.temperatureF),
        weather.windMph !== null ? `${Math.round(weather.windMph)} mph wind` : null,
        referenceWeather || weather.rainTimingLabel === 'None' ? null : weather.rainTimingLabel,
      ].filter(Boolean).join(' · ')
    : 'Check the local forecast before launching.';

  return (
    <View style={styles.sectionIntro}>
      <View style={[styles.planningWeatherBox, { backgroundColor: colorScheme === 'dark' ? '#152F42' : '#EAF5FD' }]}>
        <Text accessibilityRole="header" style={styles.planningWeatherLabel}>
          {referenceWeather ? 'Reference weather' : 'Local weather'}
        </Text>
        <Text style={styles.planningWeatherCondition}>{weather?.conditionLabel ?? 'Forecast unavailable'}</Text>
        <Text style={styles.planningWeatherSummary}>{weather && !referenceWeather ? 'Observed · ' : ''}{weatherSummary}</Text>
        {referenceWeather ? <Text style={styles.planningWeatherSummary}>Refresh the forecast before timing your trip.</Text> : null}
        {children}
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
