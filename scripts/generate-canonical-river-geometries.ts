import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { endpointSnappedRiverGeometry, endpointSnappedRiverNetwork, stitchRiverLines } from '@paddletoday/geo';
import { listAllRiversForAudit, listRivers } from '../src/lib/rivers';
import type { River } from '../src/lib/types';
import { compactGeometryCoordinates } from './lib/compact-geometry';
import { isRouteGeometryHeld, routeGeometryReviewHolds } from '../src/lib/route-geometry-review-holds.js';

type Point = [number, number];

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

// Some official water trails cross lake chains where the shortest connected
// NHD path is not the published paddling route. These authoritative access
// points keep the network trace on the documented corridor.
const officialNetworkWaypoints: Record<string, Array<{ latitude: number; longitude: number }>> = {
  'rice-creek-peltier-to-long-lake': [
    { latitude: 45.1637486, longitude: -93.1154357 }, // Aqua Lane, after the northern lake chain.
  ],
  'crystal-river-marble-redstone': [
    { latitude: 39.0997096, longitude: -107.261717 }, // Bogan Flats Campground / mid-reach anchor.
  ],
  'black-creek-old-highway-49-fairley': [
    { latitude: 30.99424, longitude: -89.05088 }, // Janice Landing public Forest Service access.
    { latitude: 30.96858, longitude: -89.00513 }, // Cypress Creek Landing public Forest Service access.
  ],
};

// A few route records use a human-facing trail name while NHD stores the
// underlying named waterway. Keep these aliases route-scoped and source-backed
// so a generic fuzzy match cannot pull in an unrelated nearby flowline.
const officialNamedRouteAliases: Record<string, string[]> = {
  'connecticut-river-wilson-ledyard': ['Connecticut River'],
  'connecticut-river-ledyard-east-wilder': ['Connecticut River'],
  'connecticut-river-bedell-orford': ['Connecticut River'],
  'connecticut-river-orford-wilson': ['Connecticut River'],
  'connecticut-river-bedell-wilson': ['Connecticut River'],
  'spokane-river-aubrey-white-plese-flats': ['Spokane River'],
  'spokane-river-aubrey-white-nine-mile-dam': ['Spokane River'],
  'spokane-river-redband-tj-meenach': ['Spokane River'],
  'spokane-river-tj-meenach-aubrey-white': ['Spokane River'],
  'spokane-river-aubrey-white-riverside': ['Spokane River'],
  'spokane-river-tj-meenach-riverside': ['Spokane River'],
  'spokane-river-tj-meenach-plese-flats': ['Spokane River'],
  'spokane-river-plese-flats-nine-mile-dam': ['Spokane River'],
  'spokane-river-tj-meenach-nine-mile-dam': ['Spokane River'],
  'androscoggin-river-errol-dummer': ['Androscoggin River'],
  'androscoggin-river-dummer-shelburne': ['Androscoggin River'],
  'androscoggin-river-errol-shelburne': ['Androscoggin River'],
  'carson-river-east-silver-saddle-carson-river-park': ['Carson River'],
  'carson-river-carson-river-park-santa-maria': ['Carson River'],
  'carson-river-east-silver-saddle-morgan-mill': ['Carson River'],
  'carson-river-carson-river-park-morgan-mill': ['Carson River'],
  'carson-river-morgan-mill-santa-maria': ['Carson River'],
  'carson-river-east-silver-saddle-santa-maria': ['Carson River'],
  'east-fork-carson-hangmans-bridge-washoe-road': ['East Fork Carson River'],
  'east-walker-river-squeeze-skull': ['East Walker River', 'Walker River'],
  'east-walker-river-squeeze-riverbend': ['East Walker River', 'Walker River'],
  'east-walker-river-skull-last-call': ['East Walker River', 'Walker River'],
  'east-walker-river-squeeze-last-call': ['East Walker River', 'Walker River'],
  'east-walker-river-skull-riverbend': ['East Walker River', 'Walker River'],
  'east-walker-river-riverbend-last-call': ['East Walker River', 'Walker River'],
  'rio-grande-ute-mountain': ['Rio Grande'],
  'rio-grande-ute-mountain-stateline-lee': ['Rio Grande'],
  'truckee-river-lockwood-usa-parkway': ['Truckee River'],
  'gila-river-old-safford-dry-canyon': ['Gila River'],
  'horicon-marsh-greenhead-nebraska': ['Rock River', 'East Branch Rock River'],
  'nine-mile-creek-munro-pumphouse': ['Ninemile Creek', 'Nine Mile Creek'],
  'prime-hook-creek-foords-waples': ['Primehook Creek', 'Prime Hook Creek'],
  'bogue-chitto-river-pearl-street-boat-ramp-road': ['Bogue Chitto'],
  'bogue-chitto-river-boat-ramp-road-state-park': ['Bogue Chitto'],
  'bogue-chitto-river-state-park-highway-21-sun': ['Bogue Chitto'],
  'bogue-chitto-river-pearl-street-state-park': ['Bogue Chitto'],
  'bogue-chitto-river-boat-ramp-road-highway-21-sun': ['Bogue Chitto'],
  'bogue-chitto-river-pearl-street-highway-21-sun': ['Bogue Chitto'],
  'deerfield-river-fife-brook-zoar-picnic': ['Deerfield River'],
  'deerfield-river-zoar-picnic-shunpike': ['Deerfield River'],
  'deerfield-river-shunpike-east-charlemont': ['Deerfield River'],
  'hoosic-river-ashton-laurens-launch': ['Hoosic River'],
  'deerfield-river-fife-brook-shunpike': ['Deerfield River'],
  'deerfield-river-zoar-picnic-east-charlemont': ['Deerfield River'],
  'deerfield-river-fife-brook-east-charlemont': ['Deerfield River'],
  'deerfield-river-monroe-bridge-dunbar': ['Deerfield River'],
  'deerfield-river-wilcox-hollow-stillwater': ['Deerfield River'],
  'quaboag-river-lucy-stone-route-67': ['Quaboag River'],
  'quaboag-river-west-warren-route-67': ['Quaboag River'],
  'ware-river-park-new-furnace': ['Ware River'],
  'millers-river-erving-millers-falls': ['Millers River'],
  'millers-river-erving-route-2-rest-area': ['Millers River'],
  'millers-river-route-2-rest-area-millers-falls': ['Millers River'],
  'millers-river-cass-meadow-orange-riverfront': ['Millers River'],
  'millers-river-south-main-dam-arch-street': ['Millers River'],
  'millers-river-railroad-route-2': ['Millers River'],
  'millers-river-railroad-millers-falls': ['Millers River'],
  'millers-river-farley-route-2': ['Millers River'],
  'millers-river-farley-millers-falls': ['Millers River'],
  'millers-river-railroad-farley': ['Millers River'],
  'millers-river-erving-farley': ['Millers River'],
  'millers-river-cass-meadow-route-2': ['Millers River'],
  'millers-river-cass-meadow-millers-falls': ['Millers River'],
  'millers-river-cass-meadow-farley': ['Millers River'],
  'millers-river-south-main-dam-farley': ['Millers River'],
  'millers-river-south-main-dam-route-2': ['Millers River'],
  'millers-river-south-main-dam-millers-falls': ['Millers River'],
  'millers-river-south-main-dam-railroad': ['Millers River'],
  'millers-river-erving-railroad': ['Millers River'],
  'millers-river-erving-south-main-dam': ['Millers River'],
  'millers-river-cass-meadow-railroad': ['Millers River'],
  'willamette-river-alton-baker-harrisburg': ['Willamette River'],
  'willamette-river-marshall-island-harrisburg': ['Willamette River'],
  'willamette-river-harrisburg-peoria': ['Willamette River'],
  'willamette-river-harrisburg-mccartney': ['Willamette River'],
  'willamette-river-mccartney-peoria': ['Willamette River'],
  'willamette-river-harrisburg-irish-bend': ['Willamette River'],
  'willamette-river-irish-bend-peoria': ['Willamette River'],
  'willamette-river-norwood-peoria': ['Willamette River'],
  'willamette-river-harrisburg-harkens': ['Willamette River'],
  'willamette-river-harkens-irish-bend': ['Willamette River'],
  'willamette-river-marshall-island-mccartney': ['Willamette River'],
  'willamette-river-harrisburg-norwood': ['Willamette River'],
  'willamette-river-mccartney-irish-bend': ['Willamette River'],
  'willamette-river-marshall-island-irish-bend': ['Willamette River'],
  'willamette-river-alton-baker-marshall-island': ['Willamette River'],
  'willamette-river-alton-baker-mccartney': ['Willamette River'],
  'willamette-river-alton-baker-harkens': ['Willamette River'],
  'willamette-river-alton-baker-irish-bend': ['Willamette River'],
  'willamette-river-alton-baker-norwood': ['Willamette River'],
  'willamette-river-alton-baker-peoria': ['Willamette River'],
  'willamette-river-marshall-island-peoria': ['Willamette River'],
  'willamette-river-marshall-island-norwood': ['Willamette River'],
  'willamette-river-harkens-peoria': ['Willamette River'],
  'willamette-river-irish-bend-norwood': ['Willamette River'],
  'willamette-river-alton-baker-crystal-lake': ['Willamette River'],
  'willamette-river-alton-baker-michaels': ['Willamette River'],
  'willamette-river-alton-baker-hyak': ['Willamette River'],
  'willamette-river-marshall-island-harkens': ['Willamette River'],
  'willamette-river-marshall-island-crystal-lake': ['Willamette River'],
  'willamette-river-marshall-island-michaels': ['Willamette River'],
  'willamette-river-harrisburg-crystal-lake': ['Willamette River'],
  'willamette-river-mccartney-harkens': ['Willamette River'],
  'willamette-river-mccartney-norwood': ['Willamette River'],
  'willamette-river-harkens-norwood': ['Willamette River'],
  'willamette-river-harrisburg-michaels': ['Willamette River'],
  'willamette-river-harrisburg-hyak': ['Willamette River'],
  'willamette-river-harkens-michaels': ['Willamette River'],
  'willamette-river-harkens-hyak': ['Willamette River'],
  'willamette-river-mccartney-michaels': ['Willamette River'],
  'willamette-river-mccartney-hyak': ['Willamette River'],
  'willamette-river-irish-bend-michaels': ['Willamette River'],
  'willamette-river-irish-bend-hyak': ['Willamette River'],
  'willamette-river-norwood-michaels': ['Willamette River'],
  'willamette-river-norwood-hyak': ['Willamette River'],
  'willamette-river-peoria-hyak': ['Willamette River'],
  'russian-river-healdsburg-wohler': ['Russian River'],
  'russian-river-healdsburg-mirabel': ['Russian River'],
  'russian-river-healdsburg-steelhead': ['Russian River'],
  'russian-river-wohler-steelhead': ['Russian River'],
  'black-creek-big-creek-old-highway-49': ['Black Creek'],
  'black-creek-janice-cypress': ['Black Creek'],
  'black-creek-cypress-fairley': ['Black Creek'],
  'black-creek-big-creek-cypress': ['Black Creek'],
  'black-creek-janice-fairley': ['Black Creek'],
  'black-creek-big-creek-fairley': ['Black Creek'],
  'bayou-teche-port-barre-leonville': ['Bayou Teche'],
  'bayou-teche-leonville-arnaudville': ['Bayou Teche'],
  'bayou-teche-arnaudville-poche-bridge': ['Bayou Teche'],
  'bayou-teche-poche-bridge-breaux-bridge': ['Bayou Teche'],
  'bayou-teche-breaux-bridge-parks': ['Bayou Teche'],
  'bayou-teche-parks-st-martinville': ['Bayou Teche'],
  'bayou-teche-st-martinville-loreauville': ['Bayou Teche'],
  'bayou-teche-loreauville-new-iberia': ['Bayou Teche'],
  'bayou-teche-new-iberia-jeanerette': ['Bayou Teche'],
  'bayou-teche-jeanerette-charenton': ['Bayou Teche'],
  'bayou-teche-charenton-baldwin': ['Bayou Teche'],
  'bayou-teche-baldwin-franklin': ['Bayou Teche'],
  'bayou-teche-franklin-centerville': ['Bayou Teche'],
  'bayou-teche-charenton-centerville': ['Bayou Teche'],
  'bayou-teche-port-barre-arnaudville': ['Bayou Teche'],
  'bayou-teche-port-barre-poche-bridge': ['Bayou Teche'],
  'bayou-teche-port-barre-breaux-bridge': ['Bayou Teche'],
  'bayou-teche-leonville-poche-bridge': ['Bayou Teche'],
  'bayou-teche-leonville-breaux-bridge': ['Bayou Teche'],
  'bayou-teche-arnaudville-breaux-bridge': ['Bayou Teche'],
  'bayou-teche-arnaudville-parks': ['Bayou Teche'],
  'bayou-teche-poche-bridge-parks': ['Bayou Teche'],
  'bayou-teche-breaux-bridge-st-martinville': ['Bayou Teche'],
  'bayou-teche-parks-loreauville': ['Bayou Teche'],
  'bayou-teche-leonville-parks': ['Bayou Teche'],
  'bayou-teche-arnaudville-st-martinville': ['Bayou Teche'],
  'bayou-teche-poche-bridge-st-martinville': ['Bayou Teche'],
  'bayou-teche-poche-bridge-loreauville': ['Bayou Teche'],
  'bayou-teche-breaux-bridge-loreauville': ['Bayou Teche'],
  'bayou-teche-st-martinville-new-iberia': ['Bayou Teche'],
  'bayou-teche-loreauville-jeanerette': ['Bayou Teche'],
  'bayou-teche-new-iberia-charenton': ['Bayou Teche'],
  'bayou-teche-jeanerette-baldwin': ['Bayou Teche'],
  'bayou-teche-baldwin-centerville': ['Bayou Teche'],
  'bayou-teche-port-barre-st-martinville': ['Bayou Teche'],
  'bayou-teche-leonville-st-martinville': ['Bayou Teche'],
  'bayou-teche-leonville-loreauville': ['Bayou Teche'],
  'bayou-teche-arnaudville-loreauville': ['Bayou Teche'],
  'bayou-teche-arnaudville-new-iberia': ['Bayou Teche'],
  'bayou-teche-poche-bridge-new-iberia': ['Bayou Teche'],
  'bayou-teche-breaux-bridge-new-iberia': ['Bayou Teche'],
  'bayou-teche-parks-new-iberia': ['Bayou Teche'],
  'bayou-teche-st-martinville-jeanerette': ['Bayou Teche'],
  'bayou-teche-loreauville-charenton': ['Bayou Teche'],
  'broad-river-peak-harbison': ['Broad River'],
  'broad-river-ninety-nine-islands-daltons': ['Broad River'],
  'broad-river-daltons-lockhart': ['Broad River'],
  'broad-river-daltons-broad-river-landing': ['Broad River'],
  'broad-river-daltons-neal-shoals': ['Broad River'],
  'broad-river-daltons-sandy': ['Broad River'],
  'broad-river-lockhart-broad-river-landing': ['Broad River'],
  'broad-river-broad-river-landing-neal-shoals': ['Broad River'],
  'broad-river-neal-shoals-sandy': ['Broad River'],
  'broad-river-sandy-shelton': ['Broad River'],
  'broad-river-shelton-strother': ['Broad River'],
  'broad-river-lockhart-neal-shoals': ['Broad River'],
  'broad-river-lockhart-sandy': ['Broad River'],
  'broad-river-lockhart-shelton': ['Broad River'],
  'broad-river-lockhart-strother': ['Broad River'],
  'broad-river-broad-river-landing-sandy': ['Broad River'],
  'broad-river-broad-river-landing-shelton': ['Broad River'],
  'broad-river-broad-river-landing-strother': ['Broad River'],
  'broad-river-neal-shoals-shelton': ['Broad River'],
  'broad-river-neal-shoals-strother': ['Broad River'],
  'broad-river-sandy-strother': ['Broad River'],
  'russian-river-healdsburg-sunset': ['Russian River'],
  'russian-river-healdsburg-forestville': ['Russian River'],
  'russian-river-wohler-mirabel': ['Russian River'],
  'russian-river-wohler-sunset': ['Russian River'],
  'russian-river-healdsburg-guerneville': ['Russian River'],
  'russian-river-wohler-guerneville': ['Russian River'],
  'russian-river-mirabel-guerneville': ['Russian River'],
  'russian-river-sunset-guerneville': ['Russian River'],
  'russian-river-mirabel-steelhead': ['Russian River'],
  'russian-river-mirabel-sunset': ['Russian River'],
  'russian-river-mirabel-forestville': ['Russian River'],
  'russian-river-wohler-forestville': ['Russian River'],
  'russian-river-steelhead-guerneville': ['Russian River'],
  'russian-river-forestville-guerneville': ['Russian River'],
  'truckee-river-crystal-peak-wingfield': ['Truckee River'],
  'truckee-river-crystal-peak-crissie-caughlin': ['Truckee River'],
  'truckee-river-mayberry-crissie-caughlin': ['Truckee River'],
  'truckee-river-crissie-caughlin-idlewild': ['Truckee River'],
  'truckee-river-crystal-peak-idlewild': ['Truckee River'],
  'truckee-river-crystal-peak-cottonwood': ['Truckee River'],
  'truckee-river-idlewild-cottonwood': ['Truckee River'],
  'truckee-river-cottonwood-lockwood': ['Truckee River'],
  'truckee-river-mayberry-lockwood': ['Truckee River'],
  'truckee-river-wingfield-lockwood': ['Truckee River'],
  'truckee-river-crystal-peak-lockwood': ['Truckee River'],
  'truckee-river-idlewild-lockwood': ['Truckee River'],
  'woonasquatucket-river-georgiaville-whipple': ['Woonasquatucket River'],
  'woonasquatucket-river-georgiaville-esmond': ['Woonasquatucket River'],
  'woonasquatucket-river-georgiaville-cricket': ['Woonasquatucket River'],
  'woonasquatucket-river-esmond-cricket': ['Woonasquatucket River'],
  'woonasquatucket-river-manton-riverside': ['Woonasquatucket River'],
  'woonasquatucket-river-manton-waterplace': ['Woonasquatucket River'],
  'woonasquatucket-river-riverside-waterplace': ['Woonasquatucket River'],
  'woonasquatucket-river-waterplace-south-water': ['Woonasquatucket River'],
  'woonasquatucket-river-georgiaville-waterplace': ['Woonasquatucket River'],
  'woonasquatucket-river-georgiaville-south-water': ['Woonasquatucket River'],
  'woonasquatucket-river-cricket-waterplace': ['Woonasquatucket River'],
  'black-creek-big-creek-janice': ['Black Creek'],
  'edisto-river-mars-oldfield-givhans': ['Edisto River'],
  'edisto-river-givhans-messervy': ['Edisto River'],
  'edisto-river-messervy-good-hope': ['Edisto River'],
  'edisto-river-mars-oldfield-messervy': ['Edisto River'],
  'edisto-river-givhans-good-hope': ['Edisto River'],
  'edisto-river-mars-oldfield-good-hope': ['Edisto River'],
  'rio-chama-el-vado-chavez': ['Rio Chama'],
  'rio-chama-chavez-big-eddy': ['Rio Chama'],
  'rio-chama-el-vado-big-eddy': ['Rio Chama'],
  'black-creek-old-highway-49-janice': ['Black Creek'],
  'black-creek-old-highway-49-cypress': ['Black Creek'],
  'black-creek-old-highway-49-fairley': ['Black Creek'],
  'black-creek-churchwell-big-creek': ['Black Creek'],
  'black-creek-old-highway-49-moodys': ['Black Creek'],
  'black-creek-moodys-janice': ['Black Creek'],
  'black-creek-churchwell-old-highway-49': ['Black Creek'],
  'black-creek-moodys-cypress': ['Black Creek'],
  'black-creek-moodys-fairley': ['Black Creek'],
  'black-creek-old-highway-49-ashe-nursery': ['Black Creek'],
  'black-creek-big-creek-ashe-nursery': ['Black Creek'],
  'black-creek-churchwell-ashe-nursery': ['Black Creek'],
  'black-creek-big-creek-moodys': ['Black Creek'],
  'black-creek-churchwell-moodys': ['Black Creek'],
  'black-creek-churchwell-janice': ['Black Creek'],
  'black-creek-churchwell-cypress': ['Black Creek'],
  'black-creek-churchwell-fairley': ['Black Creek'],
  'black-creek-ashe-nursery-moodys': ['Black Creek'],
  'black-creek-ashe-nursery-janice': ['Black Creek'],
  'black-creek-ashe-nursery-cypress': ['Black Creek'],
  'black-creek-ashe-nursery-fairley': ['Black Creek'],
  'coosa-river-jordan-dam-corn-creek': ['Coosa River', 'Coosa'],
  'coosa-river-corn-creek-gold-star': ['Coosa River', 'Coosa'],
  'coosa-river-jordan-dam-gold-star': ['Coosa River', 'Coosa'],
  'tallapoosa-river-bibbys-germanys-ferry': ['Tallapoosa River', 'Tallapoosa'],
  'tallapoosa-river-germanys-horseshoe-bend': ['Tallapoosa River', 'Tallapoosa'],
  'tallapoosa-river-horseshoe-bend-jay-bird': ['Tallapoosa River', 'Tallapoosa'],
  'tallapoosa-river-bibbys-horseshoe-bend': ['Tallapoosa River', 'Tallapoosa'],
  'tallapoosa-river-germanys-jay-bird': ['Tallapoosa River', 'Tallapoosa'],
  'tallapoosa-river-bibbys-jay-bird': ['Tallapoosa River', 'Tallapoosa'],
  'tallapoosa-river-peters-island-jay-bird': ['Tallapoosa River', 'Tallapoosa'],
  'bartram-globe-creek-french-hubbard': ['Tensaw River', 'Alabama River', 'Mobile River'],
  'bartram-red-hill-hubbard-loop': ['Tensaw River', 'Alabama River'],
  'bartram-douglas-lake-upper-bryant-loop': ['Tensaw River'],
  'bartram-richardson-island-rice-loop': ['Tensaw River'],
  'bartram-fisher-island-rice-loop': ['Tensaw River'],
  'bartram-indian-mound-rice-loop': ['Tensaw River', 'Mobile River'],
  'bartram-two-rivers-rice-loop': ['Tensaw River', 'Alabama River'],
  'bartram-spoonbill-french-hubbard': ['Alabama River', 'Tensaw River'],
  'bartram-spoonbill-two-rivers-french-rice': ['Alabama River', 'Tensaw River'],
  'bartram-jug-lake-rice-loop': ['Tensaw River'],
  'bartram-canal-island-french-hubbard': ['Tensaw River'],
  'bartram-dead-lake-upper-bryant-loop': ['Tensaw River'],
  'bartram-canal-dead-french-upper-bryant': ['Tensaw River', 'Alabama River'],
  'clark-fork-river-milltown-sharon': ['Clark Fork', 'Clark Fork River'],
  'clark-fork-river-sharon-jacobs-island': ['Clark Fork', 'Clark Fork River'],
  'clark-fork-river-jacobs-silver-park': ['Clark Fork', 'Clark Fork River'],
  'clark-fork-river-milltown-jacobs-island': ['Clark Fork', 'Clark Fork River'],
  'clark-fork-river-sharon-silver-park': ['Clark Fork', 'Clark Fork River'],
  'clark-fork-river-milltown-silver-park': ['Clark Fork', 'Clark Fork River'],
  'blackfoot-river-whitaker-johnsrud': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-russell-gates-roundup': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-johnsrud-weigh-station': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-roundup-johnsrud': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-scotty-brown-johnsrud': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-k-ross-toole-johnsrud': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-k-ross-toole-angevine': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-angevine-marco-flats': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-marco-flats-weigh-station': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-k-ross-toole-marco-flats': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-angevine-johnsrud': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-marco-flats-johnsrud': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-k-ross-toole-weigh-station': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-angevine-weigh-station': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-russell-gates-scotty-brown': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-russell-gates-whitaker': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-russell-gates-johnsrud': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-scotty-brown-roundup': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-scotty-brown-whitaker': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-roundup-whitaker': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-russell-gates-weigh-station': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-scotty-brown-weigh-station': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-roundup-weigh-station': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-whitaker-weigh-station': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-roundup-k-ross-toole': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-roundup-angevine': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-roundup-marco-flats': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-whitaker-k-ross-toole': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-whitaker-angevine': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-whitaker-marco-flats': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-russell-gates-k-ross-toole': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-russell-gates-angevine': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-scotty-brown-k-ross-toole': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-scotty-brown-angevine': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-russell-gates-marco-flats': ['Blackfoot', 'Blackfoot River'],
  'blackfoot-river-scotty-brown-marco-flats': ['Blackfoot', 'Blackfoot River'],
  'colorado-river-hoover-dam-willow-beach': ['Colorado River'],
  'colorado-river-willow-beach-eldorado-canyon': ['Colorado River'],
  'colorado-river-eldorado-canyon-cottonwood-cove': ['Colorado River'],
  'colorado-river-hoover-dam-eldorado-canyon': ['Colorado River'],
  'colorado-river-willow-beach-cottonwood-cove': ['Colorado River'],
  'colorado-river-hoover-dam-cottonwood-cove': ['Colorado River'],
  'pemigewasset-river-livermore-falls-plymouth': ['Pemigewasset River'],
  'pemigewasset-river-plymouth-coolidge-woods': ['Pemigewasset River'],
  'pemigewasset-river-coolidge-woods-shaw-cove': ['Pemigewasset River'],
  'pemigewasset-river-livermore-falls-coolidge-woods': ['Pemigewasset River'],
  'pemigewasset-river-plymouth-shaw-cove': ['Pemigewasset River'],
  'pemigewasset-river-livermore-falls-shaw-cove': ['Pemigewasset River'],
  'contoocook-river-federal-riverway-park': ['Contoocook River'],
  'contoocook-riverway-park-canoe-company': ['Contoocook River'],
  'contoocook-river-federal-canoe-company': ['Contoocook River'],
  'saco-river-bartlett-cooks-crossing': ['Saco River'],
  'saco-river-first-bridge-davis-park': ['Saco River'],
  'saco-river-davis-park-smith-eastman': ['Saco River'],
  'saco-river-first-bridge-smith-eastman': ['Saco River'],
  'saco-river-bartlett-davis-park': ['Saco River'],
  'saco-river-bartlett-smith-eastman': ['Saco River'],
  'saco-river-cooks-crossing-davis-park': ['Saco River'],
  'saco-river-cooks-crossing-smith-eastman': ['Saco River'],
  'saco-river-bartlett-first-bridge': ['Saco River'],
  'saco-river-cooks-crossing-first-bridge': ['Saco River'],
  'lamoille-river-upper-access-morrisville-oxbow': ['Lamoille River'],
  'lamoille-river-cadyville-waterman-brook': ['Lamoille River'],
  'lamoille-river-dog-head-dorothy-smith': ['Lamoille River'],
  'lamoille-river-dorothy-smith-fairfax-falls': ['Lamoille River'],
  'lamoille-river-fairfax-arrowhead': ['Lamoille River'],
  'lamoille-river-upper-access-cadyville': ['Lamoille River'],
  'lamoille-river-upper-access-waterman': ['Lamoille River'],
  'lamoille-river-upper-access-dog-head': ['Lamoille River'],
  'lamoille-river-upper-access-dorothy-smith': ['Lamoille River'],
  'lamoille-river-upper-access-fairfax': ['Lamoille River'],
  'lamoille-river-oxbow-waterman': ['Lamoille River'],
  'lamoille-river-cadyville-dog-head': ['Lamoille River'],
  'lamoille-river-waterman-dorothy-smith': ['Lamoille River'],
  'lamoille-river-dog-head-fairfax': ['Lamoille River'],
  'lamoille-river-dorothy-smith-arrowhead': ['Lamoille River'],
  'lamoille-river-oxbow-cadyville': ['Lamoille River'],
  'lamoille-river-oxbow-dog-head': ['Lamoille River'],
  'lamoille-river-oxbow-dorothy-smith': ['Lamoille River'],
  'lamoille-river-oxbow-fairfax': ['Lamoille River'],
  'lamoille-river-oxbow-arrowhead': ['Lamoille River'],
  'lamoille-river-cadyville-dorothy-smith': ['Lamoille River'],
  'lamoille-river-cadyville-fairfax': ['Lamoille River'],
  'lamoille-river-cadyville-arrowhead': ['Lamoille River'],
  'lamoille-river-waterman-fairfax': ['Lamoille River'],
  'lamoille-river-waterman-arrowhead': ['Lamoille River'],
  'lamoille-river-upper-access-arrowhead': ['Lamoille River'],
  'lamoille-river-waterman-dog-head': ['Lamoille River'],
  'lamoille-river-dog-head-arrowhead': ['Lamoille River'],
  'winooski-river-bolton-canoe-jonesville': ['Winooski River'],
  'winooski-river-bolton-canoe-floodplain': ['Winooski River'],
  'winooski-river-bolton-dam-jonesville': ['Winooski River'],
  'winooski-river-bolton-dam-bolton-canoe': ['Winooski River'],
  'winooski-river-jonesville-floodplain': ['Winooski River'],
  'winooski-river-bolton-dam-floodplain': ['Winooski River'],
  'snoqualmie-river-fall-city-tolt': ['Snoqualmie River'],
  'snoqualmie-river-plum-tolt': ['Snoqualmie River'],
  'snoqualmie-river-neal-tolt': ['Snoqualmie River'],
  'rio-grande-taos-junction-quartzite': ['Rio Grande'],
  'rio-grande-taos-junction-lone-juniper': ['Rio Grande'],
  'rio-grande-quartzite-county-line': ['Rio Grande'],
  'rio-grande-taos-junction-county-line': ['Rio Grande'],
  'rio-grande-lone-juniper-county-line': ['Rio Grande'],
  'rio-grande-lone-juniper-quartzite': ['Rio Grande'],
  'rio-grande-john-dunn-taos-junction': ['Rio Grande'],
  'rio-grande-calabacillas-central': ['Rio Grande'],
  'rio-grande-central-rio-bravo': ['Rio Grande'],
  'rio-grande-calabacillas-rio-bravo': ['Rio Grande'],
  'rio-grande-county-line-embudo-gauge': ['Rio Grande'],
  'san-juan-river-navajo-dam-blanco': ['San Juan River'],
  'san-juan-river-blanco-vereda': ['San Juan River'],
  'san-juan-river-vereda-among-waters': ['San Juan River'],
  'san-juan-river-navajo-dam-vereda': ['San Juan River'],
  'san-juan-river-navajo-dam-among-waters': ['San Juan River'],
  'san-juan-river-blanco-among-waters': ['San Juan River'],
  'animas-river-aztec-riverside-penny-lane': ['Animas River'],
  'animas-river-penny-lane-animas-park': ['Animas River'],
  'animas-river-animas-park-boyd': ['Animas River'],
  'animas-river-aztec-riverside-animas-park': ['Animas River'],
  'animas-river-aztec-riverside-boyd': ['Animas River'],
  'animas-river-penny-lane-boyd': ['Animas River'],
  'pawcatuck-river-bradford-westerly': ['Pawcatuck River'],
  'wood-river-switch-bradford': ['Wood River', 'Pawcatuck River'],
  'pawcatuck-river-bradford-main-street': ['Pawcatuck River'],
  'winooski-river-marshfield-gateway-park': ['Winooski River'],
  'winooski-river-winooski-street-gateway-park': ['Winooski River'],
  'winooski-river-middlesex-waterbury': ['Winooski River'],
  'winooski-river-marshfield-winooski-street': ['Winooski River'],
  'winooski-river-middlesex-gateway-park': ['Winooski River'],
  'winooski-river-marshfield-middlesex': ['Winooski River'],
  'yakima-river-umtanum-lmuma-creek': ['Yakima River'],
  'yakima-river-lmuma-creek-big-pines': ['Yakima River'],
  'yakima-river-big-pines-roza': ['Yakima River'],
  'yakima-river-umtanum-big-pines': ['Yakima River'],
  'yakima-river-lmuma-roza': ['Yakima River'],
  'yakima-river-umtanum-roza': ['Yakima River'],
  'snoqualmie-river-plum-fall-city': ['Snoqualmie River'],
  'snoqualmie-river-fall-city-neal': ['Snoqualmie River'],
  'snoqualmie-river-plum-neal': ['Snoqualmie River'],
  'snoqualmie-river-plum-tolt': ['Snoqualmie River'],
  'snoqualmie-river-neal-tolt': ['Snoqualmie River'],
  'skagit-river-goodell-copper': ['Skagit River'],
  'skagit-river-copper-marblemount': ['Skagit River'],
  'skagit-river-marblemount-howard-miller': ['Skagit River'],
  'skagit-river-goodell-marblemount': ['Skagit River'],
  'skagit-river-copper-howard-miller': ['Skagit River'],
  'skagit-river-goodell-howard-miller': ['Skagit River'],
  'south-fork-stillaguamish-river-river-meadows-twin-rivers': ['Stillaguamish River', 'South Fork Stillaguamish River'],
  'stillaguamish-river-twin-rivers-haller': ['Stillaguamish River'],
  'stillaguamish-river-river-meadows-haller': ['Stillaguamish River', 'South Fork Stillaguamish River'],
  'flint-river-ryland-talado': ['Flint River'],
  'flint-river-talado-little-cove': ['Flint River'],
  'flint-river-little-cove-hays': ['Flint River'],
  'flint-river-ryland-little-cove': ['Flint River'],
  'cahaba-river-moon-grants-mill': ['Cahaba River'],
  'cahaba-river-grants-mill-old-overton': ['Cahaba River'],
  'cahaba-river-old-overton-highway-280': ['Cahaba River'],
  'sipsey-fork-county-route-60-highway-33': ['Sipsey Fork', 'Sipsey Fork of the West Fork'],
  'sipsey-fork-highway-33-county-road-b15': ['Sipsey Fork', 'Sipsey Fork of the West Fork'],
  'mulberry-fork-cr10-garden-city': ['Mulberry Fork', 'Mulberry Fork of the Black Warrior River'],
  'mulberry-fork-blountville-cr10': ['Mulberry Fork', 'Mulberry Fork of the Black Warrior River'],
  'mulberry-fork-blountville-garden-city': ['Mulberry Fork', 'Mulberry Fork of the Black Warrior River'],
  'locust-fork-five-points-hwy-79': ['Locust Fork', 'Locust Fork of the Black Warrior River'],
  'locust-fork-five-points-taylor-ford': ['Locust Fork', 'Locust Fork of the Black Warrior River'],
  'locust-fork-county-14-cold-branch': ['Locust Fork', 'Locust Fork of the Black Warrior River'],
  'locust-fork-swann-nectar': ['Locust Fork', 'Locust Fork of the Black Warrior River'],
  'locust-fork-taylor-ford-hwy-79': ['Locust Fork', 'Locust Fork of the Black Warrior River'],
  'south-fork-american-coloma-henningsen': ['South Fork American River', 'American River'],
  'south-fork-american-henningsen-greenwood': ['South Fork American River', 'American River'],
  'south-fork-american-coloma-greenwood': ['South Fork American River', 'American River'],
  'american-river-upper-sunrise-harrington': ['American River'],
  'american-river-sailor-bar-howe': ['American River'],
  'american-river-harrington-howe': ['American River'],
  'american-river-upper-sunrise-watt': ['American River'],
  'american-river-upper-sunrise-howe': ['American River'],
  'american-river-sailor-bar-upper-sunrise': ['American River'],
  'russian-river-forestville-steelhead': ['Russian River'],
  'russian-river-steelhead-sunset': ['Russian River'],
  'russian-river-forestville-sunset': ['Russian River'],
  'housatonic-river-route-7-112-housatonic-meadows': ['Housatonic River', 'Housatonic'],
  'housatonic-river-housatonic-meadows-kent-wma': ['Housatonic River', 'Housatonic'],
  'housatonic-river-falls-village-housatonic-meadows': ['Housatonic River', 'Housatonic'],
  'quinebaug-river-fabyan-west-thompson': ['Quinebaug River', 'Quinebaug'],
  'quinebaug-river-simonzi-cotton-bridge': ['Quinebaug River', 'Quinebaug'],
  'quinebaug-river-cotton-bridge-route-101': ['Quinebaug River', 'Quinebaug'],
  'quinebaug-river-simonzi-route-101': ['Quinebaug River', 'Quinebaug'],
  'willimantic-river-commuter-nye-holman': ['Willimantic River', 'Willimantic'],
  'willimantic-river-nye-holman-heron-cove': ['Willimantic River', 'Willimantic'],
  'willimantic-river-heron-cove-pecks-mill': ['Willimantic River', 'Willimantic'],
  'willimantic-river-pecks-mill-merrow-meadow': ['Willimantic River', 'Willimantic'],
  'willimantic-river-merrow-river-park': ['Willimantic River', 'Willimantic'],
  'willimantic-river-river-park-eagleville-lake': ['Willimantic River', 'Willimantic'],
  'willimantic-river-eagleville-route-66': ['Willimantic River', 'Willimantic'],
  'willimantic-river-commuter-heron-cove': ['Willimantic River', 'Willimantic'],
  'willimantic-river-commuter-pecks-mill': ['Willimantic River', 'Willimantic'],
  'willimantic-river-commuter-merrow-meadow': ['Willimantic River', 'Willimantic'],
  'willimantic-river-commuter-river-park': ['Willimantic River', 'Willimantic'],
  'willimantic-river-commuter-eagleville-lake': ['Willimantic River', 'Willimantic'],
  'willimantic-river-nye-holman-pecks-mill': ['Willimantic River', 'Willimantic'],
  'willimantic-river-nye-holman-merrow-meadow': ['Willimantic River', 'Willimantic'],
  'willimantic-river-nye-holman-river-park': ['Willimantic River', 'Willimantic'],
  'willimantic-river-heron-cove-merrow-meadow': ['Willimantic River', 'Willimantic'],
  'willimantic-river-heron-cove-river-park': ['Willimantic River', 'Willimantic'],
  'willimantic-river-nye-holman-eagleville-lake': ['Willimantic River', 'Willimantic'],
  'willimantic-river-heron-cove-eagleville-lake': ['Willimantic River', 'Willimantic'],
  'willimantic-river-pecks-mill-river-park': ['Willimantic River', 'Willimantic'],
  'willimantic-river-pecks-mill-eagleville-lake': ['Willimantic River', 'Willimantic'],
  'willimantic-river-merrow-eagleville-lake': ['Willimantic River', 'Willimantic'],
  'willimantic-river-river-park-eagleville-downstream': ['Willimantic River', 'Willimantic'],
  'willimantic-river-merrow-eagleville-downstream': ['Willimantic River', 'Willimantic'],
  'willimantic-river-heron-cove-eagleville-downstream': ['Willimantic River', 'Willimantic'],
  'willimantic-river-pecks-mill-eagleville-downstream': ['Willimantic River', 'Willimantic'],
  'willimantic-river-nye-holman-eagleville-downstream': ['Willimantic River', 'Willimantic'],
  'willimantic-river-commuter-eagleville-downstream': ['Willimantic River', 'Willimantic'],
  'willimantic-river-commuter-route-66': ['Willimantic River', 'Willimantic'],
  'willimantic-river-nye-holman-route-66': ['Willimantic River', 'Willimantic'],
  'willimantic-river-heron-cove-route-66': ['Willimantic River', 'Willimantic'],
  'willimantic-river-pecks-mill-route-66': ['Willimantic River', 'Willimantic'],
  'willimantic-river-merrow-route-66': ['Willimantic River', 'Willimantic'],
  'willimantic-river-river-park-route-66': ['Willimantic River', 'Willimantic'],
  'woonasquatucket-river-whipple-esmond': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-whipple-cricket': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-cricket-manton': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-cricket-riverside': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-cricket-south-water': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-esmond-waterplace': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-esmond-south-water': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-manton-south-water': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-whipple-waterplace': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-whipple-south-water': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-georgiaville-manton': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-georgiaville-riverside': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-whipple-manton': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-whipple-riverside': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-esmond-manton': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-esmond-riverside': ['Woonasquatucket River', 'Woonasquatucket'],
  'woonasquatucket-river-riverside-south-water': ['Woonasquatucket River', 'Woonasquatucket'],
  'suwannee-river-stephen-foster-holton': ['Suwannee River'],
  'suwannee-river-stephen-foster-suwannee-state-park': ['Suwannee River'],
  'suwannee-river-stephen-foster-dowling-park': ['Suwannee River'],
  'suwannee-river-stephen-foster-lafayette-blue': ['Suwannee River'],
  'suwannee-river-woods-ferry-holton': ['Suwannee River'],
  'suwannee-river-woods-ferry-suwannee-state-park': ['Suwannee River'],
  'suwannee-river-woods-ferry-dowling-park': ['Suwannee River'],
  'suwannee-river-woods-ferry-lafayette-blue': ['Suwannee River'],
  'suwannee-river-gibson-holton': ['Suwannee River'],
  'suwannee-river-gibson-peacock-slough': ['Suwannee River'],
  'blackstone-river-sycamore-kelly-house': ['Blackstone River', 'Blackstone'],
  'blackstone-river-kelly-house-central-falls': ['Blackstone River', 'Blackstone'],
  'blackstone-river-rivers-edge-kelly-house': ['Blackstone River', 'Blackstone'],
  'blackstone-river-rivers-edge-central-falls': ['Blackstone River', 'Blackstone'],
  'blackstone-river-manville-kelly-house': ['Blackstone River', 'Blackstone'],
  'blackstone-river-manville-central-falls': ['Blackstone River', 'Blackstone'],
  'blackstone-river-sycamore-central-falls': ['Blackstone River', 'Blackstone'],
  'blackstone-river-albion-kelly-house': ['Blackstone River', 'Blackstone'],
  'blackstone-river-albion-central-falls': ['Blackstone River', 'Blackstone'],
  'truckee-river-mayberry-wingfield': ['Truckee River', 'Truckee'],
  'truckee-river-crystal-peak-mayberry': ['Truckee River', 'Truckee'],
  'truckee-river-mayberry-idlewild': ['Truckee River', 'Truckee'],
  'truckee-river-idlewild-wingfield': ['Truckee River', 'Truckee'],
  'truckee-river-wingfield-cottonwood': ['Truckee River', 'Truckee'],
  'truckee-river-mayberry-cottonwood': ['Truckee River', 'Truckee'],
  'ichetucknee-river-north-launch-south-takeout': ['Ichetucknee River'],
  'ichetucknee-river-north-launch-dampiers': ['Ichetucknee River'],
  'ichetucknee-river-dampiers-south-takeout': ['Ichetucknee River'],
  'suwannee-river-stephen-foster-woods-ferry': ['Suwannee River'],
  'suwannee-river-wayside-woods-ferry': ['Suwannee River'],
  'suwannee-river-woods-ferry-spirit': ['Suwannee River'],
  'suwannee-river-stephen-foster-spirit': ['Suwannee River'],
  'suwannee-river-gibson-suwannee-state-park': ['Suwannee River'],
  'suwannee-river-suwannee-state-park-dowling-park': ['Suwannee River'],
  'suwannee-river-dowling-lafayette-blue': ['Suwannee River'],
  'suwannee-river-gibson-dowling-park': ['Suwannee River'],
  'suwannee-river-state-park-lafayette-blue': ['Suwannee River'],
  'suwannee-river-gibson-lafayette-blue': ['Suwannee River'],
  'suwannee-river-spirit-holton-creek': ['Suwannee River'],
  'suwannee-river-holton-suwannee-state-park': ['Suwannee River'],
  'suwannee-river-holton-dowling-park': ['Suwannee River'],
  'suwannee-river-dowling-peacock-slough': ['Suwannee River'],
  'suwannee-river-peacock-slough-adams-tract': ['Suwannee River'],
  'suwannee-river-spirit-suwannee-state-park': ['Suwannee River'],
  'suwannee-river-spirit-dowling-park': ['Suwannee River'],
  'suwannee-river-spirit-lafayette-blue': ['Suwannee River'],
  'suwannee-river-state-park-peacock-slough': ['Suwannee River'],
  'suwannee-river-state-park-adams-tract': ['Suwannee River'],
  'suwannee-river-dowling-adams-tract': ['Suwannee River'],
  'suwannee-river-holton-lafayette-blue': ['Suwannee River'],
  'suwannee-river-holton-peacock-slough': ['Suwannee River'],
  'suwannee-river-holton-adams-tract': ['Suwannee River'],
  'suwannee-river-spirit-peacock-slough': ['Suwannee River'],
  'blackstone-river-rivers-edge-sycamore': ['Blackstone River'],
  'blackstone-river-manville-albion': ['Blackstone River'],
  'blackstone-river-manville-sycamore': ['Blackstone River'],
  'blackstone-river-rivers-edge-albion': ['Blackstone River'],
  'verde-river-white-bridge-clear-creek': ['Verde River'],
  'verde-river-clear-creek-beasley-flat': ['Verde River'],
  'verde-river-white-bridge-beasley-flat': ['Verde River'],
  'verde-river-tuzigoot-skidmore': ['Verde River'],
  'verde-river-white-bridge-childs': ['Verde River'],
  'verde-river-clear-creek-childs': ['Verde River'],
  'verde-river-beasley-flat-childs': ['Verde River'],
  'millers-river-cass-meadow-arch-street': ['Millers River'],
  'contoocook-river-river-road-riverway-park': ['Contoocook River'],
  'contoocook-river-river-road-canoe-company': ['Contoocook River'],
  'salt-river-water-users-goldfield': ['Salt River'],
  'salt-river-goldfield-phon-d': ['Salt River'],
  'salt-river-phon-d-granite-reef': ['Salt River'],
  'salt-river-water-users-phon-d': ['Salt River'],
  'salt-river-goldfield-granite-reef': ['Salt River'],
  'salt-river-water-users-granite-reef': ['Salt River'],
  'salt-river-water-users-blue-point': ['Salt River'],
  'salt-river-blue-point-goldfield': ['Salt River'],
  'salt-river-blue-point-phon-d': ['Salt River'],
  'salt-river-blue-point-granite-reef': ['Salt River'],
  'willamette-river-peoria-michaels': ['Willamette River'],
  'willamette-river-crystal-lake-michaels': ['Willamette River'],
  'willamette-river-crystal-lake-hyak': ['Willamette River'],
  'wood-river-switch-westerly': ['Wood River', 'Pawcatuck River'],
  'blackstone-river-rivers-edge-manville': ['Blackstone River'],
  'blackstone-river-sycamore-albion': ['Blackstone River'],
  'missisquoi-river-lowell-lane-road': ['Missisquoi River'],
  'missisquoi-river-lowell-river-road': ['Missisquoi River'],
  'missisquoi-river-lane-river-road': ['Missisquoi River'],
  'saluda-river-saluda-shoals-gardendale': ['Saluda River'],
  'saluda-river-saluda-shoals-i26': ['Saluda River'],
  'saluda-river-gardendale-i26': ['Saluda River'],
  'saluda-river-saluda-shoals-hope-ferry': ['Saluda River'],
  'saluda-river-hope-ferry-gardendale': ['Saluda River'],
  'saluda-river-hope-ferry-i26': ['Saluda River'],
};

