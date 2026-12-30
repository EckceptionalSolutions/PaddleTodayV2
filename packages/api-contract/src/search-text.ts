import type { TripRoute } from './trips';
import { usStateAbbreviations } from './us-state-abbreviations';

/** Normalize typing differences for matching, without changing displayed labels. */
export function normalizeSearchText(value: string): string {
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Use the same separators for queries and indexed fields, including commas and slug hyphens. */
export function routeSearchText(value: string) {
  return normalizeSearchText(value).replace(/[^a-z0-9]+/g, ' ').trim();
}

const stateCodes = new Map<string, string>();
for (const [name, code] of Object.entries(usStateAbbreviations)) {
  stateCodes.set(name.toLowerCase(), code);
  stateCodes.set(code.toLowerCase(), code);
}

function codeFor(state: string) {
  return usStateAbbreviations[state] ?? stateCodes.get(state.toLowerCase());
}

/** Match a state qualifier against metadata, never against a fragment like "ky" in "Rocky".
 * Other words can appear in different fields. Callers can prepare each row once with routeSearchText.
 */
export function createRouteSearch(input: string) {
  const normalized = routeSearchText(input);
  const words = normalized.split(' ').filter(Boolean);
  const last = words.at(-1) ?? '';
  const pair = words.slice(-2).join(' ');
  const suffix = stateCodes.has(pair) ? pair : last;
  // A state name alone can also be a river name (e.g. Colorado or Mississippi).
  // The last word of a landing label such as "Gilman Gorge put-in" isn't Indiana.
  const accessTerm = pair === 'put in' || pair === 'carry in';
  const state = !accessTerm && (words.length > 1 || last.length === 2) ? stateCodes.get(suffix) : undefined;
  if (state) {
    words.splice(-suffix.split(' ').length);
    if (words.at(-1) === 'in' && words.at(-2) !== 'put' && words.at(-2) !== 'carry') words.pop();
  }
  const phrase = words.join(' ');
  // Keep a waterway name together so "Green River" doesn't find every river with a Green Street ramp.
  const terms = phrase.match(/(?:put|carry) in\b|\S+(?: (?:river|creek|fork|lake|bayou|canal|run|brook|pond)\b)?/g) ?? [];
  function matches(text: string, location: string | readonly string[] = '') {
    if (state && !(typeof location === 'string' ? codeFor(location) === state
      : location.some(name => codeFor(name) === state))) return false;
    return terms.every(term => text.includes(term));
  }
  return { normalized, phrase, terms: words, state, matches };
}

/** Saved trip records carry a slug but no state. Resolve it from the public catalog when available. */
export function createTripSearch(input: string, entries: readonly { slug: string; state: string; region: string }[]) {
  const search = createRouteSearch(input);
  const bySlug = new Map(entries.map(entry => [entry.slug, entry]));
  return (route: TripRoute, extra = '') => {
    const info = bySlug.get(route.slug);
    const text = routeSearchText([route.name, route.putInName, route.takeOutName, extra, info?.state, info?.region].join(' '));
    return search.matches(text, info?.state);
  };
}
