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
