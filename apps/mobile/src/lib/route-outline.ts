import { mirabelHolds } from '../../../../src/data/routes/mirabel-holds.js';
import { fertile, fertileNotice, amana, amanaNotice, tailwaterEast, tailwaterNotice } from '../../../../src/data/routes/iowa-dam-holds.js';
import { oatka, oatkaNotice } from '../../../../src/data/routes/oatka-hold.js';
import { mcadenville, mcadenvilleNotice } from '../../../../src/data/routes/mcadenville-hold.js';
import { rancocasHolds } from '../../../../src/data/routes/rancocas-holds.js';
import { pawcatuckHolds } from '../../../../src/data/routes/pawcatuck-holds.js';
import { newYorkTrackHolds } from '../../../../src/data/routes/new-york-track-holds.js';
import { gilaBoxRoute, gilaBoxNotice } from '../../../../src/data/routes/gila-box-review.js';
import { caveFallsRoute, caveFallsNotice } from '../../../../src/data/routes/cave-falls-review.js';
import { fordDamRoute, fordDamNotice } from '../../../../src/data/routes/ford-dam-hold.js';
import { orePondRoute, orePondNotice } from '../../../../src/data/routes/ore-pond-hold.js';
import { hoffmanPondRoute, hoffmanPondNotice, msuRoute, msuNotice } from '../../../../src/data/routes/michigan-portage-holds.js';
import { cueroGeometryHolds } from '../../../../src/data/routes/cuero-review.js';
import { lowerDelawareHolds } from '../../../../src/data/routes/lower-delaware-review.js';
import { northBranchPotomacHolds } from '../../../../src/data/routes/north-branch-potomac-review.js';
import { raquetteGeometryHolds } from '../../../../src/data/routes/raquette-holds.js';
import { nealShoalsGeometryHolds } from '../../../../src/data/routes/neal-shoals-holds.js';
import { blackRiverCanyon, glenParkNotice } from '../../../../src/data/routes/black-river-holds.js';
import { hullsFallsRoute, hullsFallsNotice } from '../../../../src/data/routes/hulls-falls-hold.js';
import { juniperRoute, juniperNotice } from '../../../../src/data/routes/juniper-hold.js';
import { lawrenceRoute, lawrenceNotice } from '../../../../src/data/routes/lawrence-hold.js';
import { eaglevilleThroughRoute, eaglevilleNotice } from '../../../../src/data/routes/eagleville-dam.js';
import { bitterrootGeometryHolds } from '../../../../src/data/routes/bitterroot-holds.js';
import { brushyNotice, brushyRoute } from '../../../../src/data/routes/brushy-creek-hold.js';
import { paragonNotice, paragonRoute } from '../../../../src/data/routes/white-river-hold.js';
import { greatMillsNotice, greatMillsRoute } from '../../../../src/data/routes/great-mills-hold.js';
import { laneCityNotice, laneCityRoute } from '../../../../src/data/routes/lane-city-dam.js';
import { merrimackGeometryHolds } from '../../../../src/data/routes/merrimack-geometry-holds.js';
import { oswegatchieGeometryHolds } from '../../../../src/data/routes/oswegatchie-geometry-holds.js';
import { deerfieldGeometryHolds } from '../../../../src/data/routes/deerfield-geometry-holds.js';
import { truckeeGeometryHolds } from '../../../../src/data/routes/truckee-geometry-holds.js';
import { crystalRiverGeometryHold } from '../../../../src/data/routes/crystal-river-geometry-hold.js';
import { sanJuanGeometryHolds } from '../../../../src/data/routes/san-juan-geometry-holds.js';
// Older servers and persisted queries can still supply a withdrawn trace.
// Keep facility markers, but suppress both the trace and straight-line substitutes.
const notices = new Map([
  [blackRiverCanyon, glenParkNotice],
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
  ...Object.entries(mirabelHolds),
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
  ['jump-south-fork-little-falls-big-falls', 'The old track does not confirm a landing at Big Falls. Do not follow it. The route outline and GPX are unavailable.'],
  ['big-fork-river-highway-1-highway-6-south', 'The old track does not show the complete Muldoon and Little American Falls portages. Do not follow it. The route outline and GPX are unavailable.'],
  ['brule-river-sauna-bath-highway-61', 'The old track does not show a verified portage around Devil’s Kettle. Do not follow it. The route outline and GPX are unavailable.'],
  ['pigeon-river-old-highway-61-highway-61', 'The old track does not show a verified portage around High Falls. Do not follow it. The route outline and GPX are unavailable.'],
  ['milwaukee-river-thiensville-badger-meter', 'Do not follow the old outline near Thiensville Dam. Confirm the launch below the dam before entering the water.'],
  ['penobscot-river-lincoln-howland', 'Route outline withdrawn. Verify the mandatory West Enfield Dam portage and re-entry before launching.'],
  ['cahaba-river-old-overton-highway-280', 'Route outline withdrawn. Verify the Highway 280 landing upstream of the dam before launching.'],
]);

// No published outline exists for these lake trips. Retrying a download cannot provide one.
for (const slug of [
  'chamberlain-lake-dacf-remote-loop',
  'chesuncook-lake-t3r12-remote-loop',
  'lake-onawa-difw-access-loop',
  'lake-george-skowhegan-access-loop',
  'moosehead-lake-rockwood-greenville',
  'moosehead-lake-greenville-beaver-cove',
  'moosehead-lake-beaver-cove-t1r14',
  'moosehead-lake-t1r14-days-academy',
  'moosehead-lake-days-academy-big-w',
  'flagstaff-lake-eustis-bigelow',
  'flagstaff-lake-bigelow-dead-river',
  'flagstaff-lake-dead-river-t3r4',
  'flagstaff-lake-t3r4-dead-river',
]) {
  notices.set(slug, 'No verified route outline or GPX is available for this lake trip. The map shows access points only.');
}

export const routeOutlineNotice = (slug: string) => notices.get(slug);
