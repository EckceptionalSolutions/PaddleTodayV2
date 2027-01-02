// See docs/access-remediation/2027-01-02-mirabel.md. Keep the independent reaches on either side.
const landing = 'Discard the old GPX and directions. The Mirabel Park pin marks Mirabel Dam. Do not launch or land there. A public landing clear of the dam has not been verified.';
const crossing = 'Discard the old GPX and directions. This trip crosses Mirabel Dam without a verified exit, portage and re-entry. Do not follow the line or approach the dam.';

/** @type {Readonly<Record<string, string>>} */
export const mirabelHolds = {
  'russian-river-healdsburg-mirabel': landing,
  'russian-river-wohler-mirabel': landing,
  'russian-river-mirabel-steelhead': landing,
  'russian-river-mirabel-sunset': landing,
  'russian-river-mirabel-forestville': landing,
  'russian-river-mirabel-guerneville': landing,
  'russian-river-healdsburg-steelhead': crossing,
  'russian-river-healdsburg-sunset': crossing,
  'russian-river-healdsburg-forestville': crossing,
  'russian-river-healdsburg-guerneville': crossing,
  'russian-river-wohler-steelhead': crossing,
  'russian-river-wohler-sunset': crossing,
  'russian-river-wohler-forestville': crossing,
  'russian-river-wohler-guerneville': crossing,
  'russian-river-healdsburg-monte-rio-planning': crossing,
  'russian-river-alexander-monte-rio': crossing,
  'russian-river-del-rio-monte-rio': crossing,
  'russian-river-asti-monte-rio': crossing,
  'russian-river-cloverdale-monte-rio': crossing,
};
