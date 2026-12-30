import { WeatherDecisionCard, WeatherTrajectory, WinterEvidence } from '../components/river-weather-cards';
import { type currentWeatherView } from '../lib/weather-view';
import {
  type buildRiverReadinessViewModel,
  type RiverDetailApiResult,
} from '@paddletoday/api-contract';
import { Text, View } from 'react-native';
import { type useRiverDetailQuery } from '../api/queries';
import { SectionCard } from '../components/section-card';
import { formatGaugeValue, formatTemperature, normalizeApiText } from '../lib/format';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { trendValue, GaugeBandCard, GaugeSourceActions, trendSubvalue } from './gauges';
import { checklistStatusForLabel, conditionToneForStatus, ConditionRow, PlanningStatusCard } from './decision';
import { LogisticsBulletList } from './route-facts';

export function TodaySection({
  detail, detailQuery, isStaleSnapshot, weatherView,
  readiness, refreshRouteConditions,
}: {
  detail: RiverDetailApiResult;
  detailQuery: ReturnType<typeof useRiverDetailQuery>;
  isStaleSnapshot: boolean;
  weatherView: ReturnType<typeof currentWeatherView>;
  readiness: ReturnType<typeof buildRiverReadinessViewModel>;
  refreshRouteConditions: () => Promise<void>;
}) {
  const styles = useThemedStyles(createStyles);
  const { colorScheme } = useAppTheme();
  const sky = colorScheme === 'dark' ? '#152F42' : '#EAF5FD';
  const isPlanningRoute = detail.river.scoreEligibility === 'planning';
  const effectiveLiveData = readiness.effectiveLiveData;
  const checklist = detail.checklist;
  // The decision already includes non-live warnings. Saved snapshots have their own summary.
  const summaryInDecision = !isStaleSnapshot && effectiveLiveData.overall !== 'live';
  const routineSummary = !isStaleSnapshot && effectiveLiveData.overall === 'live'
    && effectiveLiveData.gauge.state === 'live' && effectiveLiveData.weather.state === 'live'
    && effectiveLiveData.summary === 'Gauge and weather reads are current enough for a solid trip-day read.';
  return (
    <View style={styles.sectionStack}>
      {!isPlanningRoute ? (
        <>
          <SectionCard spacious flush title={isStaleSnapshot ? 'Saved river conditions' : 'River conditions'}
            subtitle={routineSummary || summaryInDecision ? undefined : normalizeApiText(effectiveLiveData.summary)}>
            <View style={styles.conditionList}>
              <ConditionRow
                icon="waves"
                label={detail.river.gaugeSource.display.primaryMetricLabel || 'Gauge'}
                value={detail.gauge ? formatGaugeValue(detail.gauge.current, detail.gauge.unit) : detail.gaugeBandLabel}
                subvalue={detail.gauge ? detail.gaugeBandLabel : 'No current reading'}
                detail={normalizeApiText(effectiveLiveData.gauge.detail)}
                tone={conditionToneForStatus(checklistStatusForLabel(checklist, 'Gauge window'), styles)}
              />
              <GaugeBandCard detail={detail} />
              <ConditionRow
                icon="trending-up"
                label="Trend"
                value={trendValue(detail)}
                subvalue={trendSubvalue(detail)}
                detail=""
                tone={conditionToneForStatus(checklistStatusForLabel(checklist, 'Trend check'), styles)}
              />
            </View>
            <GaugeSourceActions detail={detail} />
          </SectionCard>
          <View style={[styles.weatherSection, { backgroundColor: sky }]}>
            <Text accessibilityRole="header" style={styles.weatherHeading}>
              {weatherView.reference ? 'Weather reference' : 'Weather today'}
            </Text>
            <ConditionRow
              icon="weather-partly-cloudy"
              label={weatherView.reference ? 'Reference reading' : 'Observed'}
              value={formatTemperature(readiness.weather.temperatureF, 'Temperature unavailable')}
              subvalue={readiness.weather.conditionLabel}
              detail={normalizeApiText(effectiveLiveData.weather.detail)}
              tone={conditionToneForStatus(checklistStatusForLabel(checklist, 'Weather window'), styles)}
            />
            {detail.weather ? (
              <Text style={styles.weatherPeaks}>
                {weatherView.reference ? 'Saved 12-hour peaks' : '12-hour peaks'} · {readiness.weather.summaryValue}
              </Text>
            ) : null}
            {detail.winter && !weatherView.reference ? (
              <>
                <WinterEvidence winter={detail.winter} />
                <WeatherTrajectory view={weatherView} />
              </>
            ) : (
              <WeatherDecisionCard view={weatherView} refreshing={detailQuery.isFetching} onRefresh={() => void refreshRouteConditions()} />
            )}
          </View>
        </>
      ) : (
        <PlanningStatusCard detail={detail} referenceWeather={weatherView.reference}>
          {detail.winter ? <WinterEvidence winter={detail.winter} /> : null}
          <WeatherTrajectory view={weatherView} />
        </PlanningStatusCard>
      )}

      <View style={styles.sectionIntro}>
        <LogisticsBulletList
          title="Watch for"
          items={detail.river.logistics?.watchFor ?? []}
          empty="No hazard notes available. Check local conditions."
          tone="warning"
        />
      </View>
    </View>
  );
}
