import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { routeEndpointLimitFeet, endpointSnappedRiverGeometry, endpointSnappedRiverNetwork, stitchRiverLines, type Coordinate as Point } from '@paddletoday/geo';
import { listAllRiversForAudit, listRivers } from '../src/lib/rivers';
import type { River } from '../src/lib/types';
import { compactGeometryCoordinates } from './lib/compact-geometry';
import { simplifyOverviewLine } from '../src/lib/explore-map-geometry.js';
import { isRouteGeometryHeld, pendingTraceMarker, routeGeometryReviewHolds } from '../src/lib/route-geometry-review-holds.js';
import { officialNetworkWaypoints } from './data/canonical-geometry/network-waypoints';
import { officialNamedRouteAliases } from './data/canonical-geometry/route-aliases';
import { endpointBoundedNamedRoutes } from './data/canonical-geometry/endpoint-bounded-routes';
import { officialCuratedRouteCoordinates } from './data/canonical-geometry/curated-coordinates';

interface NhdFeature {
  attributes?: {
    gnis_name?: string | null;
    GNIS_NAME?: string | null;
    ftype?: number | null;
    FTYPE?: number | null;
  };
  geometry?: { paths?: number[][][] };
}

interface NhdResponse {
  features?: NhdFeature[];
}

interface CanonicalFeature {
  type: 'Feature';
  properties: {
    routeId: string;
    riverId: string;
    name: string;
    state: string;
    source: string;
    traceMode?: 'network-traced' | 'named-fallback' | 'curated-access-fallback';
    endpointSnapMaxFeet?: number | null;
    fullRouteReviewedOn?: string;
    generalizedPlanningLine?: boolean;
    planningLineDescription?: string;
  };
  geometry: {
    type: 'MultiLineString';
    coordinates: Point[][];
  };
}

const root = process.cwd();
const reviewMode = process.argv.includes('--review-all');
// Explicitly retain reviewed route assets when assembling a small new batch.
// Omit this flag whenever existing route coordinates or trace inputs changed.
const reuseExisting = process.argv.includes('--reuse-existing');
const reviewedPacificNetworkMiles = new Map([
  ['sandy-river-dabney-lewis-clark', 3.3],
  ['molalla-river-meadowbrook-wagon-wheel', 4.6],
  ['tuolumne-river-ceres-neece', 5],
  ['tuolumne-river-neece-riverdale', 3],
  ['wenatchee-river-lake-wenatchee-plain', 8],
  ['wenatchee-river-cashmere-monitor', 4.1],
  ['luckiamute-river-helmick-paddle-access', 11.3],
  ['chetco-river-south-fork-loeb', 8.8],
  ['mad-river-carlson-mad-river-beach', 4.3],
  ['merced-river-stoneman-sentinel', 2.4],
  ['methow-river-carlton-mcfarland', 10.6],
  ['north-santiam-river-stayton-buell-miller', 5.3],
  ['north-santiam-river-buell-miller-greens', 7.9],
  ['alsea-river-mill-creek-salmonberry', 6.7],
  ['sacramento-river-jellys-ferry-bend-bridge', 9.3],
  ['middle-fork-snoqualmie-river-tanner-three-forks', 3.9],
  ['john-day-river-service-creek-twickenham', 12.9],
  ['south-fork-eel-river-lansdale-williams', 5.4],
  ['south-fork-eel-river-williams-leatherwood', 7.6],
  ['east-fork-lewis-river-la-center-paradise-point', 2.3],
  ['rogue-river-riverside-schroeder', 3],
  ['rogue-river-schroeder-whitehorse', 4.6],
  ['rogue-river-whitehorse-griffin', 4.4],
  ['rogue-river-griffin-robertson', 3.5],
  ['umpqua-river-umpqua-landing-osprey', 16.4],
]);
// Old mobile releases can still request route-scoped assets after a catalog
// consolidation. Retain those files when refreshing the current manifest.
const retainLegacyAssets = process.argv.includes('--retain-legacy-assets');
const routeIdArgIndex = process.argv.indexOf('--route-id');
const requestedRouteId = routeIdArgIndex >= 0 ? process.argv[routeIdArgIndex + 1] : null;
const cacheDir = path.join(root, 'node_modules', '.cache', 'route-coordinate-river-audit');
const geometryOutputRoot = reviewMode
  ? path.join(root, 'node_modules', '.cache', 'route-coordinate-review-geometries')
  : path.join(root, 'public', 'data', 'canonical-river-geometries');
const outputPath = reviewMode
  ? path.join(geometryOutputRoot, 'manifest.json')
  : path.join(root, 'public', 'data', 'canonical-river-geometries.json');
const stateOutputDir = path.join(geometryOutputRoot, 'states');
const routeOutputDir = path.join(geometryOutputRoot, 'routes');

