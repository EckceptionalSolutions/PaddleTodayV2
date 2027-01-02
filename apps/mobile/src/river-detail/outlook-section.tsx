import { routeConditionText } from './decision-copy';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { HourlyWeatherStrip } from '../components/river-weather-cards';
import { type currentWeatherView } from '../lib/weather-view';
import { type RiverDetailApiResult } from '@paddletoday/api-contract';
import type { useSectionRetry } from './use-section-retry';
import { Pressable, Text, View } from 'react-native';
import { type useRiverHistoryQuery } from '../api/queries';
import { HistoryBars } from '../components/history-bars';
import { AppRefreshNotice } from '../components/app-state';
import { RiverCameraCard } from '../components/river-camera-card';
import { RiverGaugeContextCard } from '../components/river-gauge-context-card';
import { SectionCard } from '../components/section-card';
import { formatTimestamp } from '../lib/format';
import { trackAppEvent } from '../lib/observability';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { RouteSafetyPanel } from './route-facts';
import { GaugeTrendChart } from './gauges';
import { ScoreExplanationCard, routeSourceLabels, OutlookRows } from './decision';

import { weekendDays } from '../lib/weekend-days';

export function OutlookSection({
  weekendLabel, detail, historyQuery, isStaleSnapshot, currentScoreUnavailable, weatherView, alertStatus,
  setAlertSheetVisible, retry, cameraViewportCheck, gaugeContextViewportCheck,
}: {
  weekendLabel?: string;
  detail: RiverDetailApiResult;
  historyQuery: ReturnType<typeof useRiverHistoryQuery>;
  isStaleSnapshot: boolean;
  currentScoreUnavailable: boolean;
  weatherView: ReturnType<typeof currentWeatherView>;
  alertStatus: string;
  setAlertSheetVisible: (visible: boolean) => void;
  retry: ReturnType<typeof useSectionRetry>;
  cameraViewportCheck: { current: (() => void) | null };
  gaugeContextViewportCheck: { current: (() => void) | null };
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const riverSlug = detail.river.slug;
  const isPlanningRoute = detail.river.scoreEligibility === 'planning';
  const history = historyQuery.data?.result ?? null;
  const fromWeekend = weekendLabel !== undefined;
  const currentCaution = !isStaleSnapshot && !isPlanningRoute && detail.readiness.status !== 'ready'
    ? detail.readiness.reason : undefined;
  return (
    <View style={styles.sectionStack}>
      {!isPlanningRoute ? <SectionCard spacious flush
        title={isStaleSnapshot ? "Saved outlook" : "Upcoming outlook"}
        subtitle={isStaleSnapshot ? "Forecasts from the saved update. Refresh before using them to plan." : undefined}
      >
        {fromWeekend && !isStaleSnapshot && detail.weather?.weekend && <Text style={styles.decisionBulletText}>
          {detail.weather.weekend.label} · Weather by day{'\n'}{weekendDays(detail.weather.weekend.days)}
        </Text>}
        <OutlookRows outlooks={detail.outlooks} isStale={isStaleSnapshot} weekendLabel={weekendLabel} />
        {fromWeekend && currentCaution ? (
          <Text style={styles.decisionBulletText}>Today · {routeConditionText(currentCaution)}</Text>
        ) : null}
      </SectionCard> : null}

      {fromWeekend ? <RouteSafetyPanel detail={detail} /> : null}

      <SectionCard spacious flush={isPlanningRoute}
        title={isStaleSnapshot ? "Weather in the saved update" : weatherView.reference ? 'Weather reference' : "Weather through today"}
        subtitle={weatherView.reference ? "Reference weather. Refresh before timing your trip." : undefined}
      >
        <HourlyWeatherStrip view={weatherView} />
      </SectionCard>

      <SectionCard spacious
        title={isPlanningRoute ? 'Proxy gauge trend' : 'Recent gauge trend'}
        subtitle={
          detail.gauge?.gaugeSource
            ? `${detail.gauge.gaugeSource} - observed ${formatTimestamp(detail.gauge.observedAt)}`
            : undefined
        }
      >
        <GaugeTrendChart detail={detail} />
      </SectionCard>

      {!isPlanningRoute ? <ScoreExplanationCard breakdown={detail.scoreBreakdown} isStale={isStaleSnapshot} unavailable={currentScoreUnavailable} /> : null}

      {detail.river.gaugeSource.provider === 'usgs' ? <RiverGaugeContextCard
        key={`gauge-context-${detail.river.slug}`} slug={detail.river.slug} viewportCheck={gaugeContextViewportCheck}
      /> : null}
      {detail.river.gaugeSource.provider === 'usgs' ? <RiverCameraCard
        key={detail.river.slug} slug={detail.river.slug}
        siteName={detail.gauge?.gaugeSource || detail.river.gaugeSource.display.label} viewportCheck={cameraViewportCheck}
      /> : null}

      {!isPlanningRoute ? <SectionCard spacious
        title="Score history"
        subtitle={
          historyQuery.isLoading
            ? 'Loading score history…'
            : historyQuery.isError || retry.retrying
              ? 'Score history is unavailable right now.'
              : history?.latestSnapshotAt
            ? `Last captured ${formatTimestamp(history.latestSnapshotAt)}`
            : 'History will fill in as snapshots are captured.'
        }
      >
        <AppRefreshNotice
          isError={historyQuery.isError || retry.retrying}
          retrying={historyQuery.isFetching}
          dataUpdatedAt={historyQuery.dataUpdatedAt}
          label={history ? 'Showing the last available score history.' : 'Score history could not be loaded. Please try again.'}
          actionLabel="Retry score history"
          onRetry={retry.retry}
        />
        {history ? <HistoryBars days={history.days} /> : null}
      </SectionCard> : null}

      {!isPlanningRoute ? <SectionCard spacious
        title="Route alerts"
        subtitle="Save a rating for when phone alerts are available."
      >
        <Pressable
          style={styles.alertCta}
          accessibilityRole="button"
          accessibilityLabel="Manage this route’s alerts"
          onPress={() => {
            trackAppEvent('route_alert_sheet_opened', { slug: riverSlug, source: 'more' });
            setAlertSheetVisible(true);
          }}
        >
          <View style={styles.alertCtaIcon}>
            <MaterialCommunityIcons name="bell-outline" color={colors.accent} size={20} />
          </View>
          <View style={styles.alertCtaCopy}>
            <Text style={styles.alertCtaTitle}>Set a rating alert</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={22} />
        </Pressable>
        {alertStatus ? <Text style={styles.alertStatus}>{alertStatus}</Text> : null}
      </SectionCard> : null}

      <SectionCard spacious
        title={isPlanningRoute ? 'Data and sources' : 'Sources'}
        subtitle={isPlanningRoute ? 'Sources for this route and planning details.' : "Sources for this route's score and planning details."}
      >
        <View style={styles.sourceList}>
          {routeSourceLabels(detail).map((source) => (
            <View key={source} style={styles.sourceRow}>
              <MaterialCommunityIcons name="source-branch" color={colors.accent} size={18} />
              <Text style={styles.sourceRowText}>{source}</Text>
            </View>
          ))}
          <Text style={styles.sourceNote}>
            {isPlanningRoute ? 'Today links to the proxy gauge. Verify conditions locally.' : 'See Today for gauge readings and source links.'}
          </Text>
        </View>
      </SectionCard>
    </View>
  );
}
