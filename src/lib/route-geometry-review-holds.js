import { newYorkTrackHolds } from '../data/routes/new-york-track-holds.js';
import { gilaBoxRoute, gilaBoxNotice } from '../data/routes/gila-box-review.js';
import { caveFallsRoute, caveFallsNotice } from '../data/routes/cave-falls-review.js';
import { lowerDelawareHolds } from '../data/routes/lower-delaware-review.js';
import { northBranchPotomacHolds } from '../data/routes/north-branch-potomac-review.js';
import { raquetteGeometryHolds } from '../data/routes/raquette-holds.js';
import { nealShoalsGeometryHolds } from '../data/routes/neal-shoals-holds.js';
import { hullsFallsRoute, hullsFallsNotice } from '../data/routes/hulls-falls-hold.js';
import { eaglevilleThroughRoute, eaglevilleNotice } from '../data/routes/eagleville-dam.js';
import { bitterrootGeometryHolds } from '../data/routes/bitterroot-holds.js';
import { brushyNotice, brushyRoute } from '../data/routes/brushy-creek-hold.js';
import { paragonNotice, paragonRoute } from '../data/routes/white-river-hold.js';
import { greatMillsNotice, greatMillsRoute } from '../data/routes/great-mills-hold.js';
import { laneCityNotice, laneCityRoute } from '../data/routes/lane-city-dam.js';
import { merrimackGeometryHolds } from '../data/routes/merrimack-geometry-holds.js';
import { oswegatchieGeometryHolds } from '../data/routes/oswegatchie-geometry-holds.js';
import { deerfieldGeometryHolds } from '../data/routes/deerfield-geometry-holds.js';
import { truckeeGeometryHolds } from '../data/routes/truckee-geometry-holds.js';
import { crystalRiverGeometryHold } from '../data/routes/crystal-river-geometry-hold.js';
import { sanJuanGeometryHolds } from '../data/routes/san-juan-geometry-holds.js';
import { forestport, forestportNotice, blackRiverCanyon, glenParkNotice } from '../data/routes/black-river-holds.js';
import { hadley, hadleyNotice } from '../data/routes/hadley-hold.js';
import { ridgway, ridgwayNotice } from '../data/routes/ridgway-hold.js';
import { middleville, middlevilleNotice } from '../data/routes/middleville-hold.js';
import { pascagoulaBridgeHolds } from '../data/routes/pascagoula-holds.js';
import { schroonHolds } from '../data/routes/schroon-holds.js';
import { roughCreekHolds } from '../data/routes/rough-creek-holds.js';
import { bruneauHolds } from '../data/routes/bruneau-holds.js';
import { garvinsFallsHolds } from '../data/routes/garvins-falls-holds.js';

export const thiensvilleSlug = 'milwaukee-river-thiensville-badger-meter';

