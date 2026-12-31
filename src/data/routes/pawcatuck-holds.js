// See docs/access-remediation/2026-12-31-pawcatuck.md.
const bradford = 'Discard old GPX files and directions. The mileage is too short. The track omits the mandatory carry at Potter Hill Dam. Do not run the dam. The Bradford weirs and Stillman Avenue passage also need review.';
const woodville = 'Discard old GPX files and directions. The mileage is too short. The track omits the Woodville Dam carry and does not verify passage beyond Alton Pond. Do not run the dam.';

/** @type {Readonly<Record<string, string>>} */
export const pawcatuckHolds = {
  'pawcatuck-river-bradford-westerly': bradford,
  'pawcatuck-river-bradford-main-street': bradford,
  'wood-river-switch-bradford': woodville,
  'wood-river-switch-westerly': woodville + ' The downstream track also omits the Potter Hill Dam carry. Avoid the Bradford weirs and Stillman Avenue dam.',
};
