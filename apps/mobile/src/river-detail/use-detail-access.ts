import { loadRouteCatalog } from '../lib/deferred-route-catalog';
import { routeOutlineNotice } from '../lib/route-outline';
import { useQueryClient } from '@tanstack/react-query';
import { isRouteLanding, routeAccessPoints, routeSelectionFacts, type RiverDetailApiResult } from '@paddletoday/api-contract';
import { compactPaddleTime } from '../lib/route-facts';
import { selectionLabels } from './detail-format';
import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { riverGeometryQueryOptions, useRiverGeometryQuery } from '../api/queries';
import { type DetailSection } from './section-navigation';
import { accessSpanResolver, fullRouteSpanCoordinates, selectedSegmentSpanCoordinates } from './access-map';

export function useDetailAccess({
  slug, detail, params, prepareRequest, activeSection, prepareTripVisible, online, focused,
}: {
  slug: string;
  detail: RiverDetailApiResult | null;
  params: { putin?: string | string[]; takeout?: string | string[] };
  prepareRequest: string | undefined;
  activeSection: DetailSection;
  prepareTripVisible: boolean;
  online: boolean;
  focused: boolean;
}) {
  const queryClient = useQueryClient();
  const geometryQuery = useRiverGeometryQuery(slug, activeSection === 'Access' || prepareTripVisible);
  const geometry = geometryQuery.data?.routeId === slug ? geometryQuery.data : undefined;
  const snapAccessSpan = useMemo(() => accessSpanResolver(geometry), [geometry]);
  const routePoints = useMemo(() => (detail ? routeAccessPoints(detail.river) : []), [detail]);
  const accessPoints = useMemo(() => routePoints.filter(isRouteLanding), [routePoints]);
  const landmarks = routePoints.filter(point => point.accessPointRole === 'navigation-waypoint');
  // Resolve both ends against this exact catalog on every render. A refresh or
  // a second link for the same river must never mix an old end with a default.
  const hasSelection = params.putin !== undefined || params.takeout !== undefined || Boolean(prepareRequest);
  const linkedPutIn = accessPoints.find(point => point.id && point.id === params.putin);
  const linkedTakeOut = accessPoints.find(point => point.id && point.id === params.takeout);
  const validDeepLink = linkedPutIn && linkedTakeOut && linkedPutIn.mileFromStart < linkedTakeOut.mileFromStart;
  const needsReview = hasSelection && !validDeepLink;
  const segmentLine = useMemo(() => {
    if (!detail || !validDeepLink) return null;
    const facts = routeSelectionFacts(detail.river, routePoints, linkedPutIn.id, linkedTakeOut.id);
    if (facts.fullRoute) return null;
    const { distanceLabel, paddleTime } = selectionLabels(facts);
    return `Selected segment · ${facts.distanceMiles ? distanceLabel : 'Distance unknown'} · ${compactPaddleTime(paddleTime)}`;
  }, [detail, validDeepLink, routePoints, linkedPutIn, linkedTakeOut]);
  const selectedPutInAccess = needsReview ? undefined : linkedPutIn ?? accessPoints[0];
  const selectedTakeOutAccess = needsReview ? undefined : linkedTakeOut ?? accessPoints.at(-1);
  const selectedPutInId = selectedPutInAccess?.id ?? null;
  const selectedTakeOutId = selectedTakeOutAccess?.id ?? null;
  const selectedPutIn = selectedPutInAccess ?? (!hasSelection && detail?.river.putIn && isRouteLanding(detail.river.putIn) ? detail.river.putIn : undefined);
  const selectedTakeOut = selectedTakeOutAccess ?? (!hasSelection && detail?.river.takeOut && isRouteLanding(detail.river.takeOut) ? detail.river.takeOut : undefined);

  // Let Today render first. A quick visit or a withdrawn outline needs no extra request.
  const canWarmAccess = focused && activeSection === 'Today' && !prepareTripVisible && !needsReview
    && detail?.river.slug === slug && !routeOutlineNotice(slug) && Boolean(selectedPutIn && selectedTakeOut);
  useEffect(() => {
    if (!canWarmAccess || !online || geometry || geometryQuery.isError) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (AppState.currentState !== 'active') return;
      // Give persisted geometry first refusal. Use the same query key as Access
      // so tapping during prefetch shares the request and failures can retry.
      try { await loadRouteCatalog(queryClient); } catch { return; }
      if (cancelled || AppState.currentState !== 'active') return;
      const options = riverGeometryQueryOptions(slug);
      if (options.enabled) await queryClient.prefetchQuery(options);
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [canWarmAccess, online, slug, geometry, geometryQuery.isError, queryClient]);

  useEffect(() => {
    if (!canWarmAccess || !detail || !geometry || typeof requestIdleCallback !== 'function') return;
    const idle = requestIdleCallback(() => {
      if (AppState.currentState !== 'active') return;
      snapAccessSpan('background', fullRouteSpanCoordinates(detail));
      snapAccessSpan('selection', selectedSegmentSpanCoordinates(selectedPutIn, selectedTakeOut));
    });
    return () => cancelIdleCallback(idle);
  }, [canWarmAccess, detail, geometry, selectedPutIn, selectedTakeOut, snapAccessSpan]);

  return {
    routePoints, accessPoints, landmarks, hasSelection, validDeepLink, needsReview, segmentLine,
    selectedPutIn, selectedTakeOut, selectedPutInAccess, selectedTakeOutAccess, selectedPutInId, selectedTakeOutId,
    snapAccessSpan,
  };
}
