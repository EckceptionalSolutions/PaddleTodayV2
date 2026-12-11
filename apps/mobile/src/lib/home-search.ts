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

// Ordinary ASCII fields already have the same accent, punctuation and space form as the query.
const needsNormalization = /[^\x20-\x7e]|^ | {2}| $/;
function normalizeIndexField(value: string) {
  return needsNormalization.test(value) ? normalizeSearchText(value) : value.toLowerCase();
}

function buildSearchIndex(entries: MobileSearchEntry[]) {
  const abbreviations = new Map<string, string>();
  return entries.map(entry => {
    const name = normalizeIndexField(entry.name);
    const reach = normalizeIndexField(entry.reach);
    const region = normalizeIndexField(entry.region);
    const state = normalizeIndexField(entry.state);
    let abbreviation = abbreviations.get(entry.state);
    if (abbreviation === undefined) {
      abbreviation = stateAbbreviation(entry.state).toLowerCase();
      abbreviations.set(entry.state, abbreviation);
    }
    const access = normalizeIndexField(entry.access);
    const text = [name, reach, region, state, abbreviation, normalizeIndexField(entry.terms)].join(' ');
    return { entry, name, reach, region, state, abbreviation, access, text };
  });
}

type SearchIndex = ReturnType<typeof prepareHomeSearch>;
type RankedEntry = { entry: MobileSearchEntry; rank: number };
const previousSearch = new WeakMap<SearchIndex, { query: string; rows: SearchIndex }>();

function matchingRows(index: SearchIndex, query: string) {
  const previous = previousSearch.get(index);
  if (query === previous?.query) return previous.rows;
  const candidates = previous && query.startsWith(previous.query) ? previous.rows : index;
  const rows = candidates.filter(row => row.text.includes(query));
  previousSearch.set(index, { query, rows });
  return rows;
}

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
  const query = normalizeSearchText(input);
  if (!query) return [];
  const top: RankedEntry[] = [];
  const order = mode === 'home' ? compareHome : compareTrip;
  for (const row of matchingRows(index, query)) {
    const rank = mode === 'home' ? homeRank(row, query)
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
  return top.map(item => item.entry);
}
