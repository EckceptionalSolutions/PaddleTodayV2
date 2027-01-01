import { hasRestitchedGpx } from './restitch-gpx';
import type { RiverRouteAccessPoint } from './index';

export { hasRestitchedGpx };

const canal = 'old-erie-canal-cedar-bay-chittenango-landing';
const oldMuseum = 'Chittenango Landing Canal Boat Museum Old Erie Canal launch area:43.06041:-75.87072';
const saranac = 'north-branch-saranac-river-north-branch-road-out-and-back';
// Old Jacks Fork packets used name and coordinates as the ID. Only
// recognize the exact published pair for a given reach.
const oldJacksAccess = {
  buck: 'Buck Hollow / Highway 17 Bridge Access:37.057183:-91.664061',
  rymers: 'Rymers Access:37.061386:-91.559117',
  blue: 'Blue Spring River Access:37.054497:-91.638198',
  bay: 'Bay Creek River Access:37.1231:-91.5018',
  alley: 'Alley Spring River Access:37.1484:-91.4499',
  bayCamp: 'Bay Creek River Access / Backcountry Campground:37.1231:-91.5018',
  chilton: 'Joshua T. Chilton Memorial Landing / Eminence:37.152717:-91.353486',
  alleyAccess: 'Alley Spring Access:37.147975:-91.444906',
};
type JacksAccess = keyof typeof oldJacksAccess;
const jacksPairs = new Map<string, [JacksAccess, JacksAccess]>([
  ['jacks-fork-river-buck-hollow-rymers', ['buck', 'rymers']],
  ['jacks-fork-river-highway-17-blue-spring', ['buck', 'blue']],
  ['jacks-fork-river-highway-17-bay-creek', ['buck', 'bay']],
  ['jacks-fork-river-blue-spring-rymers', ['blue', 'rymers']],
  ['jacks-fork-river-blue-spring-bay-creek', ['blue', 'bay']],
  ['jacks-fork-river-rymers-bay-creek', ['rymers', 'bay']],
  ['jacks-fork-river-rymers-alley-spring', ['rymers', 'alley']],
  ['jacks-fork-river-highway-17-alley-spring', ['buck', 'alley']],
  ['jacks-fork-river-blue-spring-alley-spring', ['blue', 'alley']],
  ['jacks-fork-river-bay-creek-alley-spring', ['bayCamp', 'alley']],
  ['jacks-fork-river-bay-creek-chilton', ['bayCamp', 'chilton']],
  ['jacks-fork-river-highway-17-chilton', ['buck', 'chilton']],
  ['jacks-fork-river-blue-spring-chilton', ['blue', 'chilton']],
  ['jacks-fork-river-rymers-chilton', ['rymers', 'chilton']],
  ['jacks-fork-river-alley-spring-chilton', ['alleyAccess', 'chilton']],
]);
const braddock = 'braddock-bay-hand-launch-lake-ontario-marsh-out-and-back';
const lowerSelway = 'selway-falls-wild-goose-clearwater';

export function isChannelRevision(slug: string) {
  return jacksPairs.has(slug) || slug === braddock || slug === lowerSelway ||
    reviewedAccessPairs.has(slug) || reviewedChannelPairs.has(slug);
}

