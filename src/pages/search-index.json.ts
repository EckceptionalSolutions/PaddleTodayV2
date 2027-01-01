import { listRiverGroups, listRivers } from '../lib/rivers';
import { routePageHref } from '../data/route-page-consolidations';

export const prerender = true;

export function GET() {
  const routeItems = listRivers()
    .map((river) => ({
      kind: 'route',
      riverId: river.riverId,
      kindLabel: river.scoreEligibility === 'planning' ? 'Planning route' : 'Scored route',
      title: river.name,
      states: [river.state],
      subtitle: river.scoreEligibility === 'planning' ? `${river.reach} · Planning route` : river.reach,
      meta: [river.region, river.state].filter(Boolean).join(' / '),
      href: routePageHref(river.slug),
      searchText: [river.name, river.reach, ...(river.aliases ?? []), river.region, river.state].filter(Boolean).join(' '),
    }))
    .sort((left, right) => left.title.localeCompare(right.title));

  const riverItems = listRiverGroups()
    .map((group) => {
      const scoredRouteCount = group.routes.filter((route) => route.scoreEligibility === 'scored').length;
      const planningRouteCount = group.routes.length - scoredRouteCount;
      const routeLabel = `${group.routeCount} ${group.routeCount === 1 ? 'route' : 'routes'}`;
      const coverageLabel = planningRouteCount > 0
        ? `${scoredRouteCount} scored · ${planningRouteCount} planning`
        : `${scoredRouteCount} scored`;

      return {
        kind: 'river',
        riverId: group.riverId,
        kindLabel: 'River',
        title: group.name,
        states: group.states,
        subtitle: `${routeLabel} · ${coverageLabel}`,
        meta: group.states.join(' / '),
        href:
          group.routeCount > 1
            ? `/rivers/by-river/${group.riverId}/`
            : `/rivers/${group.routes[0]?.slug ?? group.riverId}/`,
        searchText: [
          group.name,
          ...group.states,
          ...group.regions,
          ...group.routes.map((route) => route.reach),
          ...group.routes.flatMap((route) => route.aliases ?? []),
        ]
          .filter(Boolean)
          .join(' '),
      };
    })
    .sort((left, right) => left.title.localeCompare(right.title));

  return new Response(JSON.stringify([...riverItems, ...routeItems]), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  });
}
