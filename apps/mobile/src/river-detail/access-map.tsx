import { nativeTiming } from '../lib/native-timing';
import { routeOutlineNotice } from '../lib/route-outline';
import { accessCoordinate, isGeoPoint } from '@paddletoday/geo';
import {
  routeAccessPoints,
  type RiverAccessPoint,
  type RiverDetailApiResult,
  type RiverGeometryResponse,
} from '@paddletoday/api-contract';
import { memo, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { canShowNativeMap } from '../lib/native-map-availability';
import { AccessPreview } from './access-preview';
import { RoutePlotMap, type RoutePlotPoint, type RouteSpanCoordinate } from '../components/route-plot-map';
import { endpointSnappedRouteCoordinates } from '../lib/river-geometry';

export function accessSpanResolver(geometry: RiverGeometryResponse | undefined) {
  // Keep the background and latest selection when the Access section unmounts.
  type Entry = { key: string; span: RouteSpanCoordinate[] | null };
  const recent: { background?: Entry; selection?: Entry } = {};
  return (kind: keyof typeof recent, points: RouteSpanCoordinate[] | null) => {
    if (!geometry || !points?.length) return null;
    const key = JSON.stringify(points.map(({ latitude, longitude }) => [latitude, longitude]));
    const match = recent.background?.key === key ? recent.background : recent.selection?.key === key ? recent.selection : undefined;
    const entry = match ?? { key, span: endpointSnappedRouteCoordinates(geometry, points) };
    recent[kind] = entry;
    return entry.span;
  };
}

export const DetailAccessMap = memo(function DetailAccessMap({ detail, putIn, takeOut, snap }: {
  detail: RiverDetailApiResult;
  putIn?: RiverAccessPoint;
  takeOut?: RiverAccessPoint;
  snap: ReturnType<typeof accessSpanResolver>;
}) {
  const [interactive, setInteractive] = useState(false);
  const preview = Platform.OS === 'android' && !interactive && canShowNativeMap();
  const points = useMemo(() => buildDetailRoutePoints(detail, putIn, takeOut), [detail, putIn, takeOut]);
  const background = useMemo(() => preview ? null : fullRouteSpanCoordinates(detail), [preview, detail]);
  const canonical = useMemo(() => snap('background', background), [snap, background]);
  const selectedSpans = useMemo(() => {
    // Only the published, snapped segment can be drawn in the preview.
    const span = snap('selection', points.find(point => point.id === 'put-in')?.spanCoordinates ?? null);
    return span ? new Map([['put-in', span]]) : undefined;
  }, [snap, points]);
  if (!points.length) return null;
  if (preview) {
    return <AccessPreview points={points} span={selectedSpans?.get('put-in')} onOpen={() => setInteractive(true)} />;
  }
  return <RoutePlotMap onNativeReady={Platform.OS !== 'android' && nativeTiming ? (() => nativeTiming?.finish('access', detail.river.slug)) : undefined}
    points={points} selectedId={points[0].id} backgroundSpanCoordinates={canonical ?? background}
    canonicalSpans={selectedSpans} height={220} showFooter={false} markerMode="pin" />;
});

function buildDetailRoutePoints(
  detail: RiverDetailApiResult,
  putIn: RiverAccessPoint | undefined = detail.river.putIn,
  takeOut: RiverAccessPoint | undefined = detail.river.takeOut
): RoutePlotPoint[] {
  const points: RoutePlotPoint[] = [];
  const selectedSpan = routeOutlineNotice(detail.river.slug) ? null : selectedSegmentSpanCoordinates(putIn, takeOut);

  if (isGeoPoint(putIn)) {
    points.push({
      id: 'put-in',
      label: putIn.name,
      latitude: putIn.latitude,
      longitude: putIn.longitude,
      rating: detail.rating,
      score: detail.score,
      meta: 'Put-in',
      spanCoordinates: selectedSpan,
    });
  }

  if (isGeoPoint(takeOut)) {
    points.push({
      id: 'take-out',
      label: takeOut.name,
      latitude: takeOut.latitude,
      longitude: takeOut.longitude,
      rating: detail.rating,
      score: detail.score,
      meta: 'Take-out',
    });
  }

  if (points.length === 0 && Number.isFinite(detail.river.latitude) && Number.isFinite(detail.river.longitude)) {
    points.push({
      id: 'route',
      label: detail.river.name,
      latitude: detail.river.latitude,
      longitude: detail.river.longitude,
      rating: detail.rating,
      score: detail.score,
      meta: detail.river.reach,
    });
  }

  return points;
}

export function fullRouteSpanCoordinates(detail: RiverDetailApiResult): RouteSpanCoordinate[] | null {
  if (routeOutlineNotice(detail.river.slug)) return null;
  const accessCoordinates = routeAccessPoints(detail.river)
    .map(accessCoordinate)
    .filter(isRouteSpanCoordinate);

  if (accessCoordinates.length >= 2) {
    return accessCoordinates;
  }

  return selectedSegmentSpanCoordinates(detail.river.putIn, detail.river.takeOut);
}

export function selectedSegmentSpanCoordinates(
  putIn: RiverAccessPoint | undefined,
  takeOut: RiverAccessPoint | undefined
): RouteSpanCoordinate[] | null {
  const putInCoordinate = accessCoordinate(putIn);
  const takeOutCoordinate = accessCoordinate(takeOut);

  if (!putInCoordinate || !takeOutCoordinate) {
    return null;
  }

  return [putInCoordinate, takeOutCoordinate];
}

function isRouteSpanCoordinate(coordinate: RouteSpanCoordinate | null): coordinate is RouteSpanCoordinate {
  return coordinate !== null;
}