// Reviewed routes with access IDs that do not follow the slug-based convention.
const oldJanesReturn = 'Janes Island State Park marina soft launch (return):38.00993:-75.84822';
const hudson = 'hudson-river-thurman-station-hadley';
const hudsonStops = ['thurman', 'buttermilk', 'darlings-ford', 'pikes-beach', 'hadley'].map(stop => hudson + '-' + stop);
const morton = 'minnesota-river-morton-highway-4';
const mortonStops = ['morton', 'franklin', 'mack-lake', 'kettner', 'highway-4'].map(stop => 'minnesota-river-' + stop);
const sheldon = 'pigeon-river-hemlock-crossing-sheldon-landing';
const limeKiln = 'milwaukee-river-lime-kiln-village-park';
const oldVillagePark = 'Village Park boat launch (Thiensville):43.23164:-87.97648';
const greene = 'chenango-river-greene-chenango-forks';
const portCrane = 'chenango-river-chenango-forks-port-crane';
const reviewedAccessPairs = new Map([
  [greene, { putin: greene + '-put-in', takeout: greene + '-take-out' }],
  [portCrane, { putin: portCrane + '-chenango-forks', takeout: portCrane + '-port-crane' }],
  [limeKiln, { putin: 'Lime Kiln Park canoe ramp:43.30534:-87.95358', takeout: oldVillagePark }],
  [sheldon, { putin: 'hemlock-crossing-kayak-launch', takeout: 'sheldon-landing-pigeon-river' }],
  ['north-branch-potomac-westernport-mccoole', { putin: 'north-branch-westernport-soft-access', takeout: 'north-branch-mccoole-boat-access' }],
  ['north-branch-potomac-mccoole-black-oak', { putin: 'north-branch-mccoole-boat-access', takeout: 'north-branch-black-oak-gary-yoder' }],
  [morton, { putin: mortonStops[0], takeout: mortonStops[4] }],
  ['minnesota-river-highway-4-harkin-store', { putin: 'highway-4-minnesota-river', takeout: 'harkin-store' }],
  ['minnesota-river-harkin-store-buessman', { putin: 'harkin-store', takeout: 'buessman-bridge' }],
  [hudson, { putin: hudsonStops[0], takeout: hudsonStops[4] }],
  ...['short', 'yellow', 'blue', 'black', 'red', 'green', 'brown'].map(color => {
    const slug = 'janes-island-' + color + '-trail-loop';
    return [slug, { putin: slug + '-marina-put-in', takeout: oldJanesReturn }] as const;
  }),
  ['tilghman-bay-hundred-bayshore-lowes-wharf', { putin: 'tilghman-bayshore-road', takeout: 'tilghman-lowes-wharf' }],
  ['wapsipinicon-river-independence-quasqueton', { putin: 'knotts-landing-independence', takeout: 'quasqueton-campground-access' }],
  ['tilghman-bay-hundred-lowes-cabin-cove-loop', { putin: 'tilghman-cabin-lowes-put-in', takeout: 'tilghman-cabin-lowes-return' }],
  ['tilghman-bay-hundred-claiborne-tilghman-creek', { putin: 'tilghman-claiborne-landing', takeout: 'tilghman-tilghman-creek-landing' }],
  ['tilghman-bay-hundred-claiborne-wades-point-loop', { putin: 'tilghman-wades-claiborne-put-in', takeout: 'tilghman-wades-claiborne-return' }],
  ['tilghman-bay-hundred-black-walnut-cove-loop', { putin: 'tilghman-black-walnut-cove-put-in', takeout: 'tilghman-black-walnut-cove-return' }],
  ['tilghman-bay-hundred-balls-creek-loop', { putin: 'tilghman-balls-creek-neavitt-put-in', takeout: 'tilghman-balls-creek-neavitt-return' }],
  ['san-miguel-river-down-valley-specie-creek', { putin: 'san-miguel-down-valley-put-in', takeout: 'san-miguel-specie-creek-take-out' }],
  ['san-miguel-river-specie-beaver', { putin: 'san-miguel-specie-beaver-specie-put-in', takeout: 'san-miguel-specie-beaver-upper-beaver-take-out' }],
]);

// These reaches use the standard route-specific put-in and take-out IDs.
const reviewedChannelPairs = new Set([
  'american-river-sailor-bar-upper-sunrise',
  'american-river-upper-sunrise-harrington',
  'american-river-upper-sunrise-watt',
  'american-river-upper-sunrise-howe',
  'delaware-river-bulls-island-lambertville',
  'delaware-river-firemens-eddy-washington-crossing',
  'willimantic-river-river-park-eagleville-lake',
  'willimantic-river-eagleville-route-66',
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
  'roaring-fork-basalt-carbondale',
  'san-juan-river-blanco-vereda',
  'san-juan-river-blanco-among-waters',
  'san-juan-river-vereda-among-waters',
  'san-juan-river-westland-lions-park',
]);

