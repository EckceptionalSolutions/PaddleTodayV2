import { expect, it, vi } from 'vitest';
import { boardLoadState, retryBoard } from './board-load';

const loading = { data: undefined, fetchStatus: 'fetching', isError: false, isPending: true } as const;

it('keeps cached content during a refresh failure or paused request', () => {
  expect(boardLoadState(loading)).toBe('loading');
  expect(boardLoadState({ ...loading, fetchStatus: 'paused' })).toBe('offline');
  expect(boardLoadState({ ...loading, isError: true, isPending: false })).toBe('error');
  for (const fetchStatus of ['idle', 'paused', 'fetching'] as const) {
    expect(boardLoadState({ ...loading, data: { rivers: [] }, fetchStatus, isError: true })).toBe('content');
  }
});

it('rechecks connectivity only for paused requests and never cancels a resumed fetch', async () => {
  const refetch = vi.fn(async () => {});
  const query = { fetchStatus: 'paused', refetch } as const;
  const check = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(false).mockResolvedValue(true);
  await retryBoard(query, check);
  await retryBoard(query, check);
  expect(refetch).not.toHaveBeenCalled();
  await retryBoard(query, check);
  await retryBoard({ ...query, fetchStatus: 'idle' }, check);
  expect(check).toHaveBeenCalledTimes(3);
  expect(refetch.mock.calls).toEqual([[{ cancelRefetch: false }], [{ cancelRefetch: false }]]);
});
