import { expect, it } from 'vitest';
import { GET } from '../pages/search-index.json';
import { usStateAbbreviations, type MobileSearchEntry } from '@paddletoday/api-contract';
import { prepareHomeSearch, rankRouteSearch } from '../../apps/mobile/src/lib/home-search';
import { findSearchMatches, prepareSearchIndex } from '../scripts/site-search.js';
import { matchesBoardRouteFilters } from '../scripts/board-domain.js';
import { listRivers } from './rivers';
import { routePageHref } from '../data/route-page-consolidations';

it('indexes every public route, including individual Erie Canal planning trips', async () => {
  const items = await GET().json();
  const routes = items.filter((item: { kind: string }) => item.kind === 'route');
  expect(new Set(routes.map((item: { href: string }) => item.href)))
    .toEqual(new Set(listRivers().map(route => routePageHref(route.slug))));
  expect(routes.find((item: { href: string }) => item.href === '/rivers/erie-canal-fairport-bushnells-basin/'))
    .toMatchObject({ kindLabel: 'Planning route', title: 'Erie Canal' });
});

it('shows the requested reach before loose matches even for interstate and planning trips', async () => {
  const site = prepareSearchIndex(await GET().json());
  for (const slug of ['delaware-river-port-jervis-milford', 'crawfish-river-county-i-county-g',
    'maquoketa-river-manchester-whitewater', 'erie-canal-fairport-bushnells-basin']) {
    const river = listRivers().find(r => r.slug === slug)!;
    expect(findSearchMatches(site, river.reach)[0]?.href).toBe(routePageHref(slug));
  }
});

it('finds a named landing in its stated jurisdiction without combining unrelated reaches', async () => {
  const site = prepareSearchIndex(await GET().json());
  const urls = (q: string) => findSearchMatches(site, q).map((hit: { href: string }) => hit.href);
  const delaware = '/rivers/delaware-river-port-jervis-milford/';
  expect(urls('Milford Beach PA')).toEqual([delaware]);
  expect(urls('Milford Beach, Pennsylvania')[0]).toBe(delaware);
  expect(urls('Milford Beach')).not.toContain('/rivers/by-river/susquehanna-river/');
  expect(urls('Lobatos Bridge CO')).toContain('/rivers/rio-grande-ute-mountain/');
  expect(urls('West End Beach PA')).not.toContain(delaware);
  expect(urls('Lee Trail CO')).not.toContain('/rivers/rio-grande-ute-mountain/');
  const river = listRivers().find(r => r.slug === 'delaware-river-port-jervis-milford')!;
  expect(matchesBoardRouteFilters({ river }, { search: 'Milford Beach PA' }, {})).toBe(true);
  expect(matchesBoardRouteFilters({ river }, { search: 'West End Beach PA' }, {})).toBe(false);
});

it('finds every public river by name and state on the website and app', async () => {
  const rivers = listRivers();
  const site = prepareSearchIndex(await GET().json());
  const entries: MobileSearchEntry[] = rivers.map(r => ({
    slug: r.slug, name: r.name, state: r.state, reach: r.reach, region: r.region,
    group: r.riverId || r.slug, terms: [r.slug, ...(r.aliases ?? [])].join(' '), access: '', score: 0,
  }));
  const mobile = prepareHomeSearch(entries);
  const checked = new Set<string>();
  const misses: string[] = [];
  for (const river of rivers) {
    const code = usStateAbbreviations[river.state];
    if (!code) throw new Error('Missing postal code for ' + river.state);
    for (const search of [river.name + ' ' + code, river.name + ', ' + river.state]) {
      if (!matchesBoardRouteFilters({ river }, { search }, {})) misses.push('Explore: ' + river.slug + ' ' + search);
      if (checked.has(search)) continue;
      checked.add(search);
      const siteHits = findSearchMatches(site, search);
      if (!siteHits.some((hit: { title: string; states: string[] }) => hit.title === river.name && hit.states.includes(river.state))) {
        misses.push('Site: ' + search);
      }
      for (const mode of ['home', 'trips'] as const) {
        const hits = rankRouteSearch(mobile, search, mode);
        if (!hits.some(hit => hit.name === river.name && hit.state === river.state)) misses.push(mode + ': ' + search);
      }
    }
  }
  expect(misses).toEqual([]);
}, 30_000);

it('puts the Kentucky guide first and keeps every cataloged Kentucky Green River route discoverable', async () => {
  const site = prepareSearchIndex(await GET().json());
  const rivers = listRivers();
  const expected = rivers.filter(r => r.riverId === 'green-river-kentucky').map(r => r.slug);
  expect(expected).not.toHaveLength(0);
  for (const search of ['Green River KY', 'Green River, KY', 'Green River Kentucky', 'Green River in KY']) {
    expect(findSearchMatches(site, search)[0].href).toBe('/rivers/by-river/green-river-kentucky/');
    const hits = rivers.filter(river => matchesBoardRouteFilters({ river }, { search }, {}));
    expect(hits.filter(river => river.name === 'Green River').map(r => r.slug)).toEqual(expected);
    expect(hits.every(river => river.state === 'Kentucky')).toBe(true);
  }
});
