import { QueryClient } from '@tanstack/react-query';
import type { MobileRouteCatalogResponse, MobileSummaryResponse, MobileExploreResponse, MobileWeekendResponse } from '@paddletoday/api-contract';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './client';
import { loadMobileExplore, loadMobileSummary, loadMobileWeekend } from './mobile-discovery';
import { desktopWeekendFixture } from '../../../../tests/visual/desktop-board-fixtures';

vi.mock('./client', () => ({ apiClient: {
  getMobileCatalog: vi.fn(), getMobileSummary: vi.fn(), getMobileExplore: vi.fn(), getMobileWeekend: vi.fn(),
} }));
const clients: QueryClient[] = [];
function client() { const result = new QueryClient(); clients.push(result); return result; }
afterEach(() => { clients.splice(0).forEach(item => item.clear()); vi.resetAllMocks(); });
const scope = { latitude: 45, longitude: -92.8, radiusMiles: 300 };
function catalog(revision = 'current', slugs = ['a']) {
  return { catalogRevision: revision, rivers: slugs.map(slug => ({ slug, state: 'Wisconsin' })) } as MobileRouteCatalogResponse;
}
function conditions(revision = 'current', slugs = ['a']) {
  return { catalogRevision: revision, generatedAt: '2026-10-06T12:00:00Z', scope: { kind: 'nearby', totalRoutes: 1000 },
    rivers: slugs.map(slug => ({ slug, summary: { shortExplanation: 'Check current access.' }, readiness: { status: 'withheld' } })) } as MobileSummaryResponse;
}

function weekendConditions(): MobileWeekendResponse {
  const forecast = desktopWeekendFixture('fresh');
  const { river: _river, ...condition } = forecast.rivers[0];
  return { ...forecast, scope: conditions().scope, catalogRevision: 'current',
    rivers: [{ ...condition, slug: 'a' }], alternatives: [{ ...condition, slug: 'far-away' }] };
}

