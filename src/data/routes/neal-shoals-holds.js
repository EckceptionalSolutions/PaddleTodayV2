// See docs/access-remediation/2026-12-29-neal-shoals.md.
const arrival = 'Discard saved tracks. The old line crosses Neal Shoals Dam before reaching the access area. Do not follow it or approach the dam. Confirm a legal take-out above the dam before launching.';
const crossing = 'Discard saved tracks. The old line crosses Neal Shoals Dam without a verified portage. Do not run the dam. Confirm the upstream exit, legal carry and downstream launch away from the tailrace before starting.';
const launch = 'Discard saved tracks. The old line starts inland on a tributary below Neal Shoals Dam. The parking pin does not identify a launch. Confirm the public carry and downstream water entry away from the tailrace.';

const withdrawn = 'This itinerary was withdrawn. Discard saved tracks. The old line crosses Neal Shoals Dam and omits the required Lockhart transfer. Do not follow it.';

/** @type {Readonly<Record<string, string>>} */
export const nealShoalsGeometryHolds = {
  'broad-river-daltons-neal-shoals': withdrawn,
  'broad-river-daltons-sandy': withdrawn,
  'broad-river-daltons-shelton': withdrawn,
  'broad-river-daltons-strother': withdrawn,
  'broad-river-broad-river-landing-neal-shoals': arrival,
  'broad-river-broad-river-landing-sandy': crossing,
  'broad-river-broad-river-landing-shelton': crossing,
  'broad-river-broad-river-landing-strother': crossing,
  'broad-river-lockhart-neal-shoals': arrival,
  'broad-river-lockhart-sandy': crossing,
  'broad-river-lockhart-shelton': crossing,
  'broad-river-lockhart-strother': crossing,
  'broad-river-neal-shoals-sandy': launch,
  'broad-river-neal-shoals-shelton': launch,
  'broad-river-neal-shoals-strother': launch,
};
