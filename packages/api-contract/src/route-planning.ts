import { hasRestitchedGpx } from './restitch-gpx';
import { boundedPaddleTimeHours, qualifyPaddleTime, segmentPaddleMinutes } from './paddle-duration';
import type { CampingClassification, RiverAccessPoint, RiverRouteAccessPoint } from './index';

export { hasRestitchedGpx };

export type PaddleLengthFilter = 'under-5' | '5-to-10' | '10-plus' | '';
export type PaddleTimeFilter = 'up-to-3' | '3-to-5' | '5-to-7' | '7-plus' | '';

export interface RoutePlanningRiver {
  putIn?: RiverAccessPoint;
  takeOut?: RiverAccessPoint;
  accessPoints?: RiverRouteAccessPoint[];
  distanceLabel?: string;
  estimatedPaddleTime?: string;
  logistics?: {
    distanceLabel?: string;
    estimatedPaddleTime?: string;
    campingClassification?: CampingClassification;
  };
  /** Reviewed adjacent access links. When present, unverified/blocked links are not offered. */
  segmentEdges?: RouteSegmentEdge[];
  continuityStatus?: 'verified' | 'partial' | 'condition-family';
}

export interface RouteSegmentEdge {
  fromId: string;
  toId: string;
  status: 'verified' | 'blocked' | 'unknown';
  note?: string;
}

export interface RouteSegment {
  putIn: RiverRouteAccessPoint;
  takeOut: RiverRouteAccessPoint;
  distanceMiles: number;
  estimatedHours: {
    min: number;
    max: number;
  } | null;
  segmentKind: RiverRouteAccessPoint['segmentKind'];
}

export interface RouteSegmentSummary {
  segments: RouteSegment[];
  shortestDistanceMiles: number;
  longestDistanceMiles: number;
  fullDistanceMiles: number;
}

export interface SegmentFilterSelection {
  paddleLength?: PaddleLengthFilter | null;
  paddleTime?: PaddleTimeFilter | PaddleTimeFilter[] | null;
}

const PADDLE_TIME_RANGES: Record<Exclude<PaddleTimeFilter, ''>, { min: number; max: number }> = {
  'up-to-3': { min: 0, max: 3 },
  '3-to-5': { min: 3, max: 5 },
  '5-to-7': { min: 5, max: 7 },
  '7-plus': { min: 7, max: Number.POSITIVE_INFINITY },
};

const PADDLE_LENGTH_RANGES: Record<Exclude<PaddleLengthFilter, ''>, { min: number; max: number }> = {
  'under-5': { min: 0, max: 5 },
  '5-to-10': { min: 5, max: 10 },
  '10-plus': { min: 10, max: Number.POSITIVE_INFINITY },
};

function accessPointKey(point: RiverAccessPoint) {
  return point.id || `${point.name}:${point.latitude}:${point.longitude}`;
}