describe('mobile metadata reuse', () => {
  it('shares scoped metadata across tabs and fetches only conditions on refresh', async () => {
    vi.mocked(apiClient.getMobileCatalog).mockResolvedValue(catalog());
    vi.mocked(apiClient.getMobileSummary).mockResolvedValue(conditions());
    vi.mocked(apiClient.getMobileExplore).mockResolvedValue(conditions() as MobileExploreResponse);
    const queryClient = client();
    await loadMobileSummary(queryClient, scope);
    await loadMobileExplore(queryClient, scope);
    await loadMobileSummary(queryClient, scope);
    expect(apiClient.getMobileCatalog).toHaveBeenCalledTimes(1);
    expect(apiClient.getMobileSummary).toHaveBeenCalledTimes(2);
    expect(apiClient.getMobileExplore).toHaveBeenCalledTimes(1);
  });
  it('reuses nearby summary metadata and replaces it when snapshot membership changes', async () => {
    const queryClient = client();
    vi.mocked(apiClient.getMobileSummary)
      .mockResolvedValueOnce({ ...conditions(), summaryCatalog: catalog(), summaryCatalogKey: 'one' })
      .mockResolvedValueOnce({ ...conditions(), summaryCatalogKey: 'one' })
      .mockResolvedValueOnce({ ...conditions('current', ['b']), summaryCatalog: catalog('current', ['b']), summaryCatalogKey: 'two' });
    expect((await loadMobileSummary(queryClient, scope)).rivers[0].river.slug).toBe('a');
    expect((await loadMobileSummary(queryClient, scope)).rivers[0].river.slug).toBe('a');
    expect(apiClient.getMobileSummary).toHaveBeenLastCalledWith(scope, expect.objectContaining({ summaryCatalog: 'one' }));
    expect((await loadMobileSummary(queryClient, scope)).rivers[0].river.slug).toBe('b');
    expect(apiClient.getMobileCatalog).not.toHaveBeenCalled();
  });
  it('retrieves corrected metadata when the conditions report a new catalog revision', async () => {
    vi.mocked(apiClient.getMobileCatalog).mockResolvedValueOnce(catalog('old')).mockResolvedValueOnce(catalog('new'));
    vi.mocked(apiClient.getMobileSummary).mockResolvedValue(conditions('new'));
    const result = await loadMobileSummary(client(), scope);
    expect(apiClient.getMobileCatalog).toHaveBeenCalledTimes(2);
    expect(apiClient.getMobileCatalog).toHaveBeenLastCalledWith(scope,
      expect.objectContaining({ previous: expect.objectContaining({ catalogRevision: 'old' }) }));
    expect(result.catalogRevision).toBe('new');
    expect(result.rivers[0].readiness.status).toBe('withheld');
  });
  it('rejects a second revision mismatch instead of attaching scores to old metadata', async () => {
    vi.mocked(apiClient.getMobileCatalog).mockResolvedValue(catalog('old'));
    vi.mocked(apiClient.getMobileSummary).mockResolvedValue(conditions('new'));
    await expect(loadMobileSummary(client(), scope)).rejects.toThrow('catalog changed');
    expect(apiClient.getMobileCatalog).toHaveBeenCalledTimes(2);
  });
  it('loads only the metadata needed for out-of-range Weekend alternatives', async () => {
    vi.mocked(apiClient.getMobileCatalog).mockResolvedValueOnce(catalog()).mockResolvedValueOnce(catalog('current', ['far-away']));
    vi.mocked(apiClient.getMobileWeekend).mockResolvedValue(weekendConditions());
    const result = await loadMobileWeekend(client(), scope);
    expect(result.rivers.map(item => item.river.slug)).toEqual(['a', 'far-away']);
    expect(apiClient.getMobileCatalog).toHaveBeenLastCalledWith({ slugs: ['far-away'] }, expect.anything());
  });
  it('uses the Weekend response metadata without a second catalog request', async () => {
    vi.mocked(apiClient.getMobileCatalog).mockResolvedValue(catalog());
    vi.mocked(apiClient.getMobileWeekend).mockResolvedValue({
      ...weekendConditions(),
      alternativeCatalog: { rivers: catalog('current', ['far-away']).rivers, groupCounts: { 'far-away': 3 } },
    });
    const result = await loadMobileWeekend(client(), scope);
    expect(result.rivers.map(item => item.river.slug)).toEqual(['a', 'far-away']);
    expect(result.groupCounts?.['far-away']).toBe(3);
    expect(apiClient.getMobileCatalog).toHaveBeenCalledTimes(1);
  });
  it.each([{}, scope])('reuses forecast metadata for %o and replaces it when coverage changes', async (location) => {
    const queryClient = client();
    const initial = { ...weekendConditions(), forecastCatalogKey: 'first' };
    const metadata = catalog('current', ['a', 'far-away']);
    vi.mocked(apiClient.getMobileWeekend)
      .mockResolvedValueOnce({ ...initial, forecastCatalog: metadata })
      .mockResolvedValueOnce(initial)
      .mockResolvedValueOnce({ ...initial, alternatives: [], forecastCatalogKey: 'second', forecastCatalog: catalog() });
    for (const expected of [['a', 'far-away'], ['a', 'far-away'], ['a']]) {
      const board = await loadMobileWeekend(queryClient, location);
      expect(board.rivers.map(row => row.river.slug)).toEqual(expected);
      expect(board).not.toHaveProperty('forecastCatalog');
    }
    expect(apiClient.getMobileWeekend).toHaveBeenLastCalledWith(location, expect.objectContaining({ forecastCatalog: 'first' }));
    expect(apiClient.getMobileCatalog).not.toHaveBeenCalled();
  });
  it('keeps nearby forecasts separate and includes metadata even with a cached radius catalog', async () => {
    const queryClient = client();
    queryClient.setQueryData(['mobile-route-catalog', scope], catalog());
    const getWeekend = vi.mocked(apiClient.getMobileWeekend).mockResolvedValue({
      ...weekendConditions(), forecastCatalogKey: 'first', forecastCatalog: catalog('current', ['a', 'far-away']),
    });
    for (const location of [scope, { ...scope, latitude: 42 }]) {
      await loadMobileWeekend(queryClient, location);
      expect(getWeekend).toHaveBeenLastCalledWith(location, expect.objectContaining({ forecastCatalog: 'include' }));
    }
    expect(apiClient.getMobileCatalog).not.toHaveBeenCalled();
  });
  it('rejects mismatched inline forecast metadata', async () => {
    vi.mocked(apiClient.getMobileWeekend).mockResolvedValue({
      ...weekendConditions(), forecastCatalogKey: 'first', forecastCatalog: catalog('old'),
    });
    await expect(loadMobileWeekend(client())).rejects.toThrow('catalog changed');
  });
  it('starts at most two saved-route scopes and skips later batches after cancellation', async () => {
    const controller = new AbortController();
    const slugs = Array.from({ length: 301 }, (_, i) => 'route-' + i);
    const releases: (() => void)[] = [];
    vi.mocked(apiClient.getMobileCatalog).mockImplementation(async selected => catalog('current', selected!.slugs));
    vi.mocked(apiClient.getMobileSummary).mockImplementation(async selected => {
      await new Promise<void>(resolve => releases.push(resolve));
      return conditions('current', selected!.slugs);
    });
    const result = loadMobileSummary(client(), { slugs }, controller.signal);
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    controller.abort();
    releases.reverse().forEach(release => release());
    await expect(result).rejects.toThrow();
    expect(apiClient.getMobileSummary).toHaveBeenCalledTimes(2);
  });
  it('batches saved collections without losing routes beyond the request limit', async () => {
    const slugs = Array.from({ length: 205 }, (_, index) => `route-${index}`);
    vi.mocked(apiClient.getMobileCatalog).mockImplementation(async selected => catalog('current', selected!.slugs));
    vi.mocked(apiClient.getMobileSummary).mockImplementation(async selected => {
      const first = selected!.slugs![0] === 'route-0';
      if (first) await new Promise(resolve => setTimeout(resolve, 10));
      return { ...conditions('current', selected!.slugs),
        generatedAt: first ? '2026-10-05T12:00:00Z' : '2026-10-06T12:00:00Z',
        snapshotStatus: first ? 'fresh' : 'stale' };
    });
    const result = await loadMobileSummary(client(), { slugs });
    expect(result.rivers.map(item => item.river.slug)).toEqual([...slugs].sort());
    expect(result.generatedAt).toBe('2026-10-05T12:00:00Z');
    expect(result.snapshotStatus).toBe('stale');
    expect(apiClient.getMobileSummary).toHaveBeenCalledTimes(3);
  });
});
