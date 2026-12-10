import { normalizeSearchText, type MobileSearchEntry } from '@paddletoday/api-contract';
import { stateAbbreviation } from './state-labels';

// Reuse the default locale comparator across the many comparisons within one search.
const { compare } = new Intl.Collator();
const preparedIndexes = new WeakMap<MobileSearchEntry[], ReturnType<typeof buildSearchIndex>>();

// Query data is immutable. Home and Trips can share the normalized rows until a refresh replaces them.
export function prepareHomeSearch(entries: MobileSearchEntry[]) {
  const existing = preparedIndexes.get(entries);
  if (existing) return existing;
  const prepared = buildSearchIndex(entries);
  preparedIndexes.set(entries, prepared);
  return prepared;
}

function buildSearchIndex(entries: MobileSearchEntry[]) {
  return entries.map(entry => {
    const name = normalizeSearchText(entry.name);
    const reach = normalizeSearchText(entry.reach);
    const region = normalizeSearchText(entry.region);
    const state = normalizeSearchText(entry.state);
    const abbreviation = stateAbbreviation(entry.state).toLowerCase();
    const access = normalizeSearchText(entry.access);
    const text = [name, reach, region, state, abbreviation, normalizeSearchText(entry.terms)].join(' ');
    return { entry, name, reach, region, state, abbreviation, access, text };
  });
}

export function homeSearchSlugs(index: ReturnType<typeof prepareHomeSearch>, input: string) {
  const query = normalizeSearchText(input);
  if (!query) return [];
  const matches = index.filter(row => row.text.includes(query)).map(row => {
    let rank = 5;
    if (row.name === query) rank = 0;
    else if (row.name.startsWith(query)) rank = 1;
    else if (row.reach.startsWith(query)) rank = 2;
    else if (row.region.startsWith(query) || row.state === query || row.abbreviation === query) rank = 3;
    else if (row.access.includes(query)) rank = 4;
    return { entry: row.entry, rank };
  });
  matches.sort((a, b) => a.rank - b.rank || b.entry.score - a.entry.score || compare(a.entry.name, b.entry.name));
  const groups = new Set<string>();
  const slugs: string[] = [];
  for (const { entry } of matches) {
    if (groups.has(entry.group)) continue;
    groups.add(entry.group);
    slugs.push(entry.slug);
    if (slugs.length === 10) break;
  }
  return slugs;
}

export function tripSearchSlugs(index: ReturnType<typeof prepareHomeSearch>, input: string) {
  const query = normalizeSearchText(input);
  if (!query) return [];
  const matches = index.filter(row => row.text.includes(query)).map(row => {
    const rank = row.name === query ? 0 : row.name.startsWith(query) ? 1 : row.reach.startsWith(query) ? 2 : 3;
    return { entry: row.entry, rank };
  });
  matches.sort((a, b) => a.rank - b.rank || compare(a.entry.name, b.entry.name)
    || compare(a.entry.reach, b.entry.reach));
  return matches.slice(0, 10).map(({ entry }) => entry.slug);
}
