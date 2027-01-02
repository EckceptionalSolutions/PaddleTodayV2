import { dryCanyon, gilaBoxRoute } from '../../../../src/data/routes/gila-box-review.js';
import { brushyRoute, redBudBridge } from '../../../../src/data/routes/brushy-creek-hold.js';
import { burnettLanding, paragonRoute } from '../../../../src/data/routes/white-river-hold.js';
import { bibbys, germanys, horseshoe, petersIsland, jayBird } from '../../../../src/data/tallapoosa-access';
import { franklin, boscawen, intervale, riverland, sewall, everett } from '../../../../src/data/merrimack-access';
import { fifeBrook, zoarPicnic, shunpike, eastCharlemont } from '../../../../src/data/deerfield-access';
import { routeOutlineNotice as offlineOutlineNotice } from './route-outline';
import { isChannelRevision } from '@paddletoday/api-contract/gpx-downloads';
import { boundedPaddleTimeHours, publishedMiles, segmentPaddleMinutes } from '@paddletoday/api-contract';
import { coordinateWithheldRouteSlugs } from '../../../../src/data/generated/withheld-route-slugs';
import { distanceReview, lowerAmericanMiles, missoulaMiles } from '../../../../src/data/route-distance-review';
import { plum, fallCityPark, neal, toltBoatLaunch } from '../../../../src/data/snoqualmie-access';
import { fullRouteOnly, mileageExceptions, navigationWaypoints } from './offline-access.generated';
import type { OfflineTrip } from './offline-trips';
import type { TripDraftTarget } from './trip-drafts';

const withheld = new Set<string>(coordinateWithheldRouteSlugs);
const bases = new Map(mileageExceptions);
// These two-landing trips kept their access IDs when the mileage changed.
const revisedMiles = new Map<string, number>([
  ['clinch-river-blackford-pucketts-hole', 8.9],
  ['south-branch-grass-river-spruce-first-brook', 7.9],
  ['yampa-river-juniper-canyon-maybell-bridge', 6],
  ['chenango-river-greene-chenango-forks', 16],
  ['chenango-river-chenango-forks-port-crane', 5.6],
  ['kennebec-river-sidney-augusta', 9.1],
  ['kennebec-river-waterville-augusta', 17.1],
  ['kennebec-river-augusta-gardiner', 6.6],
  ['kennebec-river-augusta-hallowell', 2.4],
  ['kennebec-river-augusta-chelsea', 2.9],
  ['delaware-river-port-jervis-milford', 9.1],
  ['north-branch-au-sable-lovells-kelloggs', 11.3],
  ['esopus-creek-mount-marion-saugerties', 3],
  ...Object.entries(missoulaMiles),
  ...Object.entries(lowerAmericanMiles),
]);
// Former packets used the last intermediate landing as the finish. Check
// only segments ending at the real take-out, preserving shorter upstream trips.
const revisedFinishes = new Map<string, { miles: number; stops: Record<string, number> }>([
  ['little-fork-river-fiedler-lofgren-park', { miles: 23.8, stops: { devereaux: 7.7 } }],
  ['little-fork-river-dentaybow-devereaux', { miles: 20.8, stops: { fiedler: 13.1 } }],
  ['little-fork-river-highway-73-silverdale', { miles: 26.9, stops: { samuelson: 22.8 } }],
  ['loup-river-monroe-adm-access', { miles: 20.5, stops: { 'columbus-hotel-side-finish': 16 } }],
  ['st-louis-river-forbes-toivola', { miles: 31.7, stops: { 'st-louis-zim': 12.9 } }],
  ['vermilion-river-dam-county-road-24', { miles: 13.8, stops: { 'vermilion-shively-access': 0.7, 'twomile-creek-access': 5.5 } }],
]);
const sections = new Map<string, typeof fullRouteOnly[number]>(fullRouteOnly.map(row => [row[0], row]));
export type OfflineReview = 'withdrawn' | 'pair' | 'landing' | 'distance' | 'section' | 'waypoint';

function reviewedReach(a: typeof plum, b: typeof plum, miles: number) {
  return { start: a.name, end: b.name, pins: [a.latitude, a.longitude, b.latitude, b.longitude], miles };
}

