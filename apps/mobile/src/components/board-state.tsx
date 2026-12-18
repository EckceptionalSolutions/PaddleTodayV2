import { AppErrorState, AppLoadingState, AppRefreshNotice } from './app-state';
import { refreshDeviceConnectivity } from '../hooks/use-online-status';
import { boardLoadState, retryBoard, type BoardLoad } from '../lib/board-load';
import { requestFailureMessage } from '../lib/request-failure';

type Board = BoardLoad & {
  data: { generatedAt?: string | null; snapshotStatus?: string } | undefined;
  error: unknown;
  isFetching: boolean;
  isRefetchError: boolean;
  dataUpdatedAt: number;
  refetch: (options: { cancelRefetch: false }) => Promise<unknown>;
};

export function refreshBoard(query: Board) {
  void retryBoard(query, refreshDeviceConnectivity);
}

export function boardPlaceholder(query: Board, loading: string, body: string, error: string) {
  switch (boardLoadState(query)) {
    case 'content': return null;
    case 'loading': return <AppLoadingState title={loading} body={body} />;
    case 'offline':
      return <AppErrorState title="Routes unavailable offline" actionLabel="Check connection"
        body="No saved results are available for this view. We’ll retry when you reconnect."
        onRetry={() => refreshBoard(query)} />;
    case 'error':
      return <AppErrorState title={error} body={requestFailureMessage(query.error)}
        retrying={query.isFetching} onRetry={() => refreshBoard(query)} />;
  }
}

export function BoardRefreshNotice({ query, compact }: { query: Board; compact?: boolean }) {
  return <AppRefreshNotice compact={compact} isError={query.isRefetchError}
    isStale={query.data?.snapshotStatus === 'stale'} generatedAt={query.data?.generatedAt}
    dataUpdatedAt={query.dataUpdatedAt} retrying={query.isFetching} onRetry={() => refreshBoard(query)} />;
}
