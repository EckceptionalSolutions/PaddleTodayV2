import { AppButton } from '../components/app-button';
import { ComparisonChoice, type ComparisonActions } from '../components/comparison-choice';
import {
  buildSourceStrengthViewModel,
  friendlyCapReason,
  signedPoints,
  type RiverDetailApiResult,
  type ScoreBreakdown,
} from '@paddletoday/api-contract';
import { ImageBackground, Pressable, Text, View } from 'react-native';
import { QualityPill, decisionColors } from '../components/rating-pill';
import { SaveToggleButton } from '../components/save-toggle-button';
import { StatusPill } from '../components/status-pill';
import { callForDecision, normalizeApiText } from '../lib/format';
import { useRoutePhoto } from '../hooks/use-route-photo';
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
  rank,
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
  rank?: number;
  recommended?: boolean;
  selected: boolean;
  saved: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onToggleSaved: () => void;
  onOpen: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const image = useRoutePhoto(route.river);
  const decision = mapDecision(route);
  const tone = decisionColors(route.rating, route.river.scoreEligibility === 'planning' ? 'withheld' : route.readiness.status, colors);
  return (
    <View style={[styles.routeCard, recommended ? styles.routeCardRecommended : null, selected ? styles.routeCardSelected : null]}>
      <View style={styles.routeBadgeRow}>
        {recommended ? <Text style={styles.recommendedBadge}>Recommended today</Text> : null}
        {rank ? <Text style={styles.routeRank}>Rank #{rank}</Text> : null}
        <SaveToggleButton routeSlug={route.river.slug} routeLabel={`${route.river.name}: ${route.river.reach}`} compact saved={saved} onPress={onToggleSaved} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`View route: ${route.river.name}, ${route.river.reach}`} style={styles.routeMainRow} onPress={onOpen} android_ripple={foregroundRipple}>
        <View style={styles.routeThumb}>
          <ImageBackground
            source={image.unavailable ? undefined : { uri: image.photo.uri }}
            onError={image.onError}
            style={styles.routeThumbImage}
            imageStyle={styles.routeThumbRadius}
          >
            <View style={[styles.routeThumbScore, { backgroundColor: tone.backgroundColor }]}>
              <Text style={[styles.routeThumbScoreValue, { color: tone.textColor }]}>{decision.score ?? '—'}</Text>
              <Text style={[styles.routeThumbScoreLabel, { color: tone.textColor }]}>{route.river.scoreEligibility === 'planning' ? 'Planning' : decision.call === 'unavailable' ? 'No call' : 'Score'}</Text>
            </View>
          </ImageBackground>
        </View>

        <View style={styles.routeCopy}>
          {recommended ? <Text style={styles.recommendationReason}>{recommendationReason(route)}</Text> : null}
          <View style={styles.routeCallRow}>
            <Text style={styles.routeVerdict}>{route.river.scoreEligibility === 'planning' ? 'Planning only' : callForDecision(route.rating, route.readiness.status)}</Text>
            {route.river.scoreEligibility !== 'planning' ? <QualityPill rating={route.rating} readiness={route.readiness.status} /> : null}
          </View>
          <Text style={styles.routeName}>{route.river.reach}</Text>
        </View>
      </Pressable>
      <Text style={styles.routeMeta}>
        {groupedReachCount} {groupedReachCount === 1 ? 'route uses' : 'routes share'} these conditions · {routeMetaLine(route)}
      </Text>

      {isStale ? <Text style={styles.savedConditionsNotice}>Saved conditions · update needed</Text> : null}
      <View style={styles.reasonChips}>
        {route.river.scoreEligibility !== 'planning' ? <StatusPill status={route.liveData.overall} /> : null}
        <ReasonChip label={`${isStale ? 'Previous water level: ' : ''}${normalizeApiText(route.gaugeBandLabel)}`} />
        {route.river.scoreEligibility !== 'planning' ? <ReasonChip label={`${isStale ? 'Previous ' : ''}${route.confidence.label} confidence`} /> : null}
        <ReasonChip label={buildSourceStrengthViewModel(route.river.profile.thresholdSourceStrength).waterLevelLabel} />
        {route.weather?.windMph ? <ReasonChip label={`${isStale ? 'Previous wind: ' : ''}${Math.round(route.weather.windMph)} mph${isStale ? '' : ' wind'}`} /> : null}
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

function recommendationReason(route: RiverDetailApiResult) {
  return [
    route.gaugeBandLabel ? normalizeApiText(route.gaugeBandLabel) : null,
    route.weather?.windMph ? `${Math.round(route.weather.windMph)} mph wind` : null,
    route.confidence?.label ? `${route.confidence.label} confidence` : null,
  ].filter(Boolean).join(' · ');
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
