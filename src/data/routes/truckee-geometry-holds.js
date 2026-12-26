// Sources and review scope in docs/access-remediation/2026-12-26-truckee.md.
/** @param {...string} crossings */
function notice(...crossings) {
  return `Discard earlier GPX files. The old track omits portage details at ${crossings.join(', ')}. Verify every exit, legal carry and relaunch before leaving shore.`;
}

export const truckeeGeometryHolds = {
  'truckee-river-cottonwood-lockwood': notice('railroad bridge above Lockwood'),
  'truckee-river-crissie-caughlin-cottonwood': notice('Glendale and Pioneer diversions'),
  'truckee-river-crissie-caughlin-lockwood': notice('Glendale and Pioneer diversions', 'railroad bridge above Lockwood'),
  'truckee-river-crystal-peak-cottonwood': notice('Washoe/Highland diversion', 'Chalk Bluff diversion', 'Glendale and Pioneer diversions'),
  'truckee-river-crystal-peak-crissie-caughlin': notice('Washoe/Highland diversion', 'Chalk Bluff diversion'),
  'truckee-river-crystal-peak-idlewild': notice('Washoe/Highland diversion', 'Chalk Bluff diversion'),
  'truckee-river-crystal-peak-lockwood': notice('Washoe/Highland diversion', 'Chalk Bluff diversion', 'Glendale and Pioneer diversions', 'railroad bridge above Lockwood'),
  'truckee-river-crystal-peak-mayberry': notice('Washoe/Highland diversion'),
  'truckee-river-crystal-peak-wingfield': notice('Washoe/Highland diversion', 'Chalk Bluff diversion'),
  'truckee-river-floriston-crystal-peak': notice('Fleish, Steamboat Canal and Verdi diversions'),
  'truckee-river-idlewild-cottonwood': notice('Glendale and Pioneer diversions'),
  'truckee-river-idlewild-lockwood': notice('Glendale and Pioneer diversions', 'railroad bridge above Lockwood'),
  'truckee-river-mayberry-cottonwood': notice('Chalk Bluff diversion', 'Glendale and Pioneer diversions'),
  'truckee-river-mayberry-crissie-caughlin': notice('Chalk Bluff diversion'),
  'truckee-river-mayberry-idlewild': notice('Chalk Bluff diversion'),
  'truckee-river-mayberry-lockwood': notice('Chalk Bluff diversion', 'Glendale and Pioneer diversions', 'railroad bridge above Lockwood'),
  'truckee-river-mayberry-wingfield': notice('Chalk Bluff diversion'),
  'truckee-river-usa-parkway-wadsworth': notice('Derby Dam (mandatory river-left portage)'),
  'truckee-river-wingfield-cottonwood': notice('Glendale and Pioneer diversions'),
  'truckee-river-wingfield-lockwood': notice('Glendale and Pioneer diversions', 'railroad bridge above Lockwood'),
};
