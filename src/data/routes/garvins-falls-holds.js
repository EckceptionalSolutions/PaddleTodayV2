// Known two-endpoint itineraries only. Preserve independent trips on either side.
// The FERC license discusses portage facilities in paragraphs 85 and 86.
// https://lowimpacthydro.org/wp-content/uploads/2020/12/2007-Merrimack-River-Project-FERC-license-and-WQC.pdf
// Bypass location at 43.164722, -71.507500 from EPA station UMMP-UMMP-11.
// https://waterqualitydata-rtp-vip.epa.gov/provider/STORET/UMMP/UMMP-UMMP-11/
const garvinsFalls = 'This trip is withdrawn. The old route crosses Garvins Falls Dam without a verified take-out, transfer and relaunch. Do not follow the old line.';

export const garvinsFallsHolds = {
  'merrimack-river-sewalls-falls-ferry-street': garvinsFalls,
  'merrimack-river-everett-arena-ferry-street': garvinsFalls,
  'merrimack-river-sewalls-bow': garvinsFalls,
  'merrimack-river-boscawen-bow': garvinsFalls,
  'merrimack-river-boscawen-lambert-park': garvinsFalls,
  'merrimack-river-intervale-bow': garvinsFalls,
  'merrimack-river-intervale-lambert-park': garvinsFalls,
  'merrimack-river-sewalls-lambert-park': garvinsFalls,
};
