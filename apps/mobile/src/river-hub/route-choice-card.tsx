import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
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
import { normalizeApiText } from '../lib/format';
import { comparisonDecision } from '../lib/route-comparison';
import { routePreviewFactItems } from '../lib/route-facts';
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
  const { colors } = useAppTheme();
  const decision = comparisonDecision(route, isStale);
  const planning = route.river.scoreEligibility === 'planning';
  const caution = decision.call === 'skip' || (!planning && !isStale && route.readiness.status !== 'ready')
    ? decision.reason : '';
  const noCall = !isStale && decision.call === 'unavailable';
  const detailLabel = planning ? 'Planning details' : expanded ? 'Hide details'
    : isStale ? 'View saved score details' : noCall ? 'Condition details' : 'Why this score?';
  const meta = routePreviewFactItems(route.river, { maxItems: 4 }).map(fact => fact.replace(/ difficulty$/, '')).join(' · ');
  const water = normalizeApiText(route.gaugeBandLabel);
  const status = route.liveData.overall;
  const caption = [status.charAt(0).toUpperCase() + status.slice(1), water].filter(Boolean).join(' · ');
  const disabled = !compared && comparisonFull;

  return (
    <View style={[styles.routeCard, recommended && styles.routeCardRecommended, selected && styles.routeCardSelected,
      compared && styles.routeCardCompared]}>
      <View style={styles.routeBadgeRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`View route: ${route.river.name}, ${route.river.reach}`}
          accessibilityHint={[isStale ? 'Saved conditions, update needed' : decision.description, meta].filter(Boolean).join('. ')}
          style={styles.routeMainRow} onPress={onOpen} android_ripple={foregroundRipple}>
          {recommended ? <View style={styles.recommendation}>
            <MaterialCommunityIcons name="star" size={15} color={colors.accent} accessible={false} />
            <Text style={styles.recommendedBadge}>Recommended today</Text>
          </View> : null}
          <Text style={styles.routeName}>{route.river.reach}</Text>
          {meta ? <Text style={styles.routeMeta}>{meta}</Text> : null}
        </Pressable>
        <SaveToggleButton routeSlug={route.river.slug} routeLabel={`${route.river.name}: ${route.river.reach}`}
          compact borderless saved={saved} onPress={onToggleSaved} />
      </View>

      {isStale && !planning && decision.call !== 'skip' ? (
        <CallBand label="Saved conditions · update needed" call="unavailable" score={null} />
      ) : (
        <CallBand label={planning && decision.call !== 'skip' ? 'Planning only' : decision.label}
          call={decision.call} score={decision.score} caption={planning || isStale ? undefined : caption} />
      )}
      {caution ? <Text style={styles.routeReason}>{caution}</Text> : null}

      <View style={styles.routeFooter}>
        <Pressable style={styles.whyButtonTarget} android_ripple={foregroundRipple}
          onPress={planning ? onOpen : onToggleExpanded}
          accessibilityRole="button"
          accessibilityLabel={`${planning ? 'View planning details' : 'Score details'}: ${route.river.reach}`}
          accessibilityState={planning ? undefined : { expanded }} aria-expanded={planning ? undefined : expanded}>
          <MaterialCommunityIcons name={planning ? 'chevron-right' : expanded ? 'chevron-up' : 'chevron-down'}
            color={colors.accent} size={20} accessible={false} />
          <Text style={styles.whyButton}>{detailLabel}</Text>
        </Pressable>
        {comparisonAvailable ? <ComparisonChoice actions={comparisonActions}>
          <Pressable accessibilityRole="button"
            accessibilityLabel={`${compared ? 'Remove from' : 'Add to'} comparison: ${route.river.reach}`}
            accessibilityState={{ disabled, selected: compared }} disabled={disabled} aria-pressed={compared}
            style={[styles.compareTarget, disabled && styles.disabled]} onPress={onToggleComparison} android_ripple={foregroundRipple}>
            <MaterialCommunityIcons name={compared ? 'check-circle' : 'plus'} color={colors.accent} size={18} accessible={false} />
            <Text style={styles.whyButton}>{compared ? 'Selected' : 'Compare'}</Text>
          </Pressable>
        </ComparisonChoice> : null}
      </View>

      {expanded || planning ? <View style={styles.evidence}>
        {groupedReachCount > 1 ? <Text style={styles.recommendationReason}>{groupedReachCount} routes share these conditions</Text> : null}
        <View style={styles.reasonChips}>
          {(isStale || planning) && water ? <ReasonChip label={`${isStale ? 'Previous water level: ' : ''}${water}`} /> : null}
          {!planning ? <ReasonChip label={`${isStale ? 'Previous ' : ''}${route.confidence.label} confidence`} /> : null}
          <ReasonChip label={buildSourceStrengthViewModel(route.river.profile.thresholdSourceStrength).waterLevelLabel} />
          {route.weather?.windMph != null ? <ReasonChip label={`${isStale ? 'Previous wind: ' : ''}${Math.round(route.weather.windMph)} mph${isStale ? '' : ' wind'}`} /> : null}
        </View>
        {!planning && !noCall ? <ScoreBreakdownPanel route={route} isStale={isStale} /> : null}
      </View> : null}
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
