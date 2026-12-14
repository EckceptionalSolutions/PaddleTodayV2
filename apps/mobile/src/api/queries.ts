import { routeOutlineNotice } from '../lib/route-outline';
import { useRouteCatalogReady } from '../lib/deferred-route-catalog';
import { PaddleTodayApiError } from '@paddletoday/api-client';
import { distanceMiles } from '@paddletoday/api-contract';
import type {
  AreaNotificationSubscriptionInput,
  AreaNotificationSubscriptionPatch,
  CreateAppFeedbackRequest,
  CreateRiverAlertRequest,
  CreateRiverRequestRequest,
  CreateRouteReportRequest,
  CreateRouteContributionRequest,
  RiverSummaryApiItem,
  RiverSummaryResponse,
  WeekendSummaryApiItem,
  WeekendSummaryResponse,
  MobileRouteScope,
} from '@paddletoday/api-contract';
import { queryOptions, useIsRestoring, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { useFreshnessClock, useSnapshotDeadline } from '../hooks/use-freshness-clock';
import { useOnlineStatus } from '../hooks/use-online-status';
import { currentDetailSnapshot, currentExploreSnapshot, currentGroupSnapshot, currentSummarySnapshot, currentWeekendSnapshot } from '../lib/cached-snapshot';
import { apiClient } from './client';
import { requireConfirmedAreaSubscription, requireSavedAlert, requireStoredSubmission } from '../lib/submission-results';
import { loadMobileExplore, loadMobileSummary, loadMobileWeekend, mobileScopeKey } from './mobile-discovery';
import { useStoredLocation } from '../hooks/use-stored-location';
import { HOME_NEARBY_DISTANCE_MILES } from '../lib/ranking';

export const riverQueryKeys = {
  explore: ['river-explore-catalog'] as const,
  summary: ['river-summary'] as const,
  weekend: ['weekend-summary'] as const,
  detail: (slug: string) => ['river-detail', slug] as const,
  geometry: (slug: string) => ['river-geometry', slug] as const,
  group: (riverId: string) => ['river-group', riverId] as const,
  history: (slug: string, days: number) => ['river-history', slug, days] as const,
  community: (slug: string) => ['river-community', slug] as const,
};

export function useRiverCatalogQuery(enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['river-catalog'],
    queryFn: ({ signal }) => apiClient.getCatalog({ signal }),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function useRiverSummaryQuery(enabled = true, requestedScope?: MobileRouteScope, cachedSupersetSlugs?: string[]) {
  const client = useQueryClient();
  const { location, status } = useStoredLocation();
  const scope = requestedScope ?? (location ? { latitude: location.latitude, longitude: location.longitude, radiusMiles: HOME_NEARBY_DISTANCE_MILES } : {});
  enabled = enabled && status !== 'loading';
  const now = useFreshnessClock(enabled);
  const online = useOnlineStatus(enabled);
  // TanStack suspends observer subscriptions during disk restore. Let Home
  // render its matching cached board while the larger file is still loading.
  const watchPreview = useIsRestoring() && enabled && !requestedScope;
  const queryKey = [...riverQueryKeys.summary, mobileScopeKey(scope)];
  useSyncExternalStore(
    useCallback(listener => watchPreview ? client.getQueryCache().subscribe(listener) : () => {}, [client, watchPreview]),
    () => watchPreview && client.getQueryData(queryKey),
    () => false,
  );
  // Reuse a persisted pre-upgrade Today board, including on the first
  // offline launch. Retain its original age so refresh timing stays accurate.
  const previousKey = cachedSupersetSlugs ? [...riverQueryKeys.summary, mobileScopeKey({ slugs: cachedSupersetSlugs })]
    : !requestedScope && location
    ? [...riverQueryKeys.summary, { latitude: location.latitude, longitude: location.longitude, radiusMiles: 300 }]
    : undefined;
  const query = useQuery({
    queryKey,
    enabled,
    subscribed: enabled,
    initialData: () => {
      const previous = previousKey && client.getQueryData<RiverSummaryResponse>(previousKey);
      if (previous && cachedSupersetSlugs && requestedScope?.slugs) {
        const wanted = new Set(requestedScope.slugs);
        const rivers = previous.rivers.filter(row => wanted.has(row.river.slug));
        return { ...previous, rivers, riverCount: rivers.length,
          scope: previous.scope && { ...previous.scope, returnedRoutes: rivers.length } };
      }
      if (!previous?.scope || !location) return undefined;
      const rivers = previous.rivers.filter(({ river }) => distanceMiles(
        location.latitude, location.longitude, river.latitude, river.longitude,
      ) <= HOME_NEARBY_DISTANCE_MILES);
      return { ...previous, rivers, riverCount: rivers.length,
        scope: { ...previous.scope, radiusMiles: HOME_NEARBY_DISTANCE_MILES, returnedRoutes: rivers.length } };
    },
    initialDataUpdatedAt: () => previousKey && client.getQueryState(previousKey)?.dataUpdatedAt,
    queryFn: ({ signal }) => loadMobileSummary(client, scope, signal),
    select: useCallback((response: RiverSummaryResponse) => currentSummarySnapshot(dedupeRiverSummaryResponse(response), now, online), [now, online]),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  useSnapshotDeadline(query.data, now, enabled);
  return query;
}

export const EXPLORE_STALE_TIME = 5 * 60_000;

export function exploreCatalogQueryOptions(client: QueryClient, scope: MobileRouteScope = {}) {
  return queryOptions({
    queryKey: [...riverQueryKeys.explore, mobileScopeKey(scope)],
    queryFn: ({ signal }) => loadMobileExplore(client, scope, signal),
    retry: false,
    staleTime: EXPLORE_STALE_TIME,
  });
}

export function useExploreCatalogQuery(enabled = true, scope: MobileRouteScope = {}) {
  const client = useQueryClient();
  const now = useFreshnessClock(enabled);
  const online = useOnlineStatus(enabled);
  const query = useQuery({
    ...exploreCatalogQueryOptions(client, scope),
    enabled,
    // Closed search dialogs and hidden tabs can read the shared cache on
    // their next render without projecting every catalog update meanwhile.
    subscribed: enabled,
    select: useCallback((response: Awaited<ReturnType<typeof apiClient.getExplore>>) => currentExploreSnapshot(response, now, online), [now, online]),
  });
  useSnapshotDeadline(query.data, now, enabled);
  return query;
}

function retryRouteRequest(failureCount: number, error: Error) {
  return !(error instanceof PaddleTodayApiError && error.status === 404) && failureCount < 1;
}

export function riverDetailQueryOptions(slug: string) {
  return queryOptions({
    queryKey: riverQueryKeys.detail(slug),
    enabled: Boolean(slug),
    queryFn: ({ signal }) => apiClient.getRiverDetail(slug, { signal }),
    retry: retryRouteRequest,
    staleTime: 5 * 60 * 1000,
  });
}

export function useRiverDetailQuery(slug: string) {
  const now = useFreshnessClock();
  const online = useOnlineStatus();
  const query = useQuery({ ...riverDetailQueryOptions(slug), select: useCallback((response: Parameters<typeof currentDetailSnapshot>[0]) => currentDetailSnapshot(response, now, online), [now, online]) });
  useSnapshotDeadline(query.data, now, Boolean(slug));
  return query;
}

export function riverGroupQueryOptions(riverId: string) {
  return queryOptions({
    queryKey: riverQueryKeys.group(riverId),
    enabled: Boolean(riverId),
    queryFn: ({ signal }) => apiClient.getRiverGroup(riverId, { signal }),
    retry: retryRouteRequest,
    staleTime: 5 * 60 * 1000,
  });
}

export function useRiverGroupQuery(riverId: string, enabled = true) {
  const now = useFreshnessClock();
  const online = useOnlineStatus();
  const query = useQuery({ ...riverGroupQueryOptions(riverId), enabled: enabled && Boolean(riverId),
    select: useCallback((response: Parameters<typeof currentGroupSnapshot>[0]) => currentGroupSnapshot(response, now, online), [now, online]) });
  useSnapshotDeadline(query.data, now, enabled && Boolean(riverId));
  return query;
}

export function useRiverHistoryQuery(slug: string, days = 7, enabled = true) {
  return useQuery({
    queryKey: riverQueryKeys.history(slug, days),
    enabled: enabled && Boolean(slug),
    queryFn: ({ signal }) => apiClient.getRiverHistory(slug, { days, signal }),
    staleTime: 30 * 60 * 1000,
  });
}

export function useWeekendSummaryQuery(enabled = true, requestedScope?: MobileRouteScope) {
  const client = useQueryClient();
  const { location, status } = useStoredLocation();
  const scope = requestedScope ?? (location ? { latitude: location.latitude, longitude: location.longitude, radiusMiles: 300 } : {});
  enabled = enabled && status !== 'loading';
  const now = useFreshnessClock(enabled);
  const online = useOnlineStatus(enabled);
  const query = useQuery({
    queryKey: [...riverQueryKeys.weekend, mobileScopeKey(scope)],
    enabled,
    subscribed: enabled,
    queryFn: ({ signal }) => loadMobileWeekend(client, scope, signal),
    select: useCallback((response: WeekendSummaryResponse) => currentWeekendSnapshot(dedupeWeekendSummaryResponse(response), now, online), [now, online]),
    staleTime: 15 * 60 * 1000,
  });
  useSnapshotDeadline(query.data, now, enabled);
  return query;
}

export function useRouteCommunityQuery(slug: string, enabled = true) {
  return useQuery({
    queryKey: riverQueryKeys.community(slug),
    enabled: enabled && Boolean(slug),
    queryFn: ({ signal }) => apiClient.getRouteCommunity(slug, { signal }),
    staleTime: 15 * 60 * 1000,
  });
}

export function useCreateRiverAlertMutation() {
  return useMutation({
    mutationFn: (input: CreateRiverAlertRequest) => apiClient.createRiverAlert(input).then(requireSavedAlert),
  });
}

export function useCreateAreaNotificationSubscriptionMutation() {
  return useMutation({
    mutationFn: (input: AreaNotificationSubscriptionInput) => apiClient.createAreaNotificationSubscription(input).then(requireConfirmedAreaSubscription),
  });
}

export function useUpdateAreaNotificationSubscriptionMutation() {
  return useMutation({
    mutationFn: (input: AreaNotificationSubscriptionPatch) => apiClient.updateAreaNotificationSubscription(input).then(requireConfirmedAreaSubscription),
  });
}

export function riverGeometryQueryOptions(slug: string, enabled = true) {
  const held = Boolean(routeOutlineNotice(slug));
  return queryOptions({
    queryKey: riverQueryKeys.geometry(slug),
    enabled: enabled && Boolean(slug) && !held,
    queryFn: ({ signal }) => apiClient.getRiverGeometry(slug, { signal }),
    // A disabled query can still return its persisted data.
    select: data => held ? undefined : data,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 7 * 24 * 60 * 60 * 1000,
    retry: false,
  });
}

export function useRiverGeometryQuery(slug: string, enabled = true) {
  const ready = useRouteCatalogReady(enabled && Boolean(slug));
  return useQuery(riverGeometryQueryOptions(slug, ready && enabled));
}

export function useCreateAppFeedbackMutation() {
  return useMutation({
    mutationFn: (input: CreateAppFeedbackRequest) => apiClient.createAppFeedback(input).then(requireStoredSubmission),
  });
}

export function useCreateRiverRequestMutation() {
  return useMutation({
    mutationFn: (input: CreateRiverRequestRequest) => apiClient.createRiverRequest(input).then(requireStoredSubmission),
  });
}

export function useCreateRouteReportMutation() {
  return useMutation({
    mutationFn: (input: CreateRouteReportRequest) => apiClient.createRouteReport(input).then(requireStoredSubmission),
  });
}

export function useCreateRouteContributionMutation() {
  return useMutation({
    mutationFn: (input: CreateRouteContributionRequest) => apiClient.createRouteContribution(input).then(requireStoredSubmission),
  });
}

function dedupeRiverSummaryResponse(response: RiverSummaryResponse): RiverSummaryResponse {
  const rivers = uniqueBySlug(response.rivers);
  return rivers.length === response.rivers.length ? response : { ...response, rivers, riverCount: rivers.length };
}

function dedupeWeekendSummaryResponse(response: WeekendSummaryResponse): WeekendSummaryResponse {
  const rivers = uniqueBySlug(response.rivers);
  return rivers.length === response.rivers.length ? response : { ...response, rivers, riverCount: rivers.length };
}

function uniqueBySlug<Item extends RiverSummaryApiItem | WeekendSummaryApiItem>(rivers: Item[]) {
  const seen = new Set<string>();
  return rivers.filter((river) => {
    if (seen.has(river.river.slug)) {
      return false;
    }

    seen.add(river.river.slug);
    return true;
  });
}
