// See docs/access-remediation/2026-12-26-channel-review.md.
const hammond = 'The former track crossed the Hammond diversion upstream of Blanco without a verified exit, carry and re-entry. Keep clear of the dam. Confirm legal passage and portages locally before planning this reach.';
const farmington = 'The City of Farmington marks a diversion dam between Among the Waters and Westland. The old line did not establish a safe passage or legal carry. Check the posted hazard and current access before travel. Separate tracks end at Among the Waters or start at Westland.';

export const sanJuanGeometryHolds = {
  'san-juan-river-navajo-dam-blanco': hammond,
  'san-juan-river-navajo-dam-vereda': hammond,
  'san-juan-river-navajo-dam-among-waters': hammond,
  'san-juan-river-among-waters-westland-park': farmington,
  'san-juan-river-among-waters-lions-park': farmington,
  'san-juan-river-vereda-westland-park': farmington,
  'san-juan-river-vereda-lions-park': farmington,
};
