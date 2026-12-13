// BLM maps J3 and B1 place Indian Hot Springs by the Jarbidge confluence,
// south of Cave Rapid (42°20′47″ N). The stored 42.58055 N pin is over
// 25 km north even of that downstream reference. Preserve it for audit only.
// The map marks private land. Do not infer a replacement landing from it.
// https://www.blm.gov/sites/default/files/documents/files/Media-Center_Public-Room_Idaho_Bruneau-Jarbidge-Owyhee_BoaterGuide.pdf#page=71
// https://www.recreation.gov/gateways/14977
export const westForkSlug = 'west-fork-bruneau-rowland-indian-hot-springs';
export const bruneauHolds = {
  [westForkSlug]: 'This West Fork Bruneau trip is withdrawn. The old take-out marker is far downstream of Indian Hot Springs. Do not follow the saved line or directions. Both landings need verification.',
};

// Freeze the two previously published URL keys, even if access names change.
const gpx = '/api/rivers/' + westForkSlug + '/trip.gpx';
export const westForkGpxPaths = [gpx, gpx + '?' + new URLSearchParams({
  putin: westForkSlug + '-1-rowland-nevada-road-access',
  takeout: westForkSlug + '-2-indian-hot-springs-take-out',
})];
