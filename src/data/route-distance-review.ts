// Reviewed exceptions from route audits. Retain raw source
// data for rechecks. Remove a hold only after verifying the exact access pair.
export const distanceReview = new Set([
  // See docs/access-remediation/2026-12-31-kuhn-slate-mileage.md.
  'wv-little-coal-donald-kuhn-waterways',
  'slate-creek-franklin-mine-st-joe',

  // See docs/access-remediation/2026-12-31-new-york-mileage.md.
  'east-branch-delaware-river-downsville-shinhopple',
  'salmon-river-pineville-compactor',
  'chemung-river-elmira-chemung',

  'russian-river-cloverdale-del-rio',
  'merrimack-river-sewalls-falls-everett-arena',
  'merrimack-river-bow-lambert-park',
  'merrimack-river-ferry-street-lambert-park',
  'merrimack-river-intervale-bow',
  'merrimack-river-intervale-lambert-park',
  'merrimack-river-sewalls-lambert-park',
  'oswegatchie-east-branch-flat-rock-edwards',
  'hudson-river-hadley-lake-luzerne',
  'grass-river-pyrites-canton',
  'salmon-river-rough-creek-yankee-fork',
  'west-fork-bruneau-rowland-indian-hot-springs',
  'kennebec-river-gardiner-bath',
  'penobscot-river-t3r11-medway',
  'androscoggin-river-hanover-mexico',
  'androscoggin-river-turner-durham',
  'saint-croix-river-calais-robbinston',
  'st-john-river-fort-kent-van-buren',
]);

// Approximate lengths of the exported river lines, rounded after measuring
// the whole trip. See docs/access-remediation/2026-12-31-missoula.md.
export const missoulaMiles = {
  'clark-fork-river-milltown-sharon': 2.5,
  'clark-fork-river-sharon-jacobs-island': 3.6,
  'clark-fork-river-jacobs-silver-park': 1.4,
  'clark-fork-river-milltown-jacobs-island': 6.1,
  'clark-fork-river-sharon-silver-park': 5,
  'clark-fork-river-milltown-silver-park': 7.5,
} as const;

// Public GPX distance between the two reviewed Lower American access points.
export const lowerAmericanMiles = {
  'american-river-sailor-bar-harrington': 10.2,
  'american-river-sailor-bar-upper-sunrise': 1.8,
  'american-river-harrington-watt': 2.5,
  'american-river-watt-howe': 1.6,
  'american-river-sailor-bar-watt': 12.8,
  'american-river-upper-sunrise-harrington': 8.4,
  'american-river-sailor-bar-howe': 14.3,
  'american-river-harrington-howe': 4.1,
  'american-river-upper-sunrise-watt': 10.9,
  'american-river-upper-sunrise-howe': 12.5,
} as const;
