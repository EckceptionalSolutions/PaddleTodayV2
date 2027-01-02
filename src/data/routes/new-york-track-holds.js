// See docs/access-remediation/2026-12-30-{erie-locks,new-york-endpoints}.md.
// See docs/access-remediation/2026-12-30-wilmington-dam.md.
export const wilmington = 'ausable-west-branch-wilmington-ausable-forks';
export const wilmingtonNotice = 'Discard the old GPX and directions. Do not launch at the pin above Wilmington Dam. The track crosses the spillway. Access below is unverified.';

/** @type {Readonly<Record<string, string>>} */
export const newYorkTrackHolds = {
  'erie-canal-newark-lyons': 'Discard the old GPX and directions. Stop at Abbey Park before Lock E27. The old track passes the lock and uses the wrong Widewaters pin.',
  'erie-canal-macedon-newark': 'Discard the old GPX and directions. The Widewaters pin was inland and the track does not verify passage at Lock E29.',
  'south-branch-grass-river-spruce-first-brook': 'Discard the old GPX. It follows the river through Copper Rock Falls and misses the portages. Verify each carry and the First Brook landing above Rainbow Falls before launching.',
  [wilmington]: wilmingtonNotice,
  'kinderhook-creek-east-nassau-valatie': 'Discard the old GPX. It cuts across bends from East Nassau to Valatie. Verify the channel, legal landings and carries.',
  'salmon-creek-ludlowville-cayuga-lake': 'Discard the old GPX. It starts in Ludlowville Falls whitewater and omits the carry. Avoid the pool. Skip this trip unless you verify a legal carry and launch below the falls.',
  'anthony-kill-round-lake-mechanicville': 'Discard the old GPX. It stops before the bends and drop to the Hudson. The endpoint is not a take-out. Verify the approach and access to Mechanicville City Dock.',
  'erie-canal-lyons-seneca-county-line': 'Discard the old GPX. It crosses the dam at Lock E26 in Clyde. Confirm lock passage or a legal carry with the operator.',
  'erie-canal-st-johnsville-canajoharie': 'Discard the old GPX. It crosses dams at Lock E15 and Lock E14. Confirm both passages or legal carries with the operators.',
  'erie-canal-canajoharie-fultonville': 'Discard the old GPX. It crosses the dam at Lock E13 in Yosts. Confirm entry, exit and any carry with the operator.',
  'erie-canal-fultonville-amsterdam': 'Discard the old GPX. It crosses movable dams at Lock E12 and Lock E11. Confirm both passages or legal carries with the operators.',
  'erie-canal-amsterdam-rotterdam-junction': 'Discard the old GPX. It crosses the dam at Lock E10 in Cranesville. Verify entry and a legal exit before Lock E9.',
  'erie-canal-rotterdam-junction-freemans-bridge': 'Discard the old GPX. It crosses the dam at Lock E8 in Scotia. Verify the Lock E9 launch and Lock E8 passage or legal carry.',
  'mohawk-river-freemans-bridge-lock-7': 'Discard the old GPX. It crosses Vischer Ferry dam and doubles back to Lock 7 Park. Verify a landing and approach clear of the dam.',
  'erie-canal-lock-e7-waterford-flight': 'Discard the old GPX. Straight lines skip bends and the canal approach near Crescent Dam. Confirm passage with the Canal Corporation.',
  'erie-canal-waterford-flight': 'Discard the old GPX. It skips Lock E5 and Lock E4. Confirm passage with the operator before entry. No intermediate exit past Guard Gate 2.',
};
