import { compactPaddleTime } from '../lib/route-facts';
import { AccessPointSelector } from '../components/access-point-selector';
import {
  routeAccessPoints,
  routeSelectionFacts,
  type RiverAccessPoint,
  type RiverRouteAccessPoint,
  type RiverDetailApiResult,
} from '@paddletoday/api-contract';
import { useRouter } from 'expo-router';
import { nativeTiming } from '../lib/native-timing';
import { Platform, Pressable, Text, View } from 'react-native';
import { RouteDirectionActions } from '../components/route-direction-actions';
import { SectionCard } from '../components/section-card';
import { normalizeApiText } from '../lib/format';
import { mapUrlForAccessPoint } from '../lib/maps';
import { openExternalUrl } from '../lib/external-links';
import { trackAppEvent } from '../lib/observability';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { AboutRouteCard, LogisticsPanel, LogisticsBulletList } from './route-facts';
import { MetricPill } from './detail-header';
import { routeCampingLabel } from './route-camping';
import { capitalize, selectionLabels } from './detail-format';
import { DetailAccessMap } from './access-map';
import { type useDetailAccess } from './use-detail-access';

export function AccessSection({ detail, access, reviewAccess, setPrepareTripVisible }: {
  detail: RiverDetailApiResult;
  access: ReturnType<typeof useDetailAccess>;
  reviewAccess: React.ReactNode;
  setPrepareTripVisible: (visible: boolean) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const riverSlug = detail.river.slug;
  const riverId = detail.river.riverId;
  const { needsReview, selectedPutIn, selectedTakeOut, snapAccessSpan, accessPoints, landmarks,
    selectedPutInId, selectedTakeOutId, selectedPutInAccess, selectedTakeOutAccess } = access;
  function updatePlannerParams(putInId: string | null, takeOutId: string | null, distanceMiles: number | null) {
    if (!putInId || !takeOutId) {
      return;
    }

    router.setParams({ putin: putInId, takeout: takeOutId });
    trackAppEvent('route_segment_selected', {
      slug: riverSlug,
      river_id: riverId,
      put_in_id: putInId,
      take_out_id: takeOutId,
      segment_distance_miles: distanceMiles ?? undefined,
      source: 'manual',
    });
  }

  return (
    <View style={styles.sectionStack}
      onLayout={() => {
        if (Platform.OS === 'android') nativeTiming?.finish('access', riverSlug);
      }}
    >
      <SectionCard spacious flush title={needsReview ? 'Review access' : 'Map and directions'}>
        {needsReview ? reviewAccess : (
          <>
            <DetailAccessMap key={riverSlug} detail={detail} putIn={selectedPutIn} takeOut={selectedTakeOut} snap={snapAccessSpan} />
            <View style={styles.accessBlock}>
              <AccessPlanner
                detail={detail}
                points={accessPoints}
                selectedPutInId={selectedPutInId}
                selectedTakeOutId={selectedTakeOutId}
                onPutInChange={(point) => {
                  const nextTakeOut = selectedTakeOutAccess && point.mileFromStart < selectedTakeOutAccess.mileFromStart
                    ? selectedTakeOutAccess
                    : accessPoints.find((candidate) => candidate.mileFromStart > point.mileFromStart);
                  updatePlannerParams(point.id, nextTakeOut?.id ?? null, nextTakeOut ? nextTakeOut.mileFromStart - point.mileFromStart : null);
                }}
                onTakeOutChange={(point) => {
                  updatePlannerParams(selectedPutIn?.id ?? null, point.id, selectedPutInAccess ? point.mileFromStart - selectedPutInAccess.mileFromStart : null);
                }}
              />
              {landmarks.map(point => (
                <Text key={point.id} style={styles.subtitle}>
                  {point.name} · Navigation only. No launch or landing here.{point.note ? ' ' + point.note : ''}
                </Text>
              ))}
              {accessPoints.length <= 2 ? (
                <>
                  <AccessCard label="Put-in" point={selectedPutIn} />
                  <AccessCard label="Take-out" point={selectedTakeOut} />
                  <RouteDirectionActions putIn={selectedPutIn} takeOut={selectedTakeOut} />
                  <AccessMetrics detail={detail} distanceLabel={detail.river.distanceLabel || 'Check source'} />
                </>
              ) : null}
            </View>
            <LogisticsBulletList
              title="Access notes"
              items={detail.river.logistics?.accessCaveats ?? []}
              empty="Access caveats are not tracked yet for this route."
            />
            <Pressable
              style={styles.prepareTripButton}
              onPress={() => {
                trackAppEvent('prepare_trip_opened', {
                  slug: riverSlug,
                  put_in_id: selectedPutIn?.id,
                  take_out_id: selectedTakeOut?.id,
                });
                setPrepareTripVisible(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Plan this route from Access"
            >
              <View style={styles.prepareTripButtonCopy}>
                <Text style={styles.prepareTripButtonTitle}>Plan this route</Text>
                <Text style={styles.prepareTripButtonText}>Offline trip, calendar and float plan.</Text>
              </View>
              <Text style={styles.prepareTripButtonArrow}>›</Text>
            </Pressable>
          </>
        )}
      </SectionCard>
      <AboutRouteCard detail={detail} />
      <SectionCard spacious title="Route logistics">
        {!needsReview ? (
          <>
            <LogisticsPanel
              title="Shuttle"
              body={detail.river.logistics?.shuttle || 'Shuttle notes are not tracked yet for this route.'}
            />
            <LogisticsPanel
              title="Permits"
              body={detail.river.logistics?.permits || 'Permit notes are not tracked yet for this route.'}
            />
          </>
        ) : null}
        <LogisticsPanel
          title="Camping"
          summary={needsReview ? routeCampingLabel(detail.river.logistics) : undefined}
          body={detail.river.logistics?.camping || 'Camping information is not tracked yet for this route.'}
        />
      </SectionCard>
    </View>
  );
}

function AccessCard({ label, point }: { label: string; point?: RiverAccessPoint }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.accessCard}>
      <Text style={styles.accessLabel}>{label}</Text>
      <Text style={styles.accessName}>{point?.name ?? label + ' not mapped yet.'}</Text>
      <LandingDetails point={point} />
    </View>
  );
}

function LandingDetails({ point }: { point?: RiverAccessPoint }) {
  const styles = useThemedStyles(createStyles);
  const url = mapUrlForAccessPoint(point);
  return (
    <View>
      {point?.note ? <Text style={styles.accessPlannerSummary}>{normalizeApiText(point.note)}</Text> : null}
      <View style={styles.landingActions}>
        <Text style={styles.accessCoords}>
          {url && point?.latitude != null && point.longitude != null
            ? point.latitude.toFixed(4) + ', ' + point.longitude.toFixed(4)
            : 'Coordinates unavailable'}
        </Text>
        {url ? (
          <Pressable
            style={styles.accessMapButton}
            onPress={() => void openExternalUrl(url, 'Map link')}
            accessibilityRole="button"
            accessibilityLabel={`Open ${point?.name ?? 'access point'} in maps`}
          >
            <Text style={styles.linkText}>Open in maps</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function AccessPlanner({
  detail,
  points,
  selectedPutInId,
  selectedTakeOutId,
  onPutInChange,
  onTakeOutChange,
}: {
  detail: RiverDetailApiResult;
  points: RiverRouteAccessPoint[];
  selectedPutInId: string | null;
  selectedTakeOutId: string | null;
  onPutInChange: (point: RiverRouteAccessPoint) => void;
  onTakeOutChange: (point: RiverRouteAccessPoint) => void;
}) {
  const styles = useThemedStyles(createStyles);
  if (points.length <= 2) {
    return null;
  }

  const selectedPutIn = points.find((point) => point.id === selectedPutInId) ?? points[0];
  const selectedTakeOut = points.find((point) => point.id === selectedTakeOutId) ?? points[points.length - 1];
  const facts = routeSelectionFacts(detail.river, routeAccessPoints(detail.river), selectedPutIn.id, selectedTakeOut.id);
  const { distanceLabel, paddleTime } = selectionLabels(facts);
  const takeOutOptions = points.filter((point) => point.mileFromStart > selectedPutIn.mileFromStart);

  return (
    <View style={styles.accessPlanner}>
      <Text accessibilityRole="header" style={styles.accessPlannerTitle}>Choose your segment</Text>
      <Text style={styles.accessPlannerText}>
        {detail.river.scoreEligibility === 'planning'
          ? 'Choose your launch and landing. Verify conditions locally.'
          : 'Distance and access follow your selection. The score covers the full route.'}
      </Text>
      <AccessPointSelector
        label="Put-in"
        points={points.slice(0, -1)}
        selectedId={selectedPutIn.id}
        onSelect={onPutInChange}
      />
      <LandingDetails point={selectedPutIn} />
      <AccessPointSelector
        label="Take-out"
        points={takeOutOptions}
        selectedId={selectedTakeOut.id}
        onSelect={onTakeOutChange}
      />
      <LandingDetails point={selectedTakeOut} />
      <RouteDirectionActions putIn={selectedPutIn} takeOut={selectedTakeOut} />
      <AccessMetrics detail={detail} distanceLabel={distanceLabel} paddleTime={paddleTime} />
      {!facts.fullRoute && detail.river.estimatedPaddleTime ? (
        <Text style={styles.accessPlannerRoute}>
          Full route · {detail.river.distanceLabel || 'Distance unknown'} · {normalizeApiText(detail.river.estimatedPaddleTime)}
        </Text>
      ) : null}
    </View>
  );
}

function AccessMetrics({
  detail,
  distanceLabel,
  paddleTime,
}: {
  detail: RiverDetailApiResult;
  distanceLabel: string;
  paddleTime?: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.accessMeta}>
      <MetricPill label="Distance" value={distanceLabel} />
      <MetricPill label="Paddle time" value={compactPaddleTime(paddleTime || detail.river.estimatedPaddleTime) || 'Not tracked'} />
      <MetricPill label="Difficulty" value={capitalize(detail.river.profile.difficulty)} />
      <MetricPill label="Camping" value={routeCampingLabel(detail.river.logistics)} />
    </View>
  );
}