function asRouteAccessPoint(
  point: RiverAccessPoint,
  mileFromStart: number,
  fallbackKind: RiverRouteAccessPoint['segmentKind'],
): RiverRouteAccessPoint {
  return {
    id: point.id || accessPointKey(point),
    ...(point.accessPointRole ? { accessPointRole: point.accessPointRole } : {}),
    name: point.name,
    latitude: point.latitude,
    longitude: point.longitude,
    mileFromStart,
    segmentKind: fallbackKind,
    ...(('note' in point && typeof point.note === 'string') ? { note: point.note } : {}),
  };
}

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
const reviewedAccessPairs = new Map([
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
const correctedTracks = new Set([
  'little-fork-river-fiedler-lofgren-park',
  'little-fork-river-dentaybow-devereaux',
  'little-fork-river-highway-73-silverdale',
  'loup-river-monroe-adm-access',
  'st-louis-river-forbes-toivola',
  'vermilion-river-dam-county-road-24',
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
  slug.startsWith('american-river-') ? id + '-reviewed-20270101' :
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
  if (correctedTracks.has(slug) || isChannelRevision(slug) || slug === canal || slug === saranac) {
    return points.find(p => reviewedLaunch(slug, p.id) === id)?.id ?? id;
  }
  if (slug !== connector || id !== exportLaunch) return id;
  const point = points.find(p => p.id === launch);
  return point && point.latitude + ':' + point.longitude === landing ? launch : id;
}

export function gpxTakeOutId(slug: string, id: string) {
  // Use the verified ramp alias so an older server rejects the new link
  // instead of caching the six-point shortcut under it.
  if (id === oldJanesReturn && reviewedAccessPairs.get(slug)?.takeout === id) return slug + '-marina-return';
  if (slug === canal && id === oldMuseum) return slug + '-take-out';
  if (slug === dargan && id === 'potomac-dargan-bend') return 'Dargan Bend Boat Ramp:39.3638716:-77.7408079';
  return slug === stones && id === previousTakeout ? 'Winneboujou Landing:' + landing : id;
}

export function tripGpxPath(slug: string, putin: string, takeout: string) {
  const params = new URLSearchParams({ putin, takeout: gpxTakeOutId(slug, takeout) });
  if (correctedTracks.has(slug) || isChannelRevision(slug) || slug === canal || slug === saranac) params.set('putin', reviewedLaunch(slug, putin));
  if (slug === connector && putin === launch) params.set('putin', exportLaunch);
  if (hasRestitchedGpx(slug)) params.set('putin', params.get('putin') + stitchedSuffix);
  return `/api/rivers/${encodeURIComponent(slug)}/trip.gpx?${params}`;
}

export function routeAccessPoints(river: RoutePlanningRiver): RiverRouteAccessPoint[] {
  const points = new Map<string, RiverRouteAccessPoint>();

  for (const point of river.accessPoints ?? []) {
    if (!Number.isFinite(point.mileFromStart)) continue;
    points.set(accessPointKey(point), point);
  }

  // Older catalog endpoints omit the ID even when the identical named point is in the verified chain.
  const containsEndpoint = (endpoint: NonNullable<typeof river.putIn>, boundary?: RiverRouteAccessPoint) => points.has(accessPointKey(endpoint))
    || (!endpoint.id && boundary && river.segmentEdges?.length && Number.isFinite(endpoint.latitude)
      && boundary.latitude === endpoint.latitude && boundary.longitude === endpoint.longitude)
    || (!endpoint.id && [...points.values()].some(point => point.name === endpoint.name
      && Number.isFinite(endpoint.latitude) && point.latitude === endpoint.latitude
      && Number.isFinite(endpoint.longitude) && point.longitude === endpoint.longitude));
  if (river.putIn && !containsEndpoint(river.putIn, river.accessPoints?.[0])) {
    points.set(accessPointKey(river.putIn), asRouteAccessPoint(river.putIn, 0, 'transition'));
  }

  const lastKnownMile = [...points.values()]
    .map((point) => point.mileFromStart)
    .filter(Number.isFinite)
    .reduce((max, value) => Math.max(max, value), 0);

  if (river.takeOut && !containsEndpoint(river.takeOut, river.accessPoints?.at(-1))) {
    // A last intermediate stop can be miles upstream of a missing finish marker.
    // Only extend an existing mileage chain with an unambiguous published total.
    const total = publishedMiles(river.distanceLabel ?? river.logistics?.distanceLabel);
    const finish = lastKnownMile > 0 && total && total > lastKnownMile ? total : lastKnownMile;
    points.set(accessPointKey(river.takeOut), asRouteAccessPoint(river.takeOut, finish, 'transition'));
  }

  const ordered = [...points.values()].sort((left, right) => left.mileFromStart - right.mileFromStart);
  const { putIn, takeOut } = river;
  const end = ordered.at(-1);
  // A route returning to the launch may list an on-water turnaround as its
  // final marker. It cannot stand in for a different landing or a return leg.
  if (putIn && takeOut && end && Number.isFinite(putIn.latitude) && Number.isFinite(putIn.longitude)
    && putIn.latitude === takeOut.latitude && putIn.longitude === takeOut.longitude
    && (end.latitude !== takeOut.latitude || end.longitude !== takeOut.longitude)) {
    return ordered.filter(point => point.latitude === putIn.latitude && point.longitude === putIn.longitude);
  }
  return ordered;
}

/** Older catalogs omitted the role on ordinary landings. Keep landmarks in the
 * ordered chain for edge validation and navigation, never as trip endpoints. */
export function isRouteLanding(point: Pick<RiverAccessPoint, 'accessPointRole'>) {
  return point.accessPointRole === undefined || point.accessPointRole === 'public-access';
}

export function routeLandings(river: RoutePlanningRiver) {
  return routeAccessPoints(river).filter(isRouteLanding);
}

// Saved-trip editors also accept older named points without a mile marker.
// Do not let an untyped alias restore a removed turnaround or landmark.
export function tripLandingChoices(river: RoutePlanningRiver): RiverAccessPoint[] {
  const catalog = river.accessPoints ?? [];
  const allowedIds = new Set(routeLandings(river).map(point => point.id));
  const choices: RiverAccessPoint[] = catalog.filter(point => isRouteLanding(point)
    && (!Number.isFinite(point.mileFromStart) || allowedIds.has(point.id)));
  for (const point of [river.putIn, river.takeOut]) {
    if (!point || !isRouteLanding(point)) continue;
    // Older put-in and take-out aliases often repeat a catalog name without the ID.
    if (catalog.some(source => point.id ? source.id === point.id : source.name === point.name)) continue;
    choices.push(point);
  }
  return choices.filter((point, index) => choices.findIndex(other => accessPointKey(other) === accessPointKey(point)) === index);
}

/** A single mileage, never the first number in a range, highway, or metric label. */
export function publishedMiles(label: string | null | undefined) {
  const match = label?.trim().match(/^(?:about\s+|approximately\s+|approx\.?\s+|~\s*)?(\d+(?:\.\d+)?)\s*(?:river\s+)?mi(?:les?)?\.?$/i);
  return match && Number.isFinite(Number(match[1])) && Number(match[1]) > 0 ? Number(match[1]) : null;
}

/** Calculate only from the selected, ordered pair. The number of landings is not a distance. */
export function routeSelectionFacts(
  river: RoutePlanningRiver, points: RiverRouteAccessPoint[],
  putInId: string | undefined, takeOutId: string | undefined,
) {
  const start = putInId ? points.findIndex(p => p.id === putInId) : -1;
  const end = takeOutId ? points.findIndex(p => p.id === takeOutId) : -1;
  const ordered = start >= 0 && end > start && isRouteLanding(points[start]) && isRouteLanding(points[end]);
  const fullRoute = ordered && start === 0 && end === points.length - 1;
  // A grouping of related conditions is not evidence for joining different reaches.
  // A named route can still have its own published start, end and GPX.
  const edges = river.segmentEdges;
  const adjacent = !edges?.length || points.slice(start, end).every((point, i) =>
    edges.some(edge => edge.status === 'verified' && edge.fromId === point.id && edge.toId === points[start + i + 1].id));
  const direct = edges?.some(edge => edge.status === 'verified' && edge.fromId === putInId && edge.toId === takeOutId)
    && !edges.some(edge => edge.status !== 'verified');
  const connected = ordered && (adjacent || !!direct) && (fullRoute
    || (river.continuityStatus !== 'condition-family' && (!edges || edges.length > 0)));
  const fullLabel = river.estimatedPaddleTime ?? river.logistics?.estimatedPaddleTime;
  const fullMiles = points.length >= 2 ? points[points.length - 1].mileFromStart - points[0].mileFromStart : NaN;
  const measured = connected ? points[end].mileFromStart - points[start].mileFromStart : NaN;
  const fallback = publishedMiles(river.distanceLabel ?? river.logistics?.distanceLabel);
  const distanceMiles = !Number.isFinite(measured) ? null
    : measured > 0 ? Number(measured.toFixed(1)) : fullRoute && measured === 0 ? fallback : null;
  const base = Number.isFinite(fullMiles) && fullMiles > 0 ? Number(fullMiles.toFixed(1)) : fallback;
  const minutes = distanceMiles && base ? segmentPaddleMinutes(boundedPaddleTimeHours(fullLabel), base, distanceMiles) : null;
  const timeLabel = !connected ? null : fullRoute ? fullLabel ?? null
    : minutes ? qualifyPaddleTime('About ' + (minutes.min === minutes.max ? minutes.min : minutes.min + '–' + minutes.max)
      + ' min for selected segment', fullLabel ?? '')
    : fullLabel ? 'Full route: ' + fullLabel : null;
  return { connected, fullRoute, distanceMiles, minutes, timeLabel };
}

export function fullRouteDistanceMiles(river: RoutePlanningRiver): number | null {
  const points = routeAccessPoints(river);
  if (points.length >= 2) {
    const distance = points[points.length - 1].mileFromStart - points[0].mileFromStart;
    if (Number.isFinite(distance) && distance > 0) return Number(distance.toFixed(1));
  }

  return publishedMiles(river.distanceLabel ?? river.logistics?.distanceLabel);
}

export function buildRouteSegments(river: RoutePlanningRiver): RouteSegment[] {
  const points = routeAccessPoints(river);
  if (points.length < 3 || river.continuityStatus === 'condition-family') return [];

  const fullDistance = fullRouteDistanceMiles(river);
  if (!fullDistance) return [];

  const hours = boundedPaddleTimeHours(river.estimatedPaddleTime ?? river.logistics?.estimatedPaddleTime);
  const verified = river.segmentEdges && new Set(river.segmentEdges
    .filter(edge => edge.status === 'verified').map(edge => `${edge.fromId}->${edge.toId}`));
  const segments: RouteSegment[] = [];
  for (let startIndex = 0; startIndex < points.length - 1; startIndex += 1) {
    for (let endIndex = startIndex + 1; endIndex < points.length; endIndex += 1) {
      // Longer spans from this start cross the same unverified edge.
      if (verified && !verified.has(`${points[endIndex - 1].id}->${points[endIndex].id}`)) break;
      const putIn = points[startIndex];
      const takeOut = points[endIndex];
      if (!isRouteLanding(putIn) || !isRouteLanding(takeOut)) continue;
      const distanceMiles = Number((takeOut.mileFromStart - putIn.mileFromStart).toFixed(1));
      if (!Number.isFinite(distanceMiles) || distanceMiles < 1 || distanceMiles >= fullDistance - 0.2) continue;

      const minutes = segmentPaddleMinutes(hours, fullDistance, distanceMiles);
      segments.push({
        putIn,
        takeOut,
        distanceMiles,
        estimatedHours: minutes ? { min: minutes.min / 60, max: minutes.max / 60 } : null,
        segmentKind: putIn.segmentKind === takeOut.segmentKind ? putIn.segmentKind : 'transition',
      });
    }
  }

  return segments.sort((left, right) => left.distanceMiles - right.distanceMiles);
}

export function routeSegmentSummary(river: RoutePlanningRiver): RouteSegmentSummary | null {
  const segments = buildRouteSegments(river);
  const fullDistance = fullRouteDistanceMiles(river);
  if (segments.length === 0 || !fullDistance) return null;

  return {
    segments,
    shortestDistanceMiles: segments[0].distanceMiles,
    longestDistanceMiles: segments[segments.length - 1].distanceMiles,
    fullDistanceMiles: fullDistance,
  };
}

function normalizedFilters(filters: SegmentFilterSelection) {
  const timeFilters = Array.isArray(filters.paddleTime)
    ? filters.paddleTime.filter(Boolean)
    : filters.paddleTime
      ? [filters.paddleTime]
      : [];

  return {
    paddleLength: filters.paddleLength || '',
    paddleTime: timeFilters,
  };
}

function rangeContainsValue(range: { min: number; max: number }, value: number) {
  return value >= range.min && value < range.max + 0.001;
}

function timeBucket(max: number): PaddleTimeFilter {
  if (max <= 3) return 'up-to-3';
  if (max <= 5) return '3-to-5';
  return max <= 7 ? '5-to-7' : '7-plus';
}

function segmentMatchesFilters(segment: RouteSegment, filters: SegmentFilterSelection) {
  const normalized = normalizedFilters(filters);
  if (normalized.paddleLength) {
    const range = PADDLE_LENGTH_RANGES[normalized.paddleLength as Exclude<PaddleLengthFilter, ''>];
    if (range && !rangeContainsValue(range, segment.distanceMiles)) return false;
  }

  if (normalized.paddleTime.length > 0) {
    if (!segment.estimatedHours || !normalized.paddleTime.includes(timeBucket(segment.estimatedHours.max))) return false;
  }

  return true;
}

export function paddleTimeBucketForRoute(river: RoutePlanningRiver): PaddleTimeFilter {
  const range = boundedPaddleTimeHours(river.estimatedPaddleTime ?? river.logistics?.estimatedPaddleTime);
  return range ? timeBucket(range.max) : '';
}

function fullRouteMatchesFilters(river: RoutePlanningRiver, filters: SegmentFilterSelection) {
  const normalized = normalizedFilters(filters);
  const fullDistance = fullRouteDistanceMiles(river);
  if (normalized.paddleLength) {
    const range = PADDLE_LENGTH_RANGES[normalized.paddleLength as Exclude<PaddleLengthFilter, ''>];
    if (!range || fullDistance === null || !rangeContainsValue(range, fullDistance)) return false;
  }

  return normalized.paddleTime.length === 0 || normalized.paddleTime.includes(paddleTimeBucketForRoute(river));
}

function segmentPreferenceScore(segment: RouteSegment, filters: SegmentFilterSelection) {
  const normalized = normalizedFilters(filters);
  const lengthRange = normalized.paddleLength
    ? PADDLE_LENGTH_RANGES[normalized.paddleLength as Exclude<PaddleLengthFilter, ''>]
    : null;
  const timeRanges = normalized.paddleTime
    .map((value) => PADDLE_TIME_RANGES[value as Exclude<PaddleTimeFilter, ''>])
    .filter(Boolean);
  const targetDistance = lengthRange?.min ?? null;
  const targetHours = timeRanges.length > 0
    ? timeRanges.reduce((sum, range) => sum + (range.min + (Number.isFinite(range.max) ? range.max : range.min + 2)) / 2, 0) / timeRanges.length
    : null;
  const distanceScore = targetDistance === null ? 0 : Math.abs(segment.distanceMiles - targetDistance);
  const hoursScore = targetHours === null || !segment.estimatedHours ? 0 : Math.abs((segment.estimatedHours.min + segment.estimatedHours.max) / 2 - targetHours);
  return distanceScore + hoursScore;
}

function planningRiver(result: RoutePlanningRiver | { river: RoutePlanningRiver }) {
  return 'river' in result ? result.river : result;
}

export function matchRouteSegment(
  result: RoutePlanningRiver | { river: RoutePlanningRiver },
  filters: SegmentFilterSelection,
  segmentsFor = buildRouteSegments,
): { matches: boolean; selectedSegment: RouteSegment | null } {
  const normalized = normalizedFilters(filters);
  const river = planningRiver(result);
  if ((!normalized.paddleLength && normalized.paddleTime.length === 0) || fullRouteMatchesFilters(river, filters)) {
    return { matches: true, selectedSegment: null };
  }
  let selectedSegment: RouteSegment | null = null;
  let bestScore = Infinity;
  for (const segment of segmentsFor(river)) {
    if (!segmentMatchesFilters(segment, filters)) continue;
    const score = segmentPreferenceScore(segment, filters);
    if (score < bestScore) {
      selectedSegment = segment;
      bestScore = score;
    }
  }
  return { matches: selectedSegment !== null, selectedSegment };
}

export function selectRouteSegment(result: RoutePlanningRiver | { river: RoutePlanningRiver }, filters: SegmentFilterSelection) {
  return matchRouteSegment(result, filters).selectedSegment;
}

export function routeMatchesPaddleFilters(result: RoutePlanningRiver | { river: RoutePlanningRiver }, filters: SegmentFilterSelection) {
  return matchRouteSegment(result, filters).matches;
}

export function formatRouteSegmentLabel(summary: RouteSegmentSummary | null, selectedSegment: RouteSegment | null) {
  if (selectedSegment) {
    return `Selected plan · ${selectedSegment.distanceMiles.toFixed(1)} mi`;
  }

  if (!summary) return '';
  return `Shorter options · ${summary.shortestDistanceMiles.toFixed(1)}–${summary.longestDistanceMiles.toFixed(1)} mi`;
}

export function buildRoutePlannerParams(selectedSegment: RouteSegment | null) {
  if (!selectedSegment) return {};
  return {
    putin: selectedSegment.putIn.id,
    takeout: selectedSegment.takeOut.id,
  };
}

// Only use the published reach and its own duration and shuttle evidence.
export function dayTripEndpoints(river: RoutePlanningRiver) {
  if (river.continuityStatus === 'condition-family' || (river.continuityStatus === 'partial' && !river.segmentEdges)) return null;
  const points = routeAccessPoints(river);
  const indexOf = (point: typeof river.putIn) => point ? points.findIndex(p =>
    point.id ? p.id === point.id : p.name === point.name && p.latitude === point.latitude && p.longitude === point.longitude) : -1;
  const start = indexOf(river.putIn), end = indexOf(river.takeOut);
  if (start < 0 || end <= start || !isRouteLanding(points[start]) || !isRouteLanding(points[end]) || points[end].mileFromStart <= points[start].mileFromStart) return null;
  if (river.segmentEdges && !points.slice(start, end).every((p, i) => river.segmentEdges!.some(edge =>
    edge.fromId === p.id && edge.toId === points[start + i + 1].id && edge.status === 'verified'))) return null;
  return { putIn: points[start], takeOut: points[end] };
}