export const routeGeometryReviewHolds = new Map([
  [hullsFallsRoute, hullsFallsNotice],
  [eaglevilleThroughRoute, eaglevilleNotice],
  [gilaBoxRoute, gilaBoxNotice],
  [caveFallsRoute, caveFallsNotice],
  ...Object.entries(newYorkTrackHolds),
  ...Object.entries(lowerDelawareHolds),
  ...Object.entries(northBranchPotomacHolds),
  ...Object.entries(raquetteGeometryHolds),
  ...Object.entries(nealShoalsGeometryHolds),
  ...Object.entries(bitterrootGeometryHolds),
  [brushyRoute, brushyNotice],
  [paragonRoute, paragonNotice],
  [greatMillsRoute, greatMillsNotice],
  [laneCityRoute, laneCityNotice],
  ...Object.entries(sanJuanGeometryHolds),
  ...Object.entries(crystalRiverGeometryHold),
  ...Object.entries(merrimackGeometryHolds),
  ...Object.entries(oswegatchieGeometryHolds),
  ...Object.entries(deerfieldGeometryHolds),
  ...Object.entries(truckeeGeometryHolds),
  ['gunnison-river-almont-north-bridge', 'Discard earlier GPX files and directions. Launch at Almont on river right below the confluence. Scout the Shady Island River Park ramps on river right before North Bridge. The old line misses the current approach and the bridge is not the landing.'],
  ['north-raccoon-river-eureka-henderson', 'Discard the old GPX and saved directions. The old Eureka Bridge pin was west of the ramp, and the track crossed the rock dam above Henderson Park without showing where to get out. Check both accesses and a legal exit above the dam before launching.'],
  ['mississippi-river-lum-park-kiwanis', 'Do not follow the old GPX or route line. It misses the mandatory river-right portage around Potlatch Dam. Discard saved copies. Confirm the signed landing, carry and relaunch before leaving Lum Park.'],
  ['west-fork-trinity-river-panther-island-handley-ederville', 'Do not follow the old route line or GPX. It omits mandatory dam portages between Panther Island and Handley. Check the Trinity Coalition map before launch.'],
  ...Object.entries(pascagoulaBridgeHolds),
  [forestport, forestportNotice],
  [blackRiverCanyon, glenParkNotice],
  [hadley, hadleyNotice],
  [ridgway, ridgwayNotice],
  [middleville, middlevilleNotice],
  ...Object.entries(schroonHolds),
  ...Object.entries(roughCreekHolds),
  ...Object.entries(bruneauHolds),
  ...Object.entries(garvinsFallsHolds),
  // Removed from the catalog assets, but older deployments can still serve these flowlines.
  ['jump-south-fork-little-falls-big-falls', 'The old track does not confirm a landing at Big Falls. Do not follow it. The route outline and GPX are unavailable.'],
  ['big-fork-river-highway-1-highway-6-south', 'The old track does not show the complete Muldoon and Little American Falls portages. Do not follow it. The route outline and GPX are unavailable.'],
  ['brule-river-sauna-bath-highway-61', 'The old track does not show a verified portage around Devil’s Kettle. Do not follow it. The route outline and GPX are unavailable.'],
  ['pigeon-river-old-highway-61-highway-61', 'The old track does not show a verified portage around High Falls. Do not follow it. The route outline and GPX are unavailable.'],
  ['androscoggin-river-hanover-mexico', 'This trip is withdrawn. The old line omits required transfers at Rumford Falls. Do not follow the old route.'],
  ['androscoggin-river-mexico-rumford', 'This trip is withdrawn. The old line omits required transfers at Rumford Falls. Do not follow the old route.'],
  ['androscoggin-river-turner-durham', 'This trip is withdrawn. The old line omits required transfers at Gulf Island, Deer Rips and Lewiston Falls. Do not follow the old route.'],
  ['penobscot-river-t3r11-medway', 'This trip is withdrawn. The old line omits required transfers at dams on the West Branch Penobscot. Do not follow the old route.'],
  ['penobscot-river-medway-lincoln', 'The route omits the Mattaseunk Dam carry. Do not follow the old line.'],
  ['penobscot-river-medway-greenbush', 'The old line omits the Mattaseunk and West Enfield dam transfers. Do not follow it.'],
  ['penobscot-river-lincoln-passadumkeag', 'The route omits the West Enfield Dam carry. Do not follow the old line.'],
  ['penobscot-river-lincoln-howland', 'The old line ends near Merrill Brook, short of Howland. Verify the required carry around West Enfield Dam before continuing. The line and GPX are unavailable.'],
  ['grass-river-pyrites-canton', 'This itinerary is withdrawn. The DEC launch is downstream of impassable falls in Canton. Do not use the old route line or take-out directions.'],
  [thiensvilleSlug, 'The route line and GPX download are unavailable. The old track starts too close to Thiensville Dam. Do not follow it. Use the park markers for planning and confirm the launch below the dam before entering the water.'],
  ['cahaba-river-old-overton-highway-280', 'The route line and GPX download are unavailable while we correct the map. The old line went past the Highway 280 take-out toward the dam. The take-out marker shows the manager’s access location; identify the landing upstream of the dam before launch.'],
]);

// This source identifies access illustrations, including assets built before
// a river trace was available. Other curated routes have separate sources.
export const pendingTraceSource = 'Curated public-agency and American Whitewater access anchors with route-specific river trace pending named NHD coverage';

export function isAccessIllustration(feature) {
  return feature?.properties?.source === pendingTraceSource;
}

export function isRouteGeometryHeld(routeId) {
  return routeGeometryReviewHolds.has(routeId);
}