// The previous 11-mile itineraries used the same IDs AND coordinates.
// Check the revised access names and measurements as well as the pins.
const corrected = new Map<string, {
  start: string; end: string; pins: number[]; miles: number; distanceLabel?: string;
}>([
  ['south-sandy-creek-route-95-route-11', {
    start: 'County Route 95 (Diamond Road) bridge area', end: 'US 11 bridge area on South Sandy Creek',
    pins: [43.787683, -75.89488, 43.774526, -76.036739], miles: 12,
  }],
  ['broad-river-us281-us172', {
    start: 'GA 281 bridge area on the Broad River', end: 'GA 172 bridge area on the Broad River',
    pins: [34.181834421871585, -83.14652526139137, 34.1569, -83.0834], miles: 5.6,
  }],
  ['ausable-east-branch-keene-upper-jay', {
    start: 'Lake Placid-published Keene East Branch access pin', end: 'Lake Placid-published Upper Jay East Branch access pin',
    pins: [44.27899, -73.79001, 44.33499, -73.77491], miles: 4.8,
    distanceLabel: 'About 4.8 mapped river miles between pins',
  }],
  ['ausable-east-branch-hulls-falls-keene', {
    start: 'Lake Placid-published Hulls Falls Road East Branch Ausable access pin', end: 'Lake Placid-published Keene East Branch Ausable access pin',
    pins: [44.2346, -73.794, 44.27899, -73.79001], miles: 3.7,
    distanceLabel: 'About 3.7 river miles from the bridge area to Keene',
  }],
  ['tallapoosa-river-bibbys-germanys-ferry', reviewedReach(bibbys, germanys, 8.3)],
  ['tallapoosa-river-germanys-horseshoe-bend', reviewedReach(germanys, horseshoe, 9.5)],
  ['tallapoosa-river-horseshoe-bend-jay-bird', reviewedReach(horseshoe, jayBird, 5.8)],
  ['tallapoosa-river-peters-island-jay-bird', reviewedReach(petersIsland, jayBird, 4.7)],
  ['tallapoosa-river-bibbys-horseshoe-bend', reviewedReach(bibbys, horseshoe, 17.8)],
  ['tallapoosa-river-germanys-jay-bird', reviewedReach(germanys, jayBird, 15.3)],
  ['tallapoosa-river-bibbys-jay-bird', reviewedReach(bibbys, jayBird, 23.6)],
  ['merrimack-river-franklin-boscawen', reviewedReach(franklin, boscawen, 6.4)],
  ['merrimack-river-boscawen-intervale', reviewedReach(boscawen, intervale, 1.1)],
  ['merrimack-river-intervale-riverland', reviewedReach(intervale, riverland, 8.1)],
  ['merrimack-river-boscawen-riverland', reviewedReach(boscawen, riverland, 9.1)],
  ['merrimack-river-intervale-sewalls-falls', reviewedReach(intervale, sewall, 10.8)],
  ['merrimack-river-boscawen-sewalls-falls', reviewedReach(boscawen, sewall, 11.8)],
  ['merrimack-river-franklin-sewalls-falls', reviewedReach(franklin, sewall, 18.2)],
  ['merrimack-river-franklin-everett-arena', reviewedReach(franklin, everett, 25.4)],
  ['merrimack-river-boscawen-everett-arena', reviewedReach(boscawen, everett, 19)],
  ['deerfield-river-zoar-picnic-shunpike', reviewedReach(zoarPicnic, shunpike, 3.5)],
  ['deerfield-river-shunpike-east-charlemont', reviewedReach(shunpike, eastCharlemont, 8.5)],
  ['deerfield-river-zoar-picnic-east-charlemont', reviewedReach(zoarPicnic, eastCharlemont, 12)],
  ['deerfield-river-fife-brook-zoar-picnic', reviewedReach(fifeBrook, zoarPicnic, 5.5)],
  ['deerfield-river-fife-brook-shunpike', reviewedReach(fifeBrook, shunpike, 9)],
  ['deerfield-river-fife-brook-east-charlemont', reviewedReach(fifeBrook, eastCharlemont, 17.5)],
  ['snoqualmie-river-plum-fall-city', reviewedReach(plum, fallCityPark, 3.2)],
  ['snoqualmie-river-fall-city-neal', reviewedReach(fallCityPark, neal, 3)],
  ['snoqualmie-river-plum-neal', reviewedReach(plum, neal, 6.2)],
  ['snoqualmie-river-fall-city-tolt', reviewedReach(fallCityPark, toltBoatLaunch, 10.5)],
  ['snoqualmie-river-plum-tolt', reviewedReach(plum, toltBoatLaunch, 13.7)],
  ['snoqualmie-river-neal-tolt', reviewedReach(neal, toltBoatLaunch, 7.5)],
  ['gunnison-river-almont-north-bridge', { start: 'Almont access', end: 'Shady Island River Park boat ramps',
    distanceLabel: 'Approximately 8 river miles from Almont to Shady Island River Park',
    pins: [38.663285834603855, -106.84742186733735, 38.583125, -106.92014], miles: 8 }],
  [brushyRoute, { start: 'Chisholm Trail Crossing Park', end: redBudBridge.name,
    pins: [30.51307, -97.68939, redBudBridge.latitude, redBudBridge.longitude], miles: 5.7 }],
  [paragonRoute, { start: 'Henderson Ford Public Access', end: burnettLanding.name,
    pins: [39.49870436, -86.35706695, burnettLanding.latitude, burnettLanding.longitude], miles: 23.5 }],
  ['milwaukee-river-lime-kiln-village-park', { start: 'Lime Kiln Park canoe ramp', end: 'Thiensville Village Park boat ramp above the dam',
    pins: [43.30534, -87.95358, 43.23106, -87.97861], miles: 10 }],
  ['winnebago-river-fertile-mason-city', { start: 'Fertile Mill Park natural access / William Rhodes Island Park below-dam area',
    end: 'East Park Access, Mason City', pins: [43.263450373072416, -93.4209717300344, 43.156164, -93.183519], miles: 19.4,
    distanceLabel: 'About 19.4 river miles excluding carries' }],
  ['pigeon-river-hemlock-crossing-sheldon-landing', { start: 'Hemlock Crossing County Park public kayak/canoe launch',
    end: 'Sheldon Landing public boat launches, Crab Drive', pins: [42.91593, -86.14705, 42.90312, -86.19612], miles: 3.8 }],
  ['north-raccoon-river-eureka-henderson', { start: 'Eureka Bridge concrete boat-ramp access area',
    end: 'Henderson Park Access', pins: [42.01347, -94.43156, 41.98815286189902, -94.37393104079106], miles: 4.5 }],
  ['mississippi-river-lum-park-kiwanis', { start: 'Rice Lake / Lum Park Public Water Access Site',
    end: 'Mississippi River, Kiwanis Park Public Water Access Site',
    pins: [46.3708379856475, -94.16598052360733, 46.346546055567686, -94.20722309254398], miles: 5,
    distanceLabel: 'About 5 mi with a required dam portage' }],
  ['colorado-river-fm960-hollywood-bottom', { start: 'FM 960 Bridge', end: 'Hollywood Bottom Park',
    pins: [29.335611, -96.197889, 29.161611, -96.042861], miles: 24,
    distanceLabel: 'About 24 river miles with a required portage at Lane City Dam' }],
  ['penobscot-river-lincoln-howland', { start: 'South Lincoln Boat Launch', end: 'Howland Boat Launch at Tannery Park',
    pins: [45.34172, -68.56991, 45.236493, -68.653777], miles: 9.6,
    distanceLabel: '9.6 river-mile span including a mandatory portage' }],
  ['cahaba-river-old-overton-highway-280', { start: 'Old Overton Road canoe launch', end: 'US Highway 280 Blueway access reference above the dam',
    pins: [33.485112, -86.701893, 33.43202, -86.713973], miles: 6.5 }],
  ['penobscot-river-winn-lincoln', { start: 'Winn Boat Launch', end: 'South Lincoln Boat Launch',
    pins: [45.46761, -68.39326, 45.34172, -68.56991], miles: 13 }],
  ['penobscot-river-eddington-orrington', { start: 'Eddington Boat Launch', end: 'South Orrington Boat Launch',
    pins: [44.8433, -68.696, 44.69094, -68.81878], miles: 15.8 }],
]);

