// See docs/access-remediation/2026-12-31-cuero.md.
export const cueroNotice = 'TPWD says to paddle around dam remnants about 2.5 miles below FM 766. No exact passage or carry has been verified here. Discard the old GPX. Skip this trip if you cannot confirm a safe way around before launching.';

/** @type {Readonly<Record<string, string>>} */
export const cueroGeometryHolds = {
  'guadalupe-river-fm766-sh72': cueroNotice,
  'guadalupe-river-fm766-fm236': cueroNotice,
};
