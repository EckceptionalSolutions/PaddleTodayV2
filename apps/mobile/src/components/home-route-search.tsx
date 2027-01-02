import { useQueryClient } from '@tanstack/react-query';
import { riverDetailQueryOptions, riverGroupQueryOptions } from '../api/queries';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useRouteSearch } from '../api/route-search';
import { RouteSearchModal } from './route-search-modal';

export function HomeRouteSearch({ visible, focused, nearby, states, topInset, bottomInset, onClose }: {
  visible: boolean;
  focused: boolean;
  states?: string[];
  nearby?: Parameters<typeof useRouteSearch>[4];
  topInset: number;
  bottomInset: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const [routeQuery, setRouteQuery] = useState('');
  const search = useRouteSearch(focused && visible, routeQuery, 'home', states, nearby);
  return (
    <RouteSearchModal
      visible={visible}
      query={routeQuery}
      results={search.results}
      loadingDetails={search.loadingDetails}
      loading={search.loading}
      error={search.error ? 'Route search could not refresh. Try again to check the full catalog.' : undefined}
      onRetry={() => void search.retry()}
      states={search.states}
      topInset={topInset}
      bottomInset={bottomInset}
      onChange={setRouteQuery}
      onClose={() => {
        onClose();
        setRouteQuery('');
      }}
      onOpenRiver={({ entry, details, routeCount }) => {
        onClose();
        if (routeCount > 1 && !entry.onlyMatch) {
          void client.prefetchQuery(riverGroupQueryOptions(details?.river.riverId ?? entry.group));
          router.push({ pathname: '/river-hub/[riverId]', params: { riverId: details?.river.riverId ?? entry.group } });
        } else {
          void client.prefetchQuery(riverDetailQueryOptions(entry.slug));
          router.push({ pathname: '/river/[slug]', params: { slug: entry.slug } });
        }
      }}
      onExplore={() => {
        onClose();
        setRouteQuery('');
        router.push('/explore');
      }}
      onRequestRoute={() => {
        onClose();
        router.push({ pathname: '/request-route', params: { name: routeQuery.trim() } });
      }}
      onExploreState={(state) => {
        onClose();
        setRouteQuery('');
        router.push({ pathname: '/explore', params: { state, intentKey: Date.now().toString() } });
      }}
    />
  );
}