// These two routes previously placed the landing at Station Rapids. Check
// the shared endpoint even when the stored access ID did not change.
const winneboujou = new Map<string, 'putIn' | 'takeOut'>([
  ['bois-brule-river-stones-winneboujou', 'takeOut'],
  ['bois-brule-river-winneboujou-bois-brule', 'putIn'],
]);

export { offlineOutlineNotice };

// Keep the stored missing marker readable by older app versions. An intentional
// hold is not a failed download and cannot be resolved by retrying.
export function missingOfflineDetails(packet: Pick<OfflineTrip, 'target' | 'missing'>) {
  return offlineOutlineNotice(packet.target.routeSlug)
    ? packet.missing.filter(item => item !== 'Route geometry') : packet.missing;
}

const canal = 'old-erie-canal-cedar-bay-chittenango-landing';
const newLines = new Set([canal, 'north-branch-saranac-river-north-branch-road-out-and-back', 'taylor-river-five-mile-almont',
  'lynches-river-indigo-wicklow']);
// These coastal trips retained the same landing IDs and coordinates.
const tidalMiles = new Map([
  ['janes-island-short-trail-loop', 1.6],
  ['janes-island-yellow-trail-loop', 2.8],
  ['janes-island-blue-trail-loop', 3.1],
  ['janes-island-black-trail-loop', 4.7],
  ['janes-island-red-trail-loop', 5.1],
  ['janes-island-green-trail-loop', 6.5],
  ['janes-island-brown-trail-loop', 12.8],
  ['tilghman-bay-hundred-bayshore-lowes-wharf', 2.9],
  ['tilghman-bay-hundred-lowes-cabin-cove-loop', 1.5],
  ['tilghman-bay-hundred-claiborne-tilghman-creek', 5.5],
  ['tilghman-bay-hundred-claiborne-wades-point-loop', 2.6],
  ['tilghman-bay-hundred-black-walnut-cove-loop', 2.9],
  ['tilghman-bay-hundred-balls-creek-loop', 3.2],
]);

