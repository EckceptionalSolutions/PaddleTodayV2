import { AppButton } from '../components/app-button';
import { WeatherDecisionCard, WinterWeatherCard } from '../components/river-weather-cards';
import { type currentWeatherView } from '../lib/weather-view';
import {
  type buildRiverReadinessViewModel,
  currentDecision,
  type DecisionReadinessStatus,
  type RiverDetailApiResult,
} from '@paddletoday/api-contract';
import { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { type useRiverDetailQuery } from '../api/queries';
import { RoutePhotoCard } from '../components/route-photo-card';
import { SectionCard } from '../components/section-card';
import { formatGaugeValue, normalizeApiText } from '../lib/format';
import { useSavedRivers } from '../providers/saved-rivers-provider';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { trendValue, GaugeBandCard, GaugeSourceActions, trendSubvalue } from './gauges';
import { checklistStatusForLabel, conditionToneForStatus, ConditionRow } from './decision';
import { RouteBasicsCard, AboutRouteCard } from './route-facts';
import { routePhotoHeight } from './detail-header';

export function TodaySection({
  detail, detailQuery, isStaleSnapshot, online, decisionReadiness, weatherView,
  readiness, refreshRouteConditions, sectionContentYRef,
}: {
  detail: RiverDetailApiResult;
  detailQuery: ReturnType<typeof useRiverDetailQuery>;
  isStaleSnapshot: boolean;
  online: boolean;
  decisionReadiness: DecisionReadinessStatus;
  weatherView: ReturnType<typeof currentWeatherView>;
  readiness: ReturnType<typeof buildRiverReadinessViewModel>;
  refreshRouteConditions: () => Promise<void>;
  sectionContentYRef: { current: number };
}) {
  const styles = useThemedStyles(createStyles);
  const { isSaved, isHydrated, isUpdatingSavedRiver, saveForLater } = useSavedRivers();
  const { height: windowHeight } = useWindowDimensions();
  const slug = detail.river.slug;
  const isPlanningRoute = detail.river.scoreEligibility === 'planning';
  const effectiveLiveData = readiness.effectiveLiveData;
  const checklist = useMemo(() => (detail ? detail.checklist.slice(0, 4) : []), [detail]);
  return (
    <View
      onLayout={(event) => {
        sectionContentYRef.current = event.nativeEvent.layout.y;
      }}
    >
      <RoutePhotoCard river={detail.river} height={routePhotoHeight(windowHeight)} showCaption={false} />
      {!isPlanningRoute ? <View>
        {online && detailQuery.isSuccess && isHydrated && !isSaved(slug) && (decisionReadiness === 'skip' || decisionReadiness === 'verify')
          && currentDecision(detailQuery.data, slug) ? (
          <AppButton label="Save to recheck later" variant="secondary" disabled={isUpdatingSavedRiver(slug)}
            onPress={() => void saveForLater({
              slug, riverId: detail.river.riverId, name: detail.river.name, reach: detail.river.reach,
            })} />
        ) : null}
        <SectionCard title={isStaleSnapshot ? 'Saved conditions' : 'Current conditions'} subtitle={normalizeApiText(effectiveLiveData.summary)}>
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
      </View> : null}

      <RouteBasicsCard detail={detail} />
      <AboutRouteCard detail={detail} />
    </View>
  );
}
