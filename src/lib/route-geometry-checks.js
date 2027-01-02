// Maps that only filter lines do not need every route's full warning text.
import { heldGeometryIds } from '../data/generated/held-geometry-ids.js';

const held = new Set(heldGeometryIds);

// This source identifies access illustrations, including assets built before
// a river trace was available. Other curated routes have separate sources.
export const pendingTraceMarker = 'river trace pending';

export function isAccessIllustration(feature) {
  return feature?.properties?.source?.includes(pendingTraceMarker) === true;
}

export function isRouteGeometryHeld(routeId) {
  return held.has(routeId);
}

// Older deployments and offline caches can still contain the withdrawn line for these routes.
const replacedRouteLines = new Set([
  'south-sandy-creek-route-95-route-11',
  'chenango-river-greene-chenango-forks',
  'chenango-river-chenango-forks-port-crane',
  'milwaukee-river-lime-kiln-village-park',
  'pigeon-river-hemlock-crossing-sheldon-landing',
  'american-river-sailor-bar-upper-sunrise',
  'american-river-upper-sunrise-harrington',
  'american-river-upper-sunrise-watt',
  'american-river-upper-sunrise-howe',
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
