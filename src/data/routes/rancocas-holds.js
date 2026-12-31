// See docs/access-remediation/2026-12-31-rancocas.md.
const notice = 'Discard saved GPX files, calendar plans and directions. The Hainesport marker is on the North Branch. The public ramp is on the South Branch. Do not use the old marker as a launch or landing.';

/** @type {Readonly<Record<string, string>>} */
export const rancocasHolds = {
  'rancocas-creek-iron-works-hainesport': notice,
  'rancocas-creek-hainesport-mount-holly': notice,
};
