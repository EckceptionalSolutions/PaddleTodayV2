import { costTotals, trafficTotals } from './operation-totals';
import { afterEach, expect, it, vi } from 'vitest';
import { loadGoogleAccessToken, loadUmami, loadSearchConsole, measureExactPage, renderMarkdown, reportingWindows, weeklyOperations } from '../weekly-product-report';

const windows = reportingWindows('2026-12-09');
const token = { status: 'ready' as const, value: 'test-only' };
const page = 'https://paddletoday.com/rivers/';
const metrics = { clicks: 2, impressions: 20, ctr: 0.1, position: 3.2 };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function markdown(searchConsole: Awaited<ReturnType<typeof loadSearchConsole>>) {
  const pending = { status: 'pending' as const, reason: 'fixture' };
  return renderMarkdown({ generatedAt: '2026-12-09T16:00:00Z', period: { ...windows, note: 'Fixture' },
    sources: { searchConsole, firebase: pending, operations: pending, umami: pending } });
}

it('keeps credential parser diagnostics out of aggregate reports', async () => {
  vi.stubEnv('GOOGLE_ACCESS_TOKEN', '');
  vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_JSON', '{"k":private-marker}');
  vi.stubGlobal('fetch', vi.fn(() => { throw Error('Unexpected provider request'); }));
  const auth = await loadGoogleAccessToken();
  expect(auth.status).toBe('error');
  expect(fetch).not.toHaveBeenCalled();
  const source = await loadSearchConsole(auth, windows);
  expect(JSON.stringify([auth, source, markdown(source)])).not.toContain('private-');
});

it('never copies provider error text into weekly or exact-page artifacts', async () => {
  vi.stubGlobal('fetch', async (url: string) => url.includes('urlInspection')
    ? new Response('private-inspection-body', { status: 502 })
    : Response.json({ error: { message: 'private-search-body' } }, { status: 403 }));
  const source = await loadSearchConsole(token, windows);
  const exact = await measureExactPage(token.value, page, windows.current.startDate, windows.current.endDate);
  expect(source.status).toBe('error');
  expect(exact).toMatchObject({ performance: { status: 'error' }, inspection: { status: 'error' } });
  expect(JSON.stringify([source, exact, markdown(source)])).not.toContain('private-');
});

it('distinguishes absent totals from zero, retaining valid queries without inferring a decline', async () => {
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const { dimensions, startDate } = JSON.parse(String(init.body));
    if (dimensions[0] === 'query') return Response.json({ rows: [{ keys: ['river'], clicks: 0, impressions: 10, ctr: 0 }] });
    return Response.json({ rows: startDate === windows.previous.startDate ? [metrics] : [] });
  });
  const source = await loadSearchConsole(token, windows);
  expect(source).toMatchObject({ status: 'ready', value: {
    summary: { current: { clicks: null, impressions: null, ctr: null, position: null },
      previous: metrics, clicksChangePercent: null, impressionsChangePercent: null },
    coverage: { current: 'missing', previous: 'ready', queries: 'partial', pages: 'missing' },
    topQueries: [{ key: 'river', clicks: 0, position: null }],
  } });
  expect(markdown(source)).toContain('| river | 0 | 10 | 0.0% | — |');
  expect(markdown(source)).not.toContain('-100.0%');
});

it('retains observed zero and independent totals despite a partial provider outage', async () => {
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const { dimensions, startDate } = JSON.parse(String(init.body));
    if (dimensions[0] === 'page') throw new Error('private-request');
    if (dimensions[0] === 'query') return Response.json({ rows: [{ keys: ['test'], clicks: -1, impressions: null, ctr: 2, position: 'bad' }] });
    return Response.json({ rows: [startDate === windows.current.startDate ? { ...metrics, clicks: 0, ctr: 0 } : metrics] });
  });
  const source = await loadSearchConsole(token, windows);
  expect(source).toMatchObject({ status: 'ready', value: {
    summary: { current: { clicks: 0 }, clicksChangePercent: -100 },
    coverage: { current: 'ready', previous: 'ready', queries: 'missing', pages: 'error' },
    topQueries: [{ clicks: null, impressions: null, ctr: null, position: null }],
  } });
  expect(markdown(source)).toContain('0 clicks (-100.0% WoW)');
  expect(JSON.stringify([source, markdown(source)])).not.toContain('private-');
});

it('keeps provider diagnostics out of operations JSON and Markdown while retaining setup guidance', () => {
  const operations = weeklyOperations(JSON.stringify({
    cloudflare: { ok: false, error: 'GraphQL returned private-payload' },
    azureCost: { ok: false, error: 'az login private-account' },
    paddleToday: { ok: false, error: 'Missing production storage settings: private-identity' },
  }));
  const pending = { status: 'pending' as const, reason: 'fixture' };
  const output = renderMarkdown({ generatedAt: '2026-12-09T16:00:00Z', period: { ...windows, note: 'Fixture' },
    sources: { operations, firebase: pending, umami: pending, searchConsole: pending } });
  expect(output).toContain('AZURE_CREDENTIALS');
  expect(JSON.stringify([operations, output])).not.toContain('private-');
  expect(output).toContain('storage');
});