const requiresNewLine = (slug: string) => newLines.has(slug) || isChannelRevision(slug);
const canalPins = new Map([
  [canal + '-put-in', [43.043634, -76.035142]],
  [canal + '-poolsbrook', [43.073658, -75.921695]],
  [canal + '-take-out', [43.059839, -75.871720]],
]);

export const needsLandingCheck = (slug: string) => slug === gilaBoxRoute || corrected.has(slug) || winneboujou.has(slug) || requiresNewLine(slug);

export function offlineReview(target: TripDraftTarget, packet?: Pick<OfflineTrip, 'putIn' | 'takeOut' | 'segment'> & { facts?: OfflineTrip['facts']; geometry?: OfflineTrip['geometry'] }): OfflineReview | undefined {
  const { routeSlug, putInId, takeOutId } = target;
  if (routeSlug === 'erie-canal-newark-lyons') {
    if (putInId === routeSlug + '-put-in' || takeOutId === routeSlug + '-take-out') return 'landing';
    // Saved Port of Newark to Abbey Park plans can retain the old shuttle beyond E27.
    if (packet && takeOutId === routeSlug + '-abbey') {
      const distance = packet.facts?.find(f => f.label === 'Full route distance')?.text;
      const miles = putInId === routeSlug + '-port' ? 5.4 : 7.5;
      if ((distance && /\b7\.2\b|Southside/i.test(distance)) ||
        (packet.segment?.distanceMiles != null && packet.segment.distanceMiles !== miles)) return 'landing';
    }
  }
  if (routeSlug === 'erie-canal-macedon-newark' && takeOutId === routeSlug + '-take-out') return 'landing';
  if (routeSlug === 'deerfield-river-wilcox-hollow-stillwater' &&
    [putInId, takeOutId].includes(routeSlug + '-portage')) return 'landing';
  if (withheld.has(routeSlug)) return 'withdrawn';
  if (navigationWaypoints.some(([slug, id]) => slug === routeSlug && (putInId === id || takeOutId === id))) return 'waypoint';
  const section = sections.get(routeSlug);
  if (section && (putInId !== section[1] || takeOutId !== section[2])) return section[3] ? 'section' : 'pair';
  // A saved outline may predate the replacement even if both landing IDs still match.
  if (requiresNewLine(routeSlug)) {
    const sourcePrefix = routeSlug.startsWith('minnesota-river-') ? 'Minnesota DNR State Water Trails - '
      : routeSlug.startsWith('braddock-bay-') ? 'NYS imagery and access review - ' : 'USGS NHD and access review - ';
    if (!packet || ((packet.geometry || packet.segment?.geometry) &&
      !packet.geometry?.source?.startsWith(sourcePrefix))) return 'landing';
    if (routeSlug.startsWith('american-river-') && routeSlug.includes('upper-sunrise')) {
      const ramp = routeSlug.endsWith('upper-sunrise') ? packet.takeOut : packet.putIn;
      if (ramp.latitude !== 38.63634 || ramp.longitude !== -121.26417) return 'landing';
    }
    if (routeSlug.startsWith('braddock-bay-') &&
      [packet.putIn, packet.takeOut].some(p => p.latitude !== 43.30637 || p.longitude !== -77.70809)) return 'landing';
    if (routeSlug === 'wapsipinicon-river-independence-quasqueton' && [packet.putIn, packet.takeOut].some(p =>
      (p.id === 'knotts-landing-independence' && (p.latitude !== 42.45869 || p.longitude !== -91.89136)) ||
      (p.id === 'quasqueton-campground-access' && (p.latitude !== 42.39547 || p.longitude !== -91.7636)))) return 'landing';
    if (routeSlug === 'hudson-river-thurman-station-hadley') {
      const saved = packet.facts?.find(f => f.label === 'Full route distance');
      if (saved && publishedMiles(saved.text) !== 14.1) return 'landing';
    }
    const miles = tidalMiles.get(routeSlug);
    if (miles !== undefined) {
      const saved = packet.facts?.find(f => f.label === 'Full route distance');
      if ((saved && publishedMiles(saved.text.split(/ (?:one way|round trip) /)[0]) !== miles) ||
        (packet.segment?.distanceMiles != null && packet.segment.distanceMiles !== miles)) return 'landing';
    }
    if (routeSlug === 'san-miguel-river-down-valley-specie-creek' &&
      (packet.putIn.latitude !== 37.9969225 || packet.putIn.longitude !== -108.0345663 ||
       packet.takeOut.latitude !== 38.0310321 || packet.takeOut.longitude !== -108.1132574)) return 'landing';
    if (routeSlug === 'san-miguel-river-specie-beaver' &&
      (packet.putIn.latitude !== 38.0310321 || packet.putIn.longitude !== -108.1132574 ||
       packet.takeOut.latitude !== 38.1078839 || packet.takeOut.longitude !== -108.1872577)) return 'landing';
    if (routeSlug === 'roaring-fork-basalt-carbondale' &&
      (packet.putIn.latitude !== 39.36066 || packet.putIn.longitude !== -107.027976 ||
       packet.takeOut.latitude !== 39.41490657 || packet.takeOut.longitude !== -107.22222269)) return 'landing';
    if (routeSlug.startsWith('jacks-fork-river-') && [packet.putIn, packet.takeOut].some(p =>
      p.longitude === -91.664061 || p.longitude === -91.5018 || p.longitude === -91.4499)) return 'landing';
    if (routeSlug === canal) {
      for (const point of [packet.putIn, packet.takeOut]) {
        const pin = canalPins.get(point.id);
        if (!pin || point.latitude !== pin[0] || point.longitude !== pin[1]) return 'landing';
      }
    }
  }
  const side = winneboujou.get(routeSlug);
  if (side) {
    const point = packet?.[side];
    if (point?.latitude !== 46.51654 || point.longitude !== -91.60344) return 'landing';
  }
  if (routeSlug === 'merrimack-river-sewalls-falls-everett-arena' && packet?.putIn.latitude !== sewall.latitude) return 'landing';
  // This trip retained its landing IDs and mileage when the inland pin moved.
  if (routeSlug === gilaBoxRoute && (packet?.takeOut.latitude !== dryCanyon.latitude ||
    packet.takeOut.longitude !== dryCanyon.longitude)) return 'landing';
  const current = corrected.get(routeSlug);
  if (current) {
    const { pins, start, end, miles } = current;
    if (!packet || packet.putIn.name !== start || packet.takeOut.name !== end ||
      packet.putIn.latitude !== pins[0] || packet.putIn.longitude !== pins[1] ||
      packet.takeOut.latitude !== pins[2] || packet.takeOut.longitude !== pins[3]) return 'landing';
    const saved = packet.facts?.find(f => f.label === 'Full route distance');
    // Plum to Neal retained both pins. Only the mileage distinguishes old exported outlines.
    if (routeSlug === 'snoqualmie-river-plum-neal' && packet.facts && !saved && packet.segment?.distanceMiles == null) return 'landing';
    if (offlineOutlineNotice(routeSlug) && packet.facts && !saved) return 'landing';
    if ((saved && (current.distanceLabel ? saved.text !== current.distanceLabel : publishedMiles(saved.text) !== miles)) ||
      (packet.segment?.distanceMiles != null && packet.segment.distanceMiles !== miles)) return 'landing';
  }
  // The three West Branch landings kept their IDs when the river miles changed.
  if (routeSlug === 'west-branch-delaware-river-delhi-walton' && packet) {
    const saved = packet.facts?.find(f => f.label === 'Full route distance');
    const hamden = routeSlug + '-hamden';
    const miles = takeOutId === hamden ? 8.4 : putInId === hamden ? 8.5 : 16.9;
    if ((saved && publishedMiles(saved.text) !== 16.9) ||
      (packet.segment?.distanceMiles != null && packet.segment.distanceMiles !== miles)) return 'distance';
  }
  const finish = revisedFinishes.get(routeSlug);
  if (finish && packet?.segment && !Object.hasOwn(finish.stops, takeOutId ?? packet.takeOut.id)) {
    const start = finish.stops[putInId ?? packet.putIn.id] ?? 0;
    if (packet.segment.distanceMiles !== Number((finish.miles - start).toFixed(1))) return 'distance';
  }
  const miles = revisedMiles.get(routeSlug);
  if (miles !== undefined && packet) {
    const saved = packet.facts?.find(f => f.label === 'Full route distance');
    if ((saved && publishedMiles(saved.text) !== miles) ||
      (packet.segment?.distanceMiles != null && packet.segment.distanceMiles !== miles)) return 'distance';
  }
  if (distanceReview.has(routeSlug)) return 'distance';
}

