import { createRouteSearch, routeSearchText } from '@paddletoday/api-contract';

export function prepareSearchIndex(items) {
  return items.map(item => ({
    item,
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
  return index.map(({ item, states, haystack, title, subtitle }) => {
    if (search.state && !search.matches(haystack, states)) return null;
    let score = search.state && title === search.phrase ? (item.kind === 'river' ? 20 : 10) : 0;
    for (const term of search.terms) {
      if (!haystack.includes(term)) return null;
      score += 2;
      if (title.startsWith(term)) score += 4;
      if (subtitle.includes(term)) score += 1;
    }
    if (item.kind === 'river') score += 0.5;
    return { item, score };
  }).filter(Boolean).sort((left, right) => right.score - left.score || left.item.title.localeCompare(right.item.title))
    .slice(0, 10).map(row => row.item);
}