async function loadCuratedRouteGeometries(routes: River[], includeGenerated = false) {
  if (reviewMode) return [];

  const currentRouteIds = new Set(routes.map((route) => route.id));
  const features: CanonicalFeature[] = [];
  let fileNames: string[] = [];
  try {
    fileNames = await readdir(routeOutputDir);
  } catch {
    return features;
  }

  for (const fileName of fileNames.filter((name) => name.endsWith('.json'))) {
    try {
      const feature = JSON.parse(
        await readFile(path.join(routeOutputDir, fileName), 'utf8'),
      ) as CanonicalFeature;
      const routeId = feature.properties?.routeId;
      if (
        feature.type === 'Feature'
        && currentRouteIds.has(routeId)
        && (includeGenerated || feature.properties.source !== 'USGS NHD Flowline')
        && feature.geometry?.type === 'MultiLineString'
        && feature.geometry.coordinates.length > 0
      ) {
        features.push(feature);
      }
    } catch {
      // Invalid generated artifacts are discarded by the normal rewrite below.
    }
  }
  return features;
}

function stateSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function routeDataFingerprint(routes: River[]) {
  const input = routes
    .slice()
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((route) => JSON.stringify({
      id: route.id,
      name: route.name,
      riverId: route.riverId,
      state: route.state,
      putIn: route.putIn ? [route.putIn.latitude, route.putIn.longitude] : null,
      takeOut: route.takeOut ? [route.takeOut.latitude, route.takeOut.longitude] : null,
    }))
    .join('\n');
  return createHash('sha256').update(input).digest('hex');
}

