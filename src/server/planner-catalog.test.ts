import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it, vi } from 'vitest';
import { catalogSearch, datasets, evidencePage, plannerCard, plannerConditions, plannerConditionsNote, routeEvidence, type PlannerCard } from './planner-catalog';
import { readPlannerTool } from './planner-tools';
import { getRiverBySlug, listRivers } from '../lib/rivers';
import * as accountStore from '../lib/account-sync-storage';

const chippewa = 'chippewa-river-county-d-highway-8';
const base = { state: 'Wisconsin', area: '', text: '', difficulty: 'any', shuttleFree: false, offset: 0 };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('distinguishes fresh, stale and unavailable route calls and reuses overnight evidence in the final answer', async () => {
  const cards = [chippewa, 'black-river-cormican-irving', 'st-croix-river-gordon-dam-riverside'].map(slug => plannerCard(getRiverBySlug(slug)!));
  const fetch = vi.fn(async (url: URL) => {
    const index = cards.findIndex(card => url.pathname.endsWith('/' + card.slug + '.json'));
    if (index === 2) return new Response(null, { status: 503 });
    return Response.json({ result: { river: { slug: cards[index].slug }, rating: 'No-go' },
      generatedAt: '2026-11-25T12:00:00Z', snapshotStatus: index ? 'stale' : 'live' });
  });
  vi.stubGlobal('fetch', fetch);
  const conditions = plannerConditions(14322);
  await conditions(chippewa);
  const note = await plannerConditionsNote(cards, conditions);
  expect(note).toContain('Chippewa River: currently rated No-go.');
  expect(note).toContain('Black River: last rated No-go on 2026-11-25 (stale).');
  expect(note).toContain('St. Croix River: current conditions unverified.');
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('rechecks Boise midnight even after caching a favorable planner reading', async () => {
  const slug = 'salmon-river-stanley-sunbeam';
  const now = Date.parse('2027-08-15T05:59:00Z');
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ generatedAt: new Date(now).toISOString(), snapshotStatus: 'fresh',
    result: { river: { slug }, rating: 'Good', readiness: { status: 'ready' }, winterValidUntil: new Date(now + 600000).toISOString() } })));
  const conditions = plannerConditions(14322, true);
  expect((await conditions(slug)).accessBlock).toBeUndefined();
  clock.mockReturnValue(now + 60000);
  expect((await conditions(slug)).accessBlock).toContain('Mormon Bend');
});

it.each(['today', 'weekend'])('filters restricted calls from an older %s board', async period => {
  const slug = 'salmon-river-sunbeam-torreys-hole';
  const now = Date.parse(period === 'today' ? '2027-09-04T18:00Z' : '2027-08-12T18:00Z');
  vi.spyOn(Date, 'now').mockReturnValue(now);
  const rivers = [{ slug, rating: 'Good', score: 88, readiness: { status: 'ready' },
    winterValidUntil: new Date(now + 600000).toISOString(),
    ...(period === 'weekend' && { weekend: { rating: 'Good', score: 88, forecastStartDate: '2027-08-14', forecastEndDate: '2027-08-15' } }) }];
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ generatedAt: new Date(now).toISOString(), snapshotStatus: 'fresh', rivers })));
  const result = await catalogSearch({ ...base, state: 'Idaho', period }, new Map(), 14322);
  expect(result.routes).toEqual([]);
});

it('requires a successful lookup only for scored routes in the winter rollout', async () => {
  const planning = 'namekagon-river-big-bend-trego';
  expect(getRiverBySlug(planning)?.scoreEligibility).toBe('planning');
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('timeout'); }));
  vi.stubEnv('WINTER_CONDITIONS_ROUTES', chippewa);
  const conditions = plannerConditions(14322, true);
  expect((await conditions(chippewa)).winterBlock).toMatch(/recheck/i);
  expect((await conditions('black-river-cormican-irving')).winterBlock).toBeUndefined();
  vi.stubEnv('WINTER_CONDITIONS_ROUTES', '*');
  expect((await conditions(planning)).winterBlock).toBeUndefined();
  expect((await conditions('black-river-cormican-irving')).winterBlock).toMatch(/recheck/i);
});