// Starter reaches must end at their selected launches; the surrounding named
// river query is useful input but is not itself the published route geometry.
const endpointBoundedNamedRoutes = new Set([
  'connecticut-river-wilson-ledyard',
  'connecticut-river-ledyard-east-wilder',
  'connecticut-river-bedell-orford',
  'connecticut-river-orford-wilson',
  'connecticut-river-bedell-wilson',
  'spokane-river-aubrey-white-plese-flats',
  'spokane-river-aubrey-white-nine-mile-dam',
  'spokane-river-redband-tj-meenach',
  'spokane-river-barker-mirabeau',
  'spokane-river-harvard-mirabeau',
  'spokane-river-tj-meenach-aubrey-white',
  'spokane-river-aubrey-white-riverside',
  'spokane-river-tj-meenach-riverside',
  'spokane-river-tj-meenach-plese-flats',
  'spokane-river-plese-flats-nine-mile-dam',
  'spokane-river-tj-meenach-nine-mile-dam',
  'androscoggin-river-errol-dummer',
  'androscoggin-river-dummer-shelburne',
  'androscoggin-river-errol-shelburne',
  'quaboag-river-lucy-stone-route-67',
  'quaboag-river-west-warren-route-67',
  'ware-river-park-new-furnace',
  'hoosic-river-ashton-laurens-launch',
  'housatonic-river-fred-garner-decker',
  'housatonic-river-decker-woods-pond',
  'housatonic-river-woods-pond-lee-athletic',
  'housatonic-river-fred-garner-woods-pond',
  'housatonic-river-decker-lee-athletic',
  'housatonic-river-fred-garner-lee-athletic',
  'housatonic-river-park-street-glendale-dam',
  'housatonic-river-below-glendale-rising-pond',
  'housatonic-river-division-brookside',
  'housatonic-river-brookside-covered-bridge',
  'housatonic-river-covered-bridge-rannapo',
  'housatonic-river-brookside-rannapo',
  'housatonic-river-division-covered-bridge',
  'housatonic-river-east-sheffield-covered-bridge',
  'housatonic-river-east-sheffield-rannapo',
  'carson-river-east-silver-saddle-carson-river-park',
  'carson-river-carson-river-park-santa-maria',
  'carson-river-east-silver-saddle-morgan-mill',
  'carson-river-carson-river-park-morgan-mill',
  'carson-river-morgan-mill-santa-maria',
  'carson-river-east-silver-saddle-santa-maria',
  'east-fork-carson-hangmans-bridge-washoe-road',
  'east-walker-river-squeeze-skull',
  'east-walker-river-squeeze-riverbend',
  'east-walker-river-skull-last-call',
  'east-walker-river-squeeze-last-call',
  'east-walker-river-skull-riverbend',
  'east-walker-river-riverbend-last-call',
  'rio-grande-ute-mountain',
  'rio-grande-ute-mountain-stateline-lee',
  'san-juan-river-vereda-westland-park',
  'san-juan-river-vereda-lions-park',
  'truckee-river-lockwood-usa-parkway',
  'gila-river-old-safford-dry-canyon',
  'lynches-river-indigo-wicklow',
  'north-fork-edisto-baughmans-orangeburg',
  'edisto-river-mars-oldfield-givhans',
  'bayou-teche-port-barre-leonville',
  'bayou-teche-leonville-arnaudville',
  'bayou-teche-arnaudville-poche-bridge',
  'bayou-teche-poche-bridge-breaux-bridge',
  'bayou-teche-breaux-bridge-parks',
  'bayou-teche-parks-st-martinville',
  'bayou-teche-st-martinville-loreauville',
  'bayou-teche-loreauville-new-iberia',
  'bayou-teche-new-iberia-jeanerette',
  'bayou-teche-jeanerette-charenton',
  'bayou-teche-charenton-baldwin',
  'bayou-teche-baldwin-franklin',
  'bayou-teche-franklin-centerville',
  'bayou-teche-charenton-centerville',
  'bayou-teche-port-barre-arnaudville',
  'bayou-teche-port-barre-poche-bridge',
  'bayou-teche-port-barre-breaux-bridge',
  'bayou-teche-leonville-poche-bridge',
  'bayou-teche-leonville-breaux-bridge',
  'bayou-teche-arnaudville-breaux-bridge',
  'bayou-teche-arnaudville-parks',
  'bayou-teche-poche-bridge-parks',
  'bayou-teche-breaux-bridge-st-martinville',
  'bayou-teche-parks-loreauville',
  'bayou-teche-leonville-parks',
  'bayou-teche-arnaudville-st-martinville',
  'bayou-teche-poche-bridge-st-martinville',
  'bayou-teche-poche-bridge-loreauville',
  'bayou-teche-breaux-bridge-loreauville',
  'bayou-teche-st-martinville-new-iberia',
  'bayou-teche-loreauville-jeanerette',
  'bayou-teche-new-iberia-charenton',
  'bayou-teche-jeanerette-baldwin',
  'bayou-teche-baldwin-centerville',
  'bayou-teche-port-barre-st-martinville',
  'bayou-teche-leonville-st-martinville',
  'bayou-teche-leonville-loreauville',
  'bayou-teche-arnaudville-loreauville',
  'bayou-teche-arnaudville-new-iberia',
  'bayou-teche-poche-bridge-new-iberia',
  'bayou-teche-breaux-bridge-new-iberia',
  'bayou-teche-parks-new-iberia',
  'bayou-teche-st-martinville-jeanerette',
  'bayou-teche-loreauville-charenton',
  'broad-river-peak-harbison',
  'broad-river-ninety-nine-islands-daltons',
  'broad-river-daltons-lockhart',
  'broad-river-lockhart-broad-river-landing',
  'broad-river-broad-river-landing-neal-shoals',
  'broad-river-neal-shoals-sandy',
  'broad-river-sandy-shelton',
  'broad-river-shelton-strother',
  'broad-river-lockhart-neal-shoals',
  'broad-river-lockhart-sandy',
  'broad-river-lockhart-shelton',
  'broad-river-lockhart-strother',
  'broad-river-broad-river-landing-sandy',
  'broad-river-broad-river-landing-shelton',
  'broad-river-broad-river-landing-strother',
  'russian-river-healdsburg-sunset',
  'russian-river-healdsburg-forestville',
  'russian-river-wohler-mirabel',
  'russian-river-wohler-sunset',
  'russian-river-mirabel-steelhead',
  'russian-river-mirabel-sunset',
  'russian-river-mirabel-forestville',
  'russian-river-wohler-forestville',
  'truckee-river-crystal-peak-wingfield',
  'truckee-river-crystal-peak-idlewild',
  'truckee-river-crystal-peak-cottonwood',
  'truckee-river-idlewild-cottonwood',
  'truckee-river-cottonwood-lockwood',
  'truckee-river-mayberry-lockwood',
  'truckee-river-wingfield-lockwood',
  'truckee-river-crystal-peak-lockwood',
  'truckee-river-idlewild-lockwood',
  'woonasquatucket-river-georgiaville-whipple',
  'woonasquatucket-river-georgiaville-esmond',
  'woonasquatucket-river-georgiaville-cricket',
  'woonasquatucket-river-esmond-cricket',
  'woonasquatucket-river-manton-riverside',
  'woonasquatucket-river-manton-waterplace',
  'woonasquatucket-river-riverside-waterplace',
  'woonasquatucket-river-waterplace-south-water',
  'woonasquatucket-river-georgiaville-waterplace',
  'woonasquatucket-river-georgiaville-south-water',
  'woonasquatucket-river-cricket-waterplace',
  'woonasquatucket-river-georgiaville-manton',
  'woonasquatucket-river-georgiaville-riverside',
  'woonasquatucket-river-whipple-manton',
  'woonasquatucket-river-whipple-riverside',
  'woonasquatucket-river-esmond-manton',
  'woonasquatucket-river-esmond-riverside',
  'woonasquatucket-river-riverside-south-water',
  'lamoille-river-upper-access-arrowhead',
  'lamoille-river-waterman-dog-head',
  'lamoille-river-dog-head-arrowhead',
  'willimantic-river-commuter-eagleville-downstream',
  'willimantic-river-commuter-route-66',
  'willimantic-river-nye-holman-route-66',
  'willimantic-river-heron-cove-route-66',
  'willimantic-river-pecks-mill-route-66',
  'willimantic-river-merrow-route-66',
  'willimantic-river-river-park-route-66',
  'willamette-river-harrisburg-michaels',
  'willamette-river-harrisburg-hyak',
  'willamette-river-harkens-michaels',
  'willamette-river-harkens-hyak',
  'willamette-river-mccartney-michaels',
  'willamette-river-mccartney-hyak',
  'willamette-river-irish-bend-michaels',
  'willamette-river-irish-bend-hyak',
  'willamette-river-norwood-michaels',
  'willamette-river-norwood-hyak',
  'willamette-river-peoria-hyak',
  'edisto-river-givhans-messervy',
  'edisto-river-messervy-good-hope',
  'rio-chama-el-vado-chavez',
  'rio-chama-chavez-big-eddy',
  'rio-chama-el-vado-big-eddy',
  'little-pee-dee-carmichaels-huggins',
  'saluda-river-saluda-shoals-gardendale',
  'saluda-river-saluda-shoals-i26',
  'saluda-river-gardendale-i26',
  'saluda-river-saluda-shoals-hope-ferry',
  'saluda-river-hope-ferry-gardendale',
  'saluda-river-hope-ferry-i26',
  'missisquoi-river-lowell-lane-road',
  'missisquoi-river-lowell-river-road',
  'missisquoi-river-lane-river-road',
  'hatchet-creek-highway-280-highway-231',
  'hatchet-creek-highway-280-kings-bridge',
  'hatchet-creek-highway-231-kings-bridge',
  'sipsey-fork-county-route-60-highway-33',
  'sipsey-fork-highway-33-county-road-b15',
  'mulberry-fork-cr10-garden-city',
  'mulberry-fork-blountville-cr10',
  'mulberry-fork-blountville-garden-city',
  'locust-fork-five-points-hwy-79',
  'locust-fork-five-points-taylor-ford',
  'locust-fork-county-14-cold-branch',
  'locust-fork-swann-nectar',
  'locust-fork-taylor-ford-hwy-79',
  'verde-river-lower-tapco-tuzigoot',
  'verde-river-tuzigoot-89a-bridge',
  'verde-river-89a-skidmore',
  'verde-river-lower-tapco-89a-bridge',
  'verde-river-lower-tapco-skidmore',
  'verde-river-white-bridge-clear-creek',
  'verde-river-clear-creek-beasley-flat',
  'verde-river-white-bridge-beasley-flat',
  'verde-river-tuzigoot-skidmore',
  'verde-river-white-bridge-childs',
  'verde-river-clear-creek-childs',
  'verde-river-beasley-flat-childs',
  'millers-river-cass-meadow-arch-street',
  'contoocook-river-river-road-riverway-park',
  'contoocook-river-river-road-canoe-company',
  'salt-river-water-users-goldfield',
  'salt-river-goldfield-phon-d',
  'salt-river-phon-d-granite-reef',
  'salt-river-water-users-phon-d',
  'salt-river-goldfield-granite-reef',
  'salt-river-water-users-granite-reef',
  'salt-river-water-users-blue-point',
  'salt-river-blue-point-goldfield',
  'salt-river-blue-point-phon-d',
  'salt-river-blue-point-granite-reef',
  'south-fork-american-coloma-henningsen',
  'south-fork-american-henningsen-greenwood',
  'south-fork-american-coloma-greenwood',
  'american-river-upper-sunrise-harrington',
  'american-river-sailor-bar-howe',
  'american-river-harrington-howe',
  'american-river-upper-sunrise-watt',
  'american-river-upper-sunrise-howe',
  'american-river-sailor-bar-upper-sunrise',
  'quinebaug-river-fabyan-west-thompson',
  'quinebaug-river-simonzi-cotton-bridge',
  'quinebaug-river-cotton-bridge-route-101',
  'quinebaug-river-simonzi-route-101',
  'truckee-river-mayberry-wingfield',
  'truckee-river-crystal-peak-mayberry',
  'truckee-river-crystal-peak-crissie-caughlin',
  'truckee-river-mayberry-crissie-caughlin',
  'truckee-river-crissie-caughlin-idlewild',
  'truckee-river-mayberry-idlewild',
  'truckee-river-idlewild-wingfield',
  'truckee-river-wingfield-cottonwood',
  'truckee-river-mayberry-cottonwood',
  'american-river-sailor-bar-harrington',
  'american-river-harrington-watt',
  'american-river-watt-howe',
  'russian-river-forestville-steelhead',
  'russian-river-steelhead-sunset',
  'russian-river-forestville-sunset',
  'farmington-river-riverton-peoples-forest',
  'farmington-river-peoples-forest-181-318',
  'farmington-river-riverton-181-318',
  'blackfoot-river-whitaker-johnsrud',
  'blackfoot-river-russell-gates-roundup',
  'blackfoot-river-johnsrud-weigh-station',
  'blackfoot-river-roundup-johnsrud',
  'blackfoot-river-scotty-brown-johnsrud',
  'blackfoot-river-k-ross-toole-johnsrud',
  'blackfoot-river-k-ross-toole-angevine',
  'blackfoot-river-angevine-marco-flats',
  'blackfoot-river-marco-flats-weigh-station',
  'blackfoot-river-k-ross-toole-marco-flats',
  'blackfoot-river-angevine-johnsrud',
  'blackfoot-river-marco-flats-johnsrud',
  'blackfoot-river-k-ross-toole-weigh-station',
  'blackfoot-river-angevine-weigh-station',
  'blackfoot-river-russell-gates-scotty-brown',
  'blackfoot-river-russell-gates-whitaker',
  'blackfoot-river-russell-gates-johnsrud',
  'blackfoot-river-scotty-brown-roundup',
  'blackfoot-river-scotty-brown-whitaker',
  'blackfoot-river-roundup-whitaker',
  'blackfoot-river-russell-gates-weigh-station',
  'blackfoot-river-scotty-brown-weigh-station',
  'blackfoot-river-roundup-weigh-station',
  'blackfoot-river-whitaker-weigh-station',
  'blackfoot-river-roundup-k-ross-toole',
  'blackfoot-river-roundup-angevine',
  'blackfoot-river-roundup-marco-flats',
  'blackfoot-river-whitaker-k-ross-toole',
  'blackfoot-river-whitaker-angevine',
  'blackfoot-river-whitaker-marco-flats',
  'blackfoot-river-russell-gates-k-ross-toole',
  'blackfoot-river-russell-gates-angevine',
  'blackfoot-river-scotty-brown-k-ross-toole',
  'blackfoot-river-scotty-brown-angevine',
  'blackfoot-river-russell-gates-marco-flats',
  'blackfoot-river-scotty-brown-marco-flats',
  'housatonic-river-route-7-112-housatonic-meadows',
  'housatonic-river-housatonic-meadows-kent-wma',
  'housatonic-river-falls-village-housatonic-meadows',
  'ichetucknee-river-north-launch-south-takeout',
  'ichetucknee-river-north-launch-dampiers',
  'ichetucknee-river-dampiers-south-takeout',
  'suwannee-river-stephen-foster-woods-ferry',
  'suwannee-river-wayside-woods-ferry',
  'suwannee-river-woods-ferry-spirit',
  'suwannee-river-stephen-foster-spirit',
  'suwannee-river-gibson-suwannee-state-park',
  'suwannee-river-suwannee-state-park-dowling-park',
  'suwannee-river-dowling-lafayette-blue',
  'suwannee-river-gibson-dowling-park',
  'suwannee-river-state-park-lafayette-blue',
  'suwannee-river-gibson-lafayette-blue',
  'suwannee-river-spirit-holton-creek',
  'suwannee-river-holton-suwannee-state-park',
  'suwannee-river-holton-dowling-park',
  'suwannee-river-dowling-peacock-slough',
  'suwannee-river-peacock-slough-adams-tract',
  'blackstone-river-rivers-edge-sycamore',
  'blackstone-river-manville-albion',
  'blackstone-river-manville-sycamore',
  'blackstone-river-rivers-edge-albion',
  'bogue-chitto-river-pearl-street-boat-ramp-road',
  'bogue-chitto-river-boat-ramp-road-state-park',
  'bogue-chitto-river-state-park-highway-21-sun',
  'bogue-chitto-river-pearl-street-state-park',
  'bogue-chitto-river-boat-ramp-road-highway-21-sun',
  'bogue-chitto-river-pearl-street-highway-21-sun',
  'deerfield-river-fife-brook-zoar-picnic',
  'deerfield-river-zoar-picnic-shunpike',
  'deerfield-river-shunpike-east-charlemont',
  'deerfield-river-fife-brook-shunpike',
  'deerfield-river-zoar-picnic-east-charlemont',
  'deerfield-river-fife-brook-east-charlemont',
  'millers-river-erving-millers-falls',
  'deerfield-river-monroe-bridge-dunbar',
  'deerfield-river-wilcox-hollow-stillwater',
  'millers-river-erving-route-2-rest-area',
  'millers-river-route-2-rest-area-millers-falls',
  'millers-river-cass-meadow-orange-riverfront',
  'millers-river-south-main-dam-arch-street',
  'millers-river-railroad-route-2',
  'millers-river-railroad-millers-falls',
  'millers-river-farley-route-2',
  'millers-river-farley-millers-falls',
  'millers-river-railroad-farley',
  'millers-river-erving-farley',
  'millers-river-cass-meadow-route-2',
  'millers-river-cass-meadow-millers-falls',
  'millers-river-cass-meadow-farley',
  'millers-river-south-main-dam-farley',
  'millers-river-south-main-dam-route-2',
  'millers-river-south-main-dam-millers-falls',
  'millers-river-south-main-dam-railroad',
  'millers-river-erving-railroad',
  'millers-river-erving-south-main-dam',
  'millers-river-cass-meadow-railroad',
  'willamette-river-alton-baker-harrisburg',
  'willamette-river-marshall-island-harrisburg',
  'willamette-river-harrisburg-peoria',
  'willamette-river-harrisburg-mccartney',
  'willamette-river-mccartney-peoria',
  'willamette-river-harrisburg-irish-bend',
  'willamette-river-irish-bend-peoria',
  'willamette-river-norwood-peoria',
  'willamette-river-harrisburg-harkens',
  'willamette-river-harkens-irish-bend',
  'willamette-river-marshall-island-mccartney',
  'willamette-river-harrisburg-norwood',
  'willamette-river-mccartney-irish-bend',
  'willamette-river-marshall-island-irish-bend',
  'willamette-river-alton-baker-marshall-island',
  'willamette-river-alton-baker-mccartney',
  'willamette-river-alton-baker-harkens',
  'willamette-river-alton-baker-irish-bend',
  'willamette-river-alton-baker-norwood',
  'willamette-river-alton-baker-peoria',
  'willamette-river-marshall-island-peoria',
  'willamette-river-marshall-island-norwood',
  'willamette-river-harkens-peoria',
  'willamette-river-irish-bend-norwood',
  'willamette-river-harrisburg-michaels',
  'willamette-river-harrisburg-hyak',
  'willamette-river-harkens-michaels',
  'willamette-river-harkens-hyak',
  'willamette-river-mccartney-michaels',
  'willamette-river-mccartney-hyak',
  'willamette-river-irish-bend-michaels',
  'willamette-river-irish-bend-hyak',
  'willamette-river-norwood-michaels',
  'willamette-river-norwood-hyak',
  'willamette-river-peoria-hyak',
  'russian-river-healdsburg-wohler',
  'russian-river-healdsburg-mirabel',
  'russian-river-healdsburg-steelhead',
  'russian-river-wohler-steelhead',
  'black-creek-big-creek-old-highway-49',
  'black-creek-janice-cypress',
  'black-creek-cypress-fairley',
  'black-creek-big-creek-cypress',
  'black-creek-janice-fairley',
  'black-creek-big-creek-fairley',
  'black-creek-big-creek-janice',
  'black-creek-old-highway-49-janice',
  'black-creek-old-highway-49-cypress',
  'black-creek-old-highway-49-fairley',
  'black-creek-churchwell-big-creek',
  'black-creek-old-highway-49-moodys',
  'black-creek-moodys-janice',
  'black-creek-churchwell-old-highway-49',
  'black-creek-moodys-cypress',
  'black-creek-moodys-fairley',
  'black-creek-old-highway-49-ashe-nursery',
  'black-creek-big-creek-ashe-nursery',
  'black-creek-churchwell-ashe-nursery',
  'black-creek-big-creek-moodys',
  'black-creek-churchwell-moodys',
  'black-creek-churchwell-janice',
  'black-creek-churchwell-cypress',
  'black-creek-churchwell-fairley',
  'black-creek-ashe-nursery-moodys',
  'black-creek-ashe-nursery-janice',
  'black-creek-ashe-nursery-cypress',
  'black-creek-ashe-nursery-fairley',
  'clark-fork-river-milltown-sharon',
  'clark-fork-river-sharon-jacobs-island',
  'clark-fork-river-jacobs-silver-park',
  'clark-fork-river-milltown-jacobs-island',
  'clark-fork-river-sharon-silver-park',
  'clark-fork-river-milltown-silver-park',
  'colorado-river-hoover-dam-willow-beach',
  'colorado-river-willow-beach-eldorado-canyon',
  'colorado-river-eldorado-canyon-cottonwood-cove',
  'colorado-river-hoover-dam-eldorado-canyon',
  'colorado-river-willow-beach-cottonwood-cove',
  'colorado-river-hoover-dam-cottonwood-cove',
  'pemigewasset-river-livermore-falls-plymouth',
  'pemigewasset-river-plymouth-coolidge-woods',
  'pemigewasset-river-coolidge-woods-shaw-cove',
  'pemigewasset-river-livermore-falls-coolidge-woods',
  'pemigewasset-river-plymouth-shaw-cove',
  'pemigewasset-river-livermore-falls-shaw-cove',
  'contoocook-river-federal-riverway-park',
  'contoocook-riverway-park-canoe-company',
  'contoocook-river-federal-canoe-company',
  'contoocook-river-federal-river-road',
  'saco-river-bartlett-cooks-crossing',
  'saco-river-first-bridge-davis-park',
  'saco-river-davis-park-smith-eastman',
  'saco-river-first-bridge-smith-eastman',
  'saco-river-bartlett-davis-park',
  'saco-river-bartlett-smith-eastman',
  'saco-river-cooks-crossing-davis-park',
  'saco-river-cooks-crossing-smith-eastman',
  'saco-river-bartlett-first-bridge',
  'saco-river-cooks-crossing-first-bridge',
  'lamoille-river-upper-access-morrisville-oxbow',
  'lamoille-river-cadyville-waterman-brook',
  'lamoille-river-dog-head-dorothy-smith',
  'lamoille-river-dorothy-smith-fairfax-falls',
  'lamoille-river-fairfax-arrowhead',
  'lamoille-river-upper-access-cadyville',
  'lamoille-river-upper-access-waterman',
  'lamoille-river-upper-access-dog-head',
  'lamoille-river-upper-access-dorothy-smith',
  'lamoille-river-upper-access-fairfax',
  'lamoille-river-oxbow-waterman',
  'lamoille-river-cadyville-dog-head',
  'lamoille-river-waterman-dorothy-smith',
  'lamoille-river-dog-head-fairfax',
  'lamoille-river-dorothy-smith-arrowhead',
  'lamoille-river-oxbow-cadyville',
  'lamoille-river-oxbow-dog-head',
  'lamoille-river-oxbow-dorothy-smith',
  'lamoille-river-oxbow-fairfax',
  'lamoille-river-oxbow-arrowhead',
  'lamoille-river-cadyville-dorothy-smith',
  'lamoille-river-cadyville-fairfax',
  'lamoille-river-cadyville-arrowhead',
  'lamoille-river-waterman-fairfax',
  'lamoille-river-waterman-arrowhead',
  'winooski-river-bolton-canoe-jonesville',
  'winooski-river-bolton-canoe-floodplain',
  'winooski-river-bolton-dam-jonesville',
  'winooski-river-bolton-dam-bolton-canoe',
  'winooski-river-jonesville-floodplain',
  'winooski-river-bolton-dam-floodplain',
  'snoqualmie-river-fall-city-tolt',
  'snoqualmie-river-plum-tolt',
  'snoqualmie-river-neal-tolt',
  'rio-grande-taos-junction-quartzite',
  'rio-grande-taos-junction-lone-juniper',
  'rio-grande-quartzite-county-line',
  'rio-grande-taos-junction-county-line',
  'rio-grande-lone-juniper-county-line',
  'rio-grande-lone-juniper-quartzite',
  'rio-grande-john-dunn-taos-junction',
  'rio-grande-calabacillas-central',
  'rio-grande-central-rio-bravo',
  'rio-grande-calabacillas-rio-bravo',
  'rio-grande-county-line-embudo-gauge',
  'san-juan-river-navajo-dam-blanco',
  'san-juan-river-blanco-vereda',
  'san-juan-river-vereda-among-waters',
  'san-juan-river-navajo-dam-vereda',
  'san-juan-river-navajo-dam-among-waters',
  'san-juan-river-blanco-among-waters',
  'animas-river-aztec-riverside-penny-lane',
  'animas-river-penny-lane-animas-park',
  'animas-river-animas-park-boyd',
  'animas-river-aztec-riverside-animas-park',
  'animas-river-aztec-riverside-boyd',
  'animas-river-penny-lane-boyd',
  'pawcatuck-river-bradford-westerly',
  'wood-river-switch-bradford',
  'pawcatuck-river-bradford-main-street',
  'winooski-river-marshfield-gateway-park',
  'winooski-river-winooski-street-gateway-park',
  'winooski-river-middlesex-waterbury',
  'winooski-river-marshfield-winooski-street',
  'winooski-river-middlesex-gateway-park',
  'winooski-river-marshfield-middlesex',
  'yakima-river-umtanum-lmuma-creek',
  'yakima-river-lmuma-creek-big-pines',
  'yakima-river-big-pines-roza',
  'yakima-river-umtanum-big-pines',
  'yakima-river-lmuma-roza',
  'yakima-river-umtanum-roza',
  'snoqualmie-river-plum-fall-city',
  'snoqualmie-river-fall-city-neal',
  'snoqualmie-river-plum-neal',
  'snoqualmie-river-plum-tolt',
  'snoqualmie-river-neal-tolt',
  'skagit-river-goodell-copper',
  'skagit-river-copper-marblemount',
  'skagit-river-marblemount-howard-miller',
  'skagit-river-goodell-marblemount',
  'skagit-river-copper-howard-miller',
  'skagit-river-goodell-howard-miller',
  'south-fork-stillaguamish-river-river-meadows-twin-rivers',
  'stillaguamish-river-twin-rivers-haller',
  'stillaguamish-river-river-meadows-haller',
  'flint-river-ryland-talado',
  'flint-river-talado-little-cove',
  'flint-river-little-cove-hays',
  'flint-river-ryland-little-cove',
  'cahaba-river-moon-grants-mill',
  'cahaba-river-grants-mill-old-overton',
  'cahaba-river-old-overton-highway-280',
  'santa-fe-river-us27-rum-island',
  'santa-fe-river-rum-island-sr47',
  'peace-river-brownville-desoto-veterans',
  'willamette-river-peoria-crystal-lake',
  'willamette-river-michaels-hyak',
  'tualatin-river-jurgens-community',
  'willamette-river-peoria-michaels',
  'willamette-river-crystal-lake-michaels',
  'willamette-river-crystal-lake-hyak',
  'wood-river-switch-westerly',
  'blackstone-river-rivers-edge-manville',
  'blackstone-river-sycamore-albion',
  'blackstone-river-rivers-edge-kelly-house',
  'blackstone-river-rivers-edge-central-falls',
  'blackstone-river-manville-kelly-house',
  'blackstone-river-manville-central-falls',
  'blackstone-river-sycamore-central-falls',
  'blackstone-river-albion-kelly-house',
  'blackstone-river-albion-central-falls',
]);