// Older deployments and offline caches can still contain the withdrawn line for these routes.
const replacedRouteLines = new Set([
  'delaware-river-bulls-island-lambertville',
  'delaware-river-firemens-eddy-washington-crossing',
  'north-branch-potomac-westernport-mccoole',
  'north-branch-potomac-mccoole-black-oak',
  'willimantic-river-river-park-eagleville-lake',
  'willimantic-river-eagleville-route-66',
  'minnesota-river-morton-highway-4',
  'minnesota-river-highway-4-harkin-store',
  'minnesota-river-harkin-store-buessman',
  'braddock-bay-hand-launch-lake-ontario-marsh-out-and-back',
  'selway-falls-wild-goose-clearwater',
  'janes-island-short-trail-loop',
  'janes-island-yellow-trail-loop',
  'janes-island-blue-trail-loop',
  'janes-island-black-trail-loop',
  'janes-island-red-trail-loop',
  'janes-island-green-trail-loop',
  'janes-island-brown-trail-loop',
  'hudson-river-thurman-station-hadley',
  'tilghman-bay-hundred-bayshore-lowes-wharf',
  'wapsipinicon-river-independence-quasqueton',
  'tilghman-bay-hundred-lowes-cabin-cove-loop',
  'tilghman-bay-hundred-claiborne-tilghman-creek',
  'tilghman-bay-hundred-claiborne-wades-point-loop',
  'tilghman-bay-hundred-black-walnut-cove-loop',
  'tilghman-bay-hundred-balls-creek-loop',
  'tallapoosa-river-bibbys-germanys-ferry',
  'tallapoosa-river-germanys-horseshoe-bend',
  'tallapoosa-river-horseshoe-bend-jay-bird',
  'tallapoosa-river-peters-island-jay-bird',
  'tallapoosa-river-bibbys-horseshoe-bend',
  'tallapoosa-river-germanys-jay-bird',
  'tallapoosa-river-bibbys-jay-bird',
  'merrimack-river-franklin-boscawen',
  'merrimack-river-boscawen-intervale',
  'merrimack-river-intervale-riverland',
  'merrimack-river-boscawen-riverland',
  'merrimack-river-intervale-sewalls-falls',
  'merrimack-river-boscawen-sewalls-falls',
  'merrimack-river-franklin-sewalls-falls',
  'deerfield-river-zoar-picnic-shunpike',
  'deerfield-river-shunpike-east-charlemont',
  'deerfield-river-zoar-picnic-east-charlemont',
  'san-miguel-river-down-valley-specie-creek',
  'san-miguel-river-specie-beaver',
  'roaring-fork-basalt-carbondale',
  'jacks-fork-river-buck-hollow-rymers',
  'jacks-fork-river-highway-17-blue-spring',
  'jacks-fork-river-highway-17-bay-creek',
  'jacks-fork-river-blue-spring-rymers',
  'jacks-fork-river-blue-spring-bay-creek',
  'jacks-fork-river-rymers-bay-creek',
  'jacks-fork-river-rymers-alley-spring',
  'jacks-fork-river-highway-17-alley-spring',
  'jacks-fork-river-blue-spring-alley-spring',
  'jacks-fork-river-bay-creek-alley-spring',
  'jacks-fork-river-bay-creek-chilton',
  'jacks-fork-river-highway-17-chilton',
  'jacks-fork-river-blue-spring-chilton',
  'jacks-fork-river-rymers-chilton',
  'jacks-fork-river-alley-spring-chilton',
  'san-juan-river-blanco-vereda',
  'san-juan-river-vereda-among-waters',
  'san-juan-river-blanco-among-waters',
  'san-juan-river-westland-lions-park',
  'old-erie-canal-cedar-bay-chittenango-landing',
  'north-branch-saranac-river-north-branch-road-out-and-back',
  'lynches-river-indigo-wicklow',
  'taylor-river-five-mile-almont',
  'snoqualmie-river-plum-fall-city',
  'snoqualmie-river-fall-city-neal',
  'snoqualmie-river-plum-neal',
  'snoqualmie-river-fall-city-tolt',
  'snoqualmie-river-plum-tolt',
  'snoqualmie-river-neal-tolt',
  'allagash-river-churchill-dam-umsaskis',
  'saco-river-route-160-brownfield',
  'potomac-river-shepherdstown-dargan',
  'main-salmon-corn-creek-vinegar-carey',
  'black-river-hawkinsville-norton-road',
  'north-branch-raritan-river-burnt-mills-confluence',
  'kent-island-thompson-warehouse-creek-trail',
  'pascagoula-river-merrill-game-management',
  'pascagoula-river-merrill-big-creek',
  'pascagoula-river-merrill-wilkerson-ferry',
  'pascagoula-river-game-management-big-creek',
  'pascagoula-river-game-management-wilkerson-ferry',
  'pascagoula-river-big-creek-wilkerson-ferry',
]);

export function acceptsRouteGeometry(routeId, feature) {
  return !isRouteGeometryHeld(routeId) && (!replacedRouteLines.has(routeId) || Boolean(feature?.properties?.fullRouteReviewedOn));
}
