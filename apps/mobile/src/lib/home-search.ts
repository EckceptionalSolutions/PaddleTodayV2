import { createRouteSearch, routeSearchText, normalizeSearchText, type MobileSearchEntry } from '@paddletoday/api-contract';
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

// Ordinary ASCII fields already have the same accent, punctuation and space form as the query.
const needsNormalization = /[^\x20-\x7e]|^ | {2}| $/;
function normalizeIndexField(value: string) {
  return needsNormalization.test(value) ? normalizeSearchText(value) : value.toLowerCase();
}

function buildSearchIndex(entries: MobileSearchEntry[]) {
  const abbreviations = new Map<string, string>();
  return entries.map(entry => {
    const name = routeSearchText(entry.name);
    const reach = routeSearchText(entry.reach);
    const region = normalizeIndexField(entry.region);
    const state = normalizeIndexField(entry.state);
    let abbreviation = abbreviations.get(entry.state);
    if (abbreviation === undefined) {
      abbreviation = stateAbbreviation(entry.state).toLowerCase();
      abbreviations.set(entry.state, abbreviation);
    }
    const access = normalizeIndexField(entry.access);
    const text = routeSearchText([name, reach, region, state, access, entry.terms].join(' '));
    return { entry, name, reach, region, state, abbreviation, access, text };
  });
}

type SearchIndex = ReturnType<typeof prepareHomeSearch>;
type RankedEntry = { entry: MobileSearchEntry; rank: number };
// A new character can change a partial word into a state qualifier, or vice versa.
// Recheck the prepared rows instead of narrowing a previous query's results.
function homeRank(row: SearchIndex[number], query: string) {
  if (row.name === query) return 0;
  if (row.name.startsWith(query)) return 1;
  if (row.reach.startsWith(query)) return 2;
  if (row.region.startsWith(query) || row.state === query || row.abbreviation === query) return 3;
  return row.access.includes(query) ? 4 : 5;
}

function compareHome(a: RankedEntry, b: RankedEntry) {
  return a.rank - b.rank || b.entry.score - a.entry.score || compare(a.entry.name, b.entry.name);
}

function compareTrip(a: RankedEntry, b: RankedEntry) {
  return a.rank - b.rank || compare(a.entry.name, b.entry.name) || compare(a.entry.reach, b.entry.reach);
}

export function rankRouteSearch(index: SearchIndex, input: string, mode: 'home' | 'trips') {
  const search = createRouteSearch(input);
  if (!search.normalized) return [];
  const query = search.phrase || search.normalized;
  const top: RankedEntry[] = [];
  const matches = mode === 'home' ? new Map<string, { total: number; exact: number }>() : null;
  const order = mode === 'home' ? compareHome : compareTrip;
  for (const row of index) {
    // A complete published label can end in the take-out state on a border river.
    // Keep state filters for partial names and all other loose matches.
    const exact = row.reach === search.normalized;
    if (!exact && !search.matches(row.text, row.entry.state, row.entry.reach)) continue;
    // Count before grouping and the top-ten cutoff. A lower-ranked sibling
    // still makes the search ambiguous even when its card is never fetched.
    if (matches) {
      const counts = matches.get(row.entry.group) ?? { total: 0, exact: 0 };
      counts.total++;
      if (exact) counts.exact++;
      matches.set(row.entry.group, counts);
    }
    const rank = exact ? -1 : mode === 'home' ? homeRank(row, query)
      : row.name === query ? 0 : row.name.startsWith(query) ? 1 : row.reach.startsWith(query) ? 2 : 3;
    const candidate = { entry: row.entry, rank };
    if (top.length === 10 && order(candidate, top[9]) >= 0) continue;
    if (mode === 'home') {
      const sameRiver = top.findIndex(item => item.entry.group === row.entry.group);
      if (sameRiver >= 0) {
        if (order(candidate, top[sameRiver]) >= 0) continue;
        top.splice(sameRiver, 1);
      }
    }
    // Insert after tied entries to retain the catalog's stable ordering.
    let at = top.length;
    while (at > 0 && order(candidate, top[at - 1]) < 0) at--;
    top.splice(at, 0, candidate);
    if (top.length > 10) top.pop();
  }
  return top.map(({ entry }) => {
    const counts = matches?.get(entry.group);
    // A unique full label resolves a river even if other reaches mention both
    // landings. Identical labels on the same river still open the chooser.
    return { ...entry, onlyMatch: (counts?.exact || counts?.total) === 1 };
  });
}
