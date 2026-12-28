// Review evidence and restoration criteria in docs/access-remediation/2026-12-28-bitterroot.md.
/** @param {string} issue */
function warning(issue) {
  return `Discard saved tracks. ${issue} Pins mark access areas only. Verify the current channel, hazards and legal landings before launching.`;
}

export const bitterrootGeometryHolds = {
  'bitterroot-river-hannon-wally': warning("The old line cuts across wooded bends above Wally Crawford."),
  'bitterroot-river-wally-anglers-roost': warning("The old line crosses dry land between Wally Crawford and Anglers' Roost."),
  'bitterroot-river-anglers-roost-tucker-crossing': warning("The old line passes Tucker Crossing and doubles back upstream."),
  'bitterroot-river-tucker-crossing-bell-crossing': warning("The old line leaves the visible channel near Tucker West and Bell Crossing."),
  'bitterroot-river-bell-crossing-poker-joe': warning("The old line crosses wooded land below Bell Crossing. Confirm Poker Joe is open before relying on it."),
  'bitterroot-river-poker-joe-chief-looking-glass': warning("The old line ends inland at Chief Looking Glass. Confirm Poker Joe is open before relying on it."),
  'bitterroot-river-bell-crossing-chief-looking-glass': warning("The old line cuts across land below Bell Crossing and ends inland at Chief Looking Glass."),
  'bitterroot-river-hannon-chief-looking-glass': warning("The valley map has gaps and follows unverified side channels. Check every stage separately."),
};