it('rejects ambiguous totals and retains good page observations when current totals fail', async () => {
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const { dimensions, startDate } = JSON.parse(String(init.body));
    if (dimensions.length) return Response.json({ rows: [{ keys: [page], ...metrics }] });
    if (startDate === windows.current.startDate) return new Response('private-page', { status: 500 });
    return Response.json({ rows: [metrics, metrics] });
  });
  const source = await loadSearchConsole(token, windows);
  expect(source).toMatchObject({ status: 'ready', value: {
    summary: { current: { clicks: null }, previous: { clicks: null }, clicksChangePercent: null },
    coverage: { current: 'error', previous: 'missing', pages: 'ready' },
    topPages: [{ key: page, ...metrics }],
  } });
  expect(markdown(source)).toContain('current error');
  expect(JSON.stringify([source, markdown(source)])).not.toContain('private-');
});
it('refuses private or noncanonical exact pages before contacting a provider', async () => {
  vi.stubGlobal('fetch', vi.fn());
  for (const url of [
    'https://paddletoday.com/trips/?id=demo#invite=private-marker',
    'https://paddletoday.com/account/web', 'https://paddletoday.com/share/trip/',
    'https://paddletoday.com/favorites/', 'https://paddletoday.com/%74rips/',
    'https://paddletoday.com/rivers/?token=private-marker', 'https://example.test/',
    'https://name:private-marker@paddletoday.com/rivers/', 'invalid private-marker',
  ]) {
    await expect(measureExactPage(token.value, url, windows.current.startDate, windows.current.endDate))
      .rejects.toThrow('public PaddleToday');
  }
  expect(fetch).not.toHaveBeenCalled();
});

it('filters private page labels and referrer details before writing aggregate reports', async () => {
  vi.stubEnv('UMAMI_API_KEY', 'fixture');
  vi.stubEnv('UMAMI_API_URL', 'https://example.test/');
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('searchAnalytics')) {
      const { dimensions } = JSON.parse(String(init.body));
      return Response.json({ rows: dimensions[0] === 'page'
        ? [{ keys: [page], ...metrics }, { keys: [page + '?id=private-marker'], ...metrics }] : [] });
    }
    const type = new URL(url).searchParams.get('type');
    if (type === 'referrer') return Response.json([{ x: 'https://example.test/?id=private-marker', y: 1 }]);
    if (type === 'path') return Response.json([{ x: '/rivers/', y: 2 }, { x: '/trips/#invite=private-marker', y: 1 }]);
    return Response.json([]);
  });
  const web = await loadUmami(windows);
  const source = await loadSearchConsole(token, windows);
  expect(JSON.stringify([web, source])).not.toContain('private-marker');
  expect(web).toMatchObject({value:{topLandingPaths:[{name:'/rivers/',value:2}], acquisition:[{name:'example.test',value:1}], coverage:{paths:'partial'}}});
  expect(source).toMatchObject({value:{topPages:[{key:page,clicks:2}],coverage:{pages:'partial'}}});
});

it('keeps current traffic but removes errors from failed previous and monthly windows', () => {
  const operations = weeklyOperations(JSON.stringify({
    cloudflare: { ok: true, value: {
      last7d: { visits: 0, requests: 7, bytes: 70 },
      last30d: { ok: false, error: 'private-month', detail: 'private-response' },
      trend: { previous7d: { ok: false, error: 'private-previous' }, visits7dVsPrevious7d: null },
    } },
    azureCost: { ok: true, value: { cost: 0, currency: 'private-currency' } },
  }));
  expect(JSON.stringify(operations)).not.toContain('private-');
  expect(operations).toMatchObject({ value: {
    cloudflare: { ok: true, value: { last7d: { visits: 0, requests: 7 },
      last30d: { ok: false }, trend: { previous7d: { ok: false } } } },
    azureCost: { ok: false },
  } });
  const pending = { status: 'pending' as const, reason: 'fixture' };
  const output = renderMarkdown({ generatedAt: '2026-12-09T16:00:00Z', period: { ...windows, note: 'Fixture' },
    sources: { operations, firebase: pending, umami: pending, searchConsole: pending } });
  expect(output).toContain('0 visits and 7 requests');
  expect(output).toContain('Azure cost: unavailable');
  expect(output).toContain('previous 7 days of traffic unavailable');
  expect(output).toContain('30 days of traffic unavailable');
});

it('distinguishes measured zeros from missing, ambiguous and malformed operations totals', () => {
  const zero = { count: 0, sum: { visits: 0, edgeResponseBytes: 0 } };
  expect(trafficTotals([zero])).toEqual({ requests: 0, visits: 0, bytes: 0 });
  expect(costTotals([[0, 'USD']])).toEqual({ cost: 0, currency: 'USD' });
  expect(costTotals([[-1.25, 'CAD']])).toEqual({ cost: -1.25, currency: 'CAD' });
  for (const invalid of [undefined, [], [zero, zero], [{ ...zero, count: null }],
    [{ ...zero, sum: { visits: -1, edgeResponseBytes: 1 } }], [{ ...zero, count: '0' }]]) {
    expect(() => trafficTotals(invalid)).toThrow('Traffic totals unavailable');
  }
  for (const invalid of [undefined, [], [[1, 'USD'], [1, 'EUR']], [[null, 'USD']],
    [[0, 'private-currency']], [[Infinity, 'USD']], [[1]]]) {
    expect(() => costTotals(invalid)).toThrow('Monthly cost unavailable');
  }
});