const accessCorrections = new Set([
  'broad-river-us281-us172',
  'ausable-east-branch-keene-upper-jay',
  'ausable-west-branch-wilmington-ausable-forks',
]);
// These mileage changes keep existing access IDs and require a fresh GPX URL.
const revisedDistances = new Set([
  greene, portCrane,
  'kennebec-river-sidney-augusta',
  'kennebec-river-waterville-augusta',
  'kennebec-river-augusta-gardiner',
  'kennebec-river-augusta-hallowell',
  'kennebec-river-augusta-chelsea',
  'north-branch-au-sable-lovells-kelloggs',
  'little-fork-river-fiedler-lofgren-park',
  'little-fork-river-dentaybow-devereaux',
  'little-fork-river-highway-73-silverdale',
  'loup-river-monroe-adm-access',
  'st-louis-river-forbes-toivola',
  'vermilion-river-dam-county-road-24',
]);
const correctedTracks = new Set([
  'esopus-creek-mount-marion-saugerties',
  'american-river-sailor-bar-harrington',
  'american-river-harrington-watt',
  'american-river-watt-howe',
  'american-river-sailor-bar-watt',
  'american-river-sailor-bar-howe',
  'american-river-harrington-howe',
  ...accessCorrections,
  'lynches-river-indigo-wicklow',
  'taylor-river-five-mile-almont',
  'snoqualmie-river-plum-fall-city',
  'snoqualmie-river-fall-city-neal',
  'snoqualmie-river-plum-neal',
  'snoqualmie-river-fall-city-tolt',
  'snoqualmie-river-plum-tolt',
  'snoqualmie-river-neal-tolt',
]);
const reviewedLaunch = (slug: string, id: string) =>
  revisedDistances.has(slug) || slug.startsWith('american-river-') || slug === 'esopus-creek-mount-marion-saugerties' || slug === sheldon || slug === limeKiln ? id + '-reviewed-20270101' :
  slug.startsWith('delaware-river-') ? id + '-reviewed-20261230' :
  id + (accessCorrections.has(slug) || slug.startsWith('north-branch-potomac-') || slug.startsWith('minnesota-river-') || slug.startsWith('willimantic-river-') ? '-reviewed-20261229' : '-reviewed-20261226');

const dargan = 'potomac-river-shepherdstown-dargan';
const stones = 'bois-brule-river-stones-winneboujou';
const previousTakeout = 'Winneboujou Landing:46.5133:-91.6022';
const connector = 'bois-brule-river-winneboujou-bois-brule';
const launch = 'winneboujou-landing-bois-brule';
const landing = '46.51654:-91.60344';
const exportLaunch = launch + ':' + landing;

// These exact pairs appeared in downloads before the landing correction.
export function previousGpxPair(slug: string) {
  if (slug === 'north-branch-au-sable-lovells-kelloggs') return { putin: 'lovells-bridge-access', takeout: 'kelloggs-bridge-access' };
  const reviewed = reviewedAccessPairs.get(slug);
  if (reviewed) return reviewed;
  const pair = jacksPairs.get(slug);
  if (pair) return { putin: oldJacksAccess[pair[0]], takeout: oldJacksAccess[pair[1]] };
  if (slug === braddock) return { putin: slug + '-launch', takeout: slug + '-return' };
  if (slug === lowerSelway) return { putin: slug + '-1-put-in-below-selway-falls', takeout: slug + '-2-wild-goose-campground-access' };
  if (slug === canal) return { putin: slug + '-put-in', takeout: oldMuseum };
  if (slug === saranac) return { putin: slug + '-north-branch-launch', takeout: slug + '-return' };
  if (correctedTracks.has(slug) || reviewedChannelPairs.has(slug)) return { putin: slug + '-put-in', takeout: slug + '-take-out' };
  if (slug === dargan) return { putin: 'potomac-shepherdstown-princess', takeout: 'potomac-dargan-bend' };
  if (slug === stones) return { putin: "Stone's Bridge Landing:46.43415:-91.67486", takeout: previousTakeout };
  if (slug === connector) return { putin: launch, takeout: 'bois-brule-landing-campground' };
  return null;
}

