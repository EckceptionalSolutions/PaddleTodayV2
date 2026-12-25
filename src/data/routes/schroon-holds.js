// The Chester recreation plan places South Horicon below Starbuckville Dam.
// USGS NHD area 167102122 intersects the old Riverbank GPX. See the
// 2026-12-25 Schroon review before changing either public itinerary.
export const southHoricon = 'schroon-river-south-horicon-starbuckville';
export const riverbank = 'schroon-river-starbuckville-riverbank';
export const schroonHolds = {
  [southHoricon]: 'South Horicon Bridge is downstream of Starbuckville Dam. The old route ran upstream and crossed land. Discard saved directions and GPX files.',
  [riverbank]: 'The old Riverbank track crosses Starbuckville Dam. Do not follow the old launch directions or GPX. A safe public launch below the dam has not been verified for this route.',
};

// Refresh only the original first-party download keys, including the alternate.
export function schroonGpxPaths(slug) {
  const path = '/api/rivers/' + slug + '/trip.gpx';
  const pair = (from, to) => path + '?' + new URLSearchParams({ putin: slug + '-' + from, takeout: slug + '-' + to });
  if (slug === southHoricon) return [path, pair('south-horicon', 'starbuckville')];
  if (slug === riverbank) return [path, pair('put-in', 'take-out'), pair('put-in', 'alternate-put-in'), pair('alternate-put-in', 'take-out')];
  return [];
}
