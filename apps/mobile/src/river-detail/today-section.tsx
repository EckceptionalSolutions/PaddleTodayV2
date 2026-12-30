import { WeatherDecisionCard, WinterWeatherCard } from '../components/river-weather-cards';
import { type currentWeatherView } from '../lib/weather-view';
import {
  type buildRiverReadinessViewModel,
  type RiverDetailApiResult,
} from '@paddletoday/api-contract';
import { View } from 'react-native';
import { type useRiverDetailQuery } from '../api/queries';
import { SectionCard } from '../components/section-card';
import { formatGaugeValue, normalizeApiText } from '../lib/format';
import { useThemedStyles } from '../theme/theme-provider';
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
  const isPlanningRoute = detail.river.scoreEligibility === 'planning';
  const effectiveLiveData = readiness.effectiveLiveData;
  const checklist = detail.checklist;
  // Suppress only the routine all-current sentence. Preserve source and freshness caveats.
  const routineSummary = !isStaleSnapshot && effectiveLiveData.overall === 'live'
    && effectiveLiveData.gauge.state === 'live' && effectiveLiveData.weather.state === 'live'
    && effectiveLiveData.summary === 'Gauge and weather reads are current enough for a solid trip-day read.';
  return (
    <View style={styles.sectionStack}>
      {!isPlanningRoute ? (
        <SectionCard spacious flush title={isStaleSnapshot ? 'Saved conditions' : 'Current conditions'}
          subtitle={routineSummary ? undefined : normalizeApiText(effectiveLiveData.summary)}>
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
            <ConditionRow
              icon="weather-partly-cloudy"
              label={weatherView.reference ? 'Weather reference' : 'Weather'}
              value={readiness.weather.compactValue}
              subvalue={readiness.weather.conditionLabel}
              detail={normalizeApiText(effectiveLiveData.weather.detail)}
              tone={conditionToneForStatus(checklistStatusForLabel(checklist, 'Weather window'), styles)}
            />
            {detail.winter && !weatherView.reference ? <WinterWeatherCard winter={detail.winter} /> : <WeatherDecisionCard view={weatherView} refreshing={detailQuery.isFetching} onRefresh={() => void refreshRouteConditions()} />}
          </View>
          <GaugeSourceActions detail={detail} />
        </SectionCard>
      ) : <PlanningStatusCard detail={detail} referenceWeather={weatherView.reference} />}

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