// The canal had a second museum ID and two shorter download options.
export function previousGpxPairs(slug: string) {
  const pair = previousGpxPair(slug);
  if (!pair) return [];
  if (slug === limeKiln) return [pair, { ...pair, putin: pair.putin + stitchedSuffix }];
  if (slug === hudson || slug === morton) {
    const stops = slug === morton ? mortonStops : hudsonStops;
    return stops.flatMap((putin, i) => stops.slice(i + 1).map(takeout => ({ putin, takeout })));
  }
  if (slug === 'wapsipinicon-river-independence-quasqueton') {
    const iron = 'iron-bridge-access';
    return [pair, { putin: pair.putin, takeout: iron }, { putin: iron, takeout: pair.takeout }];
  }
  if (slug !== canal) return [pair];
  const poolsbrook = canal + '-poolsbrook';
  return [pair, { putin: pair.putin, takeout: poolsbrook },
    ...[pair.putin, poolsbrook].map(putin => ({ putin, takeout: canal + '-take-out' })),
    { putin: poolsbrook, takeout: oldMuseum }];
}

const stitchedSuffix = '-trace-20261230';

// An older API ignores extra query parameters and would cache the previous
// landing under the new URL. It rejects an unknown put-in ID. Only resolve
// this GPX alias when the selected point actually has the reviewed location.
export function gpxPutInId(slug: string, id: string | null, points: readonly RiverRouteAccessPoint[]) {
  if (hasRestitchedGpx(slug) && id?.endsWith(stitchedSuffix)) {
    id = id.slice(0, -stitchedSuffix.length) || id;
  }
  if (revisedDistances.has(slug) || correctedTracks.has(slug) || isChannelRevision(slug) || slug === canal || slug === saranac) {
    return points.find(p => reviewedLaunch(slug, p.id) === id)?.id ?? id;
  }
  if (slug !== connector || id !== exportLaunch) return id;
  const point = points.find(p => p.id === launch);
  return point && point.latitude + ':' + point.longitude === landing ? launch : id;
}

export function gpxTakeOutId(slug: string, id: string) {
  if (slug === limeKiln && id === oldVillagePark) return 'thiensville-village-park-above-dam';
  // Use the verified ramp alias so an older server rejects the new link
  // instead of caching the six-point shortcut under it.
  if (id === oldJanesReturn && reviewedAccessPairs.get(slug)?.takeout === id) return slug + '-marina-return';
  if (slug === canal && id === oldMuseum) return slug + '-take-out';
  if (slug === dargan && id === 'potomac-dargan-bend') return 'Dargan Bend Boat Ramp:39.3638716:-77.7408079';
  return slug === stones && id === previousTakeout ? 'Winneboujou Landing:' + landing : id;
}

export function tripGpxPath(slug: string, putin: string, takeout: string) {
  const params = new URLSearchParams({ putin, takeout: gpxTakeOutId(slug, takeout) });
  if (revisedDistances.has(slug) || correctedTracks.has(slug) || isChannelRevision(slug) || slug === canal || slug === saranac) params.set('putin', reviewedLaunch(slug, putin));
  if (slug === connector && putin === launch) params.set('putin', exportLaunch);
  if (hasRestitchedGpx(slug)) params.set('putin', params.get('putin') + stitchedSuffix);
  return `/api/rivers/${encodeURIComponent(slug)}/trip.gpx?${params}`;
}