// These reaches have defensible public access anchors and route evidence, but
// the current NHD name query does not return a usable named flowline. Keep the
// access-anchored fallback explicit until a reviewed named/NHD trace is
// available; do not silently substitute a nearby creek, canal prism, or lake
// geometry.
const officialCuratedRouteCoordinates: Record<string, Point[]> = {
  // The Bartram Canoe Trail brochure publishes a marked delta route system
  // rather than a single named NHD flowline. These access/campsite anchors
  // preserve the documented route shape without substituting an unrelated
  // nearby channel; refresh against the State Lands map if trail markers or
  // access coordinates change.
  'bartram-globe-creek-french-hubbard': [
    [-87.8451833, 31.1356833], [-87.854, 31.130], [-87.870, 31.110], [-87.8702833, 31.0637],
  ],
  'bartram-red-hill-hubbard-loop': [
    [-87.8702833, 31.0637], [-87.888, 31.075], [-87.900, 31.095], [-87.8702833, 31.0637],
  ],
  'bartram-douglas-lake-upper-bryant-loop': [
    [-87.87635, 31.0443667], [-87.895, 31.060], [-87.910, 31.075], [-87.87635, 31.0443667],
  ],
  'bartram-richardson-island-rice-loop': [
    [-87.8802667, 31.0157833], [-87.895, 31.030], [-87.8802667, 31.0157833],
  ],
  'bartram-fisher-island-rice-loop': [
    [-87.8802667, 31.0157833], [-87.9081333, 31.0119], [-87.925, 31.020], [-87.8802667, 31.0157833],
  ],
  'bartram-indian-mound-rice-loop': [
    [-87.8802667, 31.0157833], [-87.910, 31.020], [-87.934, 31.00885], [-87.8802667, 31.0157833],
  ],
  'bartram-two-rivers-rice-loop': [
    [-87.8802667, 31.0157833], [-87.94595, 31.0196833], [-87.910, 31.045], [-87.8802667, 31.0157833],
  ],
  'bartram-spoonbill-french-hubbard': [
    [-87.8451833, 31.1356833], [-87.8934833, 31.1679667], [-87.875, 31.110], [-87.8702833, 31.0637],
  ],
  'bartram-spoonbill-two-rivers-french-rice': [
    [-87.8451833, 31.1356833], [-87.8934833, 31.1679667], [-87.94595, 31.0196833], [-87.8802667, 31.0157833],
  ],
  'bartram-jug-lake-rice-loop': [
    [-87.8802667, 31.0157833], [-87.9081333, 31.0119], [-87.925, 31.020], [-87.8802667, 31.0157833],
  ],
  'bartram-canal-island-french-hubbard': [
    [-87.8451833, 31.1356833], [-87.8895667, 31.0898333], [-87.875, 31.075], [-87.8702833, 31.0637],
  ],
  'bartram-dead-lake-upper-bryant-loop': [
    [-87.87635, 31.0443667], [-87.9158333, 31.0439], [-87.900, 31.060], [-87.87635, 31.0443667],
  ],
  'bartram-canal-dead-french-upper-bryant': [
    [-87.8451833, 31.1356833], [-87.8895667, 31.0898333], [-87.9158333, 31.0439], [-87.87635, 31.0443667],
  ],
  // The Alabama Scenic River Trail publishes these Terrapin endpoints and
  // distances, while the City of Piedmont confirms the CR 8 public launch.
  // Keep the route traces explicit until a named NHD segment is selected.
  'terrapin-creek-cr49-chief-ladiga': [[-85.46628, 33.912322], [-85.49, 33.909], [-85.504367, 33.91602]],
  'terrapin-creek-chief-ladiga-cr70': [[-85.504367, 33.91602], [-85.53, 33.913], [-85.547299, 33.914707]],
  'terrapin-creek-cr70-cr8': [[-85.547299, 33.914707], [-85.57, 33.93], [-85.59, 33.96], [-85.601691, 33.978967]],
  'terrapin-creek-cr8-ellisville': [[-85.601691, 33.978967], [-85.60, 33.995], [-85.61, 34.03], [-85.614, 34.065]],
  // Autauga Creek is a mapped canoe-trail corridor rather than a single
  // currently named NHD flowline. Preserve the documented access sequence.
  'autauga-creek-city-hall-canoe-park': [[-86.474039, 32.458636], [-86.465, 32.448], [-86.4544, 32.4334]],
  'autauga-creek-bridge-creek-city-hall': [[-86.5341435, 32.497912], [-86.51, 32.48], [-86.474039, 32.458636]],
  'autauga-creek-city-hall-cooters-pond': [[-86.474039, 32.458636], [-86.45, 32.44], [-86.425, 32.43], [-86.402156, 32.4287143]],
  'verde-river-tuzigoot-dead-horse': [[-112.0396, 34.7674], [-112.025, 34.758], [-112.0174, 34.7513]],
  'verde-river-dead-horse-89a': [[-112.0174, 34.7513], [-112.005, 34.737], [-111.9921, 34.7222]],
  'verde-river-skidmore-black-canyon': [[-111.9616, 34.694], [-111.9649, 34.6849]],
  'verde-river-black-canyon-bignotti': [[-111.9649, 34.6849], [-111.960, 34.681], [-111.9543, 34.6787]],
  'verde-river-bignotti-sheep-crossing': [[-111.9543, 34.6787], [-111.948, 34.676], [-111.9412, 34.674]],
  'verde-river-sheep-crossing-newton': [[-111.9412, 34.674], [-111.925, 34.655], [-111.91, 34.63], [-111.8965, 34.6093]],
  'verde-river-newton-parsons': [[-111.8965, 34.6093], [-111.887, 34.598], [-111.8786, 34.5872]],
  'verde-river-parsons-black-bridge': [[-111.8786, 34.5872], [-111.866, 34.58], [-111.8566, 34.5726]],
  'verde-river-black-bridge-white': [[-111.8566, 34.5726], [-111.853, 34.561], [-111.8508, 34.5496]],
  'verde-river-skidmore-sheep-crossing': [[-111.9616, 34.694], [-111.9649, 34.6849], [-111.9543, 34.6787], [-111.9412, 34.674]],
  // The Woonasquatucket named-flowline query stops above the documented
  // Manton access. The WRWC access sequence and the reviewed river-family
  // centerline provide a route-specific continuation to the public launch.
  'woonasquatucket-river-georgiaville-manton': [
    [-71.5084829, 41.8906868], [-71.5006, 41.8892], [-71.4994, 41.8782],
    [-71.5004, 41.8691], [-71.484347, 41.852754], [-71.449, 41.833],
    [-71.4469799, 41.8202194],
  ],
  'woonasquatucket-river-whipple-manton': [
    [-71.5006, 41.8892], [-71.4994, 41.8782], [-71.5004, 41.8691],
    [-71.484347, 41.852754], [-71.449, 41.833], [-71.4469799, 41.8202194],
  ],
  'woonasquatucket-river-esmond-manton': [
    [-71.4994, 41.8782], [-71.5004, 41.8691], [-71.484347, 41.852754],
    [-71.449, 41.833], [-71.4469799, 41.8202194],
  ],
  // NHD returns disconnected named segments for the long Russell Gates to
  // Marco Flats corridor. Stitch the FWP/Riverbeta access chain to the
  // reviewed Blackfoot centerline samples so both public endpoints remain on
  // the mapped river corridor.
  'blackfoot-river-russell-gates-marco-flats': [
    [-113.306023437, 47.0234361031], [-113.321986, 47.011863],
    [-113.319989, 46.995592], [-113.358858, 46.981202],
    [-113.379524, 46.945681], [-113.403313, 46.938569],
    [-113.427001, 46.945498], [-113.433107293, 46.9459853555],
    [-113.469162, 46.935323], [-113.518684, 46.953138],
    [-113.577298, 46.947613], [-113.630918, 46.947107],
    [-113.6785, 46.9164], [-113.713281, 46.912],
    [-113.759004, 46.898691], [-113.76427, 46.89659],
    [-113.802145, 46.891506], [-113.818545, 46.891336],
    [-113.82732, 46.89104],
  ],
  // The long Harrisburg-to-Hyak itinerary spans the central Willamette and
  // NHD's named fallback returns disconnected pieces. Reuse the reviewed
  // Harrisburg-to-Michael's and Michael's-to-Hyak samples and anchor both
  // public ramps exactly.
  'willamette-river-harrisburg-hyak': [
    [-123.17401, 44.27302], [-123.202024, 44.307814],
    [-123.230728, 44.330473], [-123.230483, 44.373032],
    [-123.219531, 44.412172], [-123.211739, 44.457282],
    [-123.211769, 44.501272], [-123.24547, 44.539824],
    [-123.25592, 44.566412], [-123.255198, 44.5692207],
    [-123.252208, 44.573929], [-123.194229, 44.585554],
    [-123.182898, 44.592984], [-123.197682, 44.598289],
    [-123.190114, 44.606946], [-123.182809, 44.612754],
    [-123.176781, 44.620037], [-123.169888, 44.625053],
    [-123.170923, 44.634162], [-123.161855, 44.637632],
    [-123.16067, 44.638123],
  ],
  // The Lower Salt NHD query resolves the three source-backed segments as
  // separate named fallbacks. Preserve the documented full access-chain route
  // by stitching a reviewed sample from those approved segment centerlines.
  'salt-river-water-users-granite-reef': [
    [-111.540256, 33.556767], [-111.54667, 33.552224], [-111.556934, 33.549907],
    [-111.574836, 33.550034], [-111.581616, 33.557835], [-111.585521, 33.555741],
    [-111.606089, 33.55325], [-111.611451, 33.560366], [-111.622295, 33.556544],
    [-111.634369, 33.555185], [-111.64345, 33.549279], [-111.660013, 33.547],
    [-111.660426, 33.547037], [-111.6716, 33.538647], [-111.674333, 33.523108],
    [-111.681967, 33.5152702],
  ],
  // Friends of the Locust Fork River's Section 4 map supplies the public
  // Swann-to-Nectar centerline, but the named NHD query resolves to a distant
  // fallback. Retain a reviewed sample of the mapped river trace instead of
  // publishing that unrelated fallback geometry.
  'locust-fork-swann-nectar': [
    [-86.6014051437, 33.9974579923], [-86.6067695618, 33.9908755303],
    [-86.6122627258, 33.9864632162], [-86.6173597583, 33.9889999757],
    [-86.6176967886, 33.9853702798], [-86.6153496647, 33.9783194986],
    [-86.6140990070, 33.9709074357], [-86.6188386641, 33.9615616795],
    [-86.6223639250, 33.9584138696], [-86.6254806519, 33.9569944736],
  ],
  // Hammocks Beach has no named NHD flowline for the marked barrier-island
  // paddle trail. The official NC Coastal Plain Paddle Trails GIS supplies the
  // mapped trail vertices; retain a reviewed simplified loop anchored at the
  // designated state-park access instead of substituting White Oak River.
  'hammocks-beach-huggins-island-loop': [
    [-77.1429, 34.671], [-77.1380035269, 34.6701823081], [-77.1289448214, 34.6459295946],
    [-77.1401172636, 34.6399901604], [-77.1281412803, 34.6368274144], [-77.1429, 34.671],
  ],
  // The lower North Fork Coeur d'Alene route has a long, highly detailed
  // NHD trace. Retain a reviewed centerline sample so this access-anchored
  // planning card stays within the manifest's bounded geometry payload while
  // preserving the documented river corridor and both bridge endpoints.
  'north-fork-coeur-dalene-babins-little-north': [
    [-116.031192, 47.652308], [-116.031651, 47.66296], [-116.038992, 47.668939],
    [-116.052367, 47.66628], [-116.056017, 47.661523], [-116.058906, 47.657215],
    [-116.071765, 47.652775], [-116.088486, 47.654395], [-116.103065, 47.647849],
    [-116.120784, 47.65194], [-116.130064, 47.652901], [-116.146811, 47.660682],
    [-116.163384, 47.660153], [-116.179169, 47.650043], [-116.187843, 47.64275],
    [-116.190463, 47.635803], [-116.192302, 47.630271], [-116.196503, 47.62421],
    [-116.207337, 47.619126], [-116.225097, 47.615192], [-116.239143, 47.612405],
    [-116.241461237074, 47.6104969782706],
  ],
  'little-north-fork-coeur-dalene-laverne-mouth': [
    [-116.377320439847, 47.7069524577705], [-116.381651, 47.695586], [-116.371426, 47.68959],
    [-116.366314, 47.679323], [-116.365972, 47.670253], [-116.369582, 47.659731],
    [-116.362155, 47.653625], [-116.359574, 47.645048], [-116.362375, 47.634366],
    [-116.350297, 47.623565], [-116.335545, 47.620167], [-116.323485, 47.629123],
    [-116.300318, 47.630456], [-116.282442, 47.630755], [-116.269064, 47.619602],
    [-116.242445, 47.610708], [-116.253092, 47.589648], [-116.25468, 47.576762],
    [-116.258152, 47.558817], [-116.25665199958, 47.5580135115483],
  ],
  'string-leigh-lakes-portage-loop': [
    [-110.726148, 43.784981], [-110.7242, 43.7910], [-110.7274, 43.7982],
    [-110.7338, 43.8046], [-110.7371, 43.8067], [-110.7350, 43.8120],
    [-110.7300, 43.8160], [-110.7350, 43.8120], [-110.7371, 43.8067],
    [-110.7338, 43.8046], [-110.7274, 43.7982], [-110.7242, 43.7910], [-110.726148, 43.784981],
  ],
  'jackson-lake-colter-bay-hermitage-out-and-back': [
    [-110.640113, 43.905559], [-110.6340, 43.9005], [-110.6270, 43.8950],
    [-110.6205, 43.8875], [-110.6150, 43.8795], [-110.6150, 43.8740],
    [-110.6150, 43.8795], [-110.6205, 43.8875], [-110.6270, 43.8950],
    [-110.6340, 43.9005], [-110.640113, 43.905559],
  ],
  'green-river-lakes-lower-lake-out-and-back': [
    [-109.8615511, 43.3125866], [-109.8560, 43.3210], [-109.8510, 43.3320],
    [-109.8460, 43.3440], [-109.8400, 43.3550], [-109.8360, 43.3610],
    [-109.8400, 43.3550], [-109.8460, 43.3440], [-109.8510, 43.3320],
    [-109.8560, 43.3210], [-109.8615511, 43.3125866],
  ],
  'north-fork-owyhee-campground-three-forks': [
    [-116.982222, 42.591389], [-117.003, 42.584], [-117.026, 42.575],
    [-117.049, 42.565], [-117.073, 42.558], [-117.098, 42.553],
    [-117.123, 42.548], [-117.145, 42.545], [-117.167067, 42.545023],
  ],
  'fontenelle-reservoir-creek-recreation-area-loop': [
    [-110.1537967, 42.0722577], [-110.1450, 42.0780], [-110.1340, 42.0830],
    [-110.1220, 42.0870], [-110.1100, 42.0900], [-110.1220, 42.0870],
    [-110.1340, 42.0830], [-110.1450, 42.0780], [-110.1537967, 42.0722577],
  ],
  'boysen-reservoir-fremont-bay-loop': [
    [-108.124512, 43.321348], [-108.1190, 43.3330], [-108.1140, 43.3450],
    [-108.1170, 43.3530], [-108.1140, 43.3450], [-108.1190, 43.3330], [-108.124512, 43.321348],
  ],
  'jenny-lake-lupine-launch-inspiration-out-and-back': [
    [-110.7214, 43.751387], [-110.7240, 43.7580], [-110.7310, 43.7640],
    [-110.7400, 43.7660], [-110.7480, 43.7590], [-110.7400, 43.7660],
    [-110.7310, 43.7640], [-110.7240, 43.7580], [-110.7214, 43.751387],
  ],
  'lewis-lake-shoshone-channel-wilderness-paddle': [
    [-110.627732, 44.282048], [-110.6285, 44.2950], [-110.6300, 44.3080],
    [-110.6370, 44.3210], [-110.6400, 44.3340], [-110.6480, 44.3430],
    [-110.6570, 44.3500], [-110.6643, 44.3553],
  ],
  'glendo-reservoir-sandy-beach-loop': [
    [-105.02732, 42.50262], [-105.0180, 42.5100], [-105.0060, 42.5190],
    [-104.9980, 42.5270], [-105.0060, 42.5190], [-105.0180, 42.5100], [-105.02732, 42.50262],
  ],
  'henrys-lake-south-shore-loop': [
    [-111.417834, 44.614582], [-111.4090, 44.6200], [-111.3980, 44.6250],
    [-111.3860, 44.6310], [-111.3744, 44.6382], [-111.3860, 44.6310],
    [-111.3980, 44.6250], [-111.4090, 44.6200], [-111.417834, 44.614582],
  ],
  'camas-creek-blaine-moonstone': [
    [-114.58861, 43.33444], [-114.58766, 43.33376], [-114.58521, 43.33482],
    [-114.58006, 43.33264], [-114.57073, 43.33661], [-114.56004, 43.33485],
    [-114.55085, 43.33144], [-114.54553, 43.33422], [-114.53367, 43.33344],
    [-114.52323, 43.33162], [-114.51449, 43.33230], [-114.50524, 43.33139],
    [-114.48680, 43.32952], [-114.47745, 43.33100], [-114.46979, 43.32800],
    [-114.45013, 43.33213], [-114.43770, 43.33142], [-114.43191, 43.33438],
    [-114.42452, 43.32947], [-114.43280, 43.33550],
  ],
  'kayaderosseras-creek-grays-crossing-driscoll-road': [
    [-73.8300927, 43.0201563],
    [-73.825742, 43.018915],
    [-73.8208654, 43.0227192],
    [-73.813209, 43.030786],
    [-73.807089, 43.034521],
    [-73.800305, 43.033489],
    [-73.7943073, 43.0339363],
    [-73.7935509, 43.0363086],
  ],
  'kinderhook-creek-stuyvesant-falls-stockport': [
    [-73.7308328, 42.3553185],
    [-73.7338, 42.3508],
    [-73.7382, 42.3452],
    [-73.7444444, 42.3310556],
    [-73.7518, 42.3271],
    [-73.7606, 42.3218],
    [-73.7668, 42.3161],
    [-73.771897, 42.31031],
  ],
  'nine-mile-creek-pumphouse-onondaga-outlet': [
    [-76.2285521, 43.0777189],
    [-76.2267, 43.0801],
    [-76.2239, 43.0835],
    [-76.2206, 43.0869],
    [-76.2172, 43.0908],
    [-76.2146, 43.0948],
    [-76.2115, 43.0981],
    [-76.20937, 43.10027],
  ],
  'mattituck-creek-dec-waterway-access-route-48': [
    [-72.55586, 41.011552],
    [-72.5545, 41.0087],
    [-72.5517, 41.0057],
    [-72.5485, 41.0028],
    [-72.5448, 40.9999],
    [-72.5412, 40.9971],
    [-72.5387, 40.9949],
    [-72.537629, 40.993121],
  ],
  'old-place-creek-gulf-avenue-arthur-kill-out-and-back': [
    [-74.182371, 40.627251],
    [-74.1838, 40.6286],
    [-74.1859, 40.6299],
    [-74.1882, 40.6311],
    [-74.1907, 40.6324],
    [-74.1939, 40.6339],
    [-74.1907, 40.6324],
    [-74.1882, 40.6311],
    [-74.1859, 40.6299],
    [-74.1838, 40.6286],
    [-74.182371, 40.627251],
  ],
  'lemon-creek-bayview-raritan-bay-out-and-back': [
    [-74.203329, 40.518715],
    [-74.2031, 40.5176],
    [-74.2027, 40.5164],
    [-74.2019, 40.5152],
    [-74.2008, 40.5141],
    [-74.199083, 40.512861],
    [-74.2008, 40.5141],
    [-74.2019, 40.5152],
    [-74.2027, 40.5164],
    [-74.2031, 40.5176],
    [-74.203329, 40.518715],
  ],
  'braddock-bay-hand-launch-lake-ontario-marsh-out-and-back': [
    [-77.7076508184183, 43.3056515988064],
    [-77.7112, 43.3073],
    [-77.7153, 43.3097],
    [-77.7170152, 43.3125607],
    [-77.7218, 43.3130],
    [-77.7253, 43.3142],
    [-77.7218, 43.3130],
    [-77.7170152, 43.3125607],
    [-77.7153, 43.3097],
    [-77.7112, 43.3073],
    [-77.7076508184183, 43.3056515988064],
  ],
  'batten-kill-eagleville-battenville': [
    [-73.311338, 43.083131],
    [-73.321287, 43.079897],
    [-73.329492, 43.074484],
    [-73.337131, 43.071529],
    [-73.343066, 43.071794],
    [-73.345547, 43.069225],
    [-73.343525, 43.075706],
    [-73.345118, 43.083135],
    [-73.345971, 43.087617],
    [-73.344726, 43.094857],
    [-73.349045, 43.100958],
    [-73.347645, 43.109082],
    [-73.34758, 43.116476],
    [-73.35409, 43.134095],
    [-73.362343, 43.141751],
    [-73.378222, 43.145462],
    [-73.38187, 43.143802],
    [-73.394618, 43.145194],
    [-73.415567, 43.139805],
    [-73.420945, 43.13275],
    [-73.427443, 43.129019],
    [-73.416932, 43.115755],
    [-73.422632, 43.108107],
  ],
  'roeliff-jansen-kill-roe-jan-park-out-and-back': [
    [-73.8446109, 42.1535916],
    [-73.8445927, 42.1543686],
    [-73.8450326, 42.1547836],
    [-73.8465196, 42.1553231],
    [-73.8484727, 42.1576374],
    [-73.8496499, 42.1599806],
    [-73.8507038, 42.162628],
    [-73.8517672, 42.164418],
    [-73.8524956, 42.1664571],
    [-73.8542966, 42.1677314],
    [-73.854609, 42.1690514],
    [-73.855682, 42.170946],
    [-73.856734, 42.172329],
    [-73.8577209, 42.1791263],
    [-73.8595606, 42.1801906],
    [-73.8625475, 42.1819615],
    [-73.8595606, 42.1801906],
    [-73.8577209, 42.1791263],
    [-73.856734, 42.172329],
    [-73.855682, 42.170946],
    [-73.854609, 42.1690514],
    [-73.8542966, 42.1677314],
    [-73.8524956, 42.1664571],
    [-73.8517672, 42.164418],
    [-73.8507038, 42.162628],
    [-73.8496499, 42.1599806],
    [-73.8484727, 42.1576374],
    [-73.8465196, 42.1553231],
    [-73.8450326, 42.1547836],
    [-73.8445927, 42.1543686],
    [-73.8446109, 42.1535916],
  ],
  'owego-creek-lower-owego-out-and-back': [
    [-76.277277, 42.096933],
    [-76.275732, 42.104887],
    [-76.276445, 42.116126],
    [-76.278287, 42.121434],
    [-76.2705556, 42.1291667],
    [-76.278287, 42.121434],
    [-76.276445, 42.116126],
    [-76.275732, 42.104887],
    [-76.277277, 42.096933],
  ],
  'seneca-river-howland-island-loop': [
    [-76.703729, 43.078410],
    [-76.6902, 43.0790],
    [-76.6754, 43.0734],
    [-76.668095, 43.068172],
    [-76.6745, 43.0598],
    [-76.6915, 43.0612],
    [-76.7042, 43.0698],
    [-76.703729, 43.078410],
  ],
  'genesee-river-turning-point-port-of-rochester': [
    [-77.61656223, 43.2300495],
    [-77.6158, 43.2348],
    [-77.6146, 43.2405],
    [-77.61300358, 43.24593723],
    [-77.6118, 43.2498],
    [-77.6104, 43.2524],
    [-77.60893127, 43.25408184],
  ],
  'oatka-creek-leroy-mumford': [
    [-78.00277285, 42.97177465],
    [-77.9954, 42.9782],
    [-77.9874, 42.9872],
    [-77.9765, 43.0037],
    [-77.9628, 43.0017],
    [-77.9442, 42.9979],
    [-77.9201, 42.9970],
    [-77.8927, 42.9962],
    [-77.861959104362, 42.996981480623],
  ],
  'hudson-river-tivoli-north-bay-loop': [
    [-73.906715, 42.046229],
    [-73.9104, 42.0477],
    [-73.9158, 42.0501],
    [-73.9218, 42.0504],
    [-73.9274, 42.0477],
    [-73.9305, 42.0435],
    [-73.9278, 42.0390],
    [-73.9216, 42.0370],
    [-73.9155, 42.0392],
    [-73.9103, 42.0425],
    [-73.906715, 42.046229],
  ],
  'rondout-creek-kingston-eddyville-loop': [
    [-73.9847, 41.9169],
    [-73.9863, 41.9148],
    [-73.9858, 41.9118],
    [-73.9879, 41.9088],
    [-73.9931, 41.9055],
    [-73.9995, 41.9020],
    [-74.0067, 41.8990],
    [-74.0136, 41.8965],
    [-74.019862, 41.894259],
    [-74.0136, 41.8965],
    [-74.0067, 41.8990],
    [-73.9995, 41.9020],
    [-73.9931, 41.9055],
    [-73.9879, 41.9088],
    [-73.9858, 41.9118],
    [-73.9863, 41.9148],
    [-73.9847, 41.9169],
  ],
  'otselic-river-willet-landers-corners': [
    [-75.920125, 42.471459],
    [-75.9218, 42.4672],
    [-75.9198, 42.4627],
    [-75.9236, 42.4581],
    [-75.9288, 42.4544],
    [-75.9270, 42.4496],
    [-75.9316, 42.4452],
    [-75.9388, 42.4420],
    [-75.9412, 42.4375],
    [-75.9384, 42.4332],
    [-75.9427, 42.4290],
    [-75.948742, 42.422642],
  ],
  'cobleskill-creek-warnerville-central-bridge': [
    [-74.53473, 42.64666],
    [-74.5237, 42.6548],
    [-74.5088, 42.6638],
    [-74.4819167, 42.6725556],
    [-74.4625, 42.6819],
    [-74.4412, 42.6908],
    [-74.4178, 42.6978],
    [-74.3913, 42.7029],
    [-74.3596, 42.7061],
    [-74.324533, 42.708183],
  ],
  'chenango-river-north-norwich-greene': [
    [-75.513739, 42.618349],
    [-75.5117, 42.6098],
    [-75.5142, 42.6001],
    [-75.5198, 42.5914],
    [-75.5165, 42.5823],
    [-75.5219, 42.5730],
    [-75.5292, 42.5641],
    [-75.5261, 42.5546],
    [-75.5328, 42.5452],
    [-75.5398, 42.5358],
    [-75.5447, 42.5261],
    [-75.5454, 42.5165],
    [-75.545791, 42.472812],
    [-75.5489, 42.4627],
    [-75.5588, 42.4526],
    [-75.5685, 42.4440],
    [-75.5797, 42.4363],
    [-75.5914, 42.4293],
    [-75.6038, 42.4211],
    [-75.6158, 42.4122],
    [-75.6287, 42.4044],
    [-75.6413, 42.3958],
    [-75.6512, 42.3867],
    [-75.6628, 42.3793],
    [-75.6724, 42.3703],
    [-75.681355, 42.36448],
  ],
  'chenango-river-port-crane-chenango-bridge': [
    [-75.832324, 42.168236],
    [-75.8385, 42.1668],
    [-75.8455, 42.1624],
    [-75.8525, 42.1586],
    [-75.8595, 42.1608],
    [-75.8662, 42.1653],
    [-75.8715, 42.1690],
    [-75.874293, 42.167396],
  ],
  'chenango-river-chenango-bridge-port-dickinson': [
    [-75.874293, 42.167396],
    [-75.8785, 42.162],
    [-75.883, 42.156],
    [-75.889, 42.150],
    [-75.895259, 42.141026],
  ],
  'fishkill-creek-jean-van-pelt-sarah-taylor': [
    [-73.93319, 41.51659],
    [-73.9290, 41.5182],
    [-73.9255, 41.5201],
    [-73.9218, 41.5225],
    [-73.9182, 41.5250],
    [-73.9144, 41.5270],
    [-73.9105, 41.5291],
    [-73.9064, 41.5310],
    [-73.9018, 41.5327],
    [-73.8971, 41.5343],
    [-73.8926, 41.5347],
    [-73.888579, 41.533828],
  ],
  'catskill-creek-kiwanis-dutchmans': [
    [-73.87, 42.21972],
    [-73.8691, 42.2192],
    [-73.8682, 42.2187],
    [-73.8673, 42.2181],
    [-73.8665, 42.2175],
    [-73.8657, 42.2168],
    [-73.8649, 42.2161],
    [-73.8640, 42.2154],
    [-73.8631, 42.2148],
    [-73.8621, 42.2142],
    [-73.8609, 42.2137],
    [-73.8595, 42.2132],
    [-73.8580, 42.2130],
    [-73.8565, 42.21305],
    [-73.85521, 42.21312],
  ],
  'tioughnioga-river-itaska-chenango-forks': [
    [-75.889026, 42.283566],
    [-75.8848, 42.2794],
    [-75.8797, 42.2751],
    [-75.8749, 42.2705],
    [-75.8701, 42.2657],
    [-75.8654, 42.2609],
    [-75.8607, 42.2560],
    [-75.8560, 42.2511],
    [-75.8514, 42.2462],
    [-75.8481, 42.2413],
    [-75.8462, 42.2368],
    [-75.846692, 42.237619],
  ],
  'south-sandy-creek-lakeview-outlet': [
    [-76.182183, 43.710084],
    [-76.183212, 43.710041],
    [-76.184072, 43.711801],
    [-76.185755, 43.713941],
    [-76.188507, 43.714282],
    [-76.189932, 43.714016],
    [-76.190711, 43.711781],
    [-76.192632, 43.712637],
    [-76.194661, 43.713225],
    [-76.196467, 43.712447],
    [-76.198405, 43.713433],
    [-76.200732, 43.713420],
    [-76.201546, 43.715743],
    [-76.202835, 43.717864],
    [-76.201546, 43.715743],
    [-76.200732, 43.713420],
    [-76.198405, 43.713433],
    [-76.196467, 43.712447],
    [-76.194661, 43.713225],
    [-76.192632, 43.712637],
    [-76.190711, 43.711781],
    [-76.189932, 43.714016],
    [-76.188507, 43.714282],
    [-76.185755, 43.713941],
    [-76.184072, 43.711801],
    [-76.183212, 43.710041],
    [-76.182183, 43.710084],
  ],
  'schoharie-creek-burtonsville-fort-hunter': [
    [-74.25787, 42.804633],
    [-74.256536, 42.804739],
    [-74.255938, 42.809876],
    [-74.258221, 42.812929],
    [-74.261581, 42.819854],
    [-74.263195, 42.825596],
    [-74.262079, 42.831897],
    [-74.259128, 42.837015],
    [-74.260729, 42.843009],
    [-74.270567, 42.843717],
    [-74.272815, 42.84714],
    [-74.268652, 42.851693],
    [-74.265401, 42.855295],
    [-74.271484, 42.858064],
    [-74.274686, 42.858688],
    [-74.277709, 42.860148],
    [-74.276263, 42.86476],
    [-74.272907, 42.865594],
    [-74.271561, 42.867401],
    [-74.269773, 42.868227],
    [-74.26462, 42.868205],
    [-74.265517, 42.870209],
    [-74.273926, 42.872887],
    [-74.276484, 42.877329],
    [-74.279067, 42.884453],
    [-74.277978, 42.887172],
    [-74.275752, 42.890467],
    [-74.276091, 42.891634],
    [-74.277408, 42.892507],
    [-74.279814, 42.891076],
    [-74.283265, 42.888496],
    [-74.286893, 42.889233],
    [-74.288154, 42.892196],
    [-74.285623, 42.89611],
    [-74.280323, 42.899293],
    [-74.275743, 42.900426],
    [-74.272653, 42.901762],
    [-74.271241, 42.903826],
    [-74.271503, 42.908041],
    [-74.27358, 42.910799],
    [-74.27609, 42.911946],
    [-74.280181, 42.911725],
    [-74.285036, 42.911938],
    [-74.28709, 42.913319],
    [-74.287248, 42.913838],
    [-74.286881, 42.915271],
    [-74.286411, 42.917153],
    [-74.285953, 42.919634],
    [-74.286895, 42.92109],
    [-74.288765, 42.923],
    [-74.289311, 42.925295],
    [-74.289118, 42.92641],
    [-74.285589, 42.927799],
    [-74.283993, 42.928359],
    [-74.280461, 42.927653],
    [-74.278764, 42.928647],
    [-74.278192, 42.931273],
    [-74.280767, 42.936788],
    [-74.281768, 42.938178],
    [-74.284727, 42.93948],
    [-74.288593, 42.940076],
    [-74.289813, 42.940256],
    [-74.29, 42.9396],
  ],
  'hudson-river-riparius-glen': [
    [-73.898871, 43.661716],
    [-73.8951, 43.6528],
    [-73.8918, 43.6442],
    [-73.8874, 43.6356],
    [-73.8821, 43.6271],
    [-73.8765, 43.6186],
    [-73.8712, 43.6099],
    [-73.8661, 43.6012],
    [-73.8624, 43.5922],
    [-73.85996, 43.58249],
  ],
  'hudson-river-schodack-island-catskill': [
    [-73.776234, 42.500234],
    [-73.7798, 42.474],
    [-73.783, 42.438],
    [-73.7859, 42.3869],
    [-73.7892, 42.3428],
    [-73.808, 42.318],
    [-73.835, 42.276],
    [-73.85521, 42.21312],
  ],
  'hudson-river-north-river-riparius': [
    [-74.057958, 43.743391],
    [-74.0446, 43.73848],
    [-74.019415, 43.73212],
    [-73.99636, 43.707764],
    [-73.973675, 43.703167],
    [-73.954356, 43.704974],
    [-73.934055, 43.710562],
    [-73.908661, 43.698094],
    [-73.900955, 43.671214],
    [-73.898068, 43.661442],
  ],
  'oriskany-creek-clinton': [
    [-75.39999, 43.02027],
    [-75.39970, 43.02025],
    [-75.39885, 43.02025],
    [-75.39695, 43.01996],
    [-75.39614, 43.02119],
    [-75.39739, 43.02290],
    [-75.39920, 43.02469],
    [-75.39939, 43.02563],
    [-75.40041, 43.02652],
    [-75.40136, 43.02802],
    [-75.40085, 43.02922],
    [-75.40097, 43.03023],
    [-75.40059, 43.03210],
  ],
  'ramshorn-livingston-sanctuary-dutchmans': [
    [-73.8667, 42.2003],
    [-73.8655, 42.2019],
    [-73.8634, 42.2047],
    [-73.8607, 42.2079],
    [-73.8584, 42.2104],
    [-73.85521, 42.21312],
  ],
  'independence-river-bailey-donnattsburg': [
    [-75.2844, 43.7816],
    [-75.284153, 43.782911],
    [-75.289461, 43.778069],
    [-75.294106, 43.775141],
    [-75.301777, 43.772268],
    [-75.310636, 43.770964],
    [-75.316429, 43.770803],
    [-75.323777, 43.770618],
    [-75.327804, 43.760668],
    [-75.330657, 43.754269],
    [-75.327714, 43.750491],
    [-75.332653, 43.748983],
    [-75.3334444, 43.7468056],
  ],
  'bog-river-lower-dam-bog-river-falls': [
    [-74.62603818843284, 44.114653555956615],
    [-74.62011192794802, 44.11506779819132],
    [-74.61611239462087, 44.114358731525726],
    [-74.60960492796431, 44.116004531523174],
    [-74.60560499463719, 44.116346931522635],
    [-74.59912939464726, 44.11639139818925],
    [-74.59128899465942, 44.11611479818964],
    [-74.58538512800192, 44.1155183315239],
    [-74.58109932800858, 44.11608853152302],
    [-74.57449639468547, 44.116497331522396],
    [-74.57605112801639, 44.11732119818777],
    [-74.5692589946936, 44.11619753152286],
    [-74.56726099469671, 44.114184131525974],
    [-74.5650401280335, 44.11324533152748],
    [-74.56310452803649, 44.11255833152853],
    [-74.5584399947104, 44.11129793153049],
    [-74.55714052804575, 44.109604731533125],
    [-74.55311112805202, 44.10827593153516],
    [-74.5485979947257, 44.11312113152764],
    [-74.54579979473004, 44.11682379818859],
    [-74.5445587280653, 44.119201331518184],
    [-74.543888794733, 44.12157913151452],
    [-74.5442673947324, 44.12322579817862],
    [-74.54429459473238, 44.12667899817325],
    [-74.54492790570538, 44.12881008661102],
  ],
  'bog-river-flow-lower-dam-lows-lake': [
    [-74.62622, 44.11558],
    [-74.646, 44.112],
    [-74.670757, 44.110523],
    [-74.690, 44.101],
    [-74.715, 44.091],
    [-74.745, 44.083],
    [-74.780, 44.078],
    [-74.822, 44.074],
  ],
  'oswegatchie-east-branch-inlet-wanakena': [
    [-74.960055, 44.124464],
    [-74.953, 44.123],
    [-74.945, 44.124],
    [-74.937, 44.126],
    [-74.930, 44.129],
    [-74.924355, 44.132562],
  ],
  'west-branch-oswegatchie-jerden-kimballs': [
    [-75.3232778, 44.0152222],
    [-75.322, 44.020],
    [-75.324, 44.026],
    [-75.329, 44.033],
    [-75.334, 44.041],
    [-75.338, 44.050],
    [-75.341, 44.060],
    [-75.342, 44.0719014],
  ],
  'schroon-river-schroon-falls-schroon-lake': [
    [-73.7483, 43.89972],
    [-73.746, 43.890],
    [-73.749, 43.881],
    [-73.754, 43.871],
    [-73.758, 43.860],
    [-73.760, 43.848],
    [-73.7605, 43.839],
    [-73.760103, 43.834744],
  ],
  'schroon-river-south-horicon-starbuckville': [
    [-73.761558, 43.653657],
    [-73.7635, 43.6575],
    [-73.7665, 43.662],
    [-73.7715, 43.6665],
    [-73.776, 43.6715],
    [-73.779409, 43.675947],
  ],
  'saranac-river-union-falls-casey-road': [
    [-73.915699, 44.50735],
    [-73.913, 44.511],
    [-73.908, 44.516],
    [-73.904, 44.520],
    [-73.901676, 44.524872],
  ],
  'west-branch-sacandaga-whitehouse-campsite': [
    [-74.423698425293, 43.3704986572266],
    [-74.396, 43.369],
    [-74.365, 43.365],
    [-74.334, 43.360],
    [-74.299201965332, 43.3616981506348],
  ],
  'east-branch-sacandaga-griffin-gorge': [
    [-74.1569, 43.5161],
    [-74.178, 43.500],
    [-74.201, 43.482],
    [-74.225, 43.462],
    [-74.2518, 43.4442],
  ],
  'arkansas-river-salida-rincon': [
    [-105.9910653, 38.5380505],
    [-105.9823557, 38.5311473],
    [-105.9745215, 38.5143788],
    [-105.9569869, 38.5058925],
    [-105.933256, 38.5030294],
    [-105.9169222, 38.4979119],
    [-105.9074915, 38.4821493],
    [-105.8898562, 38.4793153],
    [-105.8755677, 38.4722708],
    [-105.8660177, 38.4726962],
  ],
  'arkansas-river-rincon-pinnacle-rock': [
    [-105.8660177, 38.4726962],
    [-105.8597161, 38.464718],
    [-105.8429799, 38.4603013],
    [-105.8290671, 38.4333728],
    [-105.8067069, 38.4290138],
    [-105.7813103, 38.4052334],
    [-105.7738449, 38.3911679],
    [-105.7544889, 38.3711778],
    [-105.734864, 38.3613375],
    [-105.7153626, 38.367738],
    [-105.6909842, 38.3716703],
    [-105.655126, 38.3903333],
    [-105.6151997, 38.4037028],
    [-105.5792393, 38.4102345],
    [-105.5459367, 38.4295396],
    [-105.5200066, 38.4502007],
    [-105.5214111, 38.4494979],
  ],
  'arkansas-river-pinnacle-rock-parkdale': [
    [-105.5214111, 38.4494979],
    [-105.5126878, 38.4565431],
    [-105.505038, 38.4556991],
    [-105.4930624, 38.4542897],
    [-105.4801397, 38.4581738],
    [-105.460434, 38.459397],
    [-105.4414961, 38.4749378],
    [-105.4256524, 38.4795905],
    [-105.4045641, 38.4851958],
    [-105.39004, 38.48648],
  ],
  'uncompahgre-river-ridgway-town-run': [
    [-107.75202329702918, 38.15199144278083],
    [-107.7524088098537, 38.15463280744308],
    [-107.75375080985164, 38.15679760743973],
    [-107.75427420985079, 38.15845680743712],
    [-107.75127620985546, 38.16203047409829],
    [-107.74915887652537, 38.16549880744373],
    [-107.7471826098618, 38.166274474091665],
    [-107.74648640986288, 38.16982207408614],
    [-107.744900476532, 38.17310040741444],
    [-107.74370520986719, 38.17678387407534],
    [-107.74519107653157, 38.17930227407146],
    [-107.7463326765298, 38.181667074067775],
    [-107.74600920986359, 38.183915207397604],
    [-107.7478274098608, 38.18664720739338],
    [-107.74820739631855, 38.189472093847314],
    [-107.74780304163077, 38.19105997623144],
  ],
  'eagle-river-lower-edwards-eagle': [
    [-106.626985, 39.653973],
    [-106.643497, 39.661664],
    [-106.646553, 39.674187],
    [-106.65498, 39.685023],
    [-106.66354, 39.696807],
    [-106.677672, 39.701652],
    [-106.691658, 39.710945],
    [-106.708863, 39.71117],
    [-106.727295, 39.703096],
    [-106.739589, 39.695317],
    [-106.750117, 39.687092],
    [-106.766591, 39.678551],
    [-106.782035, 39.673849],
    [-106.798489, 39.668472],
    [-106.814017, 39.660364],
    [-106.831848, 39.655877],
  ],
  'san-miguel-river-down-valley-specie-creek': [
    [-108.03598580941349, 37.99999247434977],
    [-108.0395938760746, 38.0037862076772],
    [-108.04501180939951, 38.007233207671845],
    [-108.04925620939294, 38.01098387433274],
    [-108.05422627605185, 38.01677820765707],
    [-108.0614800760406, 38.01948140765285],
    [-108.06683020936566, 38.022104207648795],
    [-108.07300387602271, 38.022908874314226],
    [-108.07669180935022, 38.02183760764922],
    [-108.08568940933634, 38.025201007644],
    [-108.0907236759952, 38.02752200764036],
    [-108.09535060932137, 38.02636760764216],
    [-108.09893840931579, 38.027830874306574],
    [-108.10390987597475, 38.02849860763888],
    [-108.10999740929861, 38.030730874302094],
    [-108.1129646479458, 38.0308657891666],
  ],
  'san-miguel-river-specie-beaver': [
    [-108.112915, 38.030917],
    [-108.123349, 38.035777],
    [-108.129316, 38.038802],
    [-108.133211, 38.043863],
    [-108.138525, 38.048379],
    [-108.143446, 38.052538],
    [-108.148219, 38.05518],
    [-108.154134, 38.059721],
    [-108.157753, 38.06163],
    [-108.163534, 38.066279],
    [-108.167348, 38.070811],
    [-108.17121, 38.075275],
    [-108.177803, 38.08281],
    [-108.183249, 38.089499],
    [-108.186207, 38.09848],
    [-108.187138, 38.106897],
  ],
  'baltimore-blueway-inner-harbor-heritage': [
    [-76.6084,39.28208],
    [-76.6113,39.2821],
    [-76.61155,39.2823],
    [-76.6115,39.2839],
    [-76.6115,39.2854],
    [-76.6113,39.2855],
    [-76.61105,39.28515],
    [-76.6106,39.28515],
    [-76.61055,39.28575],
    [-76.61005,39.28575],
    [-76.60985,39.2854],
    [-76.60935,39.28525],
    [-76.60915,39.28465],
    [-76.6085,39.28435],
    [-76.6078,39.28405],
    [-76.6072,39.28395],
    [-76.6063,39.283],
    [-76.6044,39.2822],
    [-76.6032,39.2823],
    [-76.6025,39.2816],
    [-76.6024,39.2802],
    [-76.6008,39.2787],
    [-76.5983,39.2784],
    [-76.5965,39.27835],
    [-76.5949,39.2789],
    [-76.5933,39.2795],
    [-76.5932,39.2799],
    [-76.5939127,39.2804218],
  ],
  'baltimore-blueway-canton': [
    [-76.5726133,39.2767857],
    [-76.5731,39.2758],
    [-76.5775,39.2741],
    [-76.5788,39.2748],
    [-76.581,39.276],
    [-76.5848,39.2774],
    [-76.5883,39.2789],
    [-76.5923,39.2797],
    [-76.5929,39.2801],
    [-76.5939127,39.2804218],
  ],
  'baltimore-blueway-domino-sugar': [
    [-76.6119761, 39.2812922],
    [-76.605, 39.285],
    [-76.598, 39.284],
    [-76.592, 39.279],
    [-76.600, 39.277],
    [-76.6119761, 39.2812922],
  ],
  'baltimore-blueway-middle-branch': [
    [-76.6157628, 39.2555342],
    [-76.622, 39.259],
    [-76.630, 39.261],
    [-76.637, 39.258],
    [-76.630, 39.252],
    [-76.6157628, 39.2555342],
  ],
  'baltimore-blueway-fort-mchenry': [
    [-76.5726133, 39.2767857],
    [-76.585, 39.278],
    [-76.600, 39.271],
    [-76.615, 39.260],
    [-76.6190581, 39.2539717],
  ],
  'baltimore-blueway-baltimore-peninsula': [
    [-76.6092237, 39.2642205],
    [-76.617, 39.262],
    [-76.625, 39.258],
    [-76.622, 39.252],
    [-76.6092237, 39.2642205],
  ],
  'baltimore-blueway-masonville-cove': [
    [-76.6190581, 39.2539717],
    [-76.613, 39.251],
    [-76.607, 39.247],
    [-76.601, 39.243],
    [-76.5987142, 39.2426012],
  ],
  'baltimore-blueway-patapsco-river': [
    [-76.6190581, 39.2539717],
    [-76.625, 39.249],
    [-76.630, 39.244],
    [-76.6321247, 39.2386858],
  ],
  'antietam-creek-devils-backbone-md34': [
    [-77.709961, 39.539052],
    [-77.711, 39.525],
    [-77.715, 39.510],
    [-77.719, 39.493],
    [-77.722, 39.478],
    [-77.725383, 39.465483],
  ],
  'antietam-creek-md34-potomac': [
    [-77.725383, 39.465483],
    [-77.7232, 39.4578],
    [-77.7302, 39.449778],
    [-77.7368, 39.4412],
    [-77.7428, 39.4326],
    [-77.7471, 39.4254],
    [-77.7488528, 39.4211851],
  ],
  'patapsco-river-orange-grove-avalon': [
    [-76.749746, 39.241086],
    [-76.7418, 39.2389],
    [-76.7331, 39.2347],
    [-76.7244, 39.2295],
    [-76.7152, 39.2243],
    [-76.705083, 39.219722],
  ],
  'potomac-river-big-pool-williamsport': [
    [-78.011184, 39.605993],
    [-77.968564, 39.607923],
    [-77.946392, 39.614751],
    [-77.922017, 39.60697],
    [-77.8954, 39.5997],
    [-77.8704, 39.6125],
    [-77.8456, 39.6084],
    [-77.829223, 39.600967],
  ],
  'patapsco-river-woodstock-daniels': [
    [-76.86995, 39.3318],
    [-76.8618, 39.3301],
    [-76.8537, 39.3278],
    [-76.8452, 39.3247],
    [-76.8367, 39.3212],
    [-76.8271, 39.3174],
    [-76.81557, 39.313665],
  ],
  'potomac-river-fifteen-mile-creek-hancock': [
    [-78.38486, 39.62425],
    [-78.3552, 39.6291],
    [-78.3226, 39.6384],
    [-78.2884, 39.6498],
    [-78.2536, 39.6617],
    [-78.2183, 39.6772],
    [-78.1819431, 39.697252],
  ],
  'potomac-river-paw-paw-bonds': [
    [-78.460806, 39.54445],
    [-78.4502, 39.5518],
    [-78.4394, 39.5616],
    [-78.4261, 39.5724],
    [-78.4125004471134, 39.580290546372744],
  ],
  'potomac-river-bonds-fifteen-mile-creek': [
    [-78.4125004471134, 39.580290546372744],
    [-78.4042, 39.5885],
    [-78.3953, 39.5998],
    [-78.3878, 39.6122],
    [-78.38486, 39.62425],
  ],
  'potomac-river-hancock-big-pool': [
    [-78.1819431, 39.697252],
    [-78.1534, 39.6942],
    [-78.1228, 39.6867],
    [-78.0936, 39.6731],
    [-78.0648, 39.6572],
    [-78.0357, 39.6363],
    [-78.006943, 39.607392],
  ],
  'big-pipe-creek-hapes-mill-double-pipe-park': [[-77.13943, 39.63982], [-77.26928, 39.60245]],
  'little-pipe-creek-union-bridge-double-pipe-park': [[-77.1811811, 39.5679572], [-77.26928, 39.60245]],
  'catoctin-creek-doubs-meadow-catoctin-park': [[-77.5621285, 39.5076637], [-77.564232, 39.392057]],
  'catoctin-creek-catoctin-park-lander': [[-77.564232, 39.392057], [-77.560536, 39.3052511]],
  'deer-creek-sandy-hook-md136': [[-76.29379, 39.6301765], [-76.20495, 39.64594]],
  'gunpowder-falls-prettyboy-falls-road': [
    [-76.69635, 39.62425],
    [-76.6942, 39.6234],
    [-76.6924, 39.6218],
    [-76.6912, 39.6201],
    [-76.69051819113267, 39.618921865996526],
  ],
  'gunpowder-falls-masemore-monkton': [
    [-76.6827253610619, 39.61094836739932],
    [-76.6768, 39.6101],
    [-76.67235868652139, 39.60945583472603],
    [-76.6642, 39.6076],
    [-76.65625, 39.60415],
    [-76.6501, 39.6009],
    [-76.64425, 39.59685],
    [-76.6354, 39.5982],
    [-76.62635205931682, 39.59957894085351],
    [-76.621, 39.5927],
    [-76.61554, 39.5793956],
  ],
  'gunpowder-falls-monkton-phoenix': [
    [-76.61554, 39.5793956],
    [-76.6128, 39.5756],
    [-76.610803, 39.568161],
    [-76.6183, 39.5607],
    [-76.6364, 39.5497],
    [-76.6377, 39.5397],
    [-76.632, 39.5306],
    [-76.61933825594139, 39.51938882766031],
  ],
  'conococheague-creek-kemps-mill-williamsport': [
    [-77.81077, 39.62153],
    [-77.8132, 39.6168],
    [-77.8174, 39.6119],
    [-77.8216, 39.6064],
    [-77.8252, 39.6021],
    [-77.829223, 39.600967],
  ],
  'patuxent-river-governor-bridge-queen-anne': [
    [-76.694722, 38.946667],
    [-76.6898, 38.9412],
    [-76.6817, 38.9322],
    [-76.6795, 38.9205],
    [-76.6772, 38.9068],
    [-76.675833, 38.884167],
  ],
  'patuxent-river-queen-anne-wootons': [
    [-76.675833, 38.884167],
    [-76.6784, 38.8745],
    [-76.6821, 38.8649],
    [-76.690833, 38.856111],
  ],
  'patuxent-river-wootons-jacksons-landing': [
    [-76.690833, 38.856111],
    [-76.6985, 38.8418],
    [-76.710278, 38.811389],
    [-76.713333, 38.785278],
    [-76.708611, 38.773056],
  ],
  'patuxent-river-jacksons-selbys-landing': [
    [-76.708611, 38.773056],
    [-76.7044, 38.7644],
    [-76.699444, 38.7525],
  ],
  'patuxent-river-selbys-clyde-watson': [
    [-76.699444, 38.7525],
    [-76.701944, 38.7425],
    [-76.696944, 38.728889],
    [-76.7002, 38.7105],
    [-76.704444, 38.691667],
    [-76.7008, 38.6698],
    [-76.693889, 38.639722],
  ],
  'pocomoke-river-snow-hill-shad': [
    [-75.4028, 38.1741],
    [-75.4145, 38.1697],
    [-75.4269, 38.1604],
    [-75.440431, 38.13902],
  ],
  'pocomoke-river-shad-milburn': [
    [-75.440431, 38.13902],
    [-75.4518, 38.1355],
    [-75.4673, 38.1297],
    [-75.4789, 38.1275],
    [-75.490733, 38.126901],
  ],
  'pocomoke-river-mattaponi-milburn': [
    [-75.467277, 38.124108],
    [-75.4745, 38.1265],
    [-75.4823, 38.1273],
    [-75.490733, 38.126901],
  ],
  'north-branch-potomac-black-oak-fairgrounds': [
    [-78.94239, 39.47826],
    [-78.9145, 39.5002],
    [-78.8834, 39.5276],
    [-78.8498, 39.5538],
    [-78.8185, 39.5804],
    [-78.803939, 39.607549],
  ],
  'north-branch-potomac-westernport-mccoole': [
    [-79.04610948626164, 39.48335843513657],
    [-79.030, 39.478],
    [-79.010, 39.468],
    [-78.98617344404249, 39.452162043780866],
  ],
  'north-branch-potomac-mccoole-black-oak': [
    [-78.98617344404249, 39.452162043780866],
    [-78.975, 39.456],
    [-78.960, 39.463],
    [-78.94239, 39.47826],
  ],
  'north-branch-potomac-mason-spring-gap': [
    [-78.76245, 39.619554],
    [-78.755, 39.611],
    [-78.742, 39.596],
    [-78.730, 39.580],
    [-78.718979, 39.563955],
  ],
  'north-branch-potomac-spring-gap-oldtown': [
    [-78.718979, 39.563955],
    [-78.695, 39.556],
    [-78.670, 39.548],
    [-78.640, 39.544],
    [-78.611936, 39.540405],
  ],
  'janes-island-short-trail-loop': [
    [-75.84822, 38.00993],
    [-75.8522, 38.0122],
    [-75.8561, 38.0146],
    [-75.8524, 38.012],
    [-75.84822, 38.00993],
  ],
  'janes-island-yellow-trail-loop': [
    [-75.84822, 38.00993],
    [-75.8549, 38.0115],
    [-75.8655, 38.0155],
    [-75.8746, 38.0188],
    [-75.8655, 38.0155],
    [-75.84822, 38.00993],
  ],
  'janes-island-blue-trail-loop': [
    [-75.84822, 38.00993],
    [-75.8568, 38.013],
    [-75.865, 38.0085],
    [-75.8726, 38.0032],
    [-75.865, 38.0085],
    [-75.84822, 38.00993],
  ],
  'janes-island-black-trail-loop': [
    [-75.84822, 38.00993],
    [-75.858, 38.016],
    [-75.868, 38.022],
    [-75.877, 38.018],
    [-75.869, 38.009],
    [-75.858, 38.004],
    [-75.84822, 38.00993],
  ],
  'janes-island-red-trail-loop': [
    [-75.84822, 38.00993],
    [-75.856, 38.02],
    [-75.868, 38.029],
    [-75.883, 38.034],
    [-75.889, 38.025],
    [-75.875, 38.014],
    [-75.858, 38.004],
    [-75.84822, 38.00993],
  ],
  'janes-island-green-trail-loop': [
    [-75.84822, 38.00993],
    [-75.863, 38.017],
    [-75.885, 38.028],
    [-75.903, 38.043],
    [-75.892, 38.058],
    [-75.868, 38.043],
    [-75.856, 38.023],
    [-75.84822, 38.00993],
  ],
  'janes-island-brown-trail-loop': [
    [-75.84822, 38.00993],
    [-75.867, 38.018],
    [-75.895, 38.034],
    [-75.918, 38.06],
    [-75.907, 38.089],
    [-75.879, 38.086],
    [-75.853, 38.067],
    [-75.837, 38.042],
    [-75.84822, 38.00993],
  ],
  'blackwater-river-green-trail-loop': [
    [-76.14516, 38.43959],
    [-76.164, 38.445],
    [-76.185, 38.452],
    [-76.203, 38.444],
    [-76.185, 38.452],
    [-76.14516, 38.43959],
  ],
  'blackwater-river-purple-trail-shorters': [
    [-76.14516, 38.43959],
    [-76.131, 38.427],
    [-76.114, 38.414],
    [-76.095, 38.403],
    [-76.078, 38.391],
    [-76.06745, 38.38157],
  ],
  'blackwater-river-orange-trail-loop': [
    [-76.06745, 38.38157],
    [-76.083, 38.371],
    [-76.102, 38.365],
    [-76.119, 38.373],
    [-76.102, 38.385],
    [-76.083, 38.392],
    [-76.06745, 38.38157],
  ],
  'corsica-river-mill-stream-trail': [
    [-76.0734, 39.05553],
    [-76.0738, 39.0528],
    [-76.074, 39.0498],
    [-76.07356, 39.0465],
    [-76.07356, 39.04095],
  ],
  'corsica-river-yellow-bank-stream-trail': [
    [-76.0734, 39.05553],
    [-76.0695, 39.057],
    [-76.0668, 39.0595],
    [-76.0678, 39.062],
    [-76.071, 39.064],
    [-76.0732, 39.062],
    [-76.0734, 39.05553],
  ],
  'corsica-river-alder-branch-trail': [
    [-76.0734, 39.05553],
    [-76.077, 39.057],
    [-76.0815, 39.059],
    [-76.085, 39.0615],
    [-76.0875, 39.064],
    [-76.084, 39.066],
    [-76.079, 39.064],
    [-76.0734, 39.05553],
  ],
  'kent-island-chesapeake-bay-trail': [
    [-76.32715, 38.9928],
    [-76.331, 38.969],
    [-76.338, 38.945],
    [-76.345, 38.92],
    [-76.351, 38.895],
    [-76.3555, 38.87115],
  ],
  'kent-island-eastern-bay-trail': [
    [-76.34628, 38.91315],
    [-76.35, 38.904],
    [-76.346, 38.895],
    [-76.341, 38.887],
    [-76.3362, 38.88075],
  ],
  'kent-island-thompson-warehouse-creek-trail': [
    [-76.31198, 38.96698],
    [-76.31, 38.961],
    [-76.318, 38.956],
    [-76.327, 38.953],
    [-76.3362, 38.95678],
  ],
  'kent-island-kent-narrows-jackson-creek-trail': [
    [-76.24898, 38.97162],
    [-76.243, 38.973],
    [-76.234, 38.972],
    [-76.226, 38.969],
    [-76.2202, 38.9678],
  ],
  'kent-island-kent-narrows-goodhands-creek-trail': [
    [-76.24898, 38.97162],
    [-76.253, 38.969],
    [-76.258, 38.967],
    [-76.261, 38.964],
    [-76.26475, 38.96305],
  ],
  'kent-island-cabin-creek-trail-loop': [
    [-76.2106, 38.9581],
    [-76.205, 38.956],
    [-76.201, 38.952],
    [-76.204, 38.948],
    [-76.2106, 38.9581],
  ],
  'tilghman-bay-hundred-claiborne-tilghman-creek': [
    [-76.2803356, 38.8373897], [-76.286, 38.845], [-76.296, 38.853], [-76.303, 38.847], [-76.302, 38.84], [-76.29, 38.833], [-76.2679742, 38.8351383],
  ],
  'tilghman-bay-hundred-claiborne-wades-point-loop': [
    [-76.2803356, 38.8373897], [-76.29, 38.846], [-76.301, 38.852], [-76.294, 38.84], [-76.2803356, 38.8373897],
  ],
  'tilghman-bay-hundred-bayshore-lowes-wharf': [
    [-76.3099167, 38.7967492], [-76.314, 38.789], [-76.32, 38.779], [-76.3277783, 38.7657881],
  ],
  'tilghman-bay-hundred-lowes-cabin-cove-loop': [
    [-76.3277783, 38.7657881], [-76.333, 38.762], [-76.337, 38.768], [-76.3277783, 38.7657881],
  ],
  'tilghman-bay-hundred-pwec-front-creek-loop': [
    [-76.3324222, 38.7191111], [-76.339, 38.724], [-76.346, 38.729], [-76.351, 38.724], [-76.344, 38.716], [-76.3324222, 38.7191111],
  ],
  'tilghman-bay-hundred-pwec-back-creek-loop': [
    [-76.3324222, 38.7191111], [-76.326, 38.722], [-76.321, 38.719], [-76.325, 38.713], [-76.3324222, 38.7191111],
  ],
  'tilghman-bay-hundred-black-walnut-cove-loop': [
    [-76.3381944, 38.6830567], [-76.345, 38.688], [-76.35, 38.695], [-76.342, 38.701], [-76.3318322, 38.6840883], [-76.3381944, 38.6830567],
  ],
  'tilghman-bay-hundred-balls-creek-loop': [
    [-76.2764153, 38.7202242], [-76.269, 38.726], [-76.262, 38.73], [-76.269, 38.716], [-76.2764153, 38.7202242],
  ],
  'monie-bay-orange-trail-loop': [[-75.884472, 38.194086], [-75.878, 38.197], [-75.87, 38.204], [-75.875, 38.212], [-75.884472, 38.194086]],
  'monie-bay-yellow-trail-loop': [[-75.884472, 38.194086], [-75.891, 38.199], [-75.897, 38.205], [-75.889, 38.21], [-75.884472, 38.194086]],
  'monie-bay-white-marsh-gut-loop': [[-75.884472, 38.194086], [-75.876, 38.205], [-75.868, 38.216], [-75.855, 38.222], [-75.846, 38.214], [-75.86, 38.202], [-75.884472, 38.194086]],
  'monie-bay-white-bay-point-loop': [[-75.884472, 38.194086], [-75.876, 38.205], [-75.868, 38.216], [-75.85, 38.23], [-75.83, 38.245], [-75.812, 38.25], [-75.83, 38.23], [-75.86, 38.202], [-75.884472, 38.194086]],
  'fishing-bay-transquaking-river-loop': [[-75.9942, 38.4157], [-75.987, 38.408], [-75.979, 38.397], [-75.968, 38.389], [-75.956, 38.398], [-75.968, 38.412], [-75.983, 38.421], [-75.9942, 38.4157]],
  'fishing-bay-island-creek-out-and-back': [[-75.935, 38.364], [-75.929, 38.355], [-75.923, 38.346], [-75.918, 38.337], [-75.912, 38.33], [-75.918, 38.337], [-75.923, 38.346], [-75.929, 38.355], [-75.935, 38.364]],
  'eastern-neck-island-water-trail-loop': [[-76.20993, 39.03234], [-76.198, 39.05], [-76.18, 39.065], [-76.16, 39.08], [-76.14, 39.065], [-76.13, 39.04], [-76.145, 39.015], [-76.17, 38.995], [-76.20, 39.005], [-76.20993, 39.03234]],
  'marshyhope-creek-federalsburg-town-trail': [[-75.773, 38.694], [-75.772, 38.689], [-75.775, 38.684], [-75.775, 38.679]],
  'ea-vaughn-taylors-landing-3-mile': [[-75.36547, 38.0754], [-75.36, 38.081], [-75.35, 38.086], [-75.342, 38.081], [-75.35, 38.073], [-75.36547, 38.0754]],
  'ea-vaughn-george-island-4-mile': [[-75.361292, 38.042853], [-75.35, 38.048], [-75.34, 38.054], [-75.33, 38.048], [-75.34, 38.04], [-75.361292, 38.042853]],
  'ea-vaughn-taylors-landing-6-mile': [[-75.36547, 38.0754], [-75.36, 38.083], [-75.348, 38.093], [-75.335, 38.098], [-75.326, 38.09], [-75.342, 38.078], [-75.36547, 38.0754]],
  'corkers-creek-blackwater-canoe-trail': [[-75.440431, 38.13902], [-75.434, 38.142], [-75.428, 38.148], [-75.432, 38.153], [-75.441, 38.149], [-75.440431, 38.13902]],
  'nassawango-creek-red-house-pocomoke': [[-75.454256, 38.189269], [-75.448, 38.185], [-75.442, 38.18], [-75.436, 38.177], [-75.431, 38.177]],
  'nassawango-creek-red-house-nassawango-road': [[-75.454256, 38.189269], [-75.452, 38.185], [-75.449, 38.181], [-75.447, 38.178]],
  'sinepuxent-bay-old-ferry-landing-loop': [[-75.16, 38.178], [-75.151, 38.185], [-75.141, 38.19], [-75.132, 38.183], [-75.139, 38.173], [-75.15, 38.17], [-75.16, 38.178]],
  'sinepuxent-bay-bayside-drive-loop': [[-75.16, 38.195], [-75.15, 38.202], [-75.139, 38.207], [-75.13, 38.2], [-75.138, 38.19], [-75.151, 38.188], [-75.16, 38.195]],
  'point-lookout-creek-water-trail': [[-76.32679, 38.05219], [-76.32, 38.056], [-76.313, 38.06], [-76.318, 38.066], [-76.32679, 38.05219]],
  'point-lookout-lake-conoy-water-trail': [[-76.32679, 38.05219], [-76.321, 38.049], [-76.315, 38.046], [-76.312, 38.05], [-76.319, 38.055], [-76.32679, 38.05219]],
  'point-lookout-bay-point-water-trail': [[-76.32679, 38.05219], [-76.34, 38.045], [-76.354, 38.035], [-76.36, 38.02], [-76.348, 38.012], [-76.333, 38.027], [-76.32679, 38.05219]],
  'mattawoman-creek-mattlingy-smallwood': [[-77.16144104,38.58981127],[-77.16197391,38.58806522],[-77.16124348,38.58605652],[-77.16023913,38.58432174],[-77.16096957,38.58240435],[-77.16297826,38.58048696],[-77.16571739,38.5793913],[-77.16891304,38.57866087],[-77.17146957,38.5771087],[-77.1742087,38.57546522],[-77.1763087,38.57336522],[-77.17923043,38.57144783],[-77.18215217,38.57035217],[-77.18507391,38.56934783],[-77.1869,38.56761304],[-77.18826957,38.56569565],[-77.1890913,38.56341304],[-77.18945652,38.56158696],[-77.18898041,38.55830549]],
  'lower-potomac-purse-mallows-bay': [[-77.25649254,38.43223614],[-77.25768986,38.43389275],[-77.25882029,38.43555072],[-77.26010145,38.43705797],[-77.26130725,38.43841449],[-77.26258841,38.43977101],[-77.26402029,38.44112754],[-77.26515072,38.44271014],[-77.26605507,38.44421739],[-77.26658261,38.4458],[-77.2668087,38.44745797],[-77.26703478,38.44934203],[-77.26771304,38.45130145],[-77.26854203,38.45326087],[-77.26906957,38.45537101],[-77.26906957,38.45748116],[-77.26854203,38.4595913],[-77.26763768,38.46162609],[-77.26695942,38.46351014],[-77.26665797,38.46516812],[-77.26590435,38.46667536],[-77.26492464,38.46788116],[-77.26370089,38.4691295]],
  'nanjemoy-creek-friendship-farm-park': [[-77.1503175,38.45408599],[-77.1488,38.454228],[-77.14688,38.4549],[-77.14496,38.456052],[-77.14304,38.4573],[-77.1416,38.4585],[-77.140784,38.459796],[-77.140304,38.460996],[-77.139584,38.462004],[-77.13872,38.462868],[-77.137856,38.46354],[-77.13872,38.46306],[-77.13968,38.46258],[-77.13872,38.46306],[-77.137856,38.46354],[-77.13872,38.462868],[-77.139584,38.462004],[-77.140304,38.460996],[-77.140784,38.459796],[-77.1416,38.4585],[-77.14304,38.4573],[-77.14496,38.456052],[-77.14688,38.4549],[-77.1488,38.454228],[-77.1503175,38.45408599]],
  'port-tobacco-river-chapel-point-port-tobacco': [[-77.03147624,38.47076424],[-77.03278261,38.47208261],[-77.03369565,38.47342174],[-77.03418261,38.47482174],[-77.03424348,38.47634348],[-77.03406087,38.47792609],[-77.03345217,38.47926522],[-77.03217391,38.48060435],[-77.03089565,38.48151739],[-77.02949565,38.4824913],[-77.02852174,38.4837087],[-77.02773043,38.4851087],[-77.027,38.48632609],[-77.0262087,38.48778696],[-77.02541739,38.48924783],[-77.02444348,38.49046522],[-77.02346957,38.49162174],[-77.0228,38.49302174],[-77.0228,38.49423913],[-77.02334783,38.49533478],[-77.0242,38.4963087],[-77.02511304,38.49697826],[-77.02584348,38.49734348],[-77.02635,38.497025]],
  'calvert-kings-landing-cocktown-loop': [[-76.675724, 38.62565], [-76.683, 38.631], [-76.691, 38.638], [-76.697, 38.631], [-76.689, 38.621], [-76.675724, 38.62565]],
  'calvert-hallowing-point-caney-benedict': [[-76.665283, 38.508755], [-76.670, 38.511], [-76.674255, 38.514698], [-76.671, 38.510], [-76.665283, 38.508755]],
  'calvert-nans-cove-rock-creek-loop': [[-76.549292, 38.424474], [-76.555, 38.431], [-76.563, 38.438], [-76.570, 38.433], [-76.564, 38.425], [-76.549292, 38.424474]],
  'calvert-jefferson-patterson-st-leonard-creek-loop': [[-76.507435, 38.38957], [-76.514, 38.395], [-76.521, 38.402], [-76.517, 38.409], [-76.509, 38.401], [-76.507435, 38.38957]],
  'calvert-solomons-island-patuxent-loop': [[-76.467955, 38.328736], [-76.475, 38.333], [-76.482, 38.337], [-76.476, 38.326], [-76.467955, 38.328736]],
  'calvert-fishing-creek-kellams-loop': [[-76.537097, 38.691162], [-76.545, 38.696], [-76.554, 38.701], [-76.563, 38.697], [-76.557, 38.689], [-76.537097, 38.691162]],
  'wicomico-river-wicomico-shores-bushwood': [[-76.856152, 38.379844], [-76.846, 38.365], [-76.832586, 38.326313], [-76.820, 38.309], [-76.805222, 38.283123]],
  'mcintosh-run-port-leonardtown-abells': [[-76.656591, 38.303983], [-76.646, 38.297], [-76.637482, 38.286143], [-76.629005, 38.284349], [-76.644887, 38.26068]],
  'st-marys-river-great-mills-st-marys-city': [[-76.49883, 38.23808], [-76.493, 38.230], [-76.480, 38.220], [-76.465, 38.208], [-76.448, 38.198], [-76.432667, 38.189161]],
  'herring-creek-tall-timbers-loop': [[-76.543576, 38.176857], [-76.535, 38.184], [-76.526, 38.190], [-76.518, 38.184], [-76.525, 38.175], [-76.543576, 38.176857]],
  'piney-point-creek-lighthouse-loop': [[-76.528723, 38.137326], [-76.520, 38.141], [-76.511, 38.145], [-76.504, 38.139], [-76.513, 38.132], [-76.528723, 38.137326]],
  'st-inigoes-smith-creek-loop': [[-76.415365, 38.111558], [-76.406, 38.116], [-76.398, 38.121], [-76.393, 38.115], [-76.402, 38.107], [-76.415365, 38.111558]],
  'st-inigoes-jutland-creek-loop': [[-76.415365, 38.111558], [-76.424, 38.106], [-76.434, 38.101], [-76.442, 38.106], [-76.432, 38.114], [-76.415365, 38.111558]],
  'st-inigoes-kitts-point-loop': [[-76.415365, 38.111558], [-76.405, 38.102], [-76.397, 38.091], [-76.405, 38.082], [-76.418, 38.090], [-76.415365, 38.111558]],
  'smith-island-tylerton-ewell-back-route': [[-76.0211632, 37.9684015], [-76.026, 37.976], [-76.030, 37.984], [-76.034, 37.991], [-76.0341317, 37.9960791]],
  'smith-island-tylerton-loop': [[-76.0211632, 37.9684015], [-76.014, 37.966], [-76.008, 37.971], [-76.010, 37.978], [-76.018, 37.976], [-76.0211632, 37.9684015]],
  'smith-island-ewell-loop': [[-76.0341317, 37.9960791], [-76.043, 38.001], [-76.052, 38.000], [-76.055, 37.993], [-76.047, 37.988], [-76.0341317, 37.9960791]],
  'smith-island-doctors-gut': [[-76.0341317, 37.9960791], [-76.043, 37.987], [-76.0427387, 37.976075], [-76.032, 37.972], [-76.0211632, 37.9684015], [-76.026, 37.982], [-76.0341317, 37.9960791]],
  'smith-island-jugglins-creek': [[-76.0211632, 37.9684015], [-76.012, 37.959], [-76.003, 37.955], [-75.995, 37.961], [-76.004, 37.970], [-76.0211632, 37.9684015]],
  'smith-island-fishing-creek': [[-76.0211632, 37.9684015], [-76.011, 37.978], [-76.001, 37.987], [-75.990, 37.993], [-75.981, 37.987], [-75.993, 37.975], [-76.0211632, 37.9684015]],
  'smith-island-swan-island': [[-76.0341317, 37.9960791], [-76.027, 38.005], [-76.018, 38.012], [-76.008, 38.009], [-76.012, 37.999], [-76.0341317, 37.9960791]],
  'nanticoke-river-vienna-cherry-beach': [[-75.8230575, 38.4835355], [-75.812, 38.498], [-75.795, 38.515], [-75.77, 38.535], [-75.74, 38.545], [-75.7175606, 38.5454905]],
  'nanticoke-river-vienna-chicone-loop': [[-75.8230575, 38.4835355], [-75.813, 38.479], [-75.801, 38.473], [-75.792, 38.477], [-75.802, 38.486], [-75.8230575, 38.4835355]],
  'barren-creek-mardela-springs-loop': [[-75.7560356, 38.4539882], [-75.764, 38.455], [-75.774, 38.46], [-75.782, 38.466], [-75.774, 38.46], [-75.764, 38.455], [-75.7560356, 38.4539882]],
  'nanticoke-river-wetipquin-tyaskin': [[-75.8669071, 38.3266969], [-75.869, 38.327], [-75.872, 38.3275], [-75.8755169, 38.3274435]],
  'nanticoke-river-cedar-hill-nanticoke-harbor': [[-75.8919326, 38.3114078], [-75.8954515, 38.3066557], [-75.902, 38.296], [-75.906, 38.284], [-75.9103224, 38.2704424]],
  'nanticoke-river-cove-road-roaring-point': [[-75.901989, 38.2876791], [-75.907, 38.281], [-75.912, 38.275], [-75.9140559, 38.2670879]],
  'elk-river-rogues-harbor-loop': [[-75.9860702, 39.4651332], [-75.980, 39.470], [-75.971, 39.476], [-75.963, 39.470], [-75.972, 39.460], [-75.9860702, 39.4651332]],
  'northeast-river-north-east-beach-loop': [[-75.9890734, 39.494315], [-75.982, 39.498], [-75.972, 39.501], [-75.968, 39.495], [-75.978, 39.489], [-75.9890734, 39.494315]],
  'deer-creek-walters-benjamins': [[-76.3453548, 39.6268266], [-76.334, 39.626], [-76.322, 39.627], [-76.310, 39.626], [-76.298284, 39.6253169]],
  'deer-creek-rocks-ma-pa-portage': [[-76.4122985, 39.6381914], [-76.410, 39.636], [-76.408, 39.634], [-76.4062253, 39.632169]],
  'susquehanna-river-lapidum-shuresville': [[-76.1275854, 39.5974524], [-76.136, 39.610], [-76.150, 39.625], [-76.1701132, 39.6525357]],
  'susquehanna-river-frank-hutchins-lapidum': [[-76.0852693, 39.5477414], [-76.092, 39.555], [-76.105, 39.568], [-76.116, 39.582], [-76.1275854, 39.5974524]],
  'broad-creek-harford-public-landing-loop': [[-76.2411470, 39.6951377], [-76.248, 39.700], [-76.255, 39.706], [-76.250, 39.712], [-76.2411470, 39.6951377]],
  'anacostia-river-bladensburg-anacostia-park': [[-76.9387001, 38.9336899], [-76.944, 38.918], [-76.953, 38.900], [-76.961, 38.883], [-76.970650, 38.879836]],
  'bohemia-river-bridge-great-bohemia-loop': [[-75.8691322, 39.4628864], [-75.875, 39.466], [-75.881, 39.471], [-75.876, 39.477], [-75.8691322, 39.4628864]],
  'cbec-marshy-creek-water-trail': [[-76.229004, 38.947401], [-76.224, 38.950], [-76.219, 38.947], [-76.224, 38.944], [-76.229004, 38.947401]],
  'cbec-prospect-bay-water-trail': [[-76.229004, 38.947401], [-76.222, 38.950], [-76.211, 38.954], [-76.199, 38.951], [-76.208, 38.944], [-76.221, 38.941], [-76.229004, 38.947401]],
  'potomac-river-taylors-snyders': [[-77.7676661, 39.4988108], [-77.755, 39.493], [-77.748, 39.484], [-77.758, 39.475], [-77.7786551, 39.465425]],
  'potomac-river-edwards-violettes': [[-77.4736375, 39.1031052], [-77.451, 39.096], [-77.420367, 39.074267], [-77.390, 39.068], [-77.3410822, 39.0694144], [-77.328189, 39.0670898]],
  'potomac-river-brunswick-point-of-rocks': [[-77.630597, 39.310897], [-77.610, 39.304], [-77.590, 39.295], [-77.568, 39.286], [-77.541742, 39.273095]],
  'potomac-river-big-slackwater-taylors': [[-77.845342, 39.5007254], [-77.835, 39.501], [-77.8267058, 39.495301], [-77.805, 39.493], [-77.785, 39.496], [-77.7676661, 39.4988108]],
  'potomac-river-shepherdstown-dargan': [[-77.801318, 39.43484], [-77.792, 39.423], [-77.780, 39.411], [-77.765, 39.397], [-77.751, 39.383], [-77.742416, 39.364598]],
  'potomac-river-williamsport-big-slackwater': [[-77.829223, 39.600967], [-77.833, 39.584], [-77.838, 39.565], [-77.842, 39.545], [-77.844, 39.525], [-77.845342, 39.5007254]],
  'potomac-river-dam-four-shepherdstown': [[-77.826415, 39.495298], [-77.812, 39.489], [-77.795, 39.478], [-77.780, 39.466], [-77.789, 39.451], [-77.801318, 39.43484]],
  'potomac-river-point-of-rocks-monocacy': [[-77.541742, 39.273095], [-77.520, 39.265], [-77.500, 39.257], [-77.480908, 39.2481329], [-77.465, 39.238], [-77.450004, 39.224474]],
  'potomac-river-monocacy-edwards': [[-77.450004, 39.224474], [-77.472, 39.210], [-77.500, 39.190], [-77.5187347, 39.1548058], [-77.505, 39.135], [-77.490, 39.118], [-77.4736375, 39.1031052]],
  'flint-creek-orleans-phelps': [
    [-77.1135, 42.9195],
    [-77.103, 42.925],
    [-77.1004, 42.9386],
    [-77.087, 42.946],
    [-77.075, 42.951],
    [-77.0601, 42.9581],
    [-77.0569, 42.9603],
  ],
  'kinderhook-creek-east-nassau-valatie': [
    [-73.5078, 42.5063],
    [-73.53, 42.493],
    [-73.555, 42.478],
    [-73.58, 42.463],
    [-73.61, 42.449],
    [-73.64, 42.435],
    [-73.6742, 42.4133],
  ],
  'wallkill-river-new-paltz-rosendale': [
    [-74.093218, 41.743408],
    [-74.0925, 41.754],
    [-74.0912, 41.765],
    [-74.0894, 41.776],
    [-74.0875, 41.787],
    [-74.085675, 41.802056],
  ],
  'oswegatchie-river-heuvelton-ogdensburg': [
    [-75.409062, 44.612083],
    [-75.4305, 44.6165],
    [-75.4548, 44.6245],
    [-75.474542, 44.630163],
    [-75.468, 44.646],
    [-75.4755, 44.663],
    [-75.484, 44.679],
    [-75.4938888, 44.6902777],
  ],
  'raquette-river-raymondville-massena-springs': [
    [-74.9792, 44.8389],
    [-74.972, 44.844],
    [-74.965, 44.851],
    [-74.956, 44.861],
    [-74.946, 44.872],
    [-74.935, 44.882],
    [-74.923, 44.891],
    [-74.912, 44.901],
    [-74.902, 44.910],
    [-74.88972, 44.91694],
  ],
  'east-canada-creek-powley-place-out-and-back': [
    [-74.654361, 43.309935],
    [-74.658, 43.304],
    [-74.663, 43.298],
    [-74.669, 43.293],
    [-74.671, 43.2915],
    [-74.669, 43.293],
    [-74.663, 43.298],
    [-74.658, 43.304],
    [-74.654361, 43.309935],
  ],
  'sacandaga-river-speculator-duck-bay-loop': [
    [-74.3595, 43.4961],
    [-74.3535, 43.4972],
    [-74.3475, 43.4988],
    [-74.3415, 43.5002],
    [-74.3364, 43.5012],
    [-74.3415, 43.5002],
    [-74.3475, 43.4988],
    [-74.3535, 43.4972],
    [-74.3595, 43.4961],
  ],
  'kunjamuk-river-speculator-elm-lake-out-and-back': [
    [-74.3595, 43.4961],
    [-74.356, 43.499],
    [-74.35, 43.502],
    [-74.344, 43.508],
    [-74.338, 43.516],
    [-74.333, 43.526],
    [-74.331, 43.538],
    [-74.33097719, 43.5475666],
    [-74.331, 43.538],
    [-74.333, 43.526],
    [-74.338, 43.516],
    [-74.344, 43.508],
    [-74.35, 43.502],
    [-74.356, 43.499],
    [-74.3595, 43.4961],
  ],
  'marion-river-blue-mountain-raquette-lake': [
    [-74.43487, 43.85471],
    [-74.423, 43.847],
    [-74.405, 43.835],
    [-74.392, 43.819],
    [-74.405, 43.802],
    [-74.435, 43.799],
    [-74.475, 43.791],
    [-74.515, 43.783],
    [-74.56, 43.775],
    [-74.61, 43.768],
    [-74.66, 43.764],
    [-74.65667, 43.81283],
  ],
  'dead-creek-route-3-headwaters-out-and-back': [
    [-74.600151, 44.242973],
    [-74.607, 44.240],
    [-74.614, 44.236],
    [-74.621, 44.230],
    [-74.628, 44.221],
    [-74.629909, 44.206395],
    [-74.628, 44.221],
    [-74.621, 44.230],
    [-74.614, 44.236],
    [-74.607, 44.240],
    [-74.600151, 44.242973],
  ],
  'osgood-river-osgood-pond-out-and-back': [
    [-74.23838, 44.44319],
    [-74.245, 44.451],
    [-74.255, 44.462],
    [-74.264, 44.474],
    [-74.273, 44.489],
    [-74.278, 44.505],
    [-74.282, 44.522],
    [-74.286, 44.538],
    [-74.288771, 44.547555],
    [-74.286, 44.538],
    [-74.282, 44.522],
    [-74.278, 44.505],
    [-74.273, 44.489],
    [-74.264, 44.474],
    [-74.255, 44.462],
    [-74.245, 44.451],
    [-74.23838, 44.44319],
  ],
  'north-branch-saranac-river-north-branch-road-out-and-back': [
    [-74.1472, 44.5114],
    [-74.1496, 44.5092],
    [-74.1536, 44.5071],
    [-74.146, 44.508],
    [-74.140, 44.508],
    [-74.1331, 44.5079],
    [-74.1296, 44.5012],
    [-74.1267, 44.5041],
    [-74.1236, 44.5085],
    [-74.1158, 44.5151],
    [-74.108729, 44.516351],
    [-74.1158, 44.5151],
    [-74.1236, 44.5085],
    [-74.1267, 44.5041],
    [-74.1296, 44.5012],
    [-74.1331, 44.5079],
    [-74.140, 44.508],
    [-74.146, 44.508],
    [-74.1536, 44.5071],
    [-74.1496, 44.5092],
    [-74.1472, 44.5114],
  ],
  'grass-river-degrasse-pyrites': [
    [-75.07724, 44.3681946],
    [-75.076529, 44.36777],
    [-75.071948, 44.373139],
    [-75.073963, 44.376101],
    [-75.074529, 44.380003],
    [-75.075079, 44.384919],
    [-75.071467, 44.390859],
    [-75.073629, 44.396634],
    [-75.070062, 44.403544],
    [-75.074755, 44.408835],
    [-75.072877, 44.418433],
    [-75.075369, 44.422883],
    [-75.083838, 44.417247],
    [-75.09932, 44.421746],
    [-75.124495, 44.420721],
    [-75.130998, 44.423156],
    [-75.132476, 44.42593],
    [-75.135666, 44.430927],
    [-75.136709, 44.431125],
    [-75.148637, 44.427705],
    [-75.157163, 44.427218],
    [-75.160331, 44.427941],
    [-75.168164, 44.435019],
    [-75.173865, 44.443385],
    [-75.180897, 44.44889],
    [-75.184274, 44.4506],
    [-75.183473, 44.458632],
    [-75.182532, 44.470068],
    [-75.180576, 44.477546],
    [-75.17204, 44.481573],
    [-75.168359, 44.487806],
    [-75.171829, 44.490909],
    [-75.169516, 44.494212],
    [-75.173287, 44.504783],
    [-75.179056, 44.510117],
    [-75.178215, 44.51201],
    [-75.187645, 44.515465],
    [-75.187285, 44.519792],
    [-75.188263, 44.521726],
    [-75.19125, 44.523528],
  ],
  'boquet-river-route-73-split-rock': [
    [-73.692, 44.1051],
    [-73.6888, 44.1068],
    [-73.6849, 44.1085],
    [-73.6806, 44.1102],
    [-73.6763, 44.1121],
    [-73.672, 44.114],
    [-73.6688, 44.116],
    [-73.6667, 44.1186],
  ],
  'little-river-youngs-streeter-lake-road': [
    [-75.0278, 44.1432],
    [-75.0365, 44.1427],
    [-75.0468, 44.1437],
    [-75.0584, 44.1462],
    [-75.0697, 44.1484],
    [-75.0805, 44.1473],
    [-75.0907, 44.1451],
    [-75.1008, 44.1434],
    [-75.1105, 44.1442],
  ],
  'susquehanna-river-west-oneonta-otego': [
    [-75.099831, 42.441981],
    [-75.1055, 42.4375],
    [-75.1128, 42.4316],
    [-75.1215, 42.4257],
    [-75.132, 42.4195],
    [-75.143, 42.414],
    [-75.153, 42.407],
    [-75.1625, 42.399],
    [-75.173, 42.392],
    [-75.1825, 42.385],
    [-75.192, 42.38],
    [-75.200609, 42.376707],
  ],
  'susquehanna-river-unadilla-sidney': [
    [-75.323223, 42.320532],
    [-75.333, 42.319],
    [-75.345, 42.317],
    [-75.356, 42.314],
    [-75.368, 42.311],
    [-75.38, 42.31],
    [-75.392, 42.313],
    [-75.402, 42.316],
    [-75.414102, 42.315483],
  ],
  'black-river-forestport-hawkinsville': [
    [-75.206204, 43.439443],
    [-75.2076, 43.4405],
    [-75.21549, 43.44264],
    [-75.2225, 43.4501],
    [-75.2312, 43.4587],
    [-75.24095, 43.4686],
    [-75.248, 43.478],
    [-75.2585, 43.485],
    [-75.2698, 43.4924],
    [-75.275917, 43.494091],
  ],
  'black-river-hawkinsville-norton-road': [
    [-75.2752, 43.4944],
    [-75.2806, 43.5008],
    [-75.2869, 43.5071],
    [-75.2938, 43.5135],
    [-75.3001, 43.5204],
    [-75.3048, 43.5268],
    [-75.3084, 43.5322],
  ],
  'raquette-river-piercefield-parmenter': [
    [-74.571098, 44.2341],
    [-74.582, 44.2365],
    [-74.6005, 44.2445],
    [-74.625, 44.257],
    [-74.653, 44.2705],
    [-74.682, 44.285],
    [-74.7059, 44.3071],
    [-74.7197, 44.3125],
    [-74.7226, 44.3262],
    [-74.718323, 44.327419],
  ],
  'lake-champlain-rouses-point-great-chazy': [
    [-73.360057, 44.995616],
    [-73.3648, 44.9892],
    [-73.3728, 44.9764],
    [-73.3806, 44.9621],
    [-73.3874, 44.9488],
    [-73.3905, 44.9404],
    [-73.386719, 44.932025],
  ],
  'great-chazy-river-point-au-roche': [
    [-73.386719, 44.932025],
    [-73.3935, 44.9168],
    [-73.4028, 44.8994],
    [-73.4115, 44.8782],
    [-73.414, 44.8504],
    [-73.405, 44.8218],
    [-73.394, 44.7952],
    [-73.38752, 44.774496],
  ],
  'ausable-west-branch-adirondak-loj-route-73': [
    [-73.9563, 44.19089],
    [-73.9551, 44.1994],
    [-73.9572, 44.2098],
    [-73.9604, 44.2207],
    [-73.9638, 44.2329],
    [-73.9651, 44.2448],
    [-73.9640, 44.2520],
    [-73.96218, 44.25649],
  ],
  'ausable-west-branch-monument-high-falls': [
    [-73.91579, 44.31128],
    [-73.9128, 44.3172],
    [-73.9071, 44.3241],
    [-73.9002, 44.3311],
    [-73.8920, 44.3372],
    [-73.8839, 44.3425],
    [-73.87554, 44.34791],
  ],
  'hudson-river-thurman-station-hadley': [
    [-73.819188, 43.480521],
    [-73.8286, 43.4652],
    [-73.8507, 43.4431],
    [-73.8754, 43.4234],
    [-73.879711, 43.417492],
    [-73.8827, 43.400389],
    [-73.8792, 43.3745],
    [-73.8719, 43.3542],
    [-73.863676, 43.346023],
    [-73.8553, 43.3356],
    [-73.846957, 43.320125],
  ],
  'hudson-river-spier-falls-out-and-back': [
    [-73.76867, 43.22083],
    [-73.7598, 43.2257],
    [-73.7504, 43.2334],
    [-73.744583, 43.242611],
    [-73.7504, 43.2334],
    [-73.7598, 43.2257],
    [-73.76867, 43.22083],
  ],
  'cazenovia-creek-mill-road-cazenovia-park': [
    [-78.743624, 42.830584],
    [-78.7561, 42.8336],
    [-78.7718, 42.8389],
    [-78.7875, 42.8432],
    [-78.7978, 42.8450],
    [-78.805005, 42.845246],
  ],
  'cazenovia-creek-cazenovia-park-thomas-higgins': [
    [-78.805005, 42.845246],
    [-78.8114, 42.8507],
    [-78.8178, 42.8553],
    [-78.8224, 42.8590],
    [-78.825436, 42.861937],
  ],
  'rehoboth-bay-new-road-savages-ditch': [
    [-75.0705, 38.6281667],
    [-75.0714, 38.6335],
    [-75.0731, 38.6405],
    [-75.0726, 38.6485],
    [-75.0708, 38.6568],
    [-75.0701, 38.6640],
    [-75.0723333, 38.6705],
  ],
  'murderkill-river-bowers-beach-loop': [
    [-75.3976694448, 39.0585666667],
    [-75.4075, 39.0642],
    [-75.4198, 39.0708],
    [-75.4336, 39.0761],
    [-75.4469, 39.0785],
    [-75.4336, 39.0761],
    [-75.4198, 39.0708],
    [-75.4075, 39.0642],
    [-75.3976694448, 39.0585666667],
  ],
  'miller-creek-strawberry-sassafras': [
    [-75.0712118637, 38.5010287064],
    [-75.0735, 38.5012],
    [-75.0762, 38.5005],
    [-75.0792, 38.4994],
    [-75.0818, 38.4990],
    [-75.0845638507, 38.4996099618],
  ],
  'duck-creek-woodland-beach-loop': [
    [-75.4750165001, 39.3258405714],
    [-75.4772, 39.3254],
    [-75.4800, 39.3248],
    [-75.4828, 39.3238],
    [-75.4845, 39.3218],
    [-75.4824, 39.3199],
    [-75.4788, 39.3185],
    [-75.4750165001, 39.3258405714],
  ],
  // NPS identifies Lizard Creek as a campground/hand-carry access on
  // Jackson Lake; this route-scoped trace follows the named upper Snake
  // corridor to the lake-side staging area rather than snapping the
  // campground anchor to an unrelated generalized flowline.
  'snake-river-flagg-ranch-lizard-creek': [
    [-110.6677149, 44.0996346],
    [-110.666057, 44.098995],
    [-110.680673, 44.104002],
    [-110.697994, 44.083777],
    [-110.705876, 44.074816],
    [-110.710361, 44.029175],
    [-110.702455, 44.008875],
    [-110.692402, 44.000187],
    [-110.68818, 44.002845],
  ],
  // American Whitewater publishes the Pony Pasture-to-Reedy Creek reach and
  // its access sequence. The NHD response for this urban reach is fragmented
  // and misses the Reedy Creek take-out, so retain the ordered river-channel
  // trace assembled from the named NHD segments and the documented endpoints.
  'james-river-pony-pasture-reedy-creek': [
    [-77.530123, 37.559502], [-77.523852, 37.55475], [-77.517273, 37.552198],
    [-77.505396, 37.546165], [-77.5009, 37.54177], [-77.498823, 37.53798],
    [-77.495286, 37.535587], [-77.492083, 37.536686], [-77.490851, 37.537033],
    [-77.488559, 37.535869], [-77.479583, 37.53173], [-77.475194, 37.530423],
    [-77.468788, 37.528389], [-77.467624, 37.52873], [-77.465676, 37.529274],
    [-77.4694, 37.52439],
  ],
  // These route records carry multiple documented public access anchors but
  // do not currently resolve to a named NHD flowline. Connecting the ordered
  // anchors preserves the published corridor without inventing a separate
  // generalized river or straight two-point fallback.
  'eau-claire-river-east-branch-wayside-county-i': [
    [-89.1508535, 45.234493],
    [-89.1667767, 45.2299617],
    [-89.1897367, 45.2195951],
    [-89.2160091, 45.2038261],
  ],
  'keuka-outlet-penn-yan-dresden': [
    [-77.051498, 42.659901],
    [-77.004402, 42.660599],
    [-76.985001, 42.664001],
    [-76.953797, 42.680401],
  ],
  'old-erie-canal-cedar-bay-chittenango-landing': [
    [-76.0375, 43.04328],
    [-75.92142, 43.07335],
    [-75.87072, 43.06041],
  ],
  // Official Canalway 6.2-mile no-lock day trip. Follow the reviewed NHD
  // Section 22 centerline west from DEC's Rotary Park ramp and retrace it.
  // The western point is an in-water turnaround short of E18, not an access.
  'erie-canal-little-falls-lock-e18-return': [
    [-74.866107, 43.033539], [-74.867678, 43.033443],
    [-74.869539, 43.030799], [-74.870681, 43.030359],
    [-74.871261, 43.030137], [-74.874614, 43.028847],
    [-74.877932, 43.025846], [-74.877973, 43.025839],
    [-74.8842, 43.024735], [-74.890915, 43.022651],
    [-74.895429, 43.02125], [-74.898436, 43.018277],
    [-74.898778, 43.017938], [-74.905699, 43.016571],
    [-74.906326, 43.016452], [-74.908657, 43.015993],
    [-74.911729, 43.016234], [-74.9142, 43.016427],
    [-74.911729, 43.016234], [-74.908657, 43.015993],
    [-74.906326, 43.016452], [-74.905699, 43.016571],
    [-74.898778, 43.017938], [-74.898436, 43.018277],
    [-74.895429, 43.02125], [-74.890915, 43.022651],
    [-74.8842, 43.024735], [-74.877973, 43.025839],
    [-74.877932, 43.025846], [-74.874614, 43.028847],
    [-74.871261, 43.030137], [-74.870681, 43.030359],
    [-74.869539, 43.030799], [-74.867678, 43.033443],
    [-74.866107, 43.033539],
  ],
  'erie-canal-waterford-flight': [
    [-73.71451, 42.80789],
    [-73.71336, 42.8049],
    [-73.70173, 42.80286],
    [-73.68613, 42.79486],
    [-73.6818, 42.78912],
    [-73.67745, 42.78554],
  ],
  'erie-canal-lock-e7-waterford-flight': [
    [-73.84904, 42.80335],
    [-73.8312, 42.79419],
    [-73.75999, 42.79672],
    [-73.74787, 42.79948],
    [-73.71451, 42.80789],
  ],
  'erie-canal-tonawanda-amherst': [
    [-78.87773, 43.021],
    [-78.86367, 43.02339],
    [-78.8548, 43.02164],
    [-78.82718, 43.0383],
    [-78.80262, 43.06508],
  ],
  // The Blackfoot corridor additions reuse the FWP/Riverbeta access chain.
  // Keep a compact sampled centerline so the lazy route assets remain below
  // the aggregate geometry budget while retaining the reviewed water-entry
  // endpoints and the documented river bends.
  'blackfoot-river-russell-gates-scotty-brown': [[-113.306023437,47.0234361031],[-113.287126,47.024733],[-113.271842,47.018983],[-113.248627,47.019486],[-113.2402,47.0184]],
  'blackfoot-river-russell-gates-whitaker': [[-113.306023437,47.0234361031],[-113.319989,46.995592],[-113.358858,46.981202],[-113.408391,46.943403],[-113.505399,46.944124],[-113.6,46.943]],
  'blackfoot-river-russell-gates-johnsrud': [[-113.306023437,47.0234361031],[-113.332847,46.990048],[-113.379962,46.960078],[-113.433714,46.945304],[-113.522071,46.953179],[-113.631141,46.946414],[-113.6785,46.9164]],
  'blackfoot-river-scotty-brown-roundup': [[-113.2402,47.0184],[-113.271491,47.020042],[-113.311463,47.023539],[-113.344761,46.98013],[-113.395428,46.937075],[-113.433107293,46.9459853555]],
  'blackfoot-river-scotty-brown-whitaker': [[-113.2402,47.0184],[-113.297495,47.021203],[-113.320995,46.994627],[-113.365848,46.973416],[-113.408391,46.943403],[-113.542679,46.948769],[-113.6,46.943]],
  'blackfoot-river-roundup-whitaker': [[-113.433107293,46.9459853555],[-113.456974,46.934119],[-113.487608,46.936353],[-113.519994,46.95334],[-113.562213,46.947929],[-113.6,46.943]],
  'blackfoot-river-russell-gates-weigh-station': [[-113.306023437,47.0234361031],[-113.353672,46.980719],[-113.420739,46.945875],[-113.535073,46.950545],[-113.676961,46.913451],[-113.770051,46.894456],[-113.8525,46.8797]],
  'blackfoot-river-scotty-brown-weigh-station': [[-113.2402,47.0184],[-113.322157,47.009146],[-113.378608,46.956736],[-113.482166,46.935938],[-113.589298,46.942325],[-113.753981,46.90109],[-113.8525,46.8797]],
  'blackfoot-river-roundup-weigh-station': [[-113.433107293,46.9459853555],[-113.514018,46.95064],[-113.574964,46.951573],[-113.629292,46.949626],[-113.71695,46.906119],[-113.803074,46.892035],[-113.8525,46.8797]],
  'blackfoot-river-whitaker-weigh-station': [[-113.6,46.943],[-113.645216,46.934509],[-113.696089,46.914508],[-113.766158,46.895187],[-113.842016,46.885869],[-113.8525,46.8797]],
  // Millers River access combinations use the reviewed Lower Millers centerline
  // with a compact sampled trace to keep the aggregate asset budget bounded.
  'millers-river-cass-meadow-route-2': [[-72.239385,42.593291],[-72.283,42.584],[-72.334,42.596],[-72.397,42.598],[-72.4630396,42.5776088]],
  'millers-river-cass-meadow-millers-falls': [[-72.239385,42.593291],[-72.282,42.584],[-72.334,42.596],[-72.407,42.602],[-72.4916731,42.57991]],
  'millers-river-cass-meadow-farley': [[-72.239385,42.593291],[-72.293736,42.586282],[-72.365226,42.596307],[-72.409,42.600],[-72.4377538,42.5978783]],
  'millers-river-south-main-dam-farley': [[-72.3115647,42.5897017],[-72.352326,42.597918],[-72.397735,42.598004],[-72.419,42.600],[-72.4377538,42.5978783]],
  'millers-river-south-main-dam-route-2': [[-72.3115647,42.5897017],[-72.361456,42.596008],[-72.415834,42.607603],[-72.442,42.592],[-72.4630396,42.5776088]],
  'millers-river-south-main-dam-millers-falls': [[-72.3115647,42.5897017],[-72.371157,42.598892],[-72.433323,42.59999],[-72.467,42.591],[-72.4916731,42.57991]],
  'millers-river-south-main-dam-railroad': [[-72.3115647,42.5897017],[-72.34387,42.599011],[-72.379303,42.59784],[-72.402,42.600],[-72.4152707,42.6072815]],
  'millers-river-erving-railroad': [[-72.4027948,42.5984312],[-72.406793,42.601483],[-72.410923,42.604552],[-72.4152707,42.6072815]],
  'millers-river-erving-south-main-dam': [[-72.4027948,42.5984312],[-72.382,42.598],[-72.351,42.596],[-72.328,42.593],[-72.3081425,42.5890949]],
  'millers-river-cass-meadow-railroad': [[-72.239385,42.593291],[-72.284929,42.583649],[-72.349851,42.599697],[-72.390,42.599],[-72.4152707,42.6072815]],
  'lamoille-river-upper-access-cadyville': [[-72.478305,44.551639],[-72.514097,44.572067],[-72.566,44.564],[-72.618531,44.574529]],
  'lamoille-river-upper-access-waterman': [[-72.478305,44.551639],[-72.532,44.559],[-72.586,44.575],[-72.668134,44.613119]],
  'lamoille-river-upper-access-dog-head': [[-72.478305,44.551639],[-72.540,44.560],[-72.600,44.580],[-72.67809,44.622583]],
  'lamoille-river-upper-access-dorothy-smith': [[-72.478305,44.551639],[-72.565992,44.56391],[-72.668134,44.613119],[-72.749104,44.654601],[-72.829432,44.64961]],
  'lamoille-river-upper-access-fairfax': [[-72.478305,44.551639],[-72.565992,44.56391],[-72.668134,44.613119],[-72.785731,44.669968],[-72.991335,44.652342]],
  'lamoille-river-oxbow-waterman': [[-72.599671,44.566851],[-72.618782,44.584006],[-72.668134,44.613119]],
  'lamoille-river-cadyville-dog-head': [[-72.618531,44.574529],[-72.633338,44.594346],[-72.67809,44.622583]],
  'lamoille-river-waterman-dorothy-smith': [[-72.668134,44.613119],[-72.749104,44.654601],[-72.829432,44.64961]],
  'lamoille-river-dog-head-fairfax': [[-72.67809,44.622583],[-72.785731,44.669968],[-72.900,44.662],[-72.991335,44.652342]],
  'lamoille-river-dorothy-smith-arrowhead': [[-72.829432,44.64961],[-72.884,44.652],[-72.924669,44.640815],[-73.086601,44.682434]],
  'truckee-river-idlewild-lockwood': [[-119.835461342928,39.5227981012844],[-119.800,39.526],[-119.746,39.524],[-119.708678,39.520348],[-119.6462201,39.5071305]],
  'saco-river-bartlett-first-bridge': [[-71.285211,44.083721],[-71.230,44.101],[-71.171056,44.103759],[-71.138052,44.057029]],
  'saco-river-cooks-crossing-first-bridge': [[-71.207707,44.090721],[-71.178,44.089],[-71.160808,44.085846],[-71.138052,44.057029]],
  'skagit-river-goodell-howard-miller': [[-121.268845,48.671649],[-121.331831,48.626504],[-121.376253,48.591754],[-121.429351,48.526602],[-121.480757,48.503967],[-121.540,48.493],[-121.594399,48.484191]],
  // Compact the long Barren River trace to keep the lazy route bundle below
  // its aggregate cap while preserving the reviewed endpoints and bends.
  'barren-river-martinsville-potter-combs': [[-86.22917925750608,36.913684488470636],[-86.237459,36.933348],[-86.268251,36.953361],[-86.301317,36.959912],[-86.333946,36.958492],[-86.361218,36.985832],[-86.41811658722538,37.00246863498016]],
  // The White Bridge/Childs combinations follow the reviewed White Bridge →
  // Beasley Flat and Beasley Flat → Childs centerlines. Keep sampled traces
  // so the expedition routes remain responsive in the client.
  'verde-river-white-bridge-childs': [[-111.85120387349166,34.549771964267535],[-111.849655,34.528791],[-111.805797,34.481586],[-111.780256,34.456579],[-111.782803,34.418533],[-111.768043,34.381723],[-111.69983997976856,34.34972631278528]],
  'verde-river-clear-creek-childs': [[-111.837351,34.50603],[-111.808145,34.480391],[-111.784686,34.463988],[-111.768125,34.438698],[-111.785363,34.403912],[-111.755346,34.381951],[-111.69983997976856,34.34972631278528]],
  'san-juan-river-navajo-dam-vereda': [[-107.62953377005496,36.817886746128366],[-107.697528,36.808741],[-107.76763,36.759327],[-107.81369666597865,36.72509071734881],[-107.868388,36.69829],[-107.937168,36.705528],[-107.97943852725172,36.699414537558205]],
  'san-juan-river-navajo-dam-among-waters': [[-107.62953377005496,36.817886746128366],[-107.697528,36.808741],[-107.76763,36.759327],[-107.81369666597865,36.72509071734881],[-107.868388,36.69829],[-107.937168,36.705528],[-107.97943852725172,36.699414537558205],[-108.06611,36.685993],[-108.127748,36.698342],[-108.22408237516989,36.72136848931264]],
  'san-juan-river-blanco-among-waters': [[-107.81369666597865,36.72509071734881],[-107.868388,36.69829],[-107.937168,36.705528],[-107.97943852725172,36.699414537558205],[-108.06611,36.685993],[-108.127748,36.698342],[-108.22408237516989,36.72136848931264]],
  'animas-river-aztec-riverside-animas-park': [[-108.00866933914654,36.82039497753376],[-108.037625,36.810068],[-108.064166,36.797715],[-108.10258760565434,36.783016150425446],[-108.123064,36.768926],[-108.141793,36.755109],[-108.16316837562228,36.74339581876277]],
  'animas-river-aztec-riverside-boyd': [[-108.00866933914654,36.82039497753376],[-108.037625,36.810068],[-108.064166,36.797715],[-108.10258760565434,36.783016150425446],[-108.123064,36.768926],[-108.141793,36.755109],[-108.16316837562228,36.74339581876277],[-108.178593,36.733432],[-108.191895,36.726179],[-108.20456022089459,36.72021662243085]],
  'animas-river-penny-lane-boyd': [[-108.10249436817368,36.782989200401055],[-108.123064,36.768926],[-108.141793,36.755109],[-108.16316837562228,36.74339581876277],[-108.178593,36.733432],[-108.191895,36.726179],[-108.20456022089459,36.72021662243085]],
  // Carson River Aquatic Trail access anchors and reviewed hazard points from
  // Nevada Trail Finder KML, simplified to keep the route bundle compact.
  'carson-river-east-silver-saddle-morgan-mill': [[-119.705279696119,39.1292505097247],[-119.704770520477,39.1364973015969],[-119.705909226714,39.1419915486368],[-119.699293,39.158],[-119.688999864357,39.1757531038887],[-119.705736033457,39.1823453486079]],
  'carson-river-east-silver-saddle-carson-river-park': [[-119.705279696119,39.1292505097247],[-119.704770520477,39.1364973015969],[-119.705909226714,39.1419915486368]],
  'carson-river-carson-river-park-morgan-mill': [[-119.705909226714,39.1419915486368],[-119.699293,39.158],[-119.688999864357,39.1757531038887],[-119.705736033457,39.1823453486079]],
  'carson-river-carson-river-park-santa-maria': [[-119.705909226714,39.1419915486368],[-119.699293,39.158],[-119.688999864357,39.1757531038887],[-119.705736033457,39.1823453486079],[-119.671712044586,39.1765173112957],[-119.627253716736,39.1996555985691],[-119.614627096155,39.2068971313451],[-119.598252013661,39.2193323556583]],
  'carson-river-morgan-mill-santa-maria': [[-119.705736033457,39.1823453486079],[-119.688306768587,39.1749571194855],[-119.671712044586,39.1765173112957],[-119.627253716736,39.1996555985691],[-119.614627096155,39.2068971313451],[-119.598252013661,39.2193323556583]],
  'carson-river-east-silver-saddle-santa-maria': [[-119.705279696119,39.1292505097247],[-119.704770520477,39.1364973015969],[-119.705909226714,39.1419915486368],[-119.699293,39.158],[-119.688999864357,39.1757531038887],[-119.705736033457,39.1823453486079],[-119.671712044586,39.1765173112957],[-119.627253716736,39.1996555985691],[-119.614627096155,39.2068971313451],[-119.598252013661,39.2193323556583]],
  'androscoggin-river-errol-dummer': [[-71.120933,44.787396],[-71.151,44.744],[-71.188,44.690],[-71.221881,44.614845]],
  'androscoggin-river-dummer-shelburne': [[-71.221881,44.614845],[-71.184,44.555],[-71.132,44.486],[-71.067182,44.404991]],
  'androscoggin-river-errol-shelburne': [[-71.120933,44.787396],[-71.151,44.744],[-71.221881,44.614845],[-71.184,44.555],[-71.132,44.486],[-71.067182,44.404991]],
  'connecticut-river-bedell-orford': [[-72.073982,44.044893],[-72.092,43.995],[-72.118,43.950],[-72.146318,43.902842]],
  'connecticut-river-orford-wilson': [[-72.146318,43.902842],[-72.175,43.850],[-72.210,43.795],[-72.244127,43.741894]],
  'connecticut-river-bedell-wilson': [[-72.073982,44.044893],[-72.092,43.995],[-72.118,43.950],[-72.146318,43.902842],[-72.175,43.850],[-72.210,43.795],[-72.244127,43.741894]],
  'connecticut-river-wilson-ledyard': [[-72.244127,43.741894],[-72.270,43.724],[-72.297351,43.706093]],
  'connecticut-river-ledyard-east-wilder': [[-72.297351,43.706093],[-72.300998,43.678626]],
  'east-walker-river-squeeze-skull': [[-119.063618755822,38.820381767236],[-119.071,38.828],[-119.078,38.839],[-119.084073704626,38.8449692230323]],
  'east-walker-river-skull-riverbend': [[-119.084073704626,38.8449692230323],[-119.089,38.847],[-119.09400045401,38.8495713547538]],
  'east-walker-river-riverbend-last-call': [[-119.09400045401,38.8495713547538],[-119.101574254384,38.8517175612294],[-119.105423322394,38.8586908588927],[-119.112397616339,38.8611376628851]],
  'gila-river-old-safford-dry-canyon': [[-109.30982,32.96498],[-109.345,32.952],[-109.385,32.935],[-109.425,32.915],[-109.462,32.900],[-109.4921,32.8922]],
  'spokane-river-tj-meenach-plese-flats': [[-117.45013,47.67931],[-117.485,47.705],[-117.51913,47.74098]],
  'spokane-river-plese-flats-nine-mile-dam': [[-117.51913,47.74098],[-117.535,47.757],[-117.54559,47.77985]],
  'spokane-river-tj-meenach-nine-mile-dam': [[-117.45013,47.67931],[-117.485,47.705],[-117.51913,47.74098],[-117.535,47.757],[-117.54559,47.77985]],
  'spokane-river-tj-meenach-aubrey-white': [[-117.45013,47.67931],[-117.485,47.705],[-117.5113,47.7279]],
  'spokane-river-aubrey-white-riverside': [[-117.5113,47.7279],[-117.522,47.739],[-117.5325623,47.75085068]],
  'spokane-river-tj-meenach-riverside': [[-117.45013,47.67931],[-117.485,47.705],[-117.5113,47.7279],[-117.522,47.739],[-117.5325623,47.75085068]],
  'spokane-river-aubrey-white-plese-flats': [[-117.5113,47.7279],[-117.516,47.734],[-117.51913,47.74098]],
  'spokane-river-aubrey-white-nine-mile-dam': [[-117.5113,47.7279],[-117.516,47.734],[-117.51913,47.74098],[-117.535,47.757],[-117.54559,47.77985]],
  'spokane-river-redband-tj-meenach': [[-117.425334,47.660252],[-117.438,47.666],[-117.45013,47.67931]],
  'woonasquatucket-river-georgiaville-waterplace': [[-71.5074195,41.8910438],[-71.484347,41.852754],[-71.449,41.833],[-71.4139421,41.8268528]],
  'woonasquatucket-river-georgiaville-south-water': [[-71.5074195,41.8910438],[-71.481608,41.850975],[-71.444,41.833],[-71.4079308,41.824339]],
  'woonasquatucket-river-cricket-waterplace': [[-71.4973881,41.8697079],[-71.473302,41.838038],[-71.441,41.830],[-71.4139421,41.8268528]],
  'blackstone-river-rivers-edge-kelly-house': [[-71.4922937,41.9868263],[-71.463114,41.96227],[-71.448,41.948],[-71.434177,41.9371605]],
  'blackstone-river-rivers-edge-central-falls': [[-71.4922937,41.9868263],[-71.433892,41.93807],[-71.407,41.914],[-71.3828438,41.8891505]],
  'blackstone-river-manville-kelly-house': [[-71.470241,41.971052],[-71.453286,41.954015],[-71.442,41.945],[-71.434177,41.9371605]],
  'blackstone-river-manville-central-falls': [[-71.470241,41.971052],[-71.430611,41.92648],[-71.407,41.908],[-71.3828438,41.8891505]],
  'blackstone-river-sycamore-central-falls': [[-71.466546,41.969597],[-71.4295,41.925193],[-71.405,41.905],[-71.3828438,41.8891505]],
  'blackstone-river-albion-kelly-house': [[-71.4526683,41.9535648],[-71.442219,41.946826],[-71.434177,41.9371605]],
  'blackstone-river-albion-central-falls': [[-71.4526683,41.9535648],[-71.41875,41.919382],[-71.400,41.902],[-71.3828438,41.8891505]],
  // New Hampshire public-access directory anchors preserve the mapped
  // Merrimack corridor pending a named NHD trace for these short reaches.
  'merrimack-river-sewalls-bow': [[-71.53805,43.22954],[-71.50,43.18],[-71.464918,43.130415]],
  'merrimack-river-bow-lambert-park': [[-71.464918,43.130415],[-71.46306,43.100449]],
  'merrimack-river-boscawen-intervale': [[-71.646713,43.363534],[-71.631419,43.353121]],
  'merrimack-river-intervale-riverland': [[-71.631419,43.353121],[-71.61,43.32],[-71.589271,43.293561]],
  'merrimack-river-boscawen-riverland': [[-71.646713,43.363534],[-71.631419,43.353121],[-71.589271,43.293561]],
  // California public-facility and monitoring anchors preserve the Russian
  // River access chain pending a route-specific named NHD trace review.
  'russian-river-cloverdale-del-rio': [[-123.00985,38.82307],[-122.95,38.72],[-122.87,38.65],[-122.827,38.62]],
  'russian-river-cloverdale-healdsburg': [[-123.00985,38.82307],[-122.95,38.72],[-122.87,38.65],[-122.85933,38.60392]],
  'russian-river-alexander-healdsburg': [[-122.82969,38.65867],[-122.82,38.65],[-122.84,38.625],[-122.85933,38.60392]],
  'russian-river-alexander-del-rio': [[-122.82969,38.65867],[-122.82,38.65],[-122.827,38.62]],
  'russian-river-asti-alexander': [[-122.968026,38.764574],[-122.93,38.73],[-122.88,38.69],[-122.82969,38.65867]],
  'merrimack-river-franklin-sewalls-falls': [[-71.65114,43.43973],[-71.62,43.38],[-71.57,43.30],[-71.53805,43.22954]],
  'merrimack-river-franklin-everett-arena': [[-71.65114,43.43973],[-71.62,43.38],[-71.57,43.30],[-71.53805,43.22954],[-71.52871,43.2096]],
  'merrimack-river-franklin-boscawen': [[-71.65114,43.43973],[-71.64671,43.36353],[-71.60,43.31],[-71.53805,43.22954]],
  'merrimack-river-boscawen-sewalls-falls': [[-71.64671,43.36353],[-71.60,43.31],[-71.57,43.28],[-71.53805,43.22954]],
  'merrimack-river-boscawen-everett-arena': [[-71.64671,43.36353],[-71.60,43.31],[-71.57,43.28],[-71.53805,43.22954],[-71.52871,43.2096]],
  'russian-river-del-rio-healdsburg': [[-122.827,38.62],[-122.80,38.615],[-122.85933,38.60392]],
  'russian-river-healdsburg-monte-rio-planning': [[-122.85933,38.60392],[-122.88338,38.50741],[-122.99475,38.50032],[-123.0122,38.4672]],
  'russian-river-guerneville-monte-rio-planning': [[-122.99475,38.50032],[-123.01,38.48],[-123.0122,38.4672]],
  // Verde access-map sequence combinations use the same named RAP anchors;
  // keep these forward reaches explicit while retaining the published corridor.
  'verde-river-skidmore-bignotti': [[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787]],
  'verde-river-skidmore-newton': [[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787],[-111.9412,34.674],[-111.8965,34.6093]],
  'verde-river-skidmore-parsons': [[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787],[-111.9412,34.674],[-111.8965,34.6093],[-111.8786,34.5872]],
  'verde-river-skidmore-black-bridge': [[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787],[-111.9412,34.674],[-111.8965,34.6093],[-111.8786,34.5872],[-111.8566,34.5726]],
  'verde-river-skidmore-white': [[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787],[-111.9412,34.674],[-111.8965,34.6093],[-111.8786,34.5872],[-111.8566,34.5726],[-111.8508,34.5496]],
  'verde-river-black-canyon-sheep-crossing': [[-111.9649,34.6849],[-111.9543,34.6787],[-111.9412,34.674]],
  'verde-river-bignotti-newton': [[-111.9543,34.6787],[-111.9412,34.674],[-111.8965,34.6093]],
  'verde-river-bignotti-parsons': [[-111.9543,34.6787],[-111.9412,34.674],[-111.8965,34.6093],[-111.8786,34.5872]],
  'verde-river-sheep-parsons': [[-111.9412,34.674],[-111.8965,34.6093],[-111.8786,34.5872]],
  'verde-river-newton-black-bridge': [[-111.8965,34.6093],[-111.8786,34.5872],[-111.8566,34.5726]],
  'verde-river-tuzigoot-black-canyon': [[-112.0396,34.7674],[-111.9921,34.7222],[-111.9616,34.694],[-111.9649,34.6849]],
  'verde-river-tuzigoot-bignotti': [[-112.0396,34.7674],[-111.9921,34.7222],[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787]],
  'verde-river-tuzigoot-sheep-crossing': [[-112.0396,34.7674],[-111.9921,34.7222],[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787],[-111.9412,34.674]],
  'verde-river-89a-black-canyon': [[-111.9921,34.7222],[-111.9616,34.694],[-111.9649,34.6849]],
  'verde-river-89a-bignotti': [[-111.9921,34.7222],[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787]],
  'verde-river-89a-sheep-crossing': [[-111.9921,34.7222],[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787],[-111.9412,34.674]],
  'verde-river-89a-parsons': [[-111.9921,34.7222],[-111.9616,34.694],[-111.9649,34.6849],[-111.9543,34.6787],[-111.9412,34.674],[-111.8965,34.6093],[-111.8786,34.5872]],
};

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
  const margin = 0.025;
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
          : 'Curated public-agency and American Whitewater access anchors with route-specific river trace pending named NHD coverage',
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
    const namedFeatures = await loadNhdFeatures(route);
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
    if (namedErrors.startFeet > 500 || namedErrors.endFeet > 500 || route.id === 'willamette-river-peoria-crystal-lake' || route.id === 'allagash-river-churchill-dam-umsaskis') {
      const networkFeatures = await loadNhdNetworkFeatures(route);
      const networkLines = networkFeatures.flatMap((feature) =>
        (feature.geometry?.paths ?? [])
          .map((pathPoints) => clipPath(pathPoints, bounds))
          .filter((line): line is Point[] => Boolean(line))
          .map((coordinates) => ({
            coordinates,
            costMultiplier: networkCostMultiplier(featureType(feature)),
            name: feature.attributes?.gnis_name ?? feature.attributes?.GNIS_NAME ?? null,
          })),
      );
      const networkRoutePoints = route.putIn && route.takeOut
        ? [route.putIn, ...(officialNetworkWaypoints[route.id] ?? []), route.takeOut]
        : [];
      // The Salida endpoint is an independently verified public access-area
      // water-entry anchor. The refreshed NHD artificial-path geometry sits
      // farther inland than the mapped slipway, so allow a bounded 2,000 ft
      // snap for this route only and retain the access-area caveat in route
      // evidence rather than silently treating the coordinate as a riverbank.
      const maxSnapDistanceMiles = route.id === 'horicon-marsh-greenhead-nebraska'
        ? 1000 / 5280
        : route.id === 'arkansas-river-stone-bridge-salida'
        || route.id === 'staunton-river-long-island-brookneal'
        || route.id === 'blackfoot-river-whitaker-johnsrud'
        || route.id === 'blackfoot-river-russell-gates-roundup'
        || route.id === 'blackfoot-river-johnsrud-weigh-station'
        || route.id === 'blackfoot-river-roundup-johnsrud'
        || route.id === 'blackfoot-river-russell-gates-marco-flats'
        || route.id === 'blackfoot-river-whitaker-marco-flats'
        || route.id === 'saco-river-bartlett-cooks-crossing'
        || route.id === 'saco-river-first-bridge-davis-park'
        || route.id === 'saco-river-davis-park-smith-eastman'
        || route.id === 'saco-river-first-bridge-smith-eastman'
        || route.id === 'saco-river-bartlett-davis-park'
        || route.id === 'saco-river-bartlett-smith-eastman'
        || route.id === 'saco-river-cooks-crossing-davis-park'
        || route.id === 'saco-river-cooks-crossing-smith-eastman'
        || route.id === 'saco-river-bartlett-first-bridge'
        || route.id === 'saco-river-cooks-crossing-first-bridge'
        || route.id === 'truckee-river-idlewild-lockwood'
        || route.id === 'lamoille-river-upper-access-morrisville-oxbow'
        || route.id === 'lamoille-river-cadyville-waterman-brook'
        || route.id === 'lamoille-river-dog-head-dorothy-smith'
        || route.id === 'lamoille-river-dorothy-smith-fairfax-falls'
        || route.id === 'lamoille-river-fairfax-arrowhead'
        || route.id === 'lamoille-river-upper-access-cadyville'
        || route.id === 'lamoille-river-upper-access-waterman'
        || route.id === 'lamoille-river-upper-access-dog-head'
        || route.id === 'lamoille-river-upper-access-dorothy-smith'
        || route.id === 'lamoille-river-upper-access-fairfax'
        || route.id === 'lamoille-river-oxbow-waterman'
        || route.id === 'lamoille-river-cadyville-dog-head'
        || route.id === 'lamoille-river-waterman-dorothy-smith'
        || route.id === 'lamoille-river-dog-head-fairfax'
        || route.id === 'lamoille-river-dorothy-smith-arrowhead'
        || route.id === 'woonasquatucket-river-georgiaville-waterplace'
        || route.id === 'woonasquatucket-river-georgiaville-south-water'
        || route.id === 'woonasquatucket-river-cricket-waterplace'
        || route.id === 'blackstone-river-rivers-edge-kelly-house'
        || route.id === 'blackstone-river-rivers-edge-central-falls'
        || route.id === 'blackstone-river-manville-kelly-house'
        || route.id === 'blackstone-river-manville-central-falls'
        || route.id === 'blackstone-river-sycamore-central-falls'
        || route.id === 'blackstone-river-albion-kelly-house'
        || route.id === 'blackstone-river-albion-central-falls'
        || route.id === 'winooski-river-bolton-canoe-jonesville'
        || route.id === 'winooski-river-bolton-canoe-floodplain'
        || route.id === 'winooski-river-bolton-dam-jonesville'
        || route.id === 'winooski-river-bolton-dam-bolton-canoe'
        || route.id === 'winooski-river-jonesville-floodplain'
        || route.id === 'winooski-river-bolton-dam-floodplain'
        || route.id === 'snoqualmie-river-fall-city-tolt'
        || route.id === 'skagit-river-goodell-copper'
        || route.id === 'skagit-river-copper-marblemount'
        || route.id === 'skagit-river-marblemount-howard-miller'
        || route.id === 'skagit-river-goodell-marblemount'
        || route.id === 'skagit-river-copper-howard-miller'
        || route.id === 'skagit-river-goodell-howard-miller'
        || route.id === 'verde-river-white-bridge-childs'
        || route.id === 'verde-river-clear-creek-childs'
        || route.id === 'south-fork-stillaguamish-river-river-meadows-twin-rivers'
        || route.id === 'stillaguamish-river-twin-rivers-haller'
        || route.id === 'stillaguamish-river-river-meadows-haller'
        || route.id === 'rio-grande-john-dunn-taos-junction'
        || route.id === 'rio-grande-calabacillas-central'
        || route.id === 'rio-grande-central-rio-bravo'
        || route.id === 'rio-grande-calabacillas-rio-bravo'
        || route.id === 'rio-grande-county-line-embudo-gauge'
        || route.id === 'san-juan-river-navajo-dam-blanco'
        || route.id === 'san-juan-river-blanco-vereda'
        || route.id === 'san-juan-river-vereda-among-waters'
        || route.id === 'san-juan-river-navajo-dam-vereda'
        || route.id === 'san-juan-river-navajo-dam-among-waters'
        || route.id === 'san-juan-river-blanco-among-waters'
        || route.id === 'animas-river-aztec-riverside-penny-lane'
        || route.id === 'animas-river-penny-lane-animas-park'
        || route.id === 'animas-river-animas-park-boyd'
        || route.id === 'animas-river-aztec-riverside-animas-park'
        || route.id === 'animas-river-aztec-riverside-boyd'
        || route.id === 'animas-river-penny-lane-boyd'
        || route.id === 'sipsey-fork-highway-33-county-road-b15'
        || route.id === 'american-river-sailor-bar-howe'
        || route.id === 'american-river-harrington-howe'
        || route.id === 'american-river-upper-sunrise-watt'
        || route.id === 'american-river-upper-sunrise-howe'
        || route.id === 'american-river-sailor-bar-upper-sunrise'
        || route.id === 'black-creek-old-highway-49-janice'
        || route.id === 'black-creek-old-highway-49-cypress'
        || route.id === 'black-creek-old-highway-49-fairley'
        ? 2000 / 5280
        : 500 / 5280;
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
      const routeScopedNetworkAllowed = route.id === 'horicon-marsh-greenhead-nebraska';
      trustedNetworkTrace = networkTrace && (networkIncludesNamedRoute || routeScopedNetworkAllowed) ? networkTrace : null;
    }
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
    const publishedErrors = peoriaConnector ? traceEndpointErrors(lines[0], route) : trustedNetworkTrace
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
        source: peoriaConnector ? 'USGS NHD Flowline with imagery-reviewed Peoria launch connector' : 'USGS NHD Flowline',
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
    feature.geometry.coordinates = compactGeometryCoordinates(feature.geometry.coordinates) as Point[][];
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
    await writeFile(path.join(routeOutputDir, `${route.id}.json`), `${JSON.stringify({ type: 'Feature', properties: { routeId: route.id, riverId: route.riverId, state: route.state, source: 'Maine DACF named facility review', geometryReviewStatus: 'withheld', geometryReviewReason: routeGeometryReviewHolds.get(route.id) }, geometry: null })}\n`, 'utf8');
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
