import { createRouteSearch, routeSearchText } from '@paddletoday/api-contract';

export function prepareSearchIndex(items) {
  return items.map(item => ({
    item,
    reach: item.kind === 'route' ? item.subtitle?.replace(/ · Planning route$/, '') : undefined,
    states: item.states ?? (item.kind === 'river' ? item.meta?.split(' / ') : item.meta?.split(' / ').at(-1)),
    haystack: routeSearchText(item.searchText || `${item.title} ${item.subtitle} ${item.meta}`),
    title: routeSearchText(item.title),
    subtitle: routeSearchText(item.subtitle || ''),
  }));
}

export function findSearchMatches(index, query) {
  const search = createRouteSearch(query);
  if (!search.normalized) {
    return [...index.filter(row => row.item.kind === 'river').slice(0, 6),
      ...index.filter(row => row.item.kind === 'route').slice(0, 4)].map(row => row.item);
  }
  const planningLabel = search.normalized + ' planning route';
  const hits = index.map(({ item, states, haystack, title, subtitle, reach }) => {
    // Match the entire displayed reach before treating a destination state
    // as a filter on the launch state or scoring loose word matches.
    if (item.kind === 'route' && (subtitle === search.normalized ||
      (item.kindLabel === 'Planning route' && subtitle === planningLabel))) {
      return { item, exact: true, score: 0 };
    }
    if (search.state && !search.matches(haystack, states, reach)) return null;
    let score = search.state && title === search.phrase ? (item.kind === 'river' ? 20 : 10) : 0;
    for (const term of search.terms) {
      if (!haystack.includes(term)) return null;
      score += 2;
      if (title.startsWith(term)) score += 4;
      if (subtitle.includes(term)) score += 1;
    }
    if (item.kind === 'river') score += 0.5;
    return { item, exact: false, score };
  }).filter(Boolean);
  // Hub search text combines many trips. Require one matching member before
  // the top-ten cutoff so different trips cannot supply unrelated words.
  const rivers = new Set(hits.filter(hit => hit.item.kind === 'route').map(hit => hit.item.riverId));
  return hits.filter(({ item }) => item.kind !== 'river' || !item.riverId || rivers.has(item.riverId))
    .sort((left, right) => Number(right.exact) - Number(left.exact)
      || right.score - left.score || left.item.title.localeCompare(right.item.title))
    .slice(0, 10).map(row => row.item);
}