export function notesOnly(review?: OfflineReview) {
  return review === 'waypoint' || review === 'withdrawn' || review === 'pair' || review === 'landing';
}

export const reviewTitle = {
  section: 'Unverified section',
  waypoint: 'Navigation landmark only',
  withdrawn: 'Route withdrawn',
  pair: 'Unverified access pair',
  landing: 'Route details changed',
  distance: 'Distance and paddle time under review',
};

export const reviewMessage = {
  section: 'The map and route notes describe the full route. Verify the connection between these access points before planning this section.',
  waypoint: 'A selected point is a landmark on the water. Choose a public landing before using this plan.',
  withdrawn: 'PaddleToday removed this itinerary from the route catalog. Choose another route before using this plan.',
  pair: 'PaddleToday cannot confirm a continuous route between these landings. Choose a verified pair before using this plan.',
  landing: 'The access description or mileage has changed. Review the updated access points and download the route again.',
  distance: 'The listed mileage conflicts with the mapped endpoints. Verify distance and timing before using this plan.',
};

// Apply the bundled catalog to every public read. Preserve the original
// storage revision so a note edit cannot silently rewrite historical evidence.
export function reviewOfflineTrip(packet: OfflineTrip): OfflineTrip {
  const review = offlineReview(packet.target, packet);
  const result = { ...packet, review };
  if (notesOnly(review)) {
    return { ...result, geometry: null, segment: undefined, facts: [], conditions: undefined };
  }
  if (offlineOutlineNotice(packet.target.routeSlug)) {
    result.geometry = null;
    result.missing = missingOfflineDetails(packet);
    if (packet.segment) result.segment = { ...packet.segment, geometry: null,
      missing: packet.segment.missing.filter(item => item !== 'Selected segment geometry') };
  }
  const section = review === 'section';
  const held = review === 'distance';
  if (held) {
    result.facts = packet.facts.filter(f => ['Safety notes', 'Watch for', 'Access caveats', 'Permits'].includes(f.label));
  }
  const duration = packet.facts.find(f => f.label === 'Full route paddle time')?.text;
  const segment = result.segment;
  if (!segment) return result;
  const hours = boundedPaddleTimeHours(duration);
  // Older versions clamped short sections to 30 minutes and rounded the upper
  // bound down. Use access mileage when the display label is insufficient.
  const basis = bases.get(packet.target.routeSlug);
  const miles = basis === undefined ? publishedMiles(packet.facts.find(f => f.label === 'Full route distance')?.text) : basis;
  const unmeasured = basis === null;
  const minutes = held || section || unmeasured || !hours || !segment.distanceMiles || !segment.estimatedPaddleMinutes
    ? null : segment.timeBasis === 'access-miles' ? segment.estimatedPaddleMinutes
    : miles ? segmentPaddleMinutes(hours, miles, segment.distanceMiles) : null;
  if (minutes) {
    result.segment = { ...segment, estimatedPaddleMinutes: minutes };
  } else if (held || section || unmeasured || segment.estimatedPaddleMinutes) {
    const missing = new Set(segment.missing);
    if (section) missing.add('Selected segment geometry');
    if (held || section || unmeasured) missing.add('Selected segment distance');
    missing.add('Selected segment time estimate');
    result.segment = { ...segment, geometry: section ? null : segment.geometry,
      distanceMiles: held || section || unmeasured ? null : segment.distanceMiles,
      estimatedPaddleMinutes: null, missing: [...missing] };
  }
  return result;
}
