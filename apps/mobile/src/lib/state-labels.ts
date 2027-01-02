import { normalizeSearchText, usStateAbbreviations } from '@paddletoday/api-contract';

// Postal codes are search aliases; full source labels remain visible in pickers.
const stateCodes = new Map(Object.entries(usStateAbbreviations).flatMap(([name, code]) => [[normalizeSearchText(name), code], [code.toLowerCase(), code]]));
stateCodes.set('district of columbia', 'DC');
stateCodes.set('dc', 'DC');

const stateNames = new Map(Object.entries(usStateAbbreviations).map(([name, code]) => [code, name]));
stateNames.set('DC', 'District of Columbia');

// Offer an explicit state scope without swallowing rivers named Colorado or Mississippi.
export function exactStateName(input: string) {
  return stateNames.get(stateCodes.get(normalizeSearchText(input)) ?? '');
}

export function stateAbbreviation(state: string) {
  return stateCodes.get(normalizeSearchText(state)) ?? state.trim();
}
