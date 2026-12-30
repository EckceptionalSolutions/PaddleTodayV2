import { AppButton } from '../components/app-button';
import { ComparisonChoice, type ComparisonActions } from '../components/comparison-choice';
import {
  buildSourceStrengthViewModel,
  friendlyCapReason,
  signedPoints,
  type RiverDetailApiResult,
  type ScoreBreakdown,
} from '@paddletoday/api-contract';
import { Pressable, Text, View } from 'react-native';
import { CallBand } from '../components/board-design';
import { SaveToggleButton } from '../components/save-toggle-button';
import { StatusPill } from '../components/status-pill';
import { normalizeApiText } from '../lib/format';
import { boardReason } from '../lib/board-reason';
import { mapDecision } from '../lib/map-decision';
import { routePreviewFactLine } from '../lib/route-facts';
import { foregroundRipple, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

export function RouteChoiceCard({
  route,
  isStale,
  groupedReachCount,
  comparisonActions, comparisonAvailable, compared, comparisonFull, onToggleComparison,
  recommended = false,
  selected,
  saved,
  expanded,
  onToggleExpanded,
  onToggleSaved,
  onOpen,
}: {
  route: RiverDetailApiResult;
  isStale: boolean;
  groupedReachCount: number;
  comparisonActions: ComparisonActions;
  comparisonAvailable: boolean; compared: boolean; comparisonFull: boolean; onToggleComparison: () => void;
  recommended?: boolean;
  selected: boolean;
  saved: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onToggleSaved: () => void;
  onOpen: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const decision = mapDecision(route);
  const planning = route.river.scoreEligibility === 'planning';
  const caution = !isStale && !planning && route.readiness.status !== 'ready'
    ? boardReason(route, route.readiness.reason) : '';
  return (
    <View style={[styles.routeCard, recommended ? styles.routeCardRecommended : null, selected ? styles.routeCardSelected : null]}>
      <View style={styles.routeBadgeRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`View route: ${route.river.name}, ${route.river.reach}`}
          accessibilityHint={[decision.description, routeMetaLine(route)].filter(Boolean).join('. ')}
          style={styles.routeMainRow} onPress={onOpen} android_ripple={foregroundRipple}>
          {recommended ? <Text style={styles.recommendedBadge}>Recommended today</Text> : null}
          <Text style={styles.routeName}>{route.river.reach}</Text>
        </Pressable>
        <SaveToggleButton routeSlug={route.river.slug} routeLabel={`${route.river.name}: ${route.river.reach}`} compact saved={saved} onPress={onToggleSaved} />
      </View>
      <CallBand compact label={decision.label} call={decision.call} score={decision.score} />
      <Text style={styles.routeMeta}>{routeMetaLine(route)}</Text>
      {caution ? <Text style={styles.routeReason}>{caution}</Text> : null}
      {groupedReachCount > 1 ? <Text style={styles.recommendationReason}>{groupedReachCount} routes share these conditions</Text> : null}
      {isStale ? <Text style={styles.savedConditionsNotice}>Saved conditions · update needed</Text> : null}
      <View style={styles.reasonChips}>
        {route.river.scoreEligibility !== 'planning' ? <StatusPill status={route.liveData.overall} /> : null}
        <ReasonChip label={`${isStale ? 'Previous water level: ' : ''}${normalizeApiText(route.gaugeBandLabel)}`} />
        {expanded && !planning ? <ReasonChip label={`${isStale ? 'Previous ' : ''}${route.confidence.label} confidence`} /> : null}
        {expanded || planning ? <ReasonChip label={buildSourceStrengthViewModel(route.river.profile.thresholdSourceStrength).waterLevelLabel} /> : null}
        {(expanded || planning) && route.weather?.windMph ? <ReasonChip label={`${isStale ? 'Previous wind: ' : ''}${Math.round(route.weather.windMph)} mph${isStale ? '' : ' wind'}`} /> : null}
      </View>

      {expanded && route.river.scoreEligibility !== 'planning' ? <ScoreBreakdownPanel route={route} isStale={isStale} /> : null}

      {comparisonAvailable ? <ComparisonChoice actions={comparisonActions}>
        <AppButton label={compared ? 'In comparison · Remove' : 'Add to comparison'}
          accessibilityLabel={`${compared ? 'Remove from' : 'Add to'} comparison: ${route.river.reach}`}
          icon={compared ? 'check' : 'plus'} variant="secondary" disabled={!compared && comparisonFull} onPress={onToggleComparison} />
      </ComparisonChoice> : null}
      <View style={styles.routeFooter}>
        <Pressable
          style={styles.whyButtonTarget}
          onPress={route.river.scoreEligibility === 'planning' ? onOpen : onToggleExpanded}
          accessibilityRole="button"
          accessibilityLabel={`${route.river.scoreEligibility === 'planning' ? 'View planning details' : 'Score details'}: ${route.river.reach}`}
          accessibilityState={route.river.scoreEligibility === 'planning' ? undefined : { expanded }}
          aria-expanded={route.river.scoreEligibility === 'planning' ? undefined : expanded}
        >
          <Text style={styles.whyButton}>{route.river.scoreEligibility === 'planning' ? 'View planning details' : expanded ? 'Hide score details' : isStale ? 'View saved score details' : 'Why this score?'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function ScoreBreakdownPanel({ route, isStale }: { route: RiverDetailApiResult; isStale: boolean }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const breakdown = route.scoreBreakdown;
  const rows = scoreBreakdownRows(breakdown);
  const capReasons = breakdown.capReasons
    .map((reason) => friendlyCapReason(reason))
    .filter((reason) => reason.length > 0);

  return (
    <View style={styles.scoreBreakdownPanel}>
      <Text style={styles.scoreBreakdownSummary}>
        {isStale
          ? `The saved calculation started at ${breakdown.riverQuality} for river quality and ended at ${breakdown.finalScore}. It does not describe current conditions.`
          : `River quality starts at ${breakdown.riverQuality}. Weather shifts it to ${breakdown.finalScore} today.`}
      </Text>
      <View style={styles.scoreBreakdownRows}>
        {rows.map((row) => (
          <View key={row.label} style={styles.scoreBreakdownRow}>
            <Text style={styles.scoreBreakdownLabel}>{row.label}</Text>
            <Text style={[styles.scoreBreakdownValue, scoreBreakdownValueTone(row.value, colors)]}>
              {signedPoints(row.value)}
            </Text>
          </View>
        ))}
      </View>
      {capReasons.length > 0 ? (
        <View style={styles.scoreCapPanel}>
          <Text style={styles.scoreCapTitle}>{isStale ? 'What limited the saved score' : "What held today's score back"}</Text>
          {capReasons.map((reason) => (
            <Text key={reason} style={styles.scoreCapText}>- {reason}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ReasonChip({ label }: { label: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.reasonChip}>
      <Text style={styles.reasonChipText}>{label}</Text>
    </View>
  );
}

function routeMetaLine(route: RiverDetailApiResult) {
  return routePreviewFactLine(route.river);
}

function scoreBreakdownRows(breakdown: ScoreBreakdown) {
  const rows = [
    { label: 'River quality', value: breakdown.riverQuality },
    { label: 'Wind', value: breakdown.windAdjustment },
    { label: 'Temperature', value: breakdown.temperatureAdjustment },
    { label: 'Rain timing', value: breakdown.rainAdjustment },
  ];

  if (breakdown.comfortAdjustment !== 0) {
    rows.push({ label: 'Other', value: breakdown.comfortAdjustment });
  }

  if (breakdown.finalScore !== breakdown.rawTripScore) {
    rows.push({ label: 'Limit applied', value: breakdown.finalScore - breakdown.rawTripScore });
  }

  return rows;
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
