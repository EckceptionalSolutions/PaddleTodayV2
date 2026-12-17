import { PaddleTodayApiError } from '@paddletoday/api-client';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import type { RiverDetailResponse } from '@paddletoday/api-contract';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './client';
import { exploreCatalogQueryOptions, riverDetailQueryOptions, riverGeometryQueryOptions, riverQueryKeys } from './queries';

vi.mock('./client', () => ({ apiClient: { getRiverDetail: vi.fn(), getExplore: vi.fn(), getSummary: vi.fn(), getMobileCatalog: vi.fn(), getMobileExplore: vi.fn() } }));
vi.mock('../hooks/use-online-status', () => ({ useOnlineStatus: () => true }));
vi.mock('../hooks/use-stored-location', () => ({ useStoredLocation: () => ({ location: null, status: 'idle' }) }));

const clients: QueryClient[] = [];
function client() {
  const value = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(value);
  return value;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
const response = (slug: string) => ({ result: { river: { slug } } }) as RiverDetailResponse;

afterEach(() => {
  clients.splice(0).forEach((value) => value.clear());
  vi.resetAllMocks();
});

describe('Explore-to-detail request lifecycle', () => {
  it('shares the full catalog between discovery consumers instead of requesting the score feed', async () => {
    const river = { slug: 'erie-canal-fairport-bushnells-basin', scoreEligibility: 'planning' };
    const catalog = { catalogRevision: 'test', rivers: [river] };
    const conditions = { catalogRevision: 'test', generatedAt: null, rivers: [{ slug: river.slug, summary: { shortExplanation: 'Planning route' } }] };
    vi.mocked(apiClient.getMobileCatalog).mockResolvedValue(catalog as Awaited<ReturnType<typeof apiClient.getMobileCatalog>>);
    vi.mocked(apiClient.getMobileExplore).mockResolvedValue(conditions as Awaited<ReturnType<typeof apiClient.getMobileExplore>>);
    const queryClient = client();
    const response = await queryClient.fetchQuery(exploreCatalogQueryOptions(queryClient));
    expect(response.rivers[0].river).toEqual(river);
    expect(await queryClient.fetchQuery(exploreCatalogQueryOptions(queryClient))).toEqual(response);
    expect(apiClient.getMobileExplore).toHaveBeenCalledTimes(1);
    expect(apiClient.getMobileCatalog).toHaveBeenCalledTimes(1);
    expect(apiClient.getExplore).not.toHaveBeenCalled();
    expect(apiClient.getSummary).not.toHaveBeenCalled();
  });
  it('joins an in-flight preview request and reuses fresh data on a second visit', async () => {
    const queryClient = client();
    const pending = deferred<RiverDetailResponse>();
    vi.mocked(apiClient.getRiverDetail).mockReturnValue(pending.promise);
    const preload = queryClient.prefetchQuery(riverDetailQueryOptions('a'));
    const opening = queryClient.fetchQuery(riverDetailQueryOptions('a'));
    expect(apiClient.getRiverDetail).toHaveBeenCalledTimes(1);
    pending.resolve(response('a'));
    await preload;
    expect(await opening).toEqual(response('a'));
    expect(await queryClient.fetchQuery(riverDetailQueryOptions('a'))).toEqual(response('a'));
    expect(apiClient.getRiverDetail).toHaveBeenCalledTimes(1);
  });

  it('keeps a late route A response out of the selected route B observer', async () => {
    const queryClient = client();
    const a = deferred<RiverDetailResponse>();
    const b = deferred<RiverDetailResponse>();
    vi.mocked(apiClient.getRiverDetail).mockImplementation((slug) => slug === 'a' ? a.promise : b.promise);
    const preload = queryClient.prefetchQuery(riverDetailQueryOptions('a'));
    const observer = new QueryObserver(queryClient, riverDetailQueryOptions('b'));
    const unsubscribe = observer.subscribe(() => {});
    b.resolve(response('b'));
    await queryClient.fetchQuery(riverDetailQueryOptions('b'));
    a.resolve(response('a'));
    await preload;
    expect(observer.getCurrentResult().data?.result.river.slug).toBe('b');
    expect(queryClient.getQueryData(riverQueryKeys.detail('a'))).toEqual(response('a'));
    unsubscribe();
  });

  it('aborts a pending detail request on back and ignores its late completion', async () => {
    const queryClient = client();
    const pending = deferred<RiverDetailResponse>();
    let signal: AbortSignal | undefined;
    vi.mocked(apiClient.getRiverDetail).mockImplementation((_slug, options) => {
      signal = options?.signal;
      return pending.promise;
    });
    const observer = new QueryObserver(queryClient, riverDetailQueryOptions('a'));
    const unsubscribe = observer.subscribe(() => {});
    unsubscribe();
    expect(signal?.aborted).toBe(true);
    pending.resolve(response('a'));
    await pending.promise;
    expect(queryClient.getQueryData(riverQueryKeys.detail('a'))).toBeUndefined();
  });

  it('does not retry a confirmed missing route', async () => {
    const error = new PaddleTodayApiError({ status: 404, message: 'not_found' });
    vi.mocked(apiClient.getRiverDetail).mockRejectedValue(error);
    await expect(client().fetchQuery({ ...riverDetailQueryOptions('missing'), retryDelay: 0 })).rejects.toBe(error);
    expect(apiClient.getRiverDetail).toHaveBeenCalledTimes(1);
  });

  it('retains one retry for a temporary route failure', async () => {
    vi.mocked(apiClient.getRiverDetail)
      .mockRejectedValueOnce(new PaddleTodayApiError({ status: 503, message: 'unavailable' }))
      .mockResolvedValueOnce(response('a'));
    expect(await client().fetchQuery({ ...riverDetailQueryOptions('a'), retryDelay: 0 })).toEqual(response('a'));
    expect(apiClient.getRiverDetail).toHaveBeenCalledTimes(2);
  });

  it('revalidates stale cached conditions', async () => {
    const queryClient = client();
    queryClient.setQueryData(riverQueryKeys.detail('a'), response('a'), { updatedAt: Date.now() - 6 * 60 * 1000 });
    vi.mocked(apiClient.getRiverDetail).mockResolvedValue(response('a'));
    await queryClient.fetchQuery(riverDetailQueryOptions('a'));
    expect(apiClient.getRiverDetail).toHaveBeenCalledTimes(1);
  });
});

it('hides persisted geometry for missing and withdrawn outlines while keeping verified ones', () => {
  const cache = client();
  const available = 'milwaukee-river-newburg-fredonia';
  for (const slug of ['milwaukee-river-thiensville-badger-meter', 'big-fork-river-highway-1-highway-6-south',
    'flagstaff-lake-eustis-bigelow', available]) {
    const stale = { routeId: slug, geometry: { type: 'LineString', coordinates: [[-87.97892, 43.23073], [-87.982837, 43.229974]] } };
    cache.setQueryData(riverQueryKeys.geometry(slug), stale);
    const options = riverGeometryQueryOptions(slug);
    const observer = new QueryObserver(cache, options);
    const held = slug !== available;
    expect(options.enabled).toBe(!held);
    expect(observer.getCurrentResult().data).toEqual(held ? undefined : stale);
    observer.destroy();
  }
});
