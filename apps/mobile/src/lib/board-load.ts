export interface BoardLoad {
  data: unknown;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  isError: boolean;
  isPending: boolean;
}

export function boardLoadState(query: BoardLoad) {
  if (query.data != null) return 'content';
  if (query.fetchStatus === 'paused') return 'offline';
  if (query.isError) return 'error';
  return query.isPending ? 'loading' : 'content';
}

export async function retryBoard(query: Pick<BoardLoad, 'fetchStatus'> & {
  refetch: (options: { cancelRefetch: false }) => Promise<unknown>;
}, refreshConnectivity: () => Promise<boolean>) {
  if (query.fetchStatus === 'paused' && !await refreshConnectivity().catch(() => false)) return;
  // Reconnection may have already resumed a pending request.
  await query.refetch({ cancelRefetch: false });
}
