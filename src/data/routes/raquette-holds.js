export const baxtervilleNotice = 'Discard any saved GPX for this trip. The old track cuts through woodland and skips the carry on river left at Baxterville Rapids. Verify the exit, legal carry and re-entry before launching.';
export const piercefieldNotice = 'Discard any saved GPX for this trip. The old track cuts across land and omits the portage paths at Moody Falls and Jamestown Falls. Verify all exits, legal carries and re-entry points before launching.';

export const buttermilkNotice = 'Discard any saved GPX for this trip. The old track doubles back at Buttermilk Falls and misses the marked carry. Do not run the falls. Verify the exit, carry and re-entry before launching.';

/** @type {Readonly<Record<string, string>>} */
export const raquetteGeometryHolds = {
  'raquette-river-forked-lake-deerland': buttermilkNotice,
  'raquette-river-raymondville-massena-springs': baxtervilleNotice,
  'raquette-river-piercefield-parmenter': piercefieldNotice,
};