function normalizeName(value: string | null | undefined) {
  return (value ?? '')
    .toLowerCase()
    .replace(/\bdeview\b/g, 'de view')
    .replace(/&/g, ' and ')
    .replace(/\bsaint\b/g, 'st')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function namesMatch(routeName: string, nhdName: string | null | undefined) {
  const route = normalizeName(routeName);
  const nhd = normalizeName(nhdName);
  if (route.length === 0 || nhd.length === 0) return false;
  if (route === nhd) return true;

  // The Virginia route catalog preserves the historic Staunton River name,
  // while current NHD flowlines identify this same Roanoke River reach by the
  // downstream basin name. Keep this alias explicit and route-data scoped in
  // the generator rather than treating arbitrary nearby names as equivalent.
  if ((route === 'staunton river' && nhd === 'roanoke river') || (route === 'roanoke river' && nhd === 'staunton river')) {
    return true;
  }

  // NHD often names a reach by its base river while the route catalog keeps
  // a branch/fork qualifier (for example, North Fork Crow vs. Crow River).
  // The route corridor is clipped tightly below, so this relaxed match does
  // not pull in a distant tributary with the same base name.
  const simplify = (value: string) => value.replace(/\b(?:river|creek|branch|of|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const routeBase = simplify(route);
  const nhdBase = simplify(nhd);
  return routeBase === nhdBase || routeBase.includes(nhdBase) || nhdBase.includes(routeBase);
}

function routeBounds(route: River) {
  const points = [route.putIn, route.takeOut].filter(
    (point): point is NonNullable<River['putIn']> =>
      Number.isFinite(point?.latitude) && Number.isFinite(point?.longitude),
  );
  if (points.length < 2) return null;

  const minLon = Math.min(...points.map((point) => point.longitude));
  const maxLon = Math.max(...points.map((point) => point.longitude));
  const minLat = Math.min(...points.map((point) => point.latitude));
  const maxLat = Math.max(...points.map((point) => point.latitude));
  // The Sacramento loops east past Inks Creek before turning back toward Bend.
  // The Umpqua swings west of both landings before returning to Tyee Road.
  const margin = route.id === 'sacramento-river-jellys-ferry-bend-bridge' ? 0.04
    : route.id === 'umpqua-river-umpqua-landing-osprey' ? 0.075 : 0.025;
  return {
    minLon: minLon - margin,
    minLat: minLat - margin,
    maxLon: maxLon + margin,
    maxLat: maxLat + margin,
  };
}

function clipSegmentToBounds(start: Point, end: Point, bounds: ReturnType<typeof routeBounds>) {
  if (!bounds) return null;
  let t0 = 0;
  let t1 = 1;
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const constraints: Array<[number, number]> = [
    [-dx, start[0] - bounds.minLon],
    [dx, bounds.maxLon - start[0]],
    [-dy, start[1] - bounds.minLat],
    [dy, bounds.maxLat - start[1]],
  ];

  for (const [p, q] of constraints) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const ratio = q / p;
    if (p < 0) t0 = Math.max(t0, ratio);
    else t1 = Math.min(t1, ratio);
    if (t0 > t1) return null;
  }

  return [
    [start[0] + dx * t0, start[1] + dy * t0] as Point,
    [start[0] + dx * t1, start[1] + dy * t1] as Point,
  ];
}

function clipPath(pathPoints: number[][], bounds: ReturnType<typeof routeBounds>) {
  const clipped: Point[] = [];
  for (let index = 1; index < pathPoints.length; index += 1) {
    const start = pathPoints[index - 1];
    const end = pathPoints[index];
    if (!start || !end || start.length < 2 || end.length < 2) continue;
    const segment = clipSegmentToBounds([start[0], start[1]], [end[0], end[1]], bounds);
    if (!segment) continue;
    const [segmentStart, segmentEnd] = segment;
    const previous = clipped[clipped.length - 1];
    if (!previous || previous[0] !== segmentStart[0] || previous[1] !== segmentStart[1]) clipped.push(segmentStart);
    if (!previous || segmentEnd[0] !== previous[0] || segmentEnd[1] !== previous[1]) clipped.push(segmentEnd);
  }
  return clipped.length >= 2 ? clipped : null;
}

function dedupeLines(lines: Point[][]) {
  const seen = new Set<string>();
  return lines.filter((line) => {
    const key = line.map((point) => `${point[0].toFixed(6)},${point[1].toFixed(6)}`).join('|');
    const reverseKey = [...line]
      .reverse()
      .map((point) => `${point[0].toFixed(6)},${point[1].toFixed(6)}`)
      .join('|');
    if (seen.has(key) || seen.has(reverseKey)) return false;
    seen.add(key);
    return true;
  });
}

function queryBounds(route: River) {
  const bounds = routeBounds(route);
  if (!bounds) return null;
  return {
    minLon: bounds.minLon - 0.275,
    minLat: bounds.minLat - 0.275,
    maxLon: bounds.maxLon + 0.275,
    maxLat: bounds.maxLat + 0.275,
  };
}

function featureType(feature: NhdFeature) {
  return Number(feature.attributes?.ftype ?? feature.attributes?.FTYPE);
}

async function fetchNhdFeatures(route: River, bounds: NonNullable<ReturnType<typeof routeBounds>>, where: string, cacheSuffix: string) {
  const bbox = `${bounds.minLon.toFixed(4)}-${bounds.minLat.toFixed(4)}-${bounds.maxLon.toFixed(4)}-${bounds.maxLat.toFixed(4)}`;
  const cachePath = path.join(cacheDir, `${route.id}__${bbox}__${cacheSuffix}.json`);
  try {
    const response = JSON.parse(await readFile(cachePath, 'utf8')) as NhdResponse;
    return response.features ?? [];
  } catch {
    // Cache miss.
  }

  const params = new URLSearchParams({
    f: 'json',
    where,
    geometry: `${bounds.minLon},${bounds.minLat},${bounds.maxLon},${bounds.maxLat}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outSR: '4326',
    outFields: 'GNIS_NAME,FTYPE,FCODE',
    returnGeometry: 'true',
    geometryPrecision: '6',
  });
  const response = await fetch(`https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6/query?${params}`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) return [];
  const text = await response.text();
  await mkdir(cacheDir, { recursive: true });
  await writeFile(cachePath, text, 'utf8');
  const parsed = JSON.parse(text) as NhdResponse;
  return parsed.features ?? [];
}

async function loadNhdFeatures(route: River) {
  let files: string[] = [];
  try {
    files = (await readdir(cacheDir)).filter(
      (file) => file.startsWith(`${route.id}__`) && file.endsWith('__all-named.json'),
    );
  } catch {
    // The cache is disposable and may not exist on a clean checkout.
  }
  const file = files[0];
  let namedFeatures: NhdFeature[] = [];
  if (file) {
    const response = JSON.parse(await readFile(path.join(cacheDir, file), 'utf8')) as NhdResponse;
    namedFeatures = response.features ?? [];
  }

  const broadBounds = queryBounds(route);
  if (!broadBounds) return namedFeatures;
  if (namedFeatures.length === 0) {
    namedFeatures = await fetchNhdFeatures(route, broadBounds, 'GNIS_NAME IS NOT NULL', 'generated-all-named');
  }
  return namedFeatures;
}

async function loadNhdNetworkFeatures(route: River) {
  const corridorBounds = routeBounds(route);
  if (!corridorBounds) return [];
  // Fetch the connected hydrography network in the tight route corridor.
  // StreamRiver is preferred by edge cost; ArtificialPath is retained because
  // NHD uses it to carry flow through wide river/waterbody polygons.
  return fetchNhdFeatures(
    route,
    corridorBounds,
    'FTYPE IN (334,336,460,558)',
    'route-network-v1',
  );
}

function pointDistanceMiles(left: Point, right: Point) {
  const latitudeScale = Math.cos(((left[1] + right[1]) * Math.PI) / 360);
  return Math.hypot((left[0] - right[0]) * latitudeScale, left[1] - right[1]) * 69;
}

function networkCostMultiplier(type: number) {
  if (type === 460) return 1;
  if (type === 334) return 1.05;
  if (type === 558) return 1.35;
  if (type === 336) return 4;
  return 10;
}

function traceEndpointErrors(coordinates: Point[], route: River) {
  if (!route.putIn || !route.takeOut || coordinates.length < 2) {
    return { startFeet: Infinity, endFeet: Infinity };
  }
  const first = coordinates[0];
  const last = coordinates.at(-1)!;
  const putIn: Point = [route.putIn.longitude, route.putIn.latitude];
  const takeOut: Point = [route.takeOut.longitude, route.takeOut.latitude];
  const direct = {
    startFeet: pointDistanceMiles(first, putIn) * 5280,
    endFeet: pointDistanceMiles(last, takeOut) * 5280,
  };
  const reversed = {
    startFeet: pointDistanceMiles(last, putIn) * 5280,
    endFeet: pointDistanceMiles(first, takeOut) * 5280,
  };
  return direct.startFeet + direct.endFeet <= reversed.startFeet + reversed.endFeet ? direct : reversed;
}

async function main() {
  const allRoutes = reviewMode ? listAllRiversForAudit() : listRivers();
  const routes = allRoutes
    .filter((route) => !requestedRouteId || route.id === requestedRouteId);
  const outputRoutes = requestedRouteId && !reviewMode ? allRoutes : routes;
  const sourceFingerprint = routeDataFingerprint(outputRoutes);
  const preservedUnmatched = new Set<string>(reuseExisting && !reviewMode
    ? (JSON.parse(await readFile(outputPath, 'utf8')).unmatchedRouteIds ?? [])
    : []);
  const features: CanonicalFeature[] = [];
  const existingFeatures = await loadCuratedRouteGeometries(
    outputRoutes,
    Boolean((requestedRouteId || reuseExisting) && !reviewMode),
  );
  const builtInCuratedFeatures: CanonicalFeature[] = outputRoutes.flatMap((route) => {
    const coordinates = officialCuratedRouteCoordinates[route.id];
    if (!coordinates) return [];
    return [{
      type: 'Feature',
      properties: {
        routeId: route.id,
        riverId: route.riverId,
        name: route.name,
        state: route.state,
        source: route.riverId === 'charles-county-water-trails-maryland'
          ? 'Charles County 2014 water-trail map and DNR public-access GIS; generalized planning line reviewed against Esri imagery, not a navigation track'
          : route.id === 'baltimore-blueway-inner-harbor-heritage' || route.id === 'baltimore-blueway-canton'
          ? 'Baltimore Blueway shoreline trail maps and current dock-owner access guidance; generalized planning line'
          : route.id === 'hammocks-beach-huggins-island-loop'
          ? 'North Carolina Coastal Plain Paddle Trails GIS mapped trail vertices with Hammocks Beach State Park access anchor'
          : route.id === 'erie-canal-little-falls-lock-e18-return'
          ? 'Reviewed USGS NHD channel trace with NYSDEC Rotary Park ramp; official Canalway no-lock out-and-back'
          : route.id === 'north-fork-coeur-dalene-babins-little-north'
          || route.id === 'little-north-fork-coeur-dalene-laverne-mouth'
          ? 'Reviewed USGS NHD Flowline centerline sample with American Whitewater access anchors'
          : route.id === 'james-river-pony-pasture-reedy-creek'
          ? 'American Whitewater reach geometry assembled from named NHD channel segments and documented access anchors'
          : `Curated public-agency and American Whitewater access anchors with route-specific ${pendingTraceMarker} named NHD coverage`,
        traceMode: 'curated-access-fallback',
        endpointSnapMaxFeet: 0,
        ...((route.riverId === 'charles-county-water-trails-maryland' || route.id === 'baltimore-blueway-inner-harbor-heritage' || route.id === 'baltimore-blueway-canton')
          ? { generalizedPlanningLine: true } : {}),
        ...(route.riverId === 'charles-county-water-trails-maryland' ? {
          planningLineDescription: route.id === 'nanjemoy-creek-friendship-farm-park'
            ? 'Generalized access and Church Creek approach illustration only; no marked turnaround or measured option distance. Use the county map and local navigation, not this line as a navigation track.'
            : 'Generalized planning line between published access-site anchors. Published trail mileage is not the measured line length. Verify actual entries, landings and local navigation; not a surveyed navigation track.',
        } : {}),
      },
      geometry: { type: 'MultiLineString', coordinates: [coordinates] },
    }];
  });
  // Prefer a fresh connected NHD route for Russell Gates–Marco Flats when it
  // is available. Keep the reviewed access-anchor line as a fallback for
  // network outages or disconnected hydrography responses.
  const networkPreferredCuratedRouteIds = new Set(
    reuseExisting ? [] : ['blackfoot-river-russell-gates-marco-flats'],
  );
  const networkPreferredCuratedFallbacks = builtInCuratedFeatures.filter((feature) =>
    networkPreferredCuratedRouteIds.has(feature.properties.routeId),
  );
  // These checked-in itineraries include reviewed land carries, locks or loop boundaries.
  // A freshly generated river centerline cannot reconstruct those from the access pins.
  const reviewedItineraries = existingFeatures.filter(feature =>
    feature.properties.fullRouteReviewedOn && !isRouteGeometryHeld(feature.properties.routeId));
  const reviewedIds = new Set(reviewedItineraries.map(feature => feature.properties.routeId));
  let curatedFeatures = [
    ...reviewedItineraries,
    ...existingFeatures.filter((feature) =>
      !reviewedIds.has(feature.properties.routeId) && !isRouteGeometryHeld(feature.properties.routeId)
      && !networkPreferredCuratedRouteIds.has(feature.properties.routeId)
      && (reuseExisting || !builtInCuratedFeatures.some((curated) => curated.properties.routeId === feature.properties.routeId))
      // Reuse mode preserves reviewed assets; a route-scoped refresh preserves
      // every existing asset except the requested route. Full generation
      // rebuilds endpoint-bounded routes so traces follow current coordinates.
      && (requestedRouteId
        ? feature.properties.routeId !== requestedRouteId
        : reuseExisting || !endpointBoundedNamedRoutes.has(feature.properties.routeId))),
    ...builtInCuratedFeatures.filter((feature) =>
      !reviewedIds.has(feature.properties.routeId) && !networkPreferredCuratedRouteIds.has(feature.properties.routeId)
      && !(reuseExisting && existingFeatures.some(
        (existing) => existing.properties.routeId === feature.properties.routeId,
      )),
    ),
  ];
  let matchedRoutes = 0;
  let nextRouteIndex = 0;

  async function processNextRoute() {
    while (nextRouteIndex < routes.length) {
      const route = routes[nextRouteIndex];
      nextRouteIndex += 1;
    if (isRouteGeometryHeld(route.id) || reviewedIds.has(route.id)) continue;
    // A route-scoped curated refresh already has the replacement line. Do not
    // require an unused hydrography request before writing that reviewed asset.
    if ((reuseExisting || requestedRouteId) && curatedFeatures.some(feature => feature.properties.routeId === route.id)) continue;
    if (preservedUnmatched.has(route.id) && route.id !== requestedRouteId) continue;
    const bounds = routeBounds(route);
    if (!bounds || !route.riverId) continue;
    // These runs have parallel channels or unnamed paths through mapped water.
    // Require a connected trace consistent with the reviewed access pair.
    const networkMiles = reviewedPacificNetworkMiles.get(route.id);
    const namedFeatures = networkMiles ? [] : await loadNhdFeatures(route);
    const namedLines = dedupeLines(
      namedFeatures
        .filter((feature) => {
          const namedFlowline = feature.attributes?.gnis_name ?? feature.attributes?.GNIS_NAME;
          return namesMatch(route.name, namedFlowline)
            || (officialNamedRouteAliases[route.id] ?? []).some((alias) => namesMatch(alias, namedFlowline));
        })
        // USGS defines FType 558 as ArtificialPath and FType 460 as the actual
        // StreamRiver. Prefer a connected natural route when it reaches both
        // endpoints; named artificial paths remain available only in this
        // fallback for wide areal rivers and lakes without a visible channel.
        .flatMap((feature) => (feature.geometry?.paths ?? []).map((pathPoints) => clipPath(pathPoints, bounds)))
        .filter((line): line is Point[] => Boolean(line)),
    );
    const namedTrace = route.putIn && route.takeOut
      ? endpointSnappedRiverGeometry(
        stitchRiverLines(
          namedLines,
          route.id === 'crystal-river-marble-redstone' ? 0.03 : undefined,
        ),
        [route.putIn, route.takeOut],
      )
      : null;
    const namedErrors = traceEndpointErrors(namedTrace?.coordinates ?? [], route);
    let trustedNetworkTrace: ReturnType<typeof endpointSnappedRiverNetwork> = null;
    if (networkMiles || namedErrors.startFeet > 500 || namedErrors.endFeet > 500 || route.id === 'willamette-river-peoria-crystal-lake' || route.id === 'allagash-river-churchill-dam-umsaskis') {
      const networkFeatures = await loadNhdNetworkFeatures(route);
      // The connected North Santiam mainstem reaches all three ramps. Unnamed
      // side channels and Cold Creek otherwise shortcut bends below Stayton.
      // At Lansdale a shorter unnamed branch also cuts across the gravel bar.
      const mainstemOnly = route.riverId === 'north-santiam-river-oregon'
        || route.id === 'south-fork-eel-river-lansdale-williams';
      const corridor = mainstemOnly
        ? networkFeatures.filter(f => (f.attributes?.gnis_name ?? f.attributes?.GNIS_NAME) === route.name)
        : networkFeatures;
      const networkLines = corridor.flatMap((feature) =>
        (feature.geometry?.paths ?? [])
          .map((pathPoints) => clipPath(pathPoints, bounds))
          .filter((line): line is Point[] => Boolean(line))
          .map((coordinates) => ({
            coordinates,
            costMultiplier: networkCostMultiplier(featureType(feature)),
              type: featureType(feature),
            name: feature.attributes?.gnis_name ?? feature.attributes?.GNIS_NAME ?? null,
          })),
      );
      const networkRoutePoints = route.putIn && route.takeOut
        ? [route.putIn, ...(officialNetworkWaypoints[route.id] ?? []), route.takeOut]
        : [];
      const maxSnapDistanceMiles = routeEndpointLimitFeet(route.id) / 5280;
      const networkTrace = networkRoutePoints.length >= 2
        ? endpointSnappedRiverNetwork(
            networkLines,
            networkRoutePoints,
            { maxSnapDistanceMiles },
          )
        : null;
      const networkIncludesNamedRoute = networkTrace?.sourceLineIndexes.some((lineIndex) =>
        namesMatch(route.name, networkLines[lineIndex]?.name)
          || (officialNamedRouteAliases[route.id] ?? []).some((alias) => namesMatch(alias, networkLines[lineIndex]?.name)),
      ) ?? false;
      // Horicon's NHD network is composed of unnamed marsh channels around the
      // named Rock River flowline. Its route-specific DNR endpoints and tight
      // corridor provide the source-backed identity; require the bounded
      // network trace but do not discard it solely because channel segments are
      // unnamed in NHD.
      // Modesto lists both legs. The Tuolumne here consists of unnamed NHD
      // artificial paths through stream polygons. Never follow a canal.
      const modestoPath = networkMiles && route.riverId === 'tuolumne-river-california'
        && networkTrace?.sourceLineIndexes.every(i => [460, 558].includes(networkLines[i].type));
      const routeScopedNetworkAllowed = route.id === 'horicon-marsh-greenhead-nebraska' || modestoPath;
      trustedNetworkTrace = networkTrace && (networkIncludesNamedRoute || routeScopedNetworkAllowed) ? networkTrace : null;
    }
    if (networkMiles && !trustedNetworkTrace) throw new Error(`${route.id} needs a connected river trace.`);
    if (route.id === 'allagash-river-churchill-dam-umsaskis' && !trustedNetworkTrace) throw new Error('Upper Allagash requires a connected river-and-lake planning corridor; do not publish disconnected named fragments.');
    const namedFallbackCoordinates = namedTrace && route.putIn && route.takeOut
      ? (pointDistanceMiles(namedTrace.coordinates[0], [route.putIn.longitude, route.putIn.latitude])
        <= pointDistanceMiles(namedTrace.coordinates.at(-1)!, [route.putIn.longitude, route.putIn.latitude])
        ? namedTrace.coordinates
        : [...namedTrace.coordinates].reverse())
      : null;
    let lines = trustedNetworkTrace
      ? [trustedNetworkTrace.coordinates]
      : (route.id === 'crystal-river-marble-redstone' || endpointBoundedNamedRoutes.has(route.id))
        && namedErrors.startFeet <= 500 && namedErrors.endFeet <= 500 && namedFallbackCoordinates
        ? [namedFallbackCoordinates]
        : namedLines;
    if (lines.length === 0) continue;
    // Peoria launches into the narrow alcove east of a wooded island. NHD's
    // nearest centerline is west of that island. These imagery-reviewed
    // channel vertices connect the actual ramp north around the island to the
    // NHD mainstem; never draw a shortcut across the island. Review imagery:
    // World_Imagery MapServer export bbox -123.214,44.452,-123.207,44.459,
    // EPSG:4326, inspected 2026-09-09 against the Water Trail launch guide.
    const peoriaConnector = route.id === 'willamette-river-peoria-crystal-lake';
    if (peoriaConnector) {
      const join = lines[0].findIndex(point => pointDistanceMiles(point, [-123.211383,44.456202]) * 5280 < 20);
      if (lines.length !== 1 || join < 0) throw new Error('Peoria launch connector requires review against the changed NHD trace.');
      lines = [[
        [-123.210155,44.45372],[-123.21022,44.4541],[-123.210321,44.454527],
        [-123.21039,44.454924],[-123.210469,44.455228],[-123.21057,44.455531],
        [-123.210733,44.455749],...lines[0].slice(join),
      ]];
    }
    // At this bend the artificial path crosses the wooded south bank.
    // Follow the visible river between fixed NHD joins (Esri World Imagery,
    // zoom 18, reviewed 2026-12-20). Recheck if the underlying path changes.
    const modestoBend = route.id === 'tuolumne-river-ceres-neece';
    if (modestoBend) {
      const start = lines[0].findIndex(p => pointDistanceMiles(p, [-120.976745, 37.624926]) * 5280 < 10);
      const end = lines[0].findIndex(p => pointDistanceMiles(p, [-120.979422, 37.626347]) * 5280 < 10);
      if (lines.length !== 1 || start < 0 || end <= start) throw new Error('Review the changed Tuolumne trace at Modesto.');
      lines = [[
        ...lines[0].slice(0, start + 1),
        [-120.977519, 37.625215], [-120.977846, 37.625466], [-120.978141, 37.625729],
        [-120.978763, 37.626073], [-120.979037, 37.626180],
        ...lines[0].slice(end),
      ]];
    }
    if (networkMiles) {
      const miles = lines[0].reduce((sum, p, i) => i ? sum + pointDistanceMiles(lines[0][i - 1], p) : sum, 0);
      if (Math.abs(miles - networkMiles) > 0.05 * networkMiles) {
        throw new Error(`${route.id} needs a connected trace within 5% of the reviewed distance. Got ${miles.toFixed(2)} miles.`);
      }
    }
    const publishedErrors = peoriaConnector || modestoBend ? traceEndpointErrors(lines[0], route) : trustedNetworkTrace
      ? traceEndpointErrors(trustedNetworkTrace.coordinates, route)
      : namedErrors;
    matchedRoutes += 1;
    features.push({
      type: 'Feature',
      properties: {
        routeId: route.id,
        riverId: route.riverId,
        name: route.name,
        state: route.state,
        source: peoriaConnector ? 'USGS NHD Flowline with imagery-reviewed Peoria launch connector'
          : modestoBend ? 'USGS NHD Flowline with imagery-reviewed Modesto bend' : 'USGS NHD Flowline',
        ...(route.id === 'allagash-river-churchill-dam-umsaskis' ? { generalizedPlanningLine: true, planningLineDescription: 'USGS river-and-lake planning corridor between DACF facility anchors. The approximately fourteen-mile plan combines nine river miles and five lake miles from the manager brochure; it is not the measured line length. Arrange the below-dam launch and Chase Rapids carry separately. Not a surveyed navigation or portage track.' } : {}),
        traceMode: trustedNetworkTrace ? 'network-traced' : 'named-fallback',
        endpointSnapMaxFeet: Number.isFinite(Math.max(publishedErrors.startFeet, publishedErrors.endFeet))
          ? Math.round(Math.max(publishedErrors.startFeet, publishedErrors.endFeet))
          : null,
      },
      geometry: { type: 'MultiLineString', coordinates: lines },
    });
    }
  }

  await Promise.all(Array.from({ length: 6 }, () => processNextRoute()));
  const generatedNetworkRouteIds = new Set(
    features
      .filter((feature) => feature.properties.traceMode === 'network-traced')
      .map((feature) => feature.properties.routeId),
  );
  curatedFeatures = [
    ...curatedFeatures,
    ...networkPreferredCuratedFallbacks.filter((feature) =>
      !generatedNetworkRouteIds.has(feature.properties.routeId),
    ),
  ];
  const curatedRouteIds = new Set(curatedFeatures.map((feature) => feature.properties.routeId));
  for (let index = features.length - 1; index >= 0; index -= 1) {
    if (curatedRouteIds.has(features[index].properties.routeId)) features.splice(index, 1);
  }
  features.push(...curatedFeatures);
  features.sort((left, right) => left.properties.routeId.localeCompare(right.properties.routeId));
  for (const feature of features) {
    // Reviewed lines can include exact landing and turnaround coordinates.
    // Rounding those breaks equality with the selected access points.
    if (!feature.properties.fullRouteReviewedOn) {
      feature.geometry.coordinates = compactGeometryCoordinates(feature.geometry.coordinates) as Point[][];
    }
    // The Osprey reach has over 19,000 vertices. Preserve the endpoints and
    // remove redundant samples within 0.000002 degrees (at most 23 cm).
    if (feature.properties.routeId === 'umpqua-river-umpqua-landing-osprey') {
      feature.geometry.coordinates = feature.geometry.coordinates.map(line => simplifyOverviewLine(line, 0.000002));
    }
  }
  if (requestedRouteId && !reviewMode) {
    const requestedFeature = features.find((feature) => feature.properties.routeId === requestedRouteId);
    if (!requestedFeature) throw new Error(`No canonical geometry matched requested route ${requestedRouteId}.`);
    await mkdir(routeOutputDir, { recursive: true });
    const requestedRouteOutputPath = path.join(routeOutputDir, `${requestedRouteId}.json`);
    const requestedRouteTemporaryOutputPath = `${requestedRouteOutputPath}.tmp-${process.pid}`;
    await writeFile(requestedRouteTemporaryOutputPath, `${JSON.stringify(requestedFeature)}\n`, 'utf8');
    try {
      await unlink(requestedRouteOutputPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    await rename(requestedRouteTemporaryOutputPath, requestedRouteOutputPath);
    console.log(`Wrote requested route-scoped geometry asset for ${requestedRouteId}`);
    return;
  }
  const matchedRouteIds = new Set(features.map((feature) => feature.properties.routeId));
  const unmatchedRouteIds = outputRoutes.map((route) => route.id).filter((routeId) => !matchedRouteIds.has(routeId));
  const metadata = {
    routeCount: outputRoutes.length,
    matchedRouteCount: features.length,
    networkTracedRouteCount: features.filter((feature) => feature.properties.traceMode === 'network-traced').length,
    namedFallbackRouteCount: features.filter((feature) => feature.properties.traceMode === 'named-fallback').length,
    // Count the mutually exclusive trace modes rather than relying on the
    // source label. Some reviewed traces retain a USGS source label while
    // using a route-specific connector or other curated geometry.
    curatedRouteCount: features.filter((feature) => feature.properties.traceMode === 'curated-access-fallback').length,
    unmatchedRouteIds,
    routeDataFingerprint: sourceFingerprint,
    catalogRouteDataFingerprint: sourceFingerprint,
    coverageMode: 'generated',
  };

  await mkdir(stateOutputDir, { recursive: true });
  await mkdir(routeOutputDir, { recursive: true });
  // Overwrite the stable asset with a tombstone so old cached geometry URLs do
  // not keep serving a known incomplete line. Exclude it from mapped coverage.
  for (const route of outputRoutes.filter(route => isRouteGeometryHeld(route.id))) {
    await writeFile(path.join(routeOutputDir, `${route.id}.json`), `${JSON.stringify({ type: 'Feature', properties: { routeId: route.id, riverId: route.riverId, state: route.state, source: 'PaddleToday route geometry review', geometryReviewStatus: 'withheld', geometryReviewReason: routeGeometryReviewHolds.get(route.id) }, geometry: null })}\n`, 'utf8');
  }
  const stateGroups = new Map<string, CanonicalFeature[]>();
  for (const feature of features) {
    const key = stateSlug(feature.properties.state);
    const group = stateGroups.get(key) ?? [];
    group.push(feature);
    stateGroups.set(key, group);
  }
  await Promise.all(
    [...stateGroups.entries()].map(async ([slug, stateFeatures]) => {
      const stateOutputPath = path.join(stateOutputDir, `${slug}.json`);
      const stateTemporaryOutputPath = `${stateOutputPath}.tmp-${process.pid}`;
      // State bundles are map-serving assets; endpointSnapMaxFeet is a
      // route-audit diagnostic already retained in every route-scoped file.
      // Omitting that repeated field keeps the bounded aggregate state bundle
      // below its audited payload cap without changing route geometry.
      const stateMapFeatures = stateFeatures.map((feature) => ({
        ...feature,
        properties: {
          ...feature.properties,
          endpointSnapMaxFeet: undefined,
        },
      }));
      await writeFile(
        stateTemporaryOutputPath,
        `${JSON.stringify({ type: 'FeatureCollection', source: 'USGS NHD Flowline', scope: 'state', state: stateFeatures[0]?.properties.state ?? '', ...metadata, features: stateMapFeatures })}\n`,
        'utf8',
      );
      try {
        await rename(stateTemporaryOutputPath, stateOutputPath);
      } catch (error) {
        // A separate Windows process can briefly lock an unrelated state
        // bundle. Preserve that existing artifact and continue regenerating
        // unlocked states and route-scoped assets; the audit will still expose
        // any resulting state-bundle drift.
        if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
        console.warn(`Skipped locked state geometry asset ${slug}; existing file preserved.`);
        try {
          await unlink(stateTemporaryOutputPath);
        } catch {
          // Best-effort cleanup only; the next run can replace this temp file.
        }
      }
    }),
  );

  const expectedRouteFiles = new Set([...features.map((feature) => `${feature.properties.routeId}.json`), ...outputRoutes.filter(route => isRouteGeometryHeld(route.id)).map(route => `${route.id}.json`)]);
  await Promise.all(
    (await readdir(routeOutputDir))
      .filter((fileName) => !retainLegacyAssets && fileName.endsWith('.json') && !expectedRouteFiles.has(fileName))
      .map(async (fileName) => {
        try {
          await unlink(path.join(routeOutputDir, fileName));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
          console.warn(`Skipped locked stale route geometry asset ${fileName}; existing file preserved.`);
        }
      }),
  );
  await Promise.all(
    features.map(async (feature) => {
      const routeOutputPath = path.join(routeOutputDir, `${feature.properties.routeId}.json`);
      const routeTemporaryOutputPath = `${routeOutputPath}.tmp-${process.pid}`;
      await writeFile(routeTemporaryOutputPath, `${JSON.stringify(feature)}\n`, 'utf8');
      // Windows rename() does not replace an existing destination. Remove
      // only the exact generated route artifact immediately before the
      // atomic rename; the temporary file remains available if writing fails.
      try {
        await unlink(routeOutputPath);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT' && code !== 'EPERM') throw error;
        if (code === 'EPERM') {
          console.warn(`Skipped locked route geometry asset ${feature.properties.routeId}; existing file preserved.`);
          try {
            await unlink(routeTemporaryOutputPath);
          } catch {
            // Best-effort cleanup only; the next run can replace this temp file.
          }
          return;
        }
      }
      await rename(routeTemporaryOutputPath, routeOutputPath);
    }),
  );

  const states = [...stateGroups.entries()]
    .map(([slug, stateFeatures]) => ({
      slug,
      state: stateFeatures[0]?.properties.state ?? '',
      routeCount: stateFeatures.length,
      path: `/data/canonical-river-geometries/states/${slug}.json`,
    }))
    .sort((left, right) => left.state.localeCompare(right.state));
  await mkdir(path.dirname(outputPath), { recursive: true });
  // The root asset is deliberately only a manifest. Route detail requests use
  // route-scoped files, while state and national maps opt into state bundles.
  const outputText = `${JSON.stringify({
    type: 'CanonicalGeometryManifest',
    source: 'USGS NHD Flowline',
    ...metadata,
    states,
    routePathTemplate: '/data/canonical-river-geometries/routes/{routeId}.json',
  })}\n`;
  const temporaryOutputPath = `${outputPath}.tmp-${process.pid}`;
  await writeFile(temporaryOutputPath, outputText, 'utf8');
  await rename(temporaryOutputPath, outputPath);

  console.log(`Wrote a canonical geometry manifest for ${features.length} matched routes to ${path.relative(root, outputPath)}`);
  console.log(`Wrote ${stateGroups.size} state-scoped geometry assets to ${path.relative(root, stateOutputDir)}`);
  console.log(`Wrote ${features.length} route-scoped geometry assets to ${path.relative(root, routeOutputDir)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
