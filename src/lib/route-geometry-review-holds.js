import { mirabelHolds } from '../data/routes/mirabel-holds.js';
import { fertile, fertileNotice, amana, amanaNotice, tailwaterEast, tailwaterNotice } from '../data/routes/iowa-dam-holds.js';
import { oatka, oatkaNotice } from '../data/routes/oatka-hold.js';
import { mcadenville, mcadenvilleNotice } from '../data/routes/mcadenville-hold.js';
import { rancocasHolds } from '../data/routes/rancocas-holds.js';
import { pawcatuckHolds } from '../data/routes/pawcatuck-holds.js';
import { newYorkTrackHolds } from '../data/routes/new-york-track-holds.js';
import { gilaBoxRoute, gilaBoxNotice } from '../data/routes/gila-box-review.js';
import { caveFallsRoute, caveFallsNotice } from '../data/routes/cave-falls-review.js';
import { fordDamRoute, fordDamNotice } from '../data/routes/ford-dam-hold.js';
import { orePondRoute, orePondNotice } from '../data/routes/ore-pond-hold.js';
import { hoffmanPondRoute, hoffmanPondNotice, msuRoute, msuNotice } from '../data/routes/michigan-portage-holds.js';
import { cueroGeometryHolds } from '../data/routes/cuero-review.js';
import { lowerDelawareHolds } from '../data/routes/lower-delaware-review.js';
import { northBranchPotomacHolds } from '../data/routes/north-branch-potomac-review.js';
import { raquetteGeometryHolds } from '../data/routes/raquette-holds.js';
import { nealShoalsGeometryHolds } from '../data/routes/neal-shoals-holds.js';
import { hullsFallsRoute, hullsFallsNotice } from '../data/routes/hulls-falls-hold.js';
import { juniperRoute, juniperNotice } from '../data/routes/juniper-hold.js';
import { lawrenceRoute, lawrenceNotice } from '../data/routes/lawrence-hold.js';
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
  [juniperRoute, juniperNotice],
  [lawrenceRoute, lawrenceNotice],
  [eaglevilleThroughRoute, eaglevilleNotice],
  [gilaBoxRoute, gilaBoxNotice],
  [caveFallsRoute, caveFallsNotice],
  [fordDamRoute, fordDamNotice],
  [orePondRoute, orePondNotice],
  [hoffmanPondRoute, hoffmanPondNotice],
  [msuRoute, msuNotice],
  [fertile, fertileNotice],
  [amana, amanaNotice],
  [tailwaterEast, tailwaterNotice],
  [oatka, oatkaNotice],
  [mcadenville, mcadenvilleNotice],
  ...Object.entries(rancocasHolds),
  ...Object.entries(pawcatuckHolds),
  ...Object.entries(newYorkTrackHolds),
  ...Object.entries(cueroGeometryHolds),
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
  ...Object.entries(mirabelHolds),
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

export { acceptsRouteGeometry, isAccessIllustration, isRouteGeometryHeld, pendingTraceMarker } from './route-geometry-checks.js';
