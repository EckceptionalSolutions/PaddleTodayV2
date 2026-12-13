// Earlier downloads kept a dated score without the gauge model. Only the
// affected guides need a new download. Never guess from the device clock.
const revisedParkGuides = new Map([
  ['chattahoochee-river-abbotts-bridge-medlock-bridge', '02334653'],
  ['chattahoochee-river-medlock-bridge-jones-bridge', '02335000'],
  ['chattahoochee-river-medlock-bridge-garrard-landing', '02335000'],
  ['chattahoochee-river-jones-bridge-chattahoochee-river-park', '02335000'],
  ['chattahoochee-river-island-ford-don-white', '02335450'],
  ['chattahoochee-river-johnson-ferry-powers-island', '02335815'],
  ['chattahoochee-river-powers-island-paces-mill', '02335815'],
]);

export function needsFlowRefresh(slug: string, zone: string | undefined): boolean {
  const station = revisedParkGuides.get(slug);
  return !!station && !(zone?.startsWith(`chattahoochee-river::usgs:${station}:discharge_cfs:`) &&
    zone.split(':').includes('recommended-max-v1'));
}
