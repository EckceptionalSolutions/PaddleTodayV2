type HoldInputs = {
  suggestions: ReadonlyArray<{ routeId: string }>;
  manual: Readonly<Record<string, string>>;
  reviewed: Readonly<Record<string, string>>;
  inventory: ReadonlyArray<{ id: string }>;
};

// Generating and auditing must interpret the same explicit review decisions.
export function expectedCoordinateHolds({ suggestions, manual, reviewed, inventory }: HoldInputs) {
  const expected = new Set([...suggestions.map(item => item.routeId), ...Object.keys(manual)]);
  const known = new Set(inventory.map(route => route.id));
  const released: string[] = [];
  for (const id of Object.keys(reviewed)) {
    if (!known.has(id)) throw new Error(`Reviewed release ${id} is not present in route inventory.`);
    if (expected.delete(id)) released.push(id);
  }
  return { expected: [...expected].sort(), released: released.sort() };
}

export function checkCoordinateHolds(expected: string[], withheld: ReadonlySet<string>, published: ReadonlySet<string>,
  endpoints: ReadonlyArray<{ routeId: string; severity: string }>) {
  const required = new Set(expected);
  const missingFromHold = expected.filter(id => !withheld.has(id));
  const staleHolds = [...withheld].filter(id => !required.has(id)).sort();
  const failed = new Set(endpoints.filter(row => row.severity === 'failure').map(row => row.routeId));
  const publishedFailures = [...failed].filter(id => published.has(id)).sort();
  const publishedHolds = [...withheld].filter(id => published.has(id)).sort();
  return {
    holdCoveragePasses: !missingFromHold.length && !staleHolds.length && !publishedHolds.length && !publishedFailures.length,
    missingFromHold, staleHolds, publishedHolds, publishedFailures,
    failedRouteCount: failed.size,
    failedRoutesWithheld: [...failed].filter(id => withheld.has(id)).length,
  };
}