it.each([false, true])('keeps independent No-go calls out of winter recommendations with opt-in %s', async optIn => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    generatedAt: new Date().toISOString(), snapshotStatus: 'fresh',
    result: { river: { slug: chippewa }, rating: 'No-go', readiness: { status: 'skip' },
      winterValidUntil: new Date(Date.now() + 60_000).toISOString() },
  })));
  expect((await plannerConditions(14322, optIn)(chippewa)).winterBlock).toMatch(/No-go/);
});

it.each([false, true])('keeps a missing thermometer out of AI suggestions with opt-in %s', async optIn => {
  const reason = 'Current water temperature unavailable.';
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    generatedAt: new Date().toISOString(), snapshotStatus: 'fresh',
    result: { river: { slug: chippewa }, rating: 'Fair', readiness: { status: 'withheld' },
      winterValidUntil: new Date(Date.now() + 3600000).toISOString(),
      winterTrip: { waterUnavailable: true }, winter: { code: 'coverage', exclude: true, reason } },
  })));
  expect(await plannerConditions(14322, optIn)(chippewa)).toMatchObject({ status: 'unavailable', winterBlock: reason });
});

it.each([false, true])('rechecks winter expiry on cached evidence with opt-in %s', async optIn => {
  const now = Date.parse('2026-12-12T17:00:00Z');
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  const fetch = vi.fn(async () => Response.json({
    generatedAt: new Date(now).toISOString(), snapshotStatus: 'fresh',
    result: { river: { slug: chippewa }, rating: 'Fair', readiness: { status: 'verify' },
      winter: { exclude: true, allowColdWaterTrip: true, reason: 'Cold water' },
      winterValidUntil: new Date(now + 1000).toISOString() },
  }));
  vi.stubGlobal('fetch', fetch);
  const conditions = plannerConditions(14322, optIn);
  const current = await conditions(chippewa);
  expect(current.status).toBe('current');
  expect(current.winterBlock).toBe(optIn ? undefined : 'Cold water');
  expect(current.winterWarning).toBe('Cold water');
  clock.mockReturnValue(now + 1000);
  expect(await conditions(chippewa)).toMatchObject({ status: 'stale', winterBlock: expect.stringMatching(/recheck/i) });
  expect(fetch).toHaveBeenCalledOnce();
});

it('rejects a missing winter deadline on an enabled route and a malformed deadline on any route', async () => {
  vi.stubEnv('WINTER_CONDITIONS_ROUTES', chippewa);
  const other = 'black-river-cormican-irving';
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    const slug = url.pathname.includes(chippewa) ? chippewa : other;
    return Response.json({ generatedAt: new Date().toISOString(), snapshotStatus: 'fresh',
      result: { river: { slug }, winterValidUntil: slug === other ? 'bad' : undefined, rating: 'Good', readiness: { status: 'ready' } } });
  }));
  const conditions = plannerConditions(14322, true);
  for (const slug of [chippewa, other]) expect(await conditions(slug)).toMatchObject({ status: 'stale', winterBlock: expect.any(String) });
});

it('uses only the public route API for dynamic data and preserves source timestamps for individual fields', async () => {
  const paths: string[] = [];
  const stamp = '2026-11-24T16:00:00Z';
  const server = createServer((req, res) => {
    paths.push(req.url!);
    expect(req.method).toBe('GET');
    expect(req.headers.authorization).toBeUndefined();
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ result: { weather: { wind: 7 }, readiness: { status: 'verify' } },
      generatedAt: stamp, snapshotStatus: 'stale', rivers: [], photos: [], reports: [] }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = (server.address() as AddressInfo).port;
    for (const source of datasets) expect(await routeEvidence(port, chippewa, source, 7)).toBeDefined();
    expect(paths.length).toBe(datasets.length - 3);
    expect(paths.every(p => p.startsWith('/api/') && !p.includes('/account'))).toBe(true);
    const result = await routeEvidence(port, chippewa, 'conditions', 7);
    expect(evidencePage(result, 'result.weather', 0)).toMatchObject({ excerpt: '{"wind":7}', generatedAt: stamp,
      snapshotStatus: 'stale', readiness: { status: 'verify' } });
    expect(await catalogSearch({ ...base, period: 'today' }, new Map(), port)).toHaveProperty('unavailable');
    const before = paths.length;
    expect(await routeEvidence(port, '../account', 'conditions', 7)).toHaveProperty('unavailable');
    expect(paths).toHaveLength(before);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  }
});

it('ranks every eligible reach before paging and withholds stale or unfavorable calls', async () => {
  const routes = listRivers().filter(r => r.state === 'Wisconsin' && r.scoreEligibility !== 'planning');
  const beyondFirstPage = routes.at(-1)!;
  const seen = new Map<string, PlannerCard>();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ generatedAt: '2026-11-24T12:00:00Z', snapshotStatus: 'fresh', rivers: [
    { slug: routes[0].slug, score: 99, rating: 'Strong', readiness: { status: 'withheld' } },
    { slug: routes[1].slug, score: 78, rating: 'Good', readiness: { status: 'ready' } },
    { slug: beyondFirstPage.slug, score: 90, rating: 'Strong', readiness: { status: 'ready' } },
  ] })));
  const result = await catalogSearch({ ...base, period: 'today' }, seen, 4322);
  expect(result.routes?.map(r => r.slug)).toEqual([beyondFirstPage.slug, routes[1].slug]);
  expect(seen.has(routes[0].slug)).toBe(false);
  expect(getRiverBySlug(chippewa)).toBeDefined();
  await expect(readPlannerTool('read_my_planning', { kind: 'saved', cursor: '', uid: 'client-supplied' }, seen, 4322)).rejects.toThrow();
});

it.each(['today', 'weekend'])('keeps missing and expired winter evidence out of %s search before ranking', async period => {
  vi.stubEnv('WINTER_CONDITIONS_ROUTES', '*');
  const routes = listRivers().filter(r => r.state === 'Wisconsin' && r.scoreEligibility !== 'planning').slice(0, 3);
  const now = Date.now();
  const rivers = routes.map(({ slug }, i) => ({
    slug, rating: 'Good', score: 80, readiness: { status: 'ready' },
    winterValidUntil: i === 0 ? undefined : new Date(i === 1 ? now - 1 : now + 60000).toISOString(),
    ...(period === 'weekend' && { weekend: { rating: 'Good', score: 80, forecastStartDate: '2026-12-12', forecastEndDate: '2026-12-13' } }),
  }));
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ generatedAt: new Date(now).toISOString(), snapshotStatus: 'fresh', rivers })));
  const result = await catalogSearch({ ...base, period }, new Map(), 14322);
  expect(result.routes?.map(route => route.slug)).toEqual([routes[2].slug]);
});

it('reads saved route summaries for the verified owner and keeps private notes out of the evidence', async () => {
  const store = accountStore.accountSyncStorage();
  vi.spyOn(store, 'isDeleted').mockResolvedValue(false);
  const read = vi.spyOn(store, 'read').mockResolvedValue({ document: { routes: {
    [chippewa]: { value: { slug: chippewa, name: 'Chippewa River', reach: 'County D', notes: 'private note' } },
  } } } as Awaited<ReturnType<typeof store.read>>);
  const seen = new Map<string, PlannerCard>();
  const result = await readPlannerTool('read_my_planning', { kind: 'saved', cursor: '', uid: 'ignored' }, seen, 4322, 'verified-owner');
  expect(read).toHaveBeenCalledWith('verified-owner');
  expect(JSON.stringify(result)).not.toContain('private note');
  expect(seen.get(chippewa)?.putIn).toBe('chippewa-county-d');
});
