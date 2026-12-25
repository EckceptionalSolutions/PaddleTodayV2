import { getDedicatedRiverGroupHeroPhoto } from './river-group-hero-photos';
import { reviewedRoutes, reviewedRiverFallbacks } from './reviewed-route-photos';
import { staticAssetUrl } from '../lib/static-asset-url.js';
import {
  cheatRiverHeadwatersPhoto,
  cheatRiverRowlesburgPhoto,
  greenbrierRiverWestVirginiaPhoto,
  greenbrierTalcottPhoto,
  newRiverCunardPhoto,
  newRiverGorgeContextPhoto,
  tygartValleyFallsPhoto,
  cacaponRoute127Photo,
} from './route-gallery-west-virginia';
import type { RouteGalleryPhoto } from './route-gallery-types';

export type { RouteGalleryPhoto } from './route-gallery-types';

export interface RoutePreviewPhoto extends RouteGalleryPhoto {
  isPlaceholder: boolean;
  sourceKind: 'route' | 'river' | 'placeholder';
}

interface RoutePhotoTarget {
  riverId?: string;
  slug: string;
  name?: string;
  reach?: string;
  state?: string;
}

const placeholderRoutePhotos: RouteGalleryPhoto[] = [
  {
    id: 'river-fallback-stream',
    src: '/gallery/fallbacks/river-fallback-stream.jpg',
    alt: 'A representative river scene used as a placeholder until a route photo is available.',
    caption: 'Representative river scene',
  },
  {
    id: 'river-fallback-wide',
    src: '/gallery/fallbacks/river-fallback-wide.jpg',
    alt: 'A representative wide river scene used as a placeholder until a route photo is available.',
    caption: 'Representative river scene',
  },
];

const upperColoradoPumphouseStateBridgePhoto: RouteGalleryPhoto = {
  id: 'upper-colorado-pumphouse-state-bridge-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Colorado%20Recreational%20River%2C%20Colorado%2C%20Utah%20%2835842291953%29.jpg?width=1600',
  alt: 'The Upper Colorado River flows through a scenic recreation corridor in Colorado.',
  caption: 'Upper Colorado River recreation corridor near the Pumphouse-to-State-Bridge reach',
  credit: 'Bob Wick / Bureau of Land Management via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const upperColoradoStateBridgeCatamountPhoto: RouteGalleryPhoto = {
  id: 'upper-colorado-state-bridge-catamount-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Colorado%20Recreational%20River%2C%20Colorado%2C%20Utah%20%2835842291953%29.jpg?width=1600',
  alt: 'The Upper Colorado River flows through a scenic recreation corridor in Colorado.',
  caption: 'Upper Colorado River recreation corridor near the State Bridge-to-Catamount reach',
  credit: 'Bob Wick / Bureau of Land Management via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const upperColoradoPumphouseRadiumPhoto: RouteGalleryPhoto = {
  id: 'upper-colorado-pumphouse-radium-blm',
  src: 'https://cdn.recreation.gov/public/2023/03/27/06/02/261786_8625cccb-734f-4c24-8e0b-8bddfa84be9b_1440.jpg',
  alt: 'The Upper Colorado River at the BLM Pumphouse recreation corridor in Colorado.',
  caption: 'Upper Colorado River near Pumphouse and the Radium section',
  credit: 'Bureau of Land Management via Recreation.gov',
  takenLabel: 'BLM recreation-site image',
};

const upperColoradoRadiumRanchoPhoto: RouteGalleryPhoto = {
  id: 'upper-colorado-radium-rancho-blm',
  src: 'https://cdn.recreation.gov/public/2023/03/27/07/16/262815_ad7938db-4ed1-4b42-a3b8-4dc6067c3085_1440.webp',
  alt: 'The Colorado River at the BLM Radium recreation area in Colorado.',
  caption: 'Upper Colorado River near Radium and Rancho Del Rio',
  credit: 'Bureau of Land Management via Recreation.gov',
  takenLabel: 'BLM recreation-site image',
};

const upperColoradoStateBridgeTwoBridgesPhoto: RouteGalleryPhoto = {
  id: 'upper-colorado-state-bridge-two-bridges-blm',
  src: 'https://cdn.recreation.gov/public/images/84874_700.webp',
  alt: 'The Colorado River near State Bridge in Colorado.',
  caption: 'State Bridge to Two Bridges section on the Upper Colorado River',
  credit: 'Bureau of Land Management via Recreation.gov',
  takenLabel: 'BLM recreation-site image',
};

const upperColoradoTwoBridgesCatamountPhoto: RouteGalleryPhoto = {
  id: 'upper-colorado-two-bridges-catamount-blm',
  src: 'https://cdn.recreation.gov/public/images/83652_1440.webp',
  alt: 'The Upper Colorado River at Catamount Bridge in Colorado.',
  caption: 'Two Bridges to Catamount section on the Upper Colorado River',
  credit: 'Bureau of Land Management via Recreation.gov',
  takenLabel: 'BLM recreation-site image',
};

const eagleRiverCampHaleRedCliffPhoto: RouteGalleryPhoto = {
  id: 'eagle-river-camp-hale-red-cliff-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Top%20of%20the%20Rockies%20-%20Mountain%20Backdrop%20at%20Camp%20Hale%20Memorial%20-%20NARA%20-%207722422.jpg?width=1600',
  alt: 'Mountain backdrop at Camp Hale Memorial in the upper Eagle River corridor of Colorado.',
  caption: 'Camp Hale Memorial in the upper Eagle River corridor',
  credit: 'Sally Pearce / Federal Highway Administration via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: Public domain',
};

const homestakeCreekGoldParkPhoto: RouteGalleryPhoto = {
  id: 'homestake-creek-gold-park-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Top%20of%20the%20Rockies%20-%20Mountain%20Backdrop%20at%20Camp%20Hale%20Memorial%20-%20NARA%20-%207722422.jpg?width=1600',
  alt: 'Mountain backdrop at Camp Hale Memorial in the upper Eagle River watershed near Homestake Creek, Colorado.',
  caption: 'Camp Hale Memorial and upper Eagle River watershed context for Homestake Creek',
  credit: 'Sally Pearce / Federal Highway Administration via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: Public domain',
};

const eagleRiverMinturnTownRunPhoto: RouteGalleryPhoto = {
  id: 'eagle-river-minturn-town-run-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Eagle_River_at_Minturn.JPG?width=1600',
  alt: 'Eagle River at Minturn in the upper Eagle River corridor of Colorado.',
  caption: 'Eagle River at Minturn corridor context',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const eagleRiverRiverbendEdwardsPhoto: RouteGalleryPhoto = {
  id: 'eagle-river-riverbend-edwards-cc0',
  src: 'https://images.paddling101.com/routes/6a1073321a7f6cd2cb2d9b1ba54e57ab.jpg',
  alt: 'The Eagle River valley near Edwards, Colorado, along the Riverbend-to-Edwards whitewater corridor.',
  caption: 'Eagle River valley near Edwards',
  credit: 'Jeremy Thomas via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC0 1.0',
};

const eagleRiverLowerPhoto: RouteGalleryPhoto = {
  id: 'eagle-river-lower-edwards-eagle-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Eagle_River_in_Eagle_Colorado.JPG?width=1600',
  alt: 'Eagle River passing through Chambers Park in Eagle, Colorado, at the Lower Eagle take-out corridor.',
  caption: 'Eagle River at Chambers Park',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const uncompahgreRidgwayPhoto: RouteGalleryPhoto = {
  id: 'uncompahgre-river-ridgway-town-run-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Uncompahgre_River_at_Ridgway.JPG?width=1600',
  alt: 'Uncompahgre River at Ridgway, Colorado, in the Ridgway Town Run corridor.',
  caption: 'Uncompahgre River at Ridgway',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const sanMiguelDownValleyPhoto: RouteGalleryPhoto = {
  id: 'san-miguel-river-down-valley-specie-creek-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/San%20Miguel%20River%20%28Colorado%29.JPG?width=1600',
  alt: 'San Miguel River in Placerville, Colorado, within the Down Valley Park to Specie Creek corridor.',
  caption: 'San Miguel River at Placerville',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const sanMiguelSpecieBeaverPhoto: RouteGalleryPhoto = {
  id: 'san-miguel-river-specie-beaver-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/San%20Miguel%20River%20%28Colorado%29.JPG?width=1600',
  alt: 'San Miguel River in Placerville, Colorado, used as approved context imagery for the Specie Creek to Beaver Creek corridor.',
  caption: 'San Miguel River in the lower canyon corridor',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const crossCreekMinturnPhoto: RouteGalleryPhoto = {
  id: 'cross-creek-minturn-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Mountain%20of%20the%20Holy%20Cross.%20Eagle%20County,%20Colorado%20-%20NARA%20-%20517031.jpg?width=1600',
  alt: 'Mount of the Holy Cross in Eagle County, Colorado, above the Cross Creek watershed.',
  caption: 'Mount of the Holy Cross watershed context for Cross Creek',
  credit: 'William Henry Jackson / National Archives via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: Public domain',
};

const lowerColoradoTwoRiversSouthCanyonPhoto: RouteGalleryPhoto = {
  id: 'lower-colorado-two-rivers-south-canyon-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Two_Rivers_Park_boat_ramp.JPG?width=1600',
  alt: 'The Colorado River boat ramp at Two Rivers Park in Glenwood Springs, Colorado.',
  caption: 'Two Rivers Park boat ramp at the start of the South Canyon reach',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const grizzlyCreekTwoRiversPhoto: RouteGalleryPhoto = {
  id: 'grizzly-creek-two-rivers-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Two_Rivers_Park_boat_ramp.JPG?width=1600',
  alt: 'The Colorado River boat ramp at Two Rivers Park in Glenwood Springs, Colorado.',
  caption: 'Two Rivers Park boat ramp at the end of the Grizzly Creek reach',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const upperRoaringForkWellerDifficultPhoto: RouteGalleryPhoto = {
  id: 'upper-roaring-fork-weller-difficult-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Roaring%20Fork%20River%20(Grottos%20Day%20Use%20Area)%20on%20Independence%20Pass,%20Colorado%20(30624681277).jpg?width=1600',
  alt: 'The Roaring Fork River at the Grottos Day Use Area near Aspen, Colorado.',
  caption: 'Upper Roaring Fork corridor context near Aspen; not an endpoint or rapid image',
  credit: 'Tony Webster via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const roaringForkSouthGateNorthStarPhoto: RouteGalleryPhoto = {
  id: 'roaring-fork-south-gate-north-star-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/North%20Star%20Nature%20Preserve%20South%20Gate%20-%20Independence%20Pass%2C%20Aspen%20(44440094904).jpg?width=1600',
  alt: 'The South Gate entrance to North Star Nature Preserve near Aspen, Colorado.',
  caption: 'North Star Nature Preserve South Gate access context',
  credit: 'Tony Webster via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const roaringForkSlaughterhousePhoto: RouteGalleryPhoto = {
  id: 'roaring-fork-slaughterhouse-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Roaring%20Fork%20River%20in%20Aspen%20%2891197%29a.jpg?width=1600',
  alt: 'The Roaring Fork River in Aspen, Colorado, used as general Slaughterhouse corridor context.',
  caption: 'Roaring Fork River in Aspen corridor context; not a rapid or endpoint image',
  credit: 'Rhododendrites via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
};

const roaringForkBasaltCarbondalePhoto: RouteGalleryPhoto = {
  id: 'roaring-fork-basalt-carbondale-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Roaring%20Fork%20River%20in%20Basalt%2C%20Colorado.JPG?width=1600',
  alt: 'The Roaring Fork River in Basalt, Colorado, along the Basalt-to-Carbondale corridor.',
  caption: 'Roaring Fork River in Basalt corridor context; not a rapid or endpoint image',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const crystalRiverMarbleRedstonePhoto: RouteGalleryPhoto = {
  id: 'crystal-river-marble-redstone-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Crystal%20River%20in%20Gunnison%20County%2C%20Colorado.JPG?width=1600',
  alt: 'The Crystal River flowing downstream from a bridge between Marble and Highway 133 in Colorado.',
  caption: 'Crystal River corridor between Marble and Highway 133',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const roaringForkPinkToBlackPhoto: RouteGalleryPhoto = {
  id: 'roaring-fork-pink-to-black-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Satank%20Bridge%202012.JPG?width=1600',
  alt: 'Satank Bridge over the Roaring Fork River near Carbondale and Glenwood Springs, Colorado.',
  caption: 'Satank Bridge on the lower Roaring Fork corridor; not an endpoint image',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 3.0',
};

const coloradoRiverBigSurPhoto: RouteGalleryPhoto = {
  id: 'colorado-river-big-sur-usgs',
  src: 'https://usgs-nims-images.s3.amazonaws.com/720/CO_Colorado_River_near_Cameo/CO_Colorado_River_near_Cameo_newest.jpg',
  alt: 'The Colorado River near Cameo, Colorado, at USGS streamgage 09095500.',
  caption: 'Colorado River near Cameo corridor context; not a Big Sur wave or endpoint image',
  credit: 'U.S. Geological Survey',
  takenLabel: 'USGS public domain',
};

const coloradoRiverRiverbendCornLakePhoto: RouteGalleryPhoto = {
  id: 'colorado-river-riverbend-corn-lake-usgs',
  src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/thumbnails/image/MarysLoop.jpg',
  alt: 'The Colorado River near Grand Junction, Colorado, in the Grand Valley corridor.',
  caption: 'Colorado River near Grand Junction corridor context; not a Riverbend or Corn Lake endpoint image',
  credit: 'U.S. Geological Survey',
  takenLabel: 'USGS public domain',
};

const coloradoRiverCornLakeRedlandsPhoto: RouteGalleryPhoto = {
  id: 'colorado-river-corn-lake-redlands-usgs',
  src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/thumbnails/image/MarysLoop.jpg',
  alt: 'The Colorado River near Grand Junction, Colorado, in the Grand Valley corridor.',
  caption: 'Colorado River near Grand Junction corridor context; not a Corn Lake or Redlands endpoint image',
  credit: 'U.S. Geological Survey',
  takenLabel: 'USGS public domain',
};

const taylorRiver748PieplantPhoto: RouteGalleryPhoto = {
  id: 'taylor-river-748-pieplant-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Taylor%20River%20%28Colorado%29.JPG?width=1600',
  alt: 'The Taylor River flowing through a scenic Colorado mountain corridor.',
  caption: 'Taylor River corridor context; not a specific rapid or endpoint image',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
};

const eastRiverLowerPhoto: RouteGalleryPhoto = {
  id: 'east-river-lower-usgs-public-domain',
  src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/images/Image2.jpg',
  alt: 'The East River flows through a rocky Colorado mountain channel below Crested Butte.',
  caption: 'East River corridor context from a nearby USGS streamgage image; not a specific endpoint image',
  credit: 'U.S. Geological Survey',
  takenLabel: 'USGS public domain',
};

const gunnisonTownRunPhoto: RouteGalleryPhoto = {
  id: 'gunnison-town-run-usgs-public-domain',
  src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/thumbnails/image/20060427panorama.jpg',
  alt: 'The Gunnison River flows past the Spann Diversion near Gunnison, Colorado.',
  caption: 'Gunnison River corridor context at Spann Diversion; not a specific endpoint image',
  credit: 'U.S. Geological Survey',
  takenLabel: 'USGS public domain',
};

const uwharrieRiverLowWaterBridgePhoto: RouteGalleryPhoto = {
  id: 'uwharrie-river-low-water-bridge-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Coggins%20Bridge-27527.jpg?width=1600',
  alt: 'Coggins Low-water Bridge crosses the Uwharrie River in Montgomery County, North Carolina.',
  caption: 'Coggins Low-water Bridge at the Uwharrie River put-in',
  credit: 'Ken Thomas via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const arkansasGraniteBuenaVistaPhoto: RouteGalleryPhoto = {
  id: 'arkansas-granite-boat-chute-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Granite%20Boat%20Chute%203.JPG?width=1600',
  alt: 'The recreational channel and fish ladder at Granite Boat Chute on the Arkansas River in Colorado.',
  caption: 'Granite Boat Chute on the Upper Arkansas River',
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 4.0',
};

const arkansasBrownsCanyonPhoto: RouteGalleryPhoto = {
  id: 'arkansas-browns-canyon-bridge-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Brown%27s%20Canyon%20Bridge.JPG?width=1600',
  alt: "Brown's Canyon Bridge (Stone Bridge) over the Arkansas River in Colorado.",
  caption: "Brown's Canyon Bridge at the Stone Bridge end of the Arkansas River reach",
  credit: 'Jeffrey Beall via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 3.0',
};

const arkansasSalidaTownPhoto: RouteGalleryPhoto = {
  id: 'arkansas-stone-bridge-salida-usgs',
  src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/thumbnails/image/ArkRiver.jpg',
  alt: 'The Arkansas River flows through Colorado between rocky banks.',
  caption: 'Arkansas River corridor in Colorado',
  credit: 'U.S. Geological Survey',
  takenLabel: 'USGS: public domain',
};

const arkansasRoyalGorgePhoto: RouteGalleryPhoto = {
  id: 'arkansas-royal-gorge-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Arkansas_River_%28Royal_Gorge%29.jpg?width=1600',
  alt: 'The Arkansas River runs through the Royal Gorge in Colorado.',
  caption: 'Arkansas River in the Royal Gorge',
  credit: 'Manfred Kopka via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
};

const puebloWhitewaterParkPhoto: RouteGalleryPhoto = {
  id: 'arkansas-pueblo-whitewater-park-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Whitewater%20Park%20in%20Pueblo%2C%20Colorado%20%2848373397326%29.jpg?width=1600',
  alt: 'Water rushes through the engineered Whitewater Park in downtown Pueblo, Colorado.',
  caption: 'Pueblo Whitewater Park on the Arkansas River',
  credit: 'PEO ACWA via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const bruleRiverMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'brule-river-fall-colors-judge-magney-commons',
  src: '/gallery/brule-river-minnesota/brule-river-fall-colors.jpg',
  alt: 'The Brule River runs over a rocky channel between autumn-colored forest in Judge C. R. Magney State Park.',
  caption: 'Brule River character farther downstream at Judge C. R. Magney State Park',
  credit: 'Tony Webster via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
};

const knifeRiverMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'knife-river-north-shore-scenic-drive-nara',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/North%20Shore%20Scenic%20Drive%20-%20Knife%20River%20-%20NARA%20-%207720698.jpg?width=1600',
  alt: 'The Knife River reflects a bridge and winter trees along Minnesota’s North Shore.',
  caption: 'Knife River along the North Shore Scenic Drive',
  credit: 'Martin Schultz / U.S. Department of Transportation via NARA and Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const bigSuckerCreekMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'north-shore-lake-superior-kayaking-nara',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/North%20Shore%20Scenic%20Drive%20-%20Kayaking%20on%20Lake%20Superior%20-%20NARA%20-%207720688.jpg?width=1600',
  alt: 'Kayakers paddle close to the rocky Minnesota North Shore on Lake Superior.',
  caption: 'Lake Superior paddling context for Big Sucker Creek\'s coastal finish',
  credit: 'Martin Schultz / U.S. Department of Transportation via NARA and Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const pigeonRiverMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'pigeon-river-high-falls-usfws-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/High%20Falls%20on%20the%20Pigeon%20River%20%2853835729912%29.jpg?width=1600',
  alt: 'High Falls pours through the forested Pigeon River gorge at Grand Portage State Park.',
  caption: 'High Falls on the Pigeon River — a mandatory portage on this route',
  credit: 'Courtney Celley / U.S. Fish and Wildlife Service via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const upperPigeonRiverMinnesotaPhoto: RouteGalleryPhoto = {
  ...pigeonRiverMinnesotaPhoto,
  id: 'upper-pigeon-river-downstream-high-falls-usfws-commons',
  alt: 'High Falls pours through the Pigeon River gorge farther downstream at Grand Portage State Park.',
  caption: 'Pigeon River landmark farther downstream from the upper reach',
};

const devilTrackLakeMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'devil-track-lake-superior-national-forest-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/N192Z%20-%20U.S.%20Forest%20Service%20Seaplane%2C%20Superior%20National%20Forest.jpg?width=1600',
  alt: 'A forested shoreline and floatplane on Devil Track Lake near Grand Marais, Minnesota.',
  caption: 'Devil Track Lake at the head of the upper river route',
  credit: 'Tony Webster via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const lowerDevilTrackMinnesotaPhoto: RouteGalleryPhoto = {
  ...devilTrackLakeMinnesotaPhoto,
  id: 'devil-track-lake-upstream-context-commons',
  caption: 'Devil Track Lake upstream from the lower canyon',
};

const cascadeRiverMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'cascade-river-state-park-cascades-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Cascade%20River%20State%20Park%20Cascades.jpg?width=1600',
  alt: 'The Cascade River tumbles over dark bedrock through forest in Cascade River State Park.',
  caption: 'Cascade River character farther downstream in Cascade River State Park',
  credit: 'James B. Bleeker via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
};

const kadunceRegionalMinnesotaPhoto: RouteGalleryPhoto = {
  ...bruleRiverMinnesotaPhoto,
  id: 'kadunce-regional-north-shore-river-context-commons',
  caption: 'Regional North Shore river character at Judge C. R. Magney State Park, east of Kadunce',
};

const poplarRiverMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'poplar-river-tofte-usfs-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/SNF%20Tofte%20FC091713%20poplar%20river%20%289787304395%29.jpg?width=1600',
  alt: 'The Poplar River rushes through a rocky forest channel near Tofte and Lutsen after autumn rain.',
  caption: 'Poplar River during a rain-fed fall flow',
  credit: 'U.S. Forest Service Eastern Region via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const baptismRiverMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'baptism-river-flow-public-domain-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Gfp-minnesota-superior-nationa-forest-baptism-river-flow.jpg?width=1600',
  alt: 'The Baptism River flows over dark rock through dense green forest near a bridge in northeastern Minnesota.',
  caption: 'Baptism River in northeastern Minnesota',
  credit: 'Yinan Chen via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain dedication',
};

const beaverRiverMinnesotaPhoto: RouteGalleryPhoto = {
  id: 'beaver-river-falls-beaver-bay-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Beaver%20River%20Falls%20Near%20Beaver%20Bay%2C%20Minnesota.jpg?width=1600',
  alt: 'The Beaver River cascades over rugged bedrock near Beaver Bay, Minnesota.',
  caption: 'Beaver River falls near Beaver Bay',
  credit: 'Nsteffel via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC0',
};

const monocacyMarylandPhoto: RouteGalleryPhoto = {
  id: 'monocacy-river-maryland-nps',
  src: 'https://www.nps.gov/articles/000/images/Monocacy-monotony-Saki.JPG',
  alt: 'Two paddlers move downstream on the Monocacy River beneath wooded banks in Maryland.',
  caption: 'Monocacy River Water Trail paddling context',
  credit: 'Saki / National Park Service',
  takenLabel: 'National Park Service public-agency image',
};

const potomacMarylandPhoto: RouteGalleryPhoto = {
  id: 'potomac-oldtown-paw-paw-town-creek-aqueduct-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/C%26O%20Canal%20-%20Town%20Creek%20Aqueduct.jpg?width=1600',
  alt: 'The historic Town Creek Aqueduct crosses the C&O Canal corridor beside the Potomac River in Maryland.',
  caption: 'C&O Canal and Potomac River corridor at Town Creek',
  credit: 'Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const patapscoMarylandPhoto: RouteGalleryPhoto = {
  id: 'patapsco-river-woodstock-daniels-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/McKeldin%20Rapids%20-%20Patapsco%20Valley%20State%20Park%20%2852450039317%29.jpg?width=1600',
  alt: 'McKeldin Rapids cascade through Patapsco Valley State Park in Maryland.',
  caption: 'Patapsco Valley State Park river-corridor context near McKeldin',
  credit: 'Andrew Parlette via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const antietamMarylandPhoto: RouteGalleryPhoto = {
  id: 'antietam-creek-burnside-bridge-nps',
  src: 'https://www.nps.gov/common/uploads/cropped_image/primary/87890FF2-AB05-0C9A-85EAC360F73968B9.jpg?mode=crop&quality=90&width=1600',
  alt: 'Burnside Bridge spans Antietam Creek at Antietam National Battlefield in Maryland.',
  caption: 'Burnside Bridge over Antietam Creek',
  credit: 'National Park Service',
  takenLabel: 'National Park Service public-agency image',
};

const marylandPatapscoContextPhoto: RouteGalleryPhoto = {
  ...patapscoMarylandPhoto,
  id: 'maryland-patapsco-river-context',
  alt: 'McKeldin Rapids on the Patapsco River in Maryland.',
  caption: 'Patapsco River in Maryland; same-river or regional context only',
};

const marylandMonocacyContextPhoto: RouteGalleryPhoto = {
  ...monocacyMarylandPhoto,
  id: 'maryland-monocacy-river-context',
  caption: 'Monocacy River corridor in Maryland; regional context only, not the selected reach',
};

const marylandPotomacContextPhoto: RouteGalleryPhoto = {
  ...potomacMarylandPhoto,
  id: 'maryland-potomac-river-context',
  caption: 'Potomac River corridor in Maryland; same-river or regional context only',
};

const marylandPatuxentContextPhoto: RouteGalleryPhoto = {
  id: 'maryland-patuxent-river-usgs-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Patuxent.River.jpg?width=1600',
  alt: 'The Patuxent River near Bowie, Maryland.',
  caption: 'Patuxent River near Bowie; same-river context only',
  credit: 'U.S. Geological Survey via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain USGS',
};

const marylandBlackwaterContextPhoto: RouteGalleryPhoto = {
  id: 'maryland-blackwater-river-usfws-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Photo%20of%20the%20Week%20-%20Blackwater%20River%20%28MD%29%20%289295840422%29.jpg?width=1600',
  alt: 'Blackwater River at Blackwater National Wildlife Refuge in Maryland.',
  caption: 'Blackwater River tidal-marsh corridor; Maryland regional context only',
  credit: 'U.S. Fish and Wildlife Service - Northeast Region via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0 / USFWS source',
};

const marylandPocomokeContextPhoto: RouteGalleryPhoto = {
  id: 'maryland-pocomoke-river-snow-hill-commons',
  src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pocomoke%20River%20at%20Snow%20Hill%20MD2.jpg?width=1600',
  alt: 'The Pocomoke River at Snow Hill, Maryland.',
  caption: 'Pocomoke River at Snow Hill; same-river context only',
  credit: 'Acroterion via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
};

const approvedMarylandContextPhotosByRiverId: Record<string, RouteGalleryPhoto> = {
  'baltimore-blueway-maryland': marylandPatapscoContextPhoto,
  'big-pipe-creek-maryland': marylandMonocacyContextPhoto,
  'little-pipe-creek-maryland': marylandMonocacyContextPhoto,
  'catoctin-creek-maryland': marylandMonocacyContextPhoto,
  'deer-creek-maryland': marylandMonocacyContextPhoto,
  'gunpowder-falls-maryland': marylandPatapscoContextPhoto,
  'conococheague-creek-maryland': marylandPotomacContextPhoto,
  'patuxent-river-maryland': marylandPatuxentContextPhoto,
  'pocomoke-river-maryland': marylandPocomokeContextPhoto,
  'north-branch-potomac-maryland': marylandPotomacContextPhoto,
  'janes-island-water-trails-maryland': marylandBlackwaterContextPhoto,
  'blackwater-river-maryland': marylandBlackwaterContextPhoto,
  'corsica-river-maryland': marylandBlackwaterContextPhoto,
  'kent-island-water-trails-maryland': marylandBlackwaterContextPhoto,
  'tilghman-bay-hundred-water-trails-maryland': marylandBlackwaterContextPhoto,
  'monie-bay-water-trails-maryland': marylandBlackwaterContextPhoto,
  'fishing-bay-water-trails-maryland': marylandBlackwaterContextPhoto,
  'eastern-neck-water-trail-maryland': marylandBlackwaterContextPhoto,
  'marshyhope-creek-water-trail-maryland': marylandBlackwaterContextPhoto,
  'ea-vaughn-water-trail-maryland': marylandBlackwaterContextPhoto,
  'corkers-creek-water-trail-maryland': marylandPocomokeContextPhoto,
  'nassawango-creek-water-trail-maryland': marylandPocomokeContextPhoto,
  'sinepuxent-bay-water-trails-maryland': marylandBlackwaterContextPhoto,
  'point-lookout-water-trails-maryland': marylandBlackwaterContextPhoto,
  'charles-county-water-trails-maryland': marylandPatuxentContextPhoto,
  'calvert-county-water-trails-maryland': marylandPatuxentContextPhoto,
  'st-marys-county-water-trails-maryland': marylandPatuxentContextPhoto,
  'smith-island-water-trails-maryland': marylandBlackwaterContextPhoto,
  'nanticoke-river-water-trail-maryland': marylandBlackwaterContextPhoto,
  'elk-neck-water-trail-maryland': marylandBlackwaterContextPhoto,
  'susquehanna-river-water-trail-maryland': marylandPotomacContextPhoto,
  'anacostia-river-water-trail-maryland': marylandPatuxentContextPhoto,
  'bohemia-river-water-trail-maryland': marylandBlackwaterContextPhoto,
  'chesapeake-bay-environmental-center-water-trails-maryland': marylandBlackwaterContextPhoto,
};

const maineExpansionRouteIds = [
  'penobscot-river-medway-lincoln',
  'penobscot-river-lincoln-passadumkeag',
  'penobscot-river-passadumkeag-milford',
  'penobscot-river-milford-bangor',
  'penobscot-river-bangor-verona',
  'west-branch-penobscot-river-t3r11-t2r10',
  'st-john-river-saint-francis-fort-kent',
  'st-john-river-fort-kent-frenchville',
  'st-john-river-frenchville-madawaska',
  'kennebec-river-solon-norridgewock',
  'kennebec-river-waterville-augusta',
  'kennebec-river-augusta-gardiner',
  'kennebec-river-gardiner-bath',
  'saco-river-brownfield-dayton',
  'saco-river-dayton-biddeford',
  'machias-river-t31md-machias',
  'chamberlain-lake-dacf-remote-loop',
  'chesuncook-lake-t3r12-remote-loop',
  'lake-onawa-difw-access-loop',
  'lake-george-skowhegan-access-loop',
  'webb-lake-dacf-access-loop',
  'kennebec-river-solon-madison',
  'kennebec-river-madison-starks',
  'kennebec-river-starks-skowhegan',
  'kennebec-river-norridgewock-waterville',
  'kennebec-river-waterville-fairfield',
  'kennebec-river-fairfield-sidney',
  'kennebec-river-sidney-augusta',
  'kennebec-river-augusta-hallowell',
  'kennebec-river-hallowell-richmond',
  'kennebec-river-richmond-bath',
  'kennebec-river-bath-phippsburg',
  'kennebec-river-augusta-chelsea',
  'penobscot-river-t3r11-medway',
  'penobscot-river-medway-greenbush',
  'penobscot-river-winn-greenbush',
  'penobscot-river-winn-lincoln',
  'penobscot-river-lincoln-howland',
  'penobscot-river-howland-passadumkeag',
  'penobscot-river-milford-orono',
  'penobscot-river-orono-brewer',
  'penobscot-river-brewer-bangor',
  'penobscot-river-bangor-hampden',
  'penobscot-river-hampden-eddington',
  'penobscot-river-eddington-orrington',
  'androscoggin-river-hanover-mexico',
  'androscoggin-river-mexico-canton',
  'androscoggin-river-canton-turner',
  'androscoggin-river-turner-durham',
  'androscoggin-river-durham-lewiston',
  'androscoggin-river-lewiston-auburn',
  'androscoggin-river-auburn-brunswick',
  'androscoggin-river-brunswick-topsham',
  'androscoggin-river-rumford-hanover',
  'aroostook-river-oxbow-masardis',
  'aroostook-river-masardis-ashland',
  'aroostook-river-ashland-washburn',
  'aroostook-river-washburn-caribou',
  'aroostook-river-caribou-presque-isle',
  'aroostook-river-presque-isle-fort-fairfield',
  'aroostook-river-fort-fairfield-caribou',
  'aroostook-river-masardis-washburn',
  'saco-river-fryeburg-brownfield',
  'saco-river-brownfield-saco',
  'saco-river-saco-biddeford',
  'saco-river-fryeburg-dayton',
  'saint-croix-river-lambert-dyer',
  'saint-croix-river-dyer-baileyville',
  'saint-croix-river-lambert-baileyville',
  'saint-croix-river-calais-robbinston',
  'st-john-river-fort-kent-van-buren',
  'st-john-river-van-buren-madawaska',
  'allagash-river-t15r11-t13r12',
  'moosehead-lake-rockwood-greenville',
  'moosehead-lake-greenville-beaver-cove',
  'moosehead-lake-beaver-cove-t1r14',
  'moosehead-lake-t1r14-days-academy',
  'moosehead-lake-days-academy-big-w',
  'flagstaff-lake-eustis-bigelow',
  'flagstaff-lake-bigelow-dead-river',
  'flagstaff-lake-dead-river-t3r4',
  'flagstaff-lake-t3r4-dead-river',
  'pleasant-river-t18-columbia',
  'pleasant-river-columbia-columbia-falls',
  'pleasant-river-columbia-falls-addison',
  'piscataquis-river-guilford-dover',
  'piscataquis-river-dover-medford',
  'piscataquis-river-medford-howland',
  'sebec-lake-dover-sebec',
] as const;

const maineDacfImage = (id: string, imageNumber: number, alt: string, caption: string): RouteGalleryPhoto => ({
  id,
  src: `https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/${imageNumber}.jpg`,
  alt,
  caption,
  credit: 'Maine Department of Agriculture, Conservation and Forestry',
  takenLabel: 'Official Maine state image; exact reach not claimed',
});

const maineFwsImage = (id: string, src: string, alt: string, caption: string, credit: string): RouteGalleryPhoto => ({
  id,
  src,
  alt,
  caption,
  credit,
  takenLabel: 'U.S. Fish and Wildlife Service image; public domain; exact route not claimed',
});

const maineStreamFwsPhoto = maineFwsImage(
  'maine-fws-stream-context',
  'https://www.fws.gov/sites/default/files/banner_images/2021-01/maine%20FWCO%201_0.jpg',
  'A Maine stream corridor bordered by forest.',
  'Maine stream context; exact route not claimed',
  'Scott Craig / U.S. Fish and Wildlife Service',
);
const sandyRiverFwsPhoto = maineFwsImage(
  'sandy-river-maine-fws',
  'https://www.fws.gov/sites/default/files/banner_images/2021-08/Sandy%20River%20Maine.JPG',
  'The Sandy River flows through a forested Maine corridor.',
  'Sandy River in Phillips, Maine; western Maine context for paddling routes',
  'Nicole Pauley / U.S. Fish and Wildlife Service',
);
const greatWorksPenobscotFwsPhoto = maineFwsImage(
  'great-works-dam-penobscot-fws',
  'https://www.fws.gov/sites/default/files/2022-11/Great%20Works%20Dam%20Penobscot.jpeg',
  'Great Works Dam on the Penobscot River in Old Town, Maine.',
  'Penobscot River dam-removal context near Old Town; exact reach not claimed',
  'U.S. Fish and Wildlife Service',
);
const kennebecMouthFwsPhoto = maineFwsImage(
  'kennebec-mouth-fws',
  'https://www.fws.gov/sites/default/files/2021-09/IMG_1159_1.JPG',
  'The mouth of the Kennebec River viewed from Pond Island, Maine.',
  'Lower Kennebec and tidal-transition context; exact route not claimed',
  'U.S. Fish and Wildlife Service',
);
const lockwoodKennebecFwsPhoto = maineFwsImage(
  'lockwood-dam-kennebec-fws',
  'https://www.fws.gov/sites/default/files/2021-09/lockwood-dam-over-kennebec-river-maine.jpg',
  'Lockwood Dam and the Kennebec River between Waterville and Winslow, Maine.',
  'Kennebec River hydroelectric-structure context; exact route not claimed',
  'Patrick Dockens / U.S. Fish and Wildlife Service',
);
const stJohnsRiverFwsPhoto = maineFwsImage(
  'st-johns-river-maine-fws',
  'https://www.fws.gov/sites/default/files/styles/max_650x650/public/2023-09/st-john-river-meagan-racey-usfws.png?itok=jGVZABGE',
  'The St. John River flows through a forested Maine corridor.',
  'St. John River in Maine; same-waterway context, exact reach not claimed',
  'Meagan Racey / U.S. Fish and Wildlife Service',
);
const meduxnekeagRiverFwsPhoto = maineFwsImage(
  'meduxnekeag-river-maine-fws',
  'https://www.fws.gov/sites/default/files/styles/max_650x650/public/2022-08/Meduxnekeag%20river_Zintkala%20Eiring_USFWS.jpg?itok=uiOtefmx',
  'The Meduxnekeag River flows through a forested northern Maine corridor.',
  'Meduxnekeag River in Maine; northern Maine freshwater context',
  'Zintkala Eiring / U.S. Fish and Wildlife Service',
);
const alamoosookLakeFwsPhoto = maineFwsImage(
  'alamoosook-lake-maine-fws',
  'https://www.fws.gov/sites/default/files/styles/max_650x650/public/2021-09/maine-field-office-on-alamoosook-lake1_0.jpg?itok=Dumk8Him',
  'Alamoosook Lake and Great Pond Mountain in East Orland, Maine.',
  'Alamoosook Lake and Great Pond Mountain; Maine lake context, exact route not claimed',
  'Nicole Pauley / U.S. Fish and Wildlife Service',
);

const maineRiverContextPhotos = [
  maineStreamFwsPhoto,
  maineDacfImage('maine-dacf-river-context-1', 1, 'A forested Maine freshwater corridor with rocky shoreline.', 'Maine DACF freshwater corridor context; exact reach not claimed'),
  maineDacfImage('maine-dacf-river-context-2', 2, 'A narrow Maine waterway bordered by dense forest.', 'Maine DACF wooded-waterway context; exact reach not claimed'),
  maineDacfImage('maine-dacf-river-context-7', 7, 'A rocky Maine freshwater shoreline framed by autumn forest.', 'Maine DACF open-water and shoreline context; exact reach not claimed'),
  sandyRiverFwsPhoto,
];

// Rights-cleared state context is the last non-placeholder fallback when a
// route has no route-, river-, or watershed-specific image. Captions explicitly
// identify these as context rather than endpoint or current-conditions photos.
const approvedStateContextPhotos: Record<string, RouteGalleryPhoto> = {
  Arkansas: {
    id: 'arkansas-state-paddling-context',
    src: '/gallery/cossatot-river-ed-banks-highway-278/cossatot-river-usace.jpg',
    alt: 'A rocky, wooded Arkansas river corridor with clear moving water.',
    caption: 'Arkansas river corridor context; not this route or current conditions',
    credit: 'Jamie Camp / U.S. Army Corps of Engineers via Wikimedia Commons',
    takenLabel: 'USACE asset: public domain; regional context only',
  },
  Illinois: {
    id: 'illinois-state-paddling-context',
    src: '/gallery/vermilion-river-lowell-oglesby/vermilion-river-pontiac.jpg',
    alt: 'A wooded Illinois riverbank with calm moving water.',
    caption: 'Illinois river corridor context; not this route or current conditions',
    credit: 'Guyute82 via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0; regional context only',
  },
  Indiana: {
    id: 'indiana-state-paddling-context',
    src: '/gallery/west-fork-white-river-canoe-country-edgewater/white-river-kayaking-indianapolis.jpg',
    alt: 'Paddlers on an Indiana river corridor.',
    caption: 'Indiana river corridor context; not this route or current conditions',
    credit: "City of Indianapolis Mayor's Office via Wikimedia Commons",
    takenLabel: 'Wikimedia Commons: CC0; regional context only',
  },
  Kentucky: {
    id: 'kentucky-state-paddling-context',
    src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
    alt: 'A wooded Kentucky creek corridor with shallow moving water.',
    caption: 'Kentucky river corridor context; not this route or current conditions',
    credit: 'Bpluke01 via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0; regional context only',
  },
  Michigan: {
    id: 'michigan-state-paddling-context',
    src: '/gallery/clinton-river-budd-shadyside/clinton-river-macomb-county.jpg',
    alt: 'A wooded Michigan river corridor.',
    caption: 'Michigan river corridor context; not this route or current conditions',
    credit: 'Local hero via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain; regional context only',
  },
  Missouri: {
    id: 'missouri-state-paddling-context',
    src: '/gallery/james-river-shelvin-rock-hooten-town/james-river-springfield.jpg',
    alt: 'A wooded southwest Missouri river corridor with shallow water.',
    caption: 'Missouri river corridor context; not this route or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page; regional context only',
  },
  'North Dakota': {
    id: 'north-dakota-state-paddling-context',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/IMG_1243.jpg',
    alt: 'The Sheyenne River meanders through a North Dakota prairie corridor.',
    caption: 'North Dakota river corridor context; not this route or current conditions',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain; regional context only',
  },
  Ohio: {
    id: 'ohio-state-paddling-context',
    src: '/gallery/little-miami-river-rogers-ballpark-carl-rahe/little-miami-river-loveland-commons.webp',
    alt: 'Paddlers move through a wooded Ohio river corridor.',
    caption: 'Ohio river corridor context; not this route or current conditions',
    credit: 'AndyHemmerCincinnati via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0; regional context only',
  },
  Oklahoma: {
    id: 'oklahoma-state-paddling-context',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/images/USGS07196320_20200725_131504.jpg',
    alt: 'Paddlers float the Illinois River near Moodys, Oklahoma.',
    caption: 'Oklahoma river corridor context; not this route or current conditions',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain; regional context only',
  },
  Texas: {
    id: 'texas-state-paddling-context',
    src: '/gallery/village-creek-fm418-sh327/village-creek-near-silsbee.webp',
    alt: 'A sandy, wooded southeast Texas river corridor.',
    caption: 'Texas river corridor context; not this route or current conditions',
    credit: 'Jill Carlson via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0; regional context only',
  },
  Utah: {
    id: 'utah-state-paddling-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Colorado%20Recreational%20River%2C%20Colorado%2C%20Utah%20%2835842291953%29.jpg?width=1600',
    alt: 'A broad western river corridor in the Colorado-Utah region.',
    caption: 'Utah-region river corridor context; not this route or current conditions',
    credit: 'Bob Wick / Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0; regional context only',
  },
  'West Virginia': greenbrierRiverWestVirginiaPhoto,
  Wisconsin: {
    id: 'wisconsin-state-paddling-context',
    src: '/gallery/wisconsin-river-sauk-city-arena/wisconsin-river-ferry-bluff.jpg',
    alt: 'The Wisconsin River winds through a broad sandy valley.',
    caption: 'Wisconsin river corridor context; not this route or current conditions',
    credit: 'Gripper via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0; regional context only',
  },
  Alabama: {
    id: 'alabama-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/1/1a/The_Cahaba_River_%285687576458%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'The Cahaba River moves through a wooded Alabama corridor.',
    caption: 'Alabama river corridor context; not this route or current conditions',
    credit: 'Garry Tucker / U.S. Fish and Wildlife Service Southeast Region via Wikimedia Commons',
    takenLabel: 'Public domain; regional context only',
  },
  Arizona: {
    id: 'arizona-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/5/52/Verde_River-Arizona.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'The Verde River runs through an Arizona canyon corridor.',
    caption: 'Arizona river corridor context; not this route or current conditions',
    credit: 'Jennifer Horn via Wikimedia Commons',
    takenLabel: 'Public domain; regional context only',
  },
  California: {
    id: 'california-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/7/71/American_River%2C_Folsom_prison%2C_1890s%2C_before_1899%2C_scene_of_1893_prison_break_attempt.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'A historic view of the American River near Folsom, California.',
    caption: 'American River historical context; not this route or current conditions',
    credit: 'Wikimedia Commons collection',
    takenLabel: 'Public domain; historical regional context only',
  },
  Connecticut: {
    id: 'connecticut-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/c/cb/Farmington_River_Trail_bridge_over_the_Farmington_River%2C_Collinsville_CT.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'The Farmington River passes beneath a trail bridge in Connecticut.',
    caption: 'Connecticut river corridor context; not this route or current conditions',
    credit: 'John Phelan via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0; regional context only',
  },
  Florida: {
    id: 'florida-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/7/76/Suwannee_River.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'The Suwannee River flows through a shaded Florida corridor.',
    caption: 'Florida river corridor context; not this route or current conditions',
    credit: 'U.S. Geological Survey via Wikimedia Commons',
    takenLabel: 'Public domain; regional context only',
  },
  Louisiana: {
    id: 'louisiana-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/f/f0/Bogue_Chitto_River.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'The Bogue Chitto River winds through a wooded Louisiana corridor.',
    caption: 'Louisiana river corridor context; not this route or current conditions',
    credit: 'mcandrus via Wikimedia Commons',
    takenLabel: 'CC BY 2.0; regional context only',
  },
  Massachusetts: {
    id: 'massachusetts-state-paddling-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Deerfield_River_Valley.jpg?width=1600',
    alt: 'The Deerfield River winds through a forested valley in western Massachusetts.',
    caption: 'Deerfield River valley near Charlemont; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  Mississippi: {
    id: 'mississippi-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/f/f8/Black_Creek_MS.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'Black Creek passes through a forested Mississippi corridor.',
    caption: 'Mississippi river corridor context; not this route or current conditions',
    credit: 'National Wild and Scenic Rivers System via Wikimedia Commons',
    takenLabel: 'Public domain; regional context only',
  },
  Montana: {
    id: 'montana-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/9/9e/Fall_Clark_Fork.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'The Clark Fork moves through a broad Montana valley in fall.',
    caption: 'Montana river corridor context; not this route or current conditions',
    credit: 'Sooter via Wikimedia Commons',
    takenLabel: 'CC BY-SA 3.0; regional context only',
  },
  Nevada: {
    id: 'nevada-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/f/f9/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original',
    alt: 'The Truckee River passes through a high-desert Nevada corridor.',
    caption: 'Nevada river corridor context; not this route or current conditions',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'CC BY-SA 2.0; regional context only',
  },
  'New Hampshire': {
    id: 'new-hampshire-state-paddling-context',
    src: 'https://cdn10.picryl.com/photo/2013/12/31/kancamagus-scenic-byway-pemigewasset-river-9f62ff-1024.jpg',
    alt: 'The Pemigewasset River runs through a forested New Hampshire valley.',
    caption: 'New Hampshire river corridor context; not this route or current conditions',
    credit: 'Dennis Adams via PICRYL',
    takenLabel: 'Public domain; regional context only',
  },
  'New Mexico': {
    id: 'new-mexico-state-paddling-context',
    src: 'https://assets.simpleviewinc.com/simpleview/image/upload/c_fill%2Ch_899%2Cq_75%2Cw_1200/v1/clients/newmexico/john_dunn_bridge_b96ad920-e755-412e-832f-058f144c0e3b.jpg',
    alt: 'The Rio Grande passes beneath a historic bridge in New Mexico.',
    caption: 'New Mexico river corridor context; not this route or current conditions',
    credit: 'New Mexico Tourism Department',
    takenLabel: 'Official tourism source; regional context only',
  },
  Oregon: {
    id: 'oregon-state-paddling-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/4/4f/Willamette_River_at_Molalla_SP_eb.jpg',
    alt: 'The Willamette River flows through a wooded Oregon corridor.',
    caption: 'Oregon river corridor context; not this route or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page; regional context only',
  },
  'Rhode Island': {
    id: 'rhode-island-state-paddling-context',
    src: 'https://www.weather.gov/images/nerfc/gallery/005_Blackstone_at_Pawtucket_Looking_Upstream_061108.jpg',
    alt: 'The Blackstone River flows through Pawtucket, Rhode Island.',
    caption: 'Rhode Island river corridor context; not this route or current conditions',
    credit: 'National Weather Service',
    takenLabel: 'U.S. government source; regional context only',
  },
  'South Carolina': {
    id: 'south-carolina-state-paddling-context',
    src: 'https://www.vainglory.com/saluda_river/images/images/DSCN0960.jpg',
    alt: 'The Saluda River moves through a wooded South Carolina corridor.',
    caption: 'South Carolina river corridor context; not this route or current conditions',
    credit: 'Saluda River archive',
    takenLabel: 'Attributed regional context image; exact reach and current conditions not claimed',
  },
  Vermont: {
    id: 'vermont-state-paddling-context',
    src: 'https://blog.uvm.edu/georgiaburrichterphenologyproject/files/2020/10/cropped-07F423A9-71F1-44B9-96D9-A292CD801160-E1EF2FB5-6C61-48C1-9B37-722CC95F3309-scaled-1.jpg',
    alt: 'The Winooski River passes through a green Vermont corridor.',
    caption: 'Vermont river corridor context; not this route or current conditions',
    credit: 'University of Vermont field archive',
    takenLabel: 'Attributed educational source; regional context only',
  },
  Washington: {
    id: 'washington-state-paddling-context',
    src: 'https://www.climate.gov/sites/default/files/yakima-autumn-610.jpg',
    alt: 'The Yakima River runs through a broad Washington valley in autumn.',
    caption: 'Washington river corridor context; not this route or current conditions',
    credit: 'NOAA Climate.gov',
    takenLabel: 'U.S. government source; regional context only',
  },
};

const maineLakeContextPhotos = [
  alamoosookLakeFwsPhoto,
  maineDacfImage('maine-dacf-lake-context-3', 3, 'A broad Maine lake with forested shores and distant mountains.', 'Maine DACF lake and wilderness context; exact lake and reach not claimed'),
  maineDacfImage('maine-dacf-lake-context-4', 4, 'Open water and a forested shoreline on a Maine lake.', 'Maine DACF lake context; exact lake and reach not claimed'),
  maineDacfImage('maine-dacf-lake-context-7', 7, 'A rocky Maine lake shoreline framed by autumn forest.', 'Maine DACF lake-shoreline context; exact lake and reach not claimed'),
];

const maineWhitewaterContextPhotos = [
  maineDacfImage('maine-dacf-whitewater-context-1', 1, 'A forested Maine freshwater corridor with rocky shoreline.', 'Maine DACF moving-water context; exact reach not claimed'),
  maineDacfImage('maine-dacf-whitewater-context-5', 5, 'Whitewater moves through a rocky Maine wilderness channel.', 'Maine DACF whitewater context; exact reach not claimed'),
  maineDacfImage('maine-dacf-whitewater-context-6', 6, 'A rocky rapid and waterfall in a Maine wilderness setting.', 'Maine DACF whitewater context; exact reach not claimed'),
  maineDacfImage('maine-dacf-whitewater-context-8', 8, 'A Maine waterfall and rapid framed by forest.', 'Maine DACF whitewater context; exact reach not claimed'),
];

const mainePhotosForSlug = (slug: string): RouteGalleryPhoto[] => {
  if (slug === 'st-john-river-fort-kent-van-buren') {
    return [stJohnsRiverFwsPhoto];
  }
  if (slug === 'aroostook-river-oxbow-masardis') {
    return [meduxnekeagRiverFwsPhoto];
  }
  if (slug === 'penobscot-river-orono-brewer') {
    return [greatWorksPenobscotFwsPhoto];
  }
  if (slug === 'kennebec-river-waterville-augusta') {
    return [lockwoodKennebecFwsPhoto];
  }
  if (slug === 'kennebec-river-gardiner-bath') {
    return [kennebecMouthFwsPhoto];
  }
  if (slug === 'west-branch-penobscot-river-t3r11-t2r10') {
    return [maineDacfImage('maine-dacf-whitewater-context-6', 6, 'A rocky rapid and waterfall in a Maine wilderness setting.', 'Maine DACF whitewater context; exact reach not claimed')];
  }
  if (slug === 'allagash-river-t15r11-t13r12') {
    return [maineDacfImage('maine-dacf-whitewater-context-8', 8, 'A Maine waterfall and rapid framed by forest.', 'Maine DACF whitewater context; exact reach not claimed')];
  }
  if (slug === 'penobscot-river-t3r11-medway') {
    return [maineDacfImage('maine-dacf-whitewater-context-5', 5, 'Whitewater moves through a rocky Maine wilderness channel.', 'Maine DACF whitewater context; exact reach not claimed')];
  }
  if (/^(moosehead-lake|flagstaff-lake|chamberlain-lake|chesuncook-lake|lake-onawa|lake-george|webb-lake)/.test(slug)) {
    return maineLakeContextPhotos;
  }
  if (/^(allagash-river|west-branch-penobscot-river)/.test(slug)) {
    return maineWhitewaterContextPhotos;
  }
  return maineRiverContextPhotos;
};

const maineExpansionPhotosBySlug: Record<string, RouteGalleryPhoto[]> = Object.fromEntries(
  maineExpansionRouteIds.map((slug) => [slug, mainePhotosForSlug(slug)]),
);

const allagashRiverDacfContextMetadata = {
  alt: 'The Allagash River winds through a forested wilderness corridor in Maine.',
  caption: 'Allagash River; Maine DACF same-river context',
  credit: 'Maine Department of Agriculture, Conservation and Forestry',
  takenLabel: 'Official Maine state image; exact reach not claimed',
};

const sacoRiverMaineContextMetadata = {
  alt: 'A forested river corridor in Maine.',
  caption: 'Maine DACF river corridor regional context; not the Saco reach',
  credit: 'Maine Department of Agriculture, Conservation and Forestry',
  takenLabel: 'Official Maine state image; exact reach not claimed',
};

const androscogginRiverUsgsFallMetadata = {
  alt: 'The Androscoggin River in Maine winding through a forested corridor in autumn.',
  caption: 'Androscoggin River; same-river context',
  credit: 'U.S. Geological Survey',
  takenLabel: 'Official USGS image; exact reach not claimed',
};

const christinaRiverWilmingtonCommonsMetadata = {
  alt: 'The Christina River in Wilmington, Delaware.',
  caption: 'Christina River in Wilmington; same-river urban context',
  credit: 'Tim Kiser via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.5',
};

const skunkRiverIowaCommonsMetadata = {
  alt: 'The Skunk River flows between wooded banks with exposed roots and late-season leaves along the water.',
  caption: 'Skunk River corridor in Iowa',
  credit: 'Ken Lund via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
};

const middleRiverIowaUpstreamCommonsMetadata = {
  alt: 'The Middle River runs between wooded banks with a low gravel bar and overhanging trees.',
  caption: 'Middle River in Iowa',
  credit: 'Tim Kiser via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.5',
};

const upperIowaRiverNewAlbinCommonsMetadata = {
  alt: 'An aerial view looks down at the Upper Iowa River winding between wooded bluffs and farm fields.',
  caption: 'Upper Iowa River bluff-country corridor',
  credit: 'Wikideas1 via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC0',
};

const elkaderKeystoneBridgeLocMetadata = {
  alt: 'Elkader Keystone Bridge crosses the Turkey River with stone arches, town buildings, and riverbank trees in view.',
  caption: 'Turkey River at Elkader Keystone Bridge',
  credit: 'HAER via Library of Congress',
  takenLabel: 'Library of Congress: no known restrictions',
};

const booneRiverIowaCommonsMetadata = {
  alt: 'The Boone River bends below a wooded bank near Albright canoe access in Hamilton County, Iowa.',
  caption: 'Boone River near Albright canoe access',
  credit: 'Tim Kiser via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.5',
};

const bigForkBoatLaunchSameRiverCommonsMetadata = {
  alt: 'A grassy Big Fork River boat launch slopes down toward a narrow river channel under a bright summer sky.',
  caption: 'Big Fork River boat-launch context farther south in Bigfork',
  credit: 'Tony Webster via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
};

const littleForkRiverCookRapidsDplaMetadata = {
  alt: 'The Little Fork River tumbles through a rocky rapid below tree-lined banks near Cook, Minnesota.',
  caption: 'Little Fork River below the rapids near Cook',
  credit: 'Minnesota State University Moorhead via DPLA/Wikimedia Commons',
  takenLabel: 'Public domain',
};

const littleBeaverCreekOhioRiverWaterTrailCommonsMetadata = {
  alt: 'Kayakers paddle the Little Beaver Creek corridor near Ohioville with wooded banks and gentle current under a bright sky.',
  caption: 'Little Beaver Creek corridor near Ohioville',
  credit: 'Dr. Vincent Troia via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
};

const redLakeRiverRedLakeFallsKiddleMetadata = {
  alt: 'The Red Lake River reflects a railroad bridge, green banks, and cloudy sky in calm water.',
  caption: 'Red Lake River at Red Lake Falls',
  credit: 'Chitrapa / Peter Rimar via Kiddle',
  takenLabel: 'Kiddle image: CC BY-SA 4.0',
};

const saukRiverSartellCommonsMetadata = {
  alt: 'The Sauk River winds through a wooded winter corridor with ice along the banks and bright clouds overhead.',
  caption: 'Sauk River near Sartell',
  credit: 'Tony Webster via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
};

const minnesotaRiverValleyRefugeMetadata = {
  alt: 'Brown marsh grasses and calm water fill a broad river-edge wetland below a wooded bluff.',
  caption: 'Lower Minnesota River valley wetland scene',
  credit: 'Debbie Koenigs/USFWS',
  takenLabel: 'USFWS asset: public domain',
};

const medervilleBridgeVolgaRiverLocMetadata = {
  alt: 'The Mederville Bridge spans the Volga River from a river-edge view, with wooded banks around the crossing.',
  caption: 'Volga River at Mederville Bridge',
  credit: 'Bruce A. Harms / HAER via Library of Congress',
  takenLabel: 'Library of Congress: no known restrictions',
};

const shiawasseeRiverPaddleCommonsMetadata = {
  alt: 'A paddler moves through a snowy Shiawassee River corridor near Holly, Michigan.',
  caption: 'Shiawassee River paddle near Holly',
  credit: 'Willi H2O via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const kansasRiverLawrenceCommonsMetadata = {
  alt: 'An aerial view shows the Kansas River curving past Lawrence with broad sandbars, wooded banks, and city bridges in the distance.',
  caption: 'Kansas River at Lawrence',
  credit: 'Dicklyon via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
};

const kansasRiverKansasCityCommonsMetadata = {
  alt: 'The Kansas River flows through Kansas City with exposed sand and a low bridge crossing the wide channel.',
  caption: 'Kansas River near Kansas City',
  credit: 'James St. John via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const jacksForkUpperCommonsMetadata = {
  alt: 'The Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
  caption: 'Jacks Fork River corridor',
  credit: 'Chris M Morris via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 2.0',
};

const ozarkRiverwaysCanoeingNpsMetadata = {
  alt: 'Visitors paddle canoes through a wooded Ozark National Scenic Riverways corridor.',
  caption: 'Canoeing in Ozark National Scenic Riverways',
  credit: 'Cecil W. Stoughton/NPS History Collection via Wikimedia Commons',
  takenLabel: 'NPS asset: public domain',
};

const elevenPointRiverMissouriCommonsMetadata = {
  alt: 'A canoe rests beside the clear Eleven Point River with wooded Ozark banks rising behind the channel.',
  caption: 'Eleven Point River in Missouri',
  credit: 'Charlie Llewellin via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
};

const meramecRiverOnondagaCommonsMetadata = {
  alt: 'The Meramec River runs past Onondaga Cave State Park with wooded banks and low gravel edges.',
  caption: 'Meramec River near Onondaga Cave State Park',
  credit: 'Kbh3rd via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
};

const bigPineyRiverMo17CommonsMetadata = {
  alt: 'The Big Piney River flows through a green Missouri corridor with wooded banks and a shallow gravel edge.',
  caption: 'Big Piney River in Missouri',
  credit: 'Inklein via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
};

const upperNorthForkBridgeCommonsMetadata = {
  alt: 'A county road bridge crosses the narrow upper North Fork River between wooded banks.',
  caption: 'Upper North Fork River bridge',
  credit: 'Vsmith via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
};

const meramecValleyParkCommonsMetadata = {
  alt: 'The Meramec River bends below a wooded bank in Missouri under a broad summer sky.',
  caption: 'Meramec River in Missouri',
  credit: 'JDMcGreg via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
};

const jamesRiverSpringfieldCommonsMetadata = {
  alt: 'The James River flows past a wooded bank in southwest Missouri with shallow water near the shore.',
  caption: 'James River in southwest Missouri',
  credit: 'Cold417 via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
};

const clintonRiverMacombCountyCommonsMetadata = {
  alt: 'The Clinton River flows past wooded banks in Macomb County, Michigan.',
  caption: 'Clinton River in Macomb County',
  credit: 'Local hero via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const gasconadeRiverUsgsMetadata = {
  alt: 'The Gasconade River runs high near Hazelgreen, Missouri, beside a bridge and wooded riverbank.',
  caption: 'Gasconade River near Hazelgreen',
  credit: 'Larry D. Buschmann/USGS',
  takenLabel: 'USGS asset: public domain',
};

const floydsForkApril2024CommonsMetadata = {
  alt: 'Floyds Fork flows through a spring-green Kentucky creek corridor with wooded banks and shallow current.',
  caption: 'Floyds Fork in Kentucky',
  credit: 'Bpluke01 via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
};

const southForkKentuckyRiverBronnerBendCommonsMetadata = {
  alt: 'A historical view shows the South Fork Kentucky River running past rocky shoals and wooded banks near Bronner Bend.',
  caption: 'South Fork Kentucky River near Bronner Bend Shoals',
  credit: 'Ernest Danglade via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: public domain',
};

const levisaForkPikevilleCommonsMetadata = {
  alt: 'The Levisa Fork flows past Pikeville, Kentucky, with a broad river channel and wooded slopes nearby.',
  caption: 'Levisa Fork in Pikeville',
  credit: 'FatCat96 via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC0',
};

const bigSouthForkLeatherwoodFordCommonsMetadata = {
  alt: 'The Big South Fork flows through a wooded gorge corridor with clear green water and rocky banks.',
  caption: 'Big South Fork corridor',
  credit: 'Brian Stansberry via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 3.0',
};

const tradewaterRiverCommonsMetadata = {
  alt: 'The Tradewater River flows through a broad wooded Kentucky river corridor under summer light.',
  caption: 'Tradewater River near Dawson Springs',
  credit: 'Jomegat via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
};

const pigeonRiverHartfordCommonsMetadata = {
  alt: 'The Pigeon River runs through Hartford, Tennessee, with forested banks and whitewater current below the road.',
  caption: 'Pigeon River at Hartford',
  credit: 'Brian Stansberry via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY 3.0',
};

const phelpsMillOtterTailRiverCommonsMetadata = {
  alt: 'The Otter Tail River flows past the historic Phelps Mill under fall trees.',
  caption: 'Otter Tail River at Phelps Mill',
  credit: 'Tony Webster via Wikimedia Commons',
  takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
};

const schroonRiverSchroonLakeUsgsContextMetadata = {
  alt: 'Schroon River at Riverbank in Warren County, New York.',
  caption: 'Schroon River downstream context',
  credit: 'U.S. Geological Survey',
  takenLabel: 'USGS same-river proxy station context photo',
};

const catawbaRiverLandsfordCanalCommonsMetadata = {
  alt: 'Catawba River at Landsford Canal State Park in South Carolina, with shallow rocky shoals and wooded banks.',
  caption: 'Catawba River at Landsford Canal State Park; same-river corridor context',
  credit: 'Wikimedia Commons',
  takenLabel: 'Wikimedia Commons; license and attribution retained on source page',
};

const sanJuanRiverFarmingtonAccessCommonsMetadata = {
  alt: 'The San Juan River below Navajo Dam in New Mexico, about 40 river miles upstream of the Farmington access chain.',
  caption: 'San Juan River near Navajo Dam; same-river context well upstream of this Farmington section, not an endpoint or current-conditions photo',
  credit: 'Phil Slattery via Wikimedia Commons',
  takenLabel: 'CC BY-SA 4.0; source page and license linked in image sourcing records',
};

const animasRiverCedarHillCommonsMetadata = {
  alt: 'Aerial view of the Animas River near Cedar Hill, New Mexico.',
  caption: 'Animas River corridor near Cedar Hill, upstream of this trip’s launch; not a current-conditions photo.',
  credit: 'Dicklyon via Wikimedia Commons',
  takenLabel: 'CC BY-SA 4.0; local source copy',
};

const approvedRoutePhotosBySlug: Record<string, RouteGalleryPhoto[]> = {
  'west-canada-creek-partridge-hill-route-28-overlook': [
    {
      id: 'west-canada-creek-partridge-hill-route-28-overlook-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01346000.jpg',
      alt: 'West Canada Creek at the USGS Kast Bridge monitoring station in New York.',
      caption: 'West Canada Creek at Kast Bridge; same-river gauge context for the upper reach',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain',
    },
  ],
  ...maineExpansionPhotosBySlug,
  'allagash-river-churchill-dam-umsaskis': [{
    id: 'allagash-river-dacf-context',
    src: 'https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/1.jpg',
    ...allagashRiverDacfContextMetadata,
  }],
  'allagash-river-michaud-farm-allagash-falls': [{
    id: 'allagash-river-dacf-context-lower',
    src: 'https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/1.jpg',
    ...allagashRiverDacfContextMetadata,
  }],
  'allagash-river-allagash-falls-twin-brook': [{
    id: 'allagash-river-dacf-context-village',
    src: 'https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/1.jpg',
    ...allagashRiverDacfContextMetadata,
  }],
  'saco-river-fryeburg-route-302-route-160': [{
    id: 'saco-river-maine-context',
    src: 'https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/1.jpg',
    ...sacoRiverMaineContextMetadata,
  }],
  'saco-river-route-160-brownfield': [{
    id: 'saco-river-maine-context-lower',
    src: 'https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/1.jpg',
    ...sacoRiverMaineContextMetadata,
  }],
  'androscoggin-river-hanover-bethel': [{
    id: 'androscoggin-river-usgs-fall',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/styles/full_width/public/thumbnails/image/RiverPHOTO_web.jpg?itok=rBBzFvFf',
    ...androscogginRiverUsgsFallMetadata,
  }],
  'androscoggin-river-mexico-rumford': [{
    id: 'androscoggin-river-usgs-fall-rumford',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/styles/full_width/public/thumbnails/image/RiverPHOTO_web.jpg?itok=rBBzFvFf',
    ...androscogginRiverUsgsFallMetadata,
  }],
  'kennebec-river-skowhegan-norridgewock': [{
    id: 'kennebec-river-maine-context',
    src: 'https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/1.jpg',
    alt: 'A forested river corridor in Maine.',
    caption: 'Maine DACF river corridor regional context; not the Kennebec reach',
    credit: 'Maine Department of Agriculture, Conservation and Forestry',
    takenLabel: 'Official Maine state image; exact reach not claimed',
  }],
  'presumpscot-river-gorham-falmouth': [{
    id: 'presumpscot-river-maine-context',
    src: 'https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/1.jpg',
    alt: 'A forested river corridor in Maine.',
    caption: 'Maine DACF river corridor regional context; not the Presumpscot reach',
    credit: 'Maine Department of Agriculture, Conservation and Forestry',
    takenLabel: 'Official Maine state image; exact reach not claimed',
  }],
  'saint-croix-river-baileyville-calais': [{
    id: 'saint-croix-river-maine-context',
    src: 'https://www.fws.gov/sites/default/files/2022-06/st.%20croix%20river_keith%20ramos%20_usfws.jpg',
    alt: 'The Saint Croix River in Maine flowing through a forested corridor.',
    caption: 'Saint Croix River; same-river context',
    credit: 'Keith Ramos / U.S. Fish and Wildlife Service',
    takenLabel: 'Official USFWS image; exact reach not claimed',
  }],
  'aroostook-river-washburn-fort-fairfield': [{
    id: 'aroostook-river-maine-context',
    src: 'https://www.maine.gov/dacf/parks/publications_maps/AWWBroc/Images/1.jpg',
    alt: 'A forested river corridor in Maine.',
    caption: 'Maine DACF river corridor regional context; not the Aroostook reach',
    credit: 'Maine Department of Agriculture, Conservation and Forestry',
    takenLabel: 'Official Maine state image; exact reach not claimed',
  }],
  'chattahoochee-river-ga115-duncan-bridge': [{
    id: 'chattahoochee-river-upper-hooch-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chattahoochee.jpg?width=1600',
    alt: 'The Chattahoochee River flowing through Georgia.',
    caption: 'Chattahoochee River; same-river Upper Hooch corridor context',
    credit: 'Mike Gonzalez via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  }],
  'chattahoochee-river-powers-island-paces-mill': [{
    id: 'chattahoochee-river-atlanta-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chattahoochee.jpg?width=1600',
    alt: 'The Chattahoochee River flowing through Georgia.',
    caption: 'Chattahoochee River; same-river Atlanta corridor context',
    credit: 'Mike Gonzalez via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  }],
  'chattahoochee-river-columbus-whitewater-park': [{
    id: 'chattahoochee-river-atlanta-commons-columbus',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chattahoochee.jpg?width=1600',
    alt: 'The Chattahoochee River flowing through Georgia.',
    caption: 'Chattahoochee River; same-river Columbus corridor context',
    credit: 'Mike Gonzalez via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  }],
  'broad-river-us281-us172': [{
    id: 'broad-river-georgia-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/South_Fork_Broad_River%2C_GA%2C_US.jpg?width=1600',
    alt: 'The South Fork Broad River in Georgia.',
    caption: 'Broad River watershed; same-river context',
    credit: 'Jud McCranie via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  }],
  'broad-river-peak-harbison': [{
    id: 'broad-river-columbia-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/South_Carolina_-_Broad_River%2C_near_Columbia.jpg?width=1600',
    alt: 'The Broad River near Columbia, South Carolina.',
    caption: 'Broad River near Columbia; Peak to Harbison corridor context',
    credit: 'Souvenir Post Card Co. via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: Public domain',
  }],
  'broad-river-ninety-nine-islands-daltons': [{
    id: 'broad-river-blacksburg-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River.jpg?width=1600',
    alt: 'The Broad River near Blacksburg, South Carolina.',
    caption: 'Broad River near Blacksburg; Ninety-Nine Islands corridor context',
    credit: 'NOAA via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: Public domain',
  }],
  'broad-river-daltons-lockhart': [{
    id: 'broad-river-bridges-1-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River_Bridges_%2854595839069%29.jpg?width=1600',
    alt: 'The Broad River corridor in South Carolina.',
    caption: 'Broad River corridor; Daltons to Lockhart context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  }],
  'broad-river-lockhart-broad-river-landing': [{
    id: 'broad-river-bridges-2-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River_Bridges2_%2854595839064%29.jpg?width=1600',
    alt: 'The Broad River corridor in South Carolina.',
    caption: 'Broad River corridor; Lockhart to Broad River Landing context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  }],
  'broad-river-broad-river-landing-neal-shoals': [{
    id: 'broad-river-columbia-view-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Columbia_-_View_on_Broad_River.jpg?width=1600',
    alt: 'The Broad River viewed from Columbia, South Carolina.',
    caption: 'Broad River near Columbia; lower-corridor context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  }],
  'broad-river-neal-shoals-sandy': [{
    id: 'broad-river-columbia-postcard-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/South_Carolina_-_Broad_River%2C_near_Columbia.jpg?width=1600',
    alt: 'The Broad River near Columbia, South Carolina.',
    caption: 'Broad River near Columbia; Neal Shoals to Sandy context',
    credit: 'Souvenir Post Card Co. via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: Public domain',
  }],
  'broad-river-sandy-shelton': [{
    id: 'broad-river-blacksburg-sandy-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River.jpg?width=1600',
    alt: 'The Broad River near Blacksburg, South Carolina.',
    caption: 'Broad River near Blacksburg; same-river corridor context',
    credit: 'NOAA via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: Public domain',
  }],
  'broad-river-shelton-strother': [{
    id: 'broad-river-bridges-shelton-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River_Bridges_%2854595839069%29.jpg?width=1600',
    alt: 'The Broad River corridor in South Carolina.',
    caption: 'Broad River corridor; Shelton to Strother context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  }],
  'broad-river-lockhart-neal-shoals': [{
    id: 'broad-river-lockhart-neal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River_Bridges2_%2854595839064%29.jpg?width=1600',
    alt: 'The Broad River corridor in South Carolina.',
    caption: 'Broad River corridor; Lockhart to Neal Shoals context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  }],
  'broad-river-lockhart-sandy': [{
    id: 'broad-river-lockhart-sandy-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/South_Carolina_-_Broad_River%2C_near_Columbia.jpg?width=1600',
    alt: 'The Broad River near Columbia, South Carolina.',
    caption: 'Broad River near Columbia; Lockhart to Sandy context',
    credit: 'Souvenir Post Card Co. via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: Public domain',
  }],
  'broad-river-lockhart-shelton': [{
    id: 'broad-river-lockhart-shelton-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River.jpg?width=1600',
    alt: 'The Broad River near Blacksburg, South Carolina.',
    caption: 'Broad River near Blacksburg; Lockhart to Shelton context',
    credit: 'NOAA via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: Public domain',
  }],
  'broad-river-lockhart-strother': [{
    id: 'broad-river-lockhart-strother-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River_Bridges_%2854595839069%29.jpg?width=1600',
    alt: 'The Broad River corridor in South Carolina.',
    caption: 'Broad River corridor; Lockhart to Strother context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  }],
  'broad-river-broad-river-landing-sandy': [{
    id: 'broad-river-landing-sandy-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Columbia_-_View_on_Broad_River.jpg?width=1600',
    alt: 'The Broad River viewed from Columbia, South Carolina.',
    caption: 'Broad River near Columbia; Broad River Landing to Sandy context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  }],
  'broad-river-broad-river-landing-shelton': [{
    id: 'broad-river-landing-shelton-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River.jpg?width=1600',
    alt: 'The Broad River near Blacksburg, South Carolina.',
    caption: 'Broad River near Blacksburg; Broad River Landing to Shelton context',
    credit: 'NOAA via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: Public domain',
  }],
  'broad-river-broad-river-landing-strother': [{
    id: 'broad-river-landing-strother-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broad_River_Bridges_%2854595839069%29.jpg?width=1600',
    alt: 'The Broad River corridor in South Carolina.',
    caption: 'Broad River corridor; Broad River Landing to Strother context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  }],
  'truckee-river-crystal-peak-wingfield': [{
    id: 'truckee-verdi-crystal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Crystal Peak to Wingfield corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-lockwood-usa-parkway': [{
    id: 'truckee-lower-river-sparks-fernley-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River_Between_Sparks_and_Fernley%2C_Nevada_%2851126994988%29.jpg?width=1600',
    alt: 'The Truckee River in Nevada east of Sparks, in the high-desert lower-river corridor.',
    caption: 'Truckee River between Sparks and Fernley; lower-river corridor context, not a launch or current-conditions photo',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-floriston-crystal-peak': [{
    id: 'truckee-river-floriston-crystal-peak-verdi-commons',
    src: '/gallery/truckee-river-floriston-crystal-peak/truckee-river-verdi.jpg',
    alt: 'The Truckee River near Crystal Peak Park at the Verdi end of the Floriston-to-Verdi route.',
    caption: 'Truckee River near the Crystal Peak take-out; corridor context only, not a view of the upper rapids or current conditions',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'CC BY-SA 2.0; source copy unchanged',
  }],
  'truckee-river-crystal-peak-crissie-caughlin': [{
    id: 'truckee-verdi-to-crissie-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Crystal Peak to Crissie Caughlin corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-mayberry-crissie-caughlin': [{
    id: 'truckee-river-reno-mayberry-to-crissie-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Reno_NV.jpg?width=1600',
    alt: 'The Truckee River flowing through Reno, Nevada.',
    caption: 'Truckee River in Reno; Mayberry to Crissie Caughlin corridor context',
    credit: 'Mark Kobayashi-Hillary via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 3.0',
  }],
  'truckee-river-crissie-caughlin-idlewild': [{
    id: 'truckee-river-reno-crissie-to-idlewild-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Reno_NV.jpg?width=1600',
    alt: 'The Truckee River flowing through Reno, Nevada.',
    caption: 'Truckee River in Reno; Crissie Caughlin to Idlewild corridor context',
    credit: 'Mark Kobayashi-Hillary via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 3.0',
  }],
  'truckee-river-crystal-peak-idlewild': [{
    id: 'truckee-verdi-idlewild-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Crystal Peak to Idlewild corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-crystal-peak-cottonwood': [{
    id: 'truckee-verdi-cottonwood-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Crystal Peak to Cottonwood corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-idlewild-cottonwood': [{
    id: 'truckee-verdi-idlewild-cottonwood-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Idlewild to Cottonwood corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-cottonwood-lockwood': [{
    id: 'truckee-lockwood-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Cottonwood to Lockwood corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-mayberry-lockwood': [{
    id: 'truckee-mayberry-lockwood-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Mayberry to Lockwood corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-wingfield-lockwood': [{
    id: 'truckee-wingfield-lockwood-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Wingfield to Lockwood corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'truckee-river-crystal-peak-lockwood': [{
    id: 'truckee-crystal-lockwood-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg?width=1600',
    alt: 'The Truckee River near Verdi, Nevada.',
    caption: 'Truckee River near Verdi; Crystal Peak to Lockwood corridor context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  }],
  'etowah-river-highway136-kelly-bridge': [{
    id: 'etowah-river-canton-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Etowah_River_Park_bridge_over_the_Etowah_River%2C_Canton_GA.jpg?width=1600',
    alt: 'The Etowah River at Etowah River Park in Canton, Georgia.',
    caption: 'Etowah River at Canton; same-river context',
    credit: 'John Phelan via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  }],
  'toccoa-river-deep-hole-sandy-bottoms': [{
    id: 'toccoa-river-fannin-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Toccoa_River_in_Fannin_County%2C_June_2017.jpg?width=1600',
    alt: 'The Toccoa River in Fannin County, Georgia.',
    caption: 'Toccoa River in Fannin County; same-river context',
    credit: 'Thomson200 via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC0',
  }],
  'flint-river-sprewell-bluff-po-biddy': [{
    id: 'flint-river-georgia-usgs',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Flint_river_georgia.jpg?width=1600',
    alt: 'The Flint River in Georgia.',
    caption: 'Flint River; same-river context',
    credit: 'Brian Hughes / U.S. Geological Survey via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'brandywine-creek-smith-bridge-thompsons-bridge': [{
    id: 'brandywine-creek-walkers-mill-cc0',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Walkers%20Mill%20DE.jpg?width=1600',
    alt: 'Walker’s Mill beside Brandywine Creek in Delaware.',
    caption: 'Brandywine Creek at Walker’s Mill; same-river Delaware context',
    credit: 'Smallbones via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC0',
  }],
  'blackbird-creek-reserve-the-rocks': [{
    id: 'blackbird-creek-delaware-2008-cc0',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Blackbird%20Creek-Delaware-2008.jpg?width=1600',
    alt: 'Blackbird Creek in Delaware.',
    caption: 'Blackbird Creek; same-river Delaware context',
    credit: 'Veg Mapper via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC0',
  }],
  'st-jones-river-lebanon-scotton': [{
    id: 'st-jones-river-silver-lake-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/2022-07-20_09_07_36_View_southeast_down_the_Saint_Jones_River_from_the_pedestrian_bridge_between_the_Silver_Lake_Dam_and_Delaware_State_Route_8_%28East_Division_Street%29_within_Silver_Lake_Park_in_Dover%2C_Kent_County%2C_Delaware.jpg?width=1600',
    alt: 'The Saint Jones River in Silver Lake Park in Dover, Delaware.',
    caption: 'Saint Jones River in Silver Lake Park; same-river Delaware context',
    credit: 'Famartin via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  }],
  'christina-river-newport-7th-street': [{
    id: 'christina-river-wilmington-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Christina_River_Wilmington.jpg?width=1600',
    ...christinaRiverWilmingtonCommonsMetadata,
  }],
  'broad-creek-fisher-phillips': [{
    id: 'broad-creek-nanticoke-vienna-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Nanticoke_River_at_Vienna_MD1.jpg?width=1600',
    alt: 'The Nanticoke River at Vienna, Maryland.',
    caption: 'Nanticoke River near the Broad Creek confluence; same-estuary context',
    credit: 'Acroterion via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  }],
  'mispillion-river-front-street-cedar-creek': [{
    id: 'mispillion-river-lighthouse-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Mispillion_Lighthouse%2C_South_bank_of_Mispillion_River_at_its_confluence_with_Delaware_River_at_northeast_end_of_County_Road_203%2C_7_miles_east_of_Milford%2C_Milford_HAER_DEL%2C3-MILF.V%2C2-_%28sheet_4_of_4%29.png?width=1600',
    alt: 'The Mispillion Lighthouse at the mouth of the Mispillion River in Delaware.',
    caption: 'Mispillion River mouth and lighthouse; same-river route context',
    credit: 'Historic American Engineering Record via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain (NPS HAER)',
  }],
  'christina-river-churchmans-newport': [{
    id: 'christina-river-wilmington-churchmans-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Christina_River_Wilmington.jpg?width=1600',
    ...christinaRiverWilmingtonCommonsMetadata,
  }],
  'broadkill-river-milton-mccabe': [{
    id: 'broadkill-river-milton-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Broadkill_River_%28Milton%29.jpg?width=1600',
    alt: 'The Broadkill River in Milton, Delaware.',
    caption: 'Broadkill River in Milton; same-river route context',
    credit: 'Nolabob via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  }],
  'nanticoke-river-seaford-woodland-wharf': [{
    id: 'nanticoke-river-vienna-commons-seaford',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Nanticoke_River_at_Vienna_MD1.jpg?width=1600',
    alt: 'The Nanticoke River at Vienna, Maryland.',
    caption: 'Nanticoke River near Vienna; same-estuary route context',
    credit: 'Acroterion via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  }],
  'lewes-rehoboth-canal-lewes-grove-park': [{
    id: 'lewes-rehoboth-canal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Lewes-Rehoboth_canal_%2853402355176%29.jpg?width=1600',
    alt: 'The Lewes and Rehoboth Canal in Delaware.',
    caption: 'Lewes and Rehoboth Canal; same-canal route context',
    credit: 'Andrew Parlette via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  }],
  'prime-hook-creek-foords-waples': [{
    id: 'prime-hook-refuge-aerial-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Aerial_view_of_Prime_Hook_National_Wildlife_Refuge._Credit-_USFWS_%2811713692673%29.jpg?width=1600',
    alt: 'An aerial view of Prime Hook National Wildlife Refuge in Delaware.',
    caption: 'Prime Hook National Wildlife Refuge; same-watershed route context',
    credit: 'U.S. Fish and Wildlife Service Northeast Region via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  }],
  'delaware-river-fort-dupont-augustine-beach': [{
    id: 'delaware-river-fort-dupont-augustine-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the Delaware Fort DuPont to Augustine Beach route.',
    caption: 'Delaware River same-river context for the Fort DuPont to Augustine Beach planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'little-river-delaware-wildlife-town': [{
    id: 'little-river-delaware-woodland-marsh-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Woodland%20Beach%20Wildlife%20Area%20airphoto.jpg?width=1600',
    alt: 'An aerial view of Woodland Beach Wildlife Area in Kent County, Delaware, used as nearby tidal-marsh context for the Little River route.',
    caption: 'Kent County tidal-marsh wildlife-area context for the Little River planning reach',
    credit: 'Jstuby via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'rehoboth-bay-new-road-savages-ditch': [{
    id: 'rehoboth-bay-savages-new-road-paddlefest',
    src: 'https://news.delaware.gov/files/2018/08/Paddlefest.jpg',
    alt: 'Kayakers paddle through the Delaware Seashore State Park salt marsh during the State of Delaware Paddlefest.',
    caption: 'Delaware Seashore State Park salt-marsh paddling context for the Savages Ditch–New Road water trail',
    credit: 'State of Delaware',
    takenLabel: 'State of Delaware public-agency image',
  }],
  'murderkill-river-bowers-beach-loop': [{
    id: 'murderkill-river-bowers-beach-town',
    src: 'https://bowersbeach.delaware.gov/files/2014/01/image117147.jpg',
    alt: 'Bowers Beach and the Murderkill River setting in Delaware.',
    caption: 'Bowers Beach public-ramp and Murderkill River route context',
    credit: 'Town of Bowers Beach / Delaware Government Information Center',
    takenLabel: 'Official town public-agency image',
  }],
  'miller-creek-strawberry-sassafras': [{
    id: 'miller-creek-assawoman-wildlife-area-tourism',
    src: 'https://visitsoutherndelaware.com/media/markets/so-del/images/listings/701/f8693f35c97decf05c6cedfb8c144550.jpg?h=660&w=880&zoomfit=1',
    alt: 'A broad waterway and marsh shoreline at Assawoman Wildlife Area in Delaware.',
    caption: 'Assawoman Wildlife Area waterway context for the Miller Creek route',
    credit: 'Southern Delaware Tourism / Visit Southern Delaware',
    takenLabel: 'Official tourism image; source page credited',
  }],
  'duck-creek-woodland-beach-loop': [{
    id: 'duck-creek-woodland-beach-tourism',
    src: 'https://assets.simpleviewinc.com/simpleview/image/upload/c_fill%2Cf_jpg%2Cg_xy_center%2Ch_800%2Cq_65%2Cw_640%2Cx_1500%2Cy_919/v1/clients/delaware/Woodland_Beach_Marshland_01_2000px_a2320531-11c2-453a-894b-1141dc48ab03.jpg',
    alt: 'A paddler moves through the marsh channels of Woodland Beach in Delaware.',
    caption: 'Woodland Beach marsh paddling context for the Duck Creek route',
    credit: 'Delaware Tourism Office / Visit Delaware',
    takenLabel: 'Official tourism image; source page credited',
  }],
  'musconetcong-river-waterloo-saxton-falls': [{
    id: 'musconetcong-river-stephens-state-park-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Musconetcong_River_at_Stephens_State_Park.jpg?width=1600',
    alt: 'The Musconetcong River at Stephens State Park in New Jersey.',
    caption: 'Musconetcong River at Stephens State Park; same-river context',
    credit: 'Fourpenguins via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  }],
  'wading-river-hawkin-godfrey': [{
    id: 'wading-river-pinelands-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/A300%2C_Mullica_River%2C_Pinelands_National_Reserve%2C_New_Jersey%2C_USA%2C_2010.jpg?width=1600',
    alt: 'A Pine Barrens river channel in the New Jersey Pinelands.',
    caption: 'Pine Barrens river context for the Wading River water trail',
    credit: 'U.S. National Park Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'wading-river-godfrey-bodine': [{
    id: 'wading-river-pinelands-context-lower',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/A300%2C_Mullica_River%2C_Pinelands_National_Reserve%2C_New_Jersey%2C_USA%2C_2010.jpg?width=1600',
    alt: 'A Pine Barrens river channel in the New Jersey Pinelands.',
    caption: 'Pine Barrens river context for the lower Wading River water trail',
    credit: 'U.S. National Park Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'oswego-river-harrisville': [{
    id: 'oswego-river-pinelands-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/A300%2C_Mullica_River%2C_Pinelands_National_Reserve%2C_New_Jersey%2C_USA%2C_2010.jpg?width=1600',
    alt: 'A Pine Barrens river channel in the New Jersey Pinelands.',
    caption: 'Pine Barrens river context for the Oswego River water trail',
    credit: 'U.S. National Park Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'millstone-river-lincoln-avenue-park-out-and-back': [{
    id: 'millstone-river-removed-dam-context',
    src: 'https://www.nj.gov/dep/fgw/images/fisheries/millstone_dam-removed.jpg',
    alt: 'The restored Millstone River channel at the removed dam area in New Jersey.',
    caption: 'Millstone River context at the restored former Weston Mill dam area',
    credit: 'New Jersey Department of Environmental Protection',
    takenLabel: 'NJDEP official fisheries article image',
  }],
  'south-branch-raritan-river-sunnyside-stanton-station': [{
    id: 'south-branch-raritan-stanton-usgs-context',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/images/SBranchRaritanRiverNJ.jpeg',
    alt: 'The South Branch Raritan River at Stanton, New Jersey, beneath a wooded river corridor.',
    caption: 'South Branch Raritan River context at Stanton',
    credit: 'Nicole White / U.S. Geological Survey',
    takenLabel: 'USGS official image',
  }],
  'north-branch-raritan-river-burnt-mills-confluence': [{
    id: 'north-branch-raritan-south-branch-usgs-context',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/images/SBranchRaritanRiverNJ.jpeg',
    alt: 'The Raritan River at Stanton, New Jersey, beneath a wooded river corridor.',
    caption: 'Raritan River-family context for the North Branch lower reach',
    credit: 'Nicole White / U.S. Geological Survey',
    takenLabel: 'USGS official image',
  }],
  'passaic-river-suchorsky-pennington-park': [{
    id: 'passaic-river-blueway-sign-context',
    src: 'https://www.nj.gov/pvsc/news/photos/images/20170306/Blueway%20Sign.jpg',
    alt: 'A Passaic River Blueway canoe and kayak trail sign beside the river in New Jersey.',
    caption: 'Lower Passaic River Blueway sign and launch context',
    credit: 'Passaic Valley Sewerage Commission',
    takenLabel: 'PVSC official Blueway project image',
  }],
  'passaic-river-dundee-garfield': [{
    id: 'passaic-river-blueway-sign-context-dundee-garfield',
    src: 'https://www.nj.gov/pvsc/news/photos/images/20170306/Blueway%20Sign.jpg',
    alt: 'A Passaic River Blueway canoe and kayak trail sign beside the river in New Jersey.',
    caption: 'Lower Passaic River Blueway sign and launch context for the Dundee Island to Garfield reach',
    credit: 'Passaic Valley Sewerage Commission',
    takenLabel: 'PVSC official Blueway project image',
  }],
  'great-egg-harbor-river-weymouth-lake-lenape': [{
    id: 'great-egg-harbor-nps-river-context',
    src: 'https://www.nps.gov/greg/planyourvisit/images/GREG-Palmer-5-2015.jpg',
    alt: 'The Great Egg Harbor River winding through the New Jersey Pinelands.',
    caption: 'Great Egg Harbor River National Wild and Scenic River context',
    credit: 'National Park Service / Tim Palmer',
    takenLabel: 'NPS official Great Egg Harbor River image',
  }],
  'pequest-river-route-46-orchard-street': [{
    id: 'pequest-river-usgs-station-context',
    src: 'https://usgs-nims-images.s3.amazonaws.com/overlay/NJ_Pequest_River_at_Pequest/NJ_Pequest_River_at_Pequest_newest.jpg',
    alt: 'The Pequest River at the USGS Pequest monitoring station in New Jersey.',
    caption: 'Pequest River station context near the selected reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS official Pequest River station image',
  }],
  'paulins-kill-garrison-route-94': [{
    id: 'paulins-kill-usgs-station-context',
    src: 'https://usgs-nims-images.s3.amazonaws.com/overlay/NJ_Paulins_Kill_at_Blairstown/NJ_Paulins_Kill_at_Blairstown_newest.jpg',
    alt: 'The Paulins Kill at the USGS Blairstown monitoring station in New Jersey.',
    caption: 'Paulins Kill station context for the East Branch planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS official Paulins Kill station image',
  }],
  'manasquan-river-hospital-brice': [{
    id: 'manasquan-river-usgs-station-context',
    src: 'https://usgs-nims-images.s3.amazonaws.com/overlay/NJ_Manasquan_River_near_Allenwood/NJ_Manasquan_River_near_Allenwood_newest.jpg',
    alt: 'The Manasquan River near Allenwood, New Jersey, at a USGS monitoring station.',
    caption: 'Manasquan River near Allenwood station context for the Hospital Road to Brice Park reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS official Manasquan River station image',
  }],
  'alloway-creek-quinton-hancocks-bridge': [{
    id: 'alloway-creek-usgs-survey-context',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/images/Alloway1.jpeg',
    alt: 'Alloway Creek during a USGS recon survey near the Quinton boat launch in New Jersey.',
    caption: 'Alloway Creek same-reach survey context for the Quinton to Hancocks Bridge planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS official Alloway Creek survey image, public domain',
  }],
  'salem-river-mannington-salem': [{
    id: 'salem-river-usgs-woodstown-context',
    src: 'https://usgs-nims-images.s3.amazonaws.com/overlay/NJ_Salem_River_at_Woodstown/NJ_Salem_River_at_Woodstown_newest.jpg',
    alt: 'The Salem River at a USGS monitoring station in New Jersey.',
    caption: 'Salem River same-river context for the Mannington-to-Salem planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS official Salem River station image',
  }],
  'cohansey-river-bridgeton-back-neck': [{
    id: 'cohansey-river-usgs-tidal-reach-context',
    src: 'https://pubs.usgs.gov/sir/2025/5090/images/sir20255090_fig02b.png',
    alt: 'Map of the lower tidal Cohansey River reach in Cumberland County, New Jersey.',
    caption: 'Cohansey River tidal-reach context for the Bridgeton to Back Neck planning route',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS Scientific Investigations Report 2025-5090 figure',
  }],
  'toms-river-pine-beach-henley': [{
    id: 'toms-river-usgs-channel-context',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/styles/full_width/public/media/images/Channel1.jpg?itok=jcf40EI3',
    alt: 'A USGS channel cross-section on the Toms River in New Jersey.',
    caption: 'Toms River same-river channel context for the Pine Beach Municipal Boat Ramp to Henley Pier planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS official Toms River channel-study image',
  }],
  'toms-river-pine-beach-gilford': [{
    id: 'toms-river-usgs-channel-context-gilford',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/styles/full_width/public/media/images/Channel1.jpg?itok=jcf40EI3',
    alt: 'A USGS channel cross-section on the Toms River in New Jersey.',
    caption: 'Toms River same-river channel context for the Pine Beach to Gilford Park planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS official Toms River channel-study image',
  }],
  'maurice-river-ndelsea-fowser': [{
    id: 'maurice-river-nps-wetland-context-upper',
    src: 'https://www.nps.gov/articles/000/images/d1_1.jpg',
    alt: 'Maurice River wetland landscape in New Jersey.',
    caption: 'Maurice River same-river wetland context for the North Delsea Drive to Fowser planning reach',
    credit: 'National Park Service',
    takenLabel: 'NPS official Maurice River context image',
  }],
  'batsto-river-lower-forge-batsto': [{
    id: 'batsto-river-pinelands-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/A300%2C_Mullica_River%2C_Pinelands_National_Reserve%2C_New_Jersey%2C_USA%2C_2010.jpg?width=1600',
    alt: 'A river channel in New Jersey’s Pinelands National Reserve.',
    caption: 'Pine Barrens water-trail context for the Batsto River',
    credit: 'U.S. National Park Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'rancocas-creek-hainesport-mount-holly': [{
    id: 'rancocas-creek-pinelands-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/A300%2C_Mullica_River%2C_Pinelands_National_Reserve%2C_New_Jersey%2C_USA%2C_2010.jpg?width=1600',
    alt: 'A New Jersey Pine Barrens river channel used as regional moving-water context.',
    caption: 'New Jersey moving-water context for the Rancocas Creek water trail',
    credit: 'U.S. National Park Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'rancocas-creek-iron-works-hainesport': [{
    id: 'rancocas-creek-iron-works-hainesport-pinelands-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/A300%2C_Mullica_River%2C_Pinelands_National_Reserve%2C_New_Jersey%2C_USA%2C_2010.jpg?width=1600',
    alt: 'A New Jersey Pine Barrens river channel used as regional moving-water context for the Rancocas Creek route.',
    caption: 'New Jersey moving-water context for the Iron Works Park to Hainesport Rancocas Creek reach',
    credit: 'U.S. National Park Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'cedar-creek-ore-pond-dudley-park': [{
    id: 'cedar-creek-ore-pond-dudley-pinelands-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/A300%2C_Mullica_River%2C_Pinelands_National_Reserve%2C_New_Jersey%2C_USA%2C_2010.jpg?width=1600',
    alt: 'A New Jersey Pine Barrens river channel used as moving-water context for the Cedar Creek route.',
    caption: 'New Jersey Pine Barrens water-trail context for the Ore Pond to Dudley Park Cedar Creek reach',
    credit: 'U.S. National Park Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'delaware-river-belvidere-phillipsburg': [{
    id: 'delaware-river-upper-delaware-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at the USGS Callicoon monitoring station, used as same-river context for the New Jersey Belvidere-to-Phillipsburg route.',
    caption: 'Delaware River at Callicoon; same-river context for the Belvidere-to-Phillipsburg route',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-kittatinny-worthington': [{
    id: 'delaware-river-kittatinny-worthington-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Kittatinny Point-to-Worthington route.',
    caption: 'Delaware River same-river context for the Kittatinny Point-to-Worthington planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-worthington-poxono': [{
    id: 'delaware-river-worthington-poxono-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Worthington-to-Poxono route.',
    caption: 'Delaware River same-river context for the Worthington-to-Poxono planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-frenchtown-kingwood': [{
    id: 'delaware-river-frenchtown-kingwood-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Frenchtown-to-Kingwood route.',
    caption: 'Delaware River same-river context for the Frenchtown-to-Kingwood planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-kingwood-fairview': [{
    id: 'delaware-river-kingwood-fairview-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Kingwood-to-Fairview route.',
    caption: 'Delaware River same-river context for the Kingwood-to-Fairview planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-fairview-byram': [{
    id: 'delaware-river-fairview-byram-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Fairview-to-Byram route.',
    caption: 'Delaware River same-river context for the Fairview-to-Byram planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-byram-bulls-island': [{
    id: 'delaware-river-byram-bulls-island-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Byram-to-Bull’s Island route.',
    caption: 'Delaware River same-river context for the Byram-to-Bull’s Island planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-lambertville-firemens-eddy': [{
    id: 'delaware-river-lambertville-firemens-eddy-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Lambertville-to-Firemen’s Eddy route.',
    caption: 'Delaware River same-river context for the Lambertville-to-Firemen’s Eddy planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-firemens-eddy-washington-crossing': [{
    id: 'delaware-river-firemens-eddy-washington-crossing-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Firemen’s Eddy-to-Washington Crossing route.',
    caption: 'Delaware River same-river context for the Firemen’s Eddy-to-Washington Crossing planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-kingwood-byram': [{
    id: 'delaware-river-kingwood-byram-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Kingwood-to-Byram route.',
    caption: 'Delaware River same-river context for the Kingwood-to-Byram planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-bulls-island-lambertville': [{
    id: 'delaware-river-bulls-lambertville-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Bull’s Island-to-Lambertville route.',
    caption: 'Delaware River same-river context for the Bull’s Island-to-Lambertville planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'delaware-river-firemens-eddy-trenton': [{
    id: 'delaware-river-firemens-trenton-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at a USGS monitoring station, used as same-river context for the New Jersey Firemen’s Eddy-to-Trenton route.',
    caption: 'Delaware River same-river context for the Firemen’s Eddy-to-Trenton planning reach',
    credit: 'U.S. Geological Survey',
    takenLabel: 'U.S. Geological Survey station image',
  }],
  'mullica-river-batsto-pleasant-mills': [{
    id: 'mullica-river-pinelands-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/A300%2C_Mullica_River%2C_Pinelands_National_Reserve%2C_New_Jersey%2C_USA%2C_2010.jpg?width=1600',
    alt: 'A Mullica River channel in New Jersey’s Pinelands National Reserve.',
    caption: 'Mullica River in the Pinelands; context for the Batsto Village to Pleasant Mills planning reach',
    credit: 'U.S. National Park Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  }],
  'maurice-river-fowser-matts-landing': [{
    id: 'maurice-river-nps-wetland-context',
    src: 'https://www.nps.gov/articles/000/images/d1_1.jpg',
    alt: 'Wetland vista on the Maurice River in southern New Jersey.',
    caption: 'Maurice River wetland context for the Fowser Road to Matts Landing planning reach',
    credit: 'National Park Service',
    takenLabel: 'National Park Service article image',
  }],
  'arkansas-river-parkdale-royal-gorge': [arkansasRoyalGorgePhoto],
  'arkansas-river-granite-boat-chute-buena-vista': [arkansasGraniteBuenaVistaPhoto],
  'arkansas-river-browns-canyon-fishermans-stone': [arkansasBrownsCanyonPhoto],
  'arkansas-river-stone-bridge-salida': [arkansasSalidaTownPhoto],
  'arkansas-river-salida-rincon': [arkansasSalidaTownPhoto],
  'arkansas-river-rincon-pinnacle-rock': [arkansasSalidaTownPhoto],
  'arkansas-river-pinnacle-rock-parkdale': [arkansasSalidaTownPhoto],
  'arkansas-river-pueblo-whitewater-park': [puebloWhitewaterParkPhoto],
  'baltimore-blueway-inner-harbor-heritage': [patapscoMarylandPhoto],
  'baltimore-blueway-canton': [patapscoMarylandPhoto],
  'baltimore-blueway-domino-sugar': [patapscoMarylandPhoto],
  'baltimore-blueway-middle-branch': [patapscoMarylandPhoto],
  'baltimore-blueway-fort-mchenry': [patapscoMarylandPhoto],
  'baltimore-blueway-baltimore-peninsula': [patapscoMarylandPhoto],
  'baltimore-blueway-masonville-cove': [patapscoMarylandPhoto],
  'baltimore-blueway-patapsco-river': [patapscoMarylandPhoto],
  'monocacy-river-rocky-ridge-devilbiss': [monocacyMarylandPhoto],
  'monocacy-river-devilbiss-gambrill': [monocacyMarylandPhoto],
  'monocacy-river-gambrill-monocacy-ramp': [monocacyMarylandPhoto],
  'potomac-river-oldtown-paw-paw': [potomacMarylandPhoto],
  'potomac-river-paw-paw-bonds': [potomacMarylandPhoto],
  'potomac-river-bonds-fifteen-mile-creek': [potomacMarylandPhoto],
  'potomac-river-fifteen-mile-creek-hancock': [potomacMarylandPhoto],
  'potomac-river-hancock-big-pool': [potomacMarylandPhoto],
  'potomac-river-big-pool-williamsport': [potomacMarylandPhoto],
  'patapsco-river-woodstock-daniels': [patapscoMarylandPhoto],
  'patapsco-river-orange-grove-avalon': [patapscoMarylandPhoto],
  'antietam-creek-devils-backbone-md34': [antietamMarylandPhoto],
  'antietam-creek-md34-potomac': [antietamMarylandPhoto],
  'big-pipe-creek-hapes-mill-double-pipe-park': [monocacyMarylandPhoto],
  'little-pipe-creek-union-bridge-double-pipe-park': [monocacyMarylandPhoto],
  'catoctin-creek-doubs-meadow-catoctin-park': [monocacyMarylandPhoto],
  'catoctin-creek-catoctin-park-lander': [potomacMarylandPhoto],
  'deer-creek-sandy-hook-md136': [monocacyMarylandPhoto],
  'gunpowder-falls-prettyboy-falls-road': [patapscoMarylandPhoto],
  'gunpowder-falls-masemore-monkton': [patapscoMarylandPhoto],
  'gunpowder-falls-monkton-phoenix': [patapscoMarylandPhoto],
  'conococheague-creek-kemps-mill-williamsport': [monocacyMarylandPhoto],
  'patuxent-river-governor-bridge-queen-anne': [monocacyMarylandPhoto],
  'patuxent-river-queen-anne-wootons': [monocacyMarylandPhoto],
  'patuxent-river-wootons-jacksons-landing': [monocacyMarylandPhoto],
  'patuxent-river-jacksons-selbys-landing': [monocacyMarylandPhoto],
  'patuxent-river-selbys-clyde-watson': [monocacyMarylandPhoto],
  'pocomoke-river-snow-hill-shad': [monocacyMarylandPhoto],
  'pocomoke-river-shad-milburn': [monocacyMarylandPhoto],
  'pocomoke-river-mattaponi-milburn': [monocacyMarylandPhoto],
  'north-branch-potomac-westernport-mccoole': [potomacMarylandPhoto],
  'north-branch-potomac-mccoole-black-oak': [potomacMarylandPhoto],
  'north-branch-potomac-mason-spring-gap': [potomacMarylandPhoto],
  'north-branch-potomac-spring-gap-oldtown': [potomacMarylandPhoto],
  'north-branch-potomac-black-oak-fairgrounds': [potomacMarylandPhoto],
  'janes-island-short-trail-loop': [monocacyMarylandPhoto],
  'janes-island-yellow-trail-loop': [monocacyMarylandPhoto],
  'janes-island-blue-trail-loop': [monocacyMarylandPhoto],
  'janes-island-black-trail-loop': [monocacyMarylandPhoto],
  'janes-island-red-trail-loop': [monocacyMarylandPhoto],
  'janes-island-green-trail-loop': [monocacyMarylandPhoto],
  'janes-island-brown-trail-loop': [monocacyMarylandPhoto],
  'blackwater-river-green-trail-loop': [monocacyMarylandPhoto],
  'blackwater-river-purple-trail-shorters': [monocacyMarylandPhoto],
  'blackwater-river-orange-trail-loop': [monocacyMarylandPhoto],
  'corsica-river-mill-stream-trail': [monocacyMarylandPhoto],
  'corsica-river-yellow-bank-stream-trail': [monocacyMarylandPhoto],
  'corsica-river-alder-branch-trail': [monocacyMarylandPhoto],
  'kent-island-chesapeake-bay-trail': [monocacyMarylandPhoto],
  'kent-island-eastern-bay-trail': [monocacyMarylandPhoto],
  'kent-island-thompson-warehouse-creek-trail': [monocacyMarylandPhoto],
  'kent-island-kent-narrows-jackson-creek-trail': [monocacyMarylandPhoto],
  'kent-island-kent-narrows-goodhands-creek-trail': [monocacyMarylandPhoto],
  'kent-island-cabin-creek-trail-loop': [monocacyMarylandPhoto],
  'tilghman-bay-hundred-claiborne-tilghman-creek': [monocacyMarylandPhoto],
  'tilghman-bay-hundred-claiborne-wades-point-loop': [monocacyMarylandPhoto],
  'tilghman-bay-hundred-bayshore-lowes-wharf': [monocacyMarylandPhoto],
  'tilghman-bay-hundred-lowes-cabin-cove-loop': [monocacyMarylandPhoto],
  'tilghman-bay-hundred-pwec-front-creek-loop': [monocacyMarylandPhoto],
  'tilghman-bay-hundred-pwec-back-creek-loop': [monocacyMarylandPhoto],
  'tilghman-bay-hundred-black-walnut-cove-loop': [monocacyMarylandPhoto],
  'tilghman-bay-hundred-balls-creek-loop': [monocacyMarylandPhoto],
  'monie-bay-orange-trail-loop': [monocacyMarylandPhoto],
  'monie-bay-yellow-trail-loop': [monocacyMarylandPhoto],
  'monie-bay-white-marsh-gut-loop': [monocacyMarylandPhoto],
  'monie-bay-white-bay-point-loop': [monocacyMarylandPhoto],
  'fishing-bay-transquaking-river-loop': [monocacyMarylandPhoto],
  'fishing-bay-island-creek-out-and-back': [monocacyMarylandPhoto],
  'eastern-neck-island-water-trail-loop': [monocacyMarylandPhoto],
  'marshyhope-creek-federalsburg-town-trail': [monocacyMarylandPhoto],
  'ea-vaughn-taylors-landing-3-mile': [monocacyMarylandPhoto],
  'ea-vaughn-george-island-4-mile': [monocacyMarylandPhoto],
  'ea-vaughn-taylors-landing-6-mile': [monocacyMarylandPhoto],
  'corkers-creek-blackwater-canoe-trail': [monocacyMarylandPhoto],
  'nassawango-creek-red-house-pocomoke': [monocacyMarylandPhoto],
  'nassawango-creek-red-house-nassawango-road': [monocacyMarylandPhoto],
  'sinepuxent-bay-old-ferry-landing-loop': [monocacyMarylandPhoto],
  'sinepuxent-bay-bayside-drive-loop': [monocacyMarylandPhoto],
  'point-lookout-creek-water-trail': [monocacyMarylandPhoto],
  'point-lookout-lake-conoy-water-trail': [monocacyMarylandPhoto],
  'point-lookout-bay-point-water-trail': [monocacyMarylandPhoto],
  'mattawoman-creek-mattlingy-smallwood': [monocacyMarylandPhoto],
  'lower-potomac-purse-mallows-bay': [monocacyMarylandPhoto],
  'nanjemoy-creek-friendship-farm-park': [monocacyMarylandPhoto],
  'port-tobacco-river-chapel-point-port-tobacco': [monocacyMarylandPhoto],
  'calvert-kings-landing-cocktown-loop': [monocacyMarylandPhoto],
  'calvert-hallowing-point-caney-benedict': [monocacyMarylandPhoto],
  'calvert-nans-cove-rock-creek-loop': [monocacyMarylandPhoto],
  'calvert-jefferson-patterson-st-leonard-creek-loop': [monocacyMarylandPhoto],
  'calvert-solomons-island-patuxent-loop': [monocacyMarylandPhoto],
  'calvert-fishing-creek-kellams-loop': [monocacyMarylandPhoto],
  'wicomico-river-wicomico-shores-bushwood': [monocacyMarylandPhoto],
  'mcintosh-run-port-leonardtown-abells': [monocacyMarylandPhoto],
  'st-marys-river-great-mills-st-marys-city': [monocacyMarylandPhoto],
  'herring-creek-tall-timbers-loop': [monocacyMarylandPhoto],
  'piney-point-creek-lighthouse-loop': [monocacyMarylandPhoto],
  'st-inigoes-smith-creek-loop': [monocacyMarylandPhoto],
  'st-inigoes-jutland-creek-loop': [monocacyMarylandPhoto],
  'st-inigoes-kitts-point-loop': [monocacyMarylandPhoto],
  'smith-island-tylerton-ewell-back-route': [monocacyMarylandPhoto],
  'smith-island-tylerton-loop': [monocacyMarylandPhoto],
  'smith-island-ewell-loop': [monocacyMarylandPhoto],
  'smith-island-doctors-gut': [monocacyMarylandPhoto],
  'smith-island-jugglins-creek': [monocacyMarylandPhoto],
  'smith-island-fishing-creek': [monocacyMarylandPhoto],
  'smith-island-swan-island': [monocacyMarylandPhoto],
  'nanticoke-river-vienna-cherry-beach': [monocacyMarylandPhoto],
  'nanticoke-river-vienna-chicone-loop': [monocacyMarylandPhoto],
  'barren-creek-mardela-springs-loop': [monocacyMarylandPhoto],
  'nanticoke-river-wetipquin-tyaskin': [monocacyMarylandPhoto],
  'nanticoke-river-cedar-hill-nanticoke-harbor': [monocacyMarylandPhoto],
  'nanticoke-river-cove-road-roaring-point': [monocacyMarylandPhoto],
  'elk-river-rogues-harbor-loop': [monocacyMarylandPhoto],
  'northeast-river-north-east-beach-loop': [monocacyMarylandPhoto],
  'deer-creek-walters-benjamins': [monocacyMarylandPhoto],
  'deer-creek-rocks-ma-pa-portage': [monocacyMarylandPhoto],
  'susquehanna-river-lapidum-shuresville': [monocacyMarylandPhoto],
  'susquehanna-river-frank-hutchins-lapidum': [monocacyMarylandPhoto],
  'broad-creek-harford-public-landing-loop': [monocacyMarylandPhoto],
  'anacostia-river-bladensburg-anacostia-park': [monocacyMarylandPhoto],
  'bohemia-river-bridge-great-bohemia-loop': [monocacyMarylandPhoto],
  'cbec-marshy-creek-water-trail': [monocacyMarylandPhoto],
  'cbec-prospect-bay-water-trail': [monocacyMarylandPhoto],
  'potomac-river-taylors-snyders': [potomacMarylandPhoto],
  'potomac-river-edwards-violettes': [potomacMarylandPhoto],
  'potomac-river-brunswick-point-of-rocks': [potomacMarylandPhoto],
  'potomac-river-big-slackwater-taylors': [potomacMarylandPhoto],
  'potomac-river-shepherdstown-dargan': [potomacMarylandPhoto],
  'potomac-river-williamsport-big-slackwater': [potomacMarylandPhoto],
  'potomac-river-dam-four-shepherdstown': [potomacMarylandPhoto],
  'potomac-river-point-of-rocks-monocacy': [potomacMarylandPhoto],
  'potomac-river-monocacy-edwards': [potomacMarylandPhoto],
  'upper-colorado-pumphouse-state-bridge': [upperColoradoPumphouseStateBridgePhoto],
  'upper-colorado-state-bridge-catamount': [upperColoradoStateBridgeCatamountPhoto],
  'upper-colorado-pumphouse-radium': [upperColoradoPumphouseRadiumPhoto],
  'upper-colorado-radium-rancho': [upperColoradoRadiumRanchoPhoto],
  'upper-colorado-state-bridge-two-bridges': [upperColoradoStateBridgeTwoBridgesPhoto],
  'upper-colorado-two-bridges-catamount': [upperColoradoTwoBridgesCatamountPhoto],
  'eagle-river-camp-hale-red-cliff': [eagleRiverCampHaleRedCliffPhoto],
  'homestake-creek-gold-park': [homestakeCreekGoldParkPhoto],
  'eagle-river-minturn-town-run': [eagleRiverMinturnTownRunPhoto],
  'eagle-river-lower-edwards-eagle': [eagleRiverLowerPhoto],
  'uncompahgre-river-ridgway-town-run': [uncompahgreRidgwayPhoto],
  'san-miguel-river-down-valley-specie-creek': [sanMiguelDownValleyPhoto],
  'san-miguel-river-specie-beaver': [sanMiguelSpecieBeaverPhoto],
  'eagle-river-riverbend-edwards': [eagleRiverRiverbendEdwardsPhoto],
  'cross-creek-minturn': [crossCreekMinturnPhoto],
  'upper-roaring-fork-weller-difficult': [upperRoaringForkWellerDifficultPhoto],
  'roaring-fork-south-gate-north-star': [roaringForkSouthGateNorthStarPhoto],
  'roaring-fork-slaughterhouse': [roaringForkSlaughterhousePhoto],
  'roaring-fork-basalt-carbondale': [roaringForkBasaltCarbondalePhoto],
  'crystal-river-marble-redstone': [crystalRiverMarbleRedstonePhoto],
  'roaring-fork-pink-to-black': [roaringForkPinkToBlackPhoto],
  'colorado-river-big-sur': [coloradoRiverBigSurPhoto],
  'colorado-river-riverbend-corn-lake': [coloradoRiverRiverbendCornLakePhoto],
  'colorado-river-corn-lake-redlands': [coloradoRiverCornLakeRedlandsPhoto],
  'taylor-river-748-pieplant': [taylorRiver748PieplantPhoto],
  'taylor-river-todds-slot': [taylorRiver748PieplantPhoto],
  'taylor-river-five-mile-almont': [taylorRiver748PieplantPhoto],
  'east-river-cb-south-almont': [eastRiverLowerPhoto],
  'gunnison-river-almont-north-bridge': [gunnisonTownRunPhoto],
  'gunnison-river-whitewater-park': [gunnisonTownRunPhoto],
  'gunnison-river-chukar-gunnison-forks': [gunnisonTownRunPhoto],
  'uwharrie-river-low-water-bridge-hwy-109': [uwharrieRiverLowWaterBridgePhoto],
  'grizzly-creek-two-rivers': [grizzlyCreekTwoRiversPhoto],
  'lower-colorado-two-rivers-south-canyon': [lowerColoradoTwoRiversSouthCanyonPhoto],
  'james-river-bent-creek-state-park': [
    {
      id: 'james-river-state-park-commons',
      src: '/gallery/james-river-bent-creek-state-park/james-river-state-park.jpg',
      alt: 'The James River reflects autumn foliage beside a bench at James River State Park.',
      caption: 'James River at the state-park end of the route',
      credit: 'Virginia State Parks staff via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'south-fork-shenandoah-newport-white-house': [
    {
      id: 'south-fork-shenandoah-rileyville-usgs',
      src: '/gallery/south-fork-shenandoah-newport-white-house/south-fork-near-rileyville.jpg',
      alt: 'An aerial view follows the South Fork Shenandoah River near Rileyville with Blue Ridge mountains beyond.',
      caption: 'South Fork Shenandoah near Rileyville; downstream river context',
      credit: 'Spencer Tassone / U.S. Geological Survey',
      takenLabel: 'USGS: CC BY 4.0',
    },
  ],
  'north-fork-shenandoah-meems-chapmans': [
    {
      id: 'north-fork-shenandoah-woodstock-commons',
      src: '/gallery/north-fork-shenandoah-meems-chapmans/north-fork-near-woodstock.jpg',
      alt: 'The shallow North Fork Shenandoah River flows over a rocky bed near Woodstock, Virginia.',
      caption: 'North Fork Shenandoah near Woodstock; river-corridor context',
      credit: 'Antepenultimate via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'hardware-river-route-6-wma-bridge': [
    {
      id: 'hardware-river-aqueduct-commons',
      src: '/gallery/hardware-river-route-6-wma-bridge/hardware-river-aqueduct.jpg',
      alt: 'The historic stone Hardware River aqueduct spans the wooded river corridor.',
      caption: 'Hardware River aqueduct; lower-river historic context',
      credit: 'Redandblue32 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'james-river-pony-pasture-reedy-creek': [
    {
      id: 'james-river-reedy-creek-commons',
      src: '/gallery/james-river-pony-pasture-reedy-creek/james-river-from-reedy-creek.jpg',
      alt: 'The James River viewed from Reedy Creek with the Virginia War Memorial Carillon in the distance.',
      caption: 'James River from the Reedy Creek takeout area',
      credit: 'Sean Dudley via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'brule-river-lima-grade-gunflint-trail': [bruleRiverMinnesotaPhoto],
  'brule-river-gunflint-trail-northern-light': [bruleRiverMinnesotaPhoto],
  'brule-river-lima-grade-northern-light': [bruleRiverMinnesotaPhoto],
  'brule-river-sauna-bath-highway-61': [bruleRiverMinnesotaPhoto],
  'knife-river-county-102-knife-river-beach': [knifeRiverMinnesotaPhoto],
  'big-sucker-creek-county-33-lake-superior': [bigSuckerCreekMinnesotaPhoto],
  'pigeon-river-old-highway-61-highway-61': [pigeonRiverMinnesotaPhoto],
  'pigeon-river-partridge-falls-old-highway-61': [upperPigeonRiverMinnesotaPhoto],
  'platte-river-honor-upper': [
    {
      id: 'platte-river-sleeping-bear-commons',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Platte%20River%20%288ace9b67-6c34-4bfe-9b2d-a6c84d072faf%29.jpg?width=1600',
      alt: 'Visitors float on the Platte River in Sleeping Bear Dunes National Lakeshore, Michigan.',
      caption: 'Platte River in Sleeping Bear Dunes National Lakeshore',
      credit: 'Spencer Grady-Pawl / National Park Service via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'devil-track-river-lake-maple-hill': [devilTrackLakeMinnesotaPhoto],
  'devil-track-river-maple-hill-lake-superior': [lowerDevilTrackMinnesotaPhoto],
  'cascade-river-grade-cascade-road': [cascadeRiverMinnesotaPhoto],
  'kadunce-river-sht-highway-61': [kadunceRegionalMinnesotaPhoto],
  'poplar-river-lutsen-seventh-bridge': [poplarRiverMinnesotaPhoto],
  'baptism-river-eckbeck-river-mouth': [baptismRiverMinnesotaPhoto],
  'beaver-river-lax-lake-highway-61': [beaverRiverMinnesotaPhoto],
  'west-fork-white-river-barlow-mcculloch': [
    {
      id: 'west-washington-street-bridge-muncie-commons',
      src: '/gallery/west-fork-white-river-barlow-mcculloch/west-washington-street-bridge-muncie.jpg',
      alt: 'The historic West Washington Street Bridge crosses the White River beside the riverfront trail in Muncie.',
      caption: 'White River at West Washington Street in Muncie',
      credit: 'Nyttend via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'west-fork-white-river-morrows-meadow-canoe-country': [
    {
      id: 'white-river-muncie-commons',
      src: '/gallery/west-fork-white-river-morrows-meadow-canoe-country/white-river-muncie.jpg',
      alt: 'The shallow White River curves past a wooded bank and riverfront trail in Muncie.',
      caption: 'White River corridor in Muncie',
      credit: 'Rafaela Ely via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'west-fork-white-river-canoe-country-edgewater': [
    {
      id: 'white-river-kayaking-indianapolis-commons',
      src: '/gallery/west-fork-white-river-canoe-country-edgewater/white-river-kayaking-indianapolis.jpg',
      alt: 'A group of kayakers paddles the White River with the Indianapolis skyline in the distance.',
      caption: 'Kayaking the White River farther downstream in Indianapolis',
      credit: "City of Indianapolis Mayor's Office via Wikimedia Commons",
      takenLabel: 'Wikimedia Commons: CC0',
    },
  ],
  'des-moines-river-bentonsport-bonaparte': [
    {
      id: 'des-moines-river-bonaparte-commons',
      src: '/gallery/des-moines-river-bentonsport-bonaparte/des-moines-river-bonaparte.jpg',
      alt: 'The Des Moines River flows past Bonaparte riverfront buildings and the old lock structure under a bright sky.',
      caption: 'Des Moines River at Bonaparte',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'south-skunk-river-lekwa-sopers-mill': [
    {
      id: 'skunk-river-iowa-commons',
      src: '/gallery/south-skunk-river-lekwa-sopers-mill/skunk-river-iowa.jpg',
      ...skunkRiverIowaCommonsMetadata,
    },
  ],
  'south-skunk-river-sleepy-hollow-river-valley': [
    {
      id: 'skunk-river-iowa-commons',
      src: '/gallery/south-skunk-river-sleepy-hollow-river-valley/skunk-river-iowa.jpg',
      ...skunkRiverIowaCommonsMetadata,
    },
  ],
  'south-skunk-river-sopers-mill-peterson-park': [
    {
      id: 'skunk-river-iowa-commons',
      src: '/gallery/south-skunk-river-sopers-mill-peterson-park/skunk-river-iowa.jpg',
      ...skunkRiverIowaCommonsMetadata,
    },
  ],
  'south-skunk-river-ames-13th-street': [
    {
      id: 'skunk-river-iowa-commons',
      src: '/gallery/south-skunk-river-ames-13th-street/skunk-river-iowa.jpg',
      ...skunkRiverIowaCommonsMetadata,
    },
  ],
  'middle-river-forest-park-schildberg': [
    {
      id: 'middle-river-iowa-upstream-commons',
      src: '/gallery/middle-river-forest-park-schildberg/middle-river-iowa-upstream.jpg',
      ...middleRiverIowaUpstreamCommonsMetadata,
    },
  ],
  'middle-river-schildberg-roseman': [
    {
      id: 'middle-river-iowa-upstream-commons',
      src: '/gallery/middle-river-schildberg-roseman/middle-river-iowa-upstream.jpg',
      ...middleRiverIowaUpstreamCommonsMetadata,
    },
  ],
  'upper-iowa-river-kendallville-bluffton': [
    {
      id: 'upper-iowa-river-new-albin-commons',
      src: '/gallery/upper-iowa-river-kendallville-bluffton/upper-iowa-river-new-albin.jpg',
      ...upperIowaRiverNewAlbinCommonsMetadata,
    },
  ],
  'upper-iowa-river-chimney-rock-malanaphy': [
    {
      id: 'upper-iowa-river-new-albin-commons',
      src: '/gallery/upper-iowa-river-chimney-rock-malanaphy/upper-iowa-river-new-albin.jpg',
      ...upperIowaRiverNewAlbinCommonsMetadata,
    },
  ],
  'upper-iowa-river-malanaphy-trout-run': [
    {
      id: 'upper-iowa-river-new-albin-commons',
      src: '/gallery/upper-iowa-river-malanaphy-trout-run/upper-iowa-river-new-albin.jpg',
      ...upperIowaRiverNewAlbinCommonsMetadata,
    },
  ],
  'maquoketa-river-mon-maq-pictured-rocks': [
    {
      id: 'maquoketa-river-usgs',
      src: '/gallery/maquoketa-river-mon-maq-pictured-rocks/maquoketa-river-usgs.jpg',
      alt: 'A person fishes from a rock in the Maquoketa River, with wooded banks and a shallow rocky channel around them.',
      caption: 'Maquoketa River in Iowa',
      credit: 'Mara Koenig/USFWS via USGS',
      takenLabel: 'USGS asset: public domain',
    },
  ],
  'maquoketa-river-backbone-dundee': [
    {
      id: 'backbone-state-park-usgs',
      src: '/gallery/maquoketa-river-backbone-dundee/backbone-state-park-usgs.jpg',
      alt: 'The Maquoketa River runs below the rocky wooded bluffs of Backbone State Park.',
      caption: 'Maquoketa River at Backbone State Park',
      credit: 'USGS',
      takenLabel: 'USGS asset: public domain',
    },
  ],
  'turkey-river-big-spring-elkader': [
    {
      id: 'elkader-keystone-bridge-loc',
      src: '/gallery/turkey-river-big-spring-elkader/elkader-keystone-bridge.jpg',
      ...elkaderKeystoneBridgeLocMetadata,
    },
  ],
  'boone-river-riverside-albright': [
    {
      id: 'boone-river-iowa-commons',
      src: '/gallery/boone-river-riverside-albright/boone-river-iowa.jpg',
      ...booneRiverIowaCommonsMetadata,
    },
  ],
  'boone-river-albright-tunnel-mill': [
    {
      id: 'boone-river-iowa-commons',
      src: '/gallery/boone-river-riverside-albright/boone-river-iowa.jpg',
      ...booneRiverIowaCommonsMetadata,
    },
  ],
  'boone-river-tunnel-mill-bells-mill': [
    {
      id: 'boone-river-iowa-commons',
      src: '/gallery/boone-river-riverside-albright/boone-river-iowa.jpg',
      ...booneRiverIowaCommonsMetadata,
    },
  ],
  'boone-river-bells-mill-boone-forks': [
    {
      id: 'boone-river-iowa-commons',
      src: '/gallery/boone-river-riverside-albright/boone-river-iowa.jpg',
      ...booneRiverIowaCommonsMetadata,
    },
  ],
  'big-fork-river-highway-6-south-north': [
    {
      id: 'big-fork-boat-launch-commons',
      src: '/gallery/big-fork-river-highway-6-south-north/big-fork-boat-launch.jpg',
      alt: 'A grassy Big Fork River boat launch slopes down toward a narrow river channel under a bright summer sky.',
      caption: 'Big Fork River boat launch in Bigfork',
      credit: 'Tony Webster via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'big-fork-river-highway-6-south-johnson': [
    {
      id: 'big-fork-boat-launch-same-river-commons',
      src: '/gallery/big-fork-river-highway-6-south-north/big-fork-boat-launch.jpg',
      ...bigForkBoatLaunchSameRiverCommonsMetadata,
    },
  ],
  'big-fork-river-highway-6-north-big-falls-east': [
    {
      id: 'big-fork-boat-launch-same-river-commons',
      src: '/gallery/big-fork-river-highway-6-south-north/big-fork-boat-launch.jpg',
      ...bigForkBoatLaunchSameRiverCommonsMetadata,
    },
  ],
  'big-fork-river-dora-lake-big-fork': [
    {
      id: 'big-fork-lime-street-boat-launch-commons',
      src: '/gallery/big-fork-river-highway-6-south-north/big-fork-boat-launch.jpg',
      alt: 'The grassy public boat launch in Bigfork slopes to the Big Fork River under a bright summer sky.',
      caption: "Big Fork River at the route's Bigfork / Lime Street finish",
      credit: 'Tony Webster via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'little-fork-river-dentaybow-fiedler': [
    {
      id: 'little-fork-river-cook-rapids-dpla',
      src: '/gallery/little-fork-river-dentaybow-fiedler/little-fork-river-cook-rapids.webp',
      ...littleForkRiverCookRapidsDplaMetadata,
    },
  ],
  'little-fork-river-dentaybow-devereaux': [
    {
      id: 'little-fork-river-cook-rapids-dpla',
      src: '/gallery/little-fork-river-dentaybow-fiedler/little-fork-river-cook-rapids.webp',
      ...littleForkRiverCookRapidsDplaMetadata,
    },
  ],
  'little-fork-river-highway-73-samuelson': [
    {
      id: 'little-fork-river-cook-rapids-dpla',
      src: '/gallery/little-fork-river-dentaybow-fiedler/little-fork-river-cook-rapids.webp',
      ...littleForkRiverCookRapidsDplaMetadata,
    },
  ],
  'little-fork-river-highway-73-silverdale': [
    {
      id: 'little-fork-river-cook-rapids-dpla',
      src: '/gallery/little-fork-river-dentaybow-fiedler/little-fork-river-cook-rapids.webp',
      ...littleForkRiverCookRapidsDplaMetadata,
    },
  ],
  'little-beaver-creek-pioneer-village-sprucevale': [
    {
      id: 'little-beaver-creek-ohio-river-water-trail-commons',
      src: '/gallery/little-beaver-creek-pioneer-village-sprucevale/little-beaver-creek-ohio-river-water-trail.webp',
      ...littleBeaverCreekOhioRiverWaterTrailCommonsMetadata,
    },
  ],
  'little-beaver-creek-sprucevale-lock-57-park': [
    {
      id: 'little-beaver-creek-ohio-river-water-trail-commons',
      src: '/gallery/little-beaver-creek-pioneer-village-sprucevale/little-beaver-creek-ohio-river-water-trail.webp',
      ...littleBeaverCreekOhioRiverWaterTrailCommonsMetadata,
    },
  ],
  'little-beaver-creek-pioneer-village-lock-57-park': [
    {
      id: 'little-beaver-creek-ohio-river-water-trail-commons',
      src: '/gallery/little-beaver-creek-pioneer-village-sprucevale/little-beaver-creek-ohio-river-water-trail.webp',
      ...littleBeaverCreekOhioRiverWaterTrailCommonsMetadata,
    },
  ],
  'little-miami-river-rogers-ballpark-carl-rahe': [
    {
      id: 'little-miami-river-loveland-commons',
      src: '/gallery/little-miami-river-rogers-ballpark-carl-rahe/little-miami-river-loveland-commons.webp',
      alt: 'Paddlers move down the Little Miami River near Loveland, Ohio, with wooded banks and a broad gravel bar under clear sky.',
      caption: 'Little Miami River near Loveland',
      credit: 'AndyHemmerCincinnati via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'red-lake-river-smiley-bridge-centennial-park': [
    {
      id: 'red-lake-river-red-lake-falls-kiddle',
      src: '/gallery/red-lake-river-smiley-bridge-centennial-park/red-lake-river-red-lake-falls.jpg',
      ...redLakeRiverRedLakeFallsKiddleMetadata,
    },
  ],
  'red-lake-river-sportsmans-huot': [
    {
      id: 'red-lake-river-red-lake-falls-kiddle',
      src: '/gallery/red-lake-river-sportsmans-huot/red-lake-river-red-lake-falls.jpg',
      ...redLakeRiverRedLakeFallsKiddleMetadata,
    },
  ],
  'red-lake-river-huot-highway-75-bypass': [
    {
      id: 'red-lake-river-crookston-usace-commons',
      src: '/gallery/red-lake-river-crookston/red-lake-river-crookston.jpg',
      alt: 'An aerial view shows the Red Lake River making several broad bends through Crookston, Minnesota.',
      caption: 'Red Lake River winding through the Crookston portion of the route',
      credit: 'Tom Crump / U.S. Army Corps of Engineers via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'red-lake-river-crookston-fisher': [
    {
      id: 'red-lake-river-crookston-usace-commons',
      src: '/gallery/red-lake-river-crookston/red-lake-river-crookston.jpg',
      alt: 'An aerial view shows the Red Lake River making several broad bends through Crookston, Minnesota.',
      caption: 'Red Lake River at the Crookston start of the route',
      credit: 'Tom Crump / U.S. Army Corps of Engineers via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'chippewa-river-lentz-watson-lions-park': [
    {
      id: 'chippewa-river-commons',
      src: '/gallery/chippewa-river-lentz-watson-lions-park/chippewa-river.webp',
      alt: 'The Chippewa River winds through a broad grassy corridor under a bright sky.',
      caption: 'Chippewa River in Minnesota',
      credit: 'Wikideas1 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC0',
    },
  ],
  'juniata-river-granville-mifflin': [
    {
      id: 'juniata-river-lewistown-commons',
      src: '/gallery/juniata-river-granville-victory-park/juniata-river-lewistown.webp',
      alt: 'The Juniata River flows west of the Pennsylvania Route 103 bridge in Lewistown under a bright early-summer sky.',
      caption: 'Juniata River west of PA 103 in Lewistown',
      credit: 'Dough4872 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'sauk-river-spring-hill-st-martin': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-spring-hill-frogtown': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-frogtown-heims-mill': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-st-martin-frogtown': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-st-martin-rockville': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-frogtown-rockville': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-frogtown-eagle-park': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-frogtown-miller-landing': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-frogtown-knights-of-columbus': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-rockville-miller-landing': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-rockville-knights-of-columbus': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-rockville-heims-mill': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-pineview-heims-mill': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-st-martin-eagle-park': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-eagle-knights-of-columbus': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-eagle-heims-mill': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-miller-landing-knights-of-columbus': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-miller-landing-heims-mill': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'sauk-river-knights-of-columbus-heims-mill': [
    {
      id: 'sauk-river-sartell-commons',
      src: '/gallery/sauk-river-spring-hill-st-martin/sauk-river-sartell.jpg',
      ...saukRiverSartellCommonsMetadata,
    },
  ],
  'cottonwood-river-juenemann-springfield': [
    {
      id: 'cottonwood-river-flandrau-commons',
      src: '/gallery/cottonwood-river-juenemann-springfield/cottonwood-river-flandrau.jpg',
      alt: 'The Cottonwood River bends through Flandrau State Park with green wooded banks and a partly cloudy sky.',
      caption: 'Cottonwood River at Flandrau State Park',
      credit: 'Tony Webster via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'minnesota-river-thompson-ferry-carver': [
    {
      id: 'carver-rapids-usfws',
      src: '/gallery/minnesota-river-thompson-ferry-carver/carver-rapids.jpg',
      alt: 'Autumn leaves hang above the Minnesota River at Carver Rapids, with shallow current moving past wooded banks.',
      caption: 'Carver Rapids on the Minnesota River',
      credit: 'Mara Koenig/USFWS via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'north-fork-crow-river-rockford-riverside': [
    {
      id: 'crow-river-rockford-commons',
      src: '/gallery/north-fork-crow-river-rockford-riverside/crow-river-rockford.jpg',
      alt: 'The Crow River flows under a railroad bridge in Rockford, Minnesota, with people sitting near the water at the landing.',
      caption: 'Crow River at Rockford',
      credit: 'Jerry Huddleston via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'south-fork-crow-river-rick-johnson-lake-rebecca': [
    {
      id: 'south-fork-crow-river-commons',
      src: '/gallery/south-fork-crow-river-rick-johnson-lake-rebecca/south-fork-crow-river.jpg',
      alt: 'The South Fork Crow River flows through a grassy rural corridor with trees along the far bank.',
      caption: 'South Fork Crow River near Cosmos',
      credit: 'Tim Kiser via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.5',
    },
  ],
  'rice-creek-peltier-to-long-lake': [
    {
      id: 'rice-creek-user-photo-1',
      src: '/gallery/rice-creek-peltier-to-long-lake/rice-creek-1.webp',
      alt: 'Rice Creek flowing under bright sun with sparkling water, grassy banks, and early spring trees along the channel.',
      caption: 'Open bend on Rice Creek',
      credit: 'Photo by user',
      takenLabel: 'Taken April 17, 2026',
    },
    {
      id: 'rice-creek-user-photo-2',
      src: '/gallery/rice-creek-peltier-to-long-lake/rice-creek-2.webp',
      alt: 'Rice Creek from kayak level with calm current, grassy banks, and leafless trees arching over the water.',
      caption: 'Kayak-level view on Rice Creek',
      credit: 'Photo by user',
      takenLabel: 'Taken April 17, 2026',
    },
  ],
  'mississippi-river-norin-babcock': [
    {
      id: 'mississippi-norin-landing-user-1',
      src: '/gallery/mississippi-river-norin-babcock/norin-landing-1.jpg',
      alt: 'A rocky Mississippi River landing at Norin with canoes pulled up beside the launch and wooded banks across the channel.',
      caption: 'Norin Landing on the Mississippi',
      credit: 'Photo by user',
      takenLabel: 'Taken April 17, 2026',
    },
    {
      id: 'mississippi-norin-landing-user-2',
      src: '/gallery/mississippi-river-norin-babcock/norin-landing-2.jpg',
      alt: 'The Mississippi River flows past a shallow gravel shore at Norin Landing under a clear blue sky.',
      caption: 'Shoreline at Norin Landing',
      credit: 'Photo by user',
      takenLabel: 'Taken April 17, 2026',
    },
  ],
  'minnehaha-creek-grays-bay-longfellow-lagoon': [
    {
      id: 'minnehaha-creek-commons-2017',
      src: '/gallery/minnehaha-creek-grays-bay-longfellow-lagoon/minnehaha-creek-oct-2017.webp',
      alt: 'Minnehaha Creek flows through a wooded Minneapolis park corridor with autumn leaves along the banks.',
      caption: 'Autumn flow on Minnehaha Creek',
      credit: 'Thomson200 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC0',
    },
  ],
  'minnesota-river-judson-land-of-memories': [
    {
      id: 'land-of-memories-park-commons',
      src: '/gallery/minnesota-river-judson-land-of-memories/land-of-memories-park.jpg',
      alt: 'A winter view of Land of Memories Park in Mankato with the broad river corridor and snow-covered trees.',
      caption: 'Land of Memories Park on the Minnesota River',
      credit: 'Tony Webster via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'cannon-river-welch': [
    {
      id: 'cannon-welch-commons',
      src: '/gallery/cannon-river-welch/cannon-welch.jpg',
      alt: 'The Cannon River flows through Welch Township in spring with wooded banks and a broad current.',
      caption: 'Spring flow on the Cannon at Welch',
      credit: 'Iulus Ascanius via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'cannon-river-faribault-dundas': [
    {
      id: 'cannon-northfield-dpla',
      src: '/gallery/cannon-river-faribault-dundas/cannon-northfield.jpg',
      alt: 'A historic view of the Cannon River near Northfield, Minnesota, with the river channel and wooded banks visible.',
      caption: 'Historic Cannon River view near Northfield',
      credit: 'Carleton College via DPLA/Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'kettle-river-lower-kettle-5-to-6': [
    {
      id: 'kettle-banning-commons',
      src: '/gallery/kettle-river-lower-kettle-5-to-6/kettle-banning-state-park.jpg',
      alt: 'The Kettle River winds through Banning State Park with evergreen trees and rocky banks along the channel.',
      caption: 'Kettle River at Banning State Park',
      credit: 'Tony Webster via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'root-river-lanesboro-peterson': [
    {
      id: 'root-peterson-nara',
      src: '/gallery/root-river-lanesboro-peterson/root-near-peterson.jpg',
      alt: 'The Root River winds through bluff country near Peterson with wooded slopes rising above the water.',
      caption: 'Root River near Peterson',
      credit: 'U.S. National Archives and Records Administration via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'root-river-rushford-houston': [
    {
      id: 'root-houston-commons',
      src: '/gallery/root-river-rushford-houston/root-river-houston.jpg',
      alt: 'The Root River near Houston reflects bright clouds with trees lining both sides of the channel.',
      caption: 'Root River by Houston',
      credit: 'Wikideas1 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC0',
    },
  ],
  'st-croix-river-fox-highway-70': [
    {
      id: 'st-croix-vantage',
      src: '/gallery/st-croix-river-fox-highway-70/vantage.jpg',
      alt: 'A bright slash of river cleaves two dark sides of a gorge from upper right to lower left. The cliff tops are dense with trees, whose tops are distinct against the sky above while their reflection obscures the water below. The silhouette of one pine tree on the right side is framed by bright river water.',
      caption: 'Deep gorge view on the St. Croix',
      credit: 'NPS / Pete Wintersteen',
      takenLabel: 'NPS asset: public domain',
    },
    {
      id: 'st-croix-bluffs-with-branches',
      src: '/gallery/st-croix-river-fox-highway-70/bluffs-with-branches.jpg',
      alt: 'A view unique to the wintertime, as much of what is in the frame would otherwise be obscured by leaves. Central to the composition is the St. Croix River, crossed in the center of the frame by a bridge. The sense of the height from which the photograph was taken is enhanced by a section of undercut cliff in the lower right side.',
      caption: 'Bluff-country St. Croix with bridge crossing',
      credit: 'NPS / Pete Wintersteen',
      takenLabel: 'NPS asset: public domain',
    },
    {
      id: 'st-croix-lower-lake',
      src: '/gallery/st-croix-river-fox-highway-70/lower-lake.webp',
      alt: 'Emerging on the right side of the composition, the calm reflective river passes under trees on the opposite side of the bank and then bends away from the viewer on the left side, and once more to the left and disappears out of frame. Animal tracks can be seen in snow along the riverbank.',
      caption: 'Quiet bend on the St. Croix',
      credit: 'NPS / Pete Wintersteen',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'namekagon-river-big-bend-trego': [
    {
      id: 'namekagon-mirror',
      src: '/gallery/namekagon-river-big-bend-trego/namekagon-mirror.jpg',
      alt: 'Trees on both sides of a river reach skyward towards bright puffy clouds on an idyllic day. A strong horizontal line divides the image at the center, over which the upper portion is reflected like mirror on calm water below.',
      caption: 'Calm mirrored stretch on the Namekagon',
      credit: 'NPS Photo / Pete Wintersteen',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'mississippi-river-east-river-flats-hidden-falls': [
    {
      id: 'mississippi-minneapolis-skyline',
      src: '/gallery/mississippi-river-east-river-flats-hidden-falls/minneapolis-skyline.webp',
      alt: 'The Mississippi River curves through a wooded gorge with the Minneapolis skyline visible in the distance and a rail bridge crossing the river.',
      caption: 'Mississippi gorge view toward downtown Minneapolis',
      credit: 'Tom Koerner/USFWS',
      takenLabel: 'USFWS asset: public domain',
    },
  ],
  'mississippi-river-hidden-falls-harriet-island': [
    {
      id: 'hidden-falls-st-paul-commons',
      src: '/gallery/mississippi-river-hidden-falls-harriet-island/hidden-falls-st-paul.jpg',
      alt: 'An aerial view of the Mississippi River shoreline at Hidden Falls in Saint Paul, with a sandy bank, riverside trail, trees, and power lines.',
      caption: 'Mississippi River shoreline at Hidden Falls',
      credit: 'Gabriel Vanslette via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 3.0',
    },
  ],
  'minnesota-river-henderson-belle-plaine': [
    {
      id: 'minnesota-river-valley-refuge',
      src: '/gallery/minnesota-river-henderson-belle-plaine/minnesota-valley-refuge.jpg',
      ...minnesotaRiverValleyRefugeMetadata,
    },
  ],
  'minnesota-river-le-sueur-henderson': [
    {
      id: 'minnesota-river-valley-refuge',
      src: '/gallery/minnesota-river-henderson-belle-plaine/minnesota-valley-refuge.jpg',
      ...minnesotaRiverValleyRefugeMetadata,
    },
  ],
  'minnesota-river-henderson-station-thompson-ferry': [
    {
      id: 'minnesota-river-valley-refuge',
      src: '/gallery/minnesota-river-henderson-belle-plaine/minnesota-valley-refuge.jpg',
      ...minnesotaRiverValleyRefugeMetadata,
    },
  ],
  'minnesota-river-belle-plaine-thompson-ferry': [
    {
      id: 'minnesota-river-valley-refuge',
      src: '/gallery/minnesota-river-henderson-belle-plaine/minnesota-valley-refuge.jpg',
      ...minnesotaRiverValleyRefugeMetadata,
    },
  ],
  'minnesota-river-belle-plaine-carver': [
    {
      id: 'minnesota-river-valley-refuge',
      src: '/gallery/minnesota-river-henderson-belle-plaine/minnesota-valley-refuge.jpg',
      ...minnesotaRiverValleyRefugeMetadata,
    },
  ],
  'kickapoo-river-ontario-rockton': [
    {
      id: 'kickapoo-river-valley-commons',
      src: '/gallery/kickapoo-river-ontario-rockton/kickapoo-river-valley.jpg',
      alt: 'The Kickapoo River valley stretches below wooded hills at sunset in the Driftless Area.',
      caption: 'Kickapoo River valley near Wildcat Mountain',
      credit: 'Yinan Chen via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'wisconsin-river-muscoda-blue-river': [
    {
      id: 'wisconsin-river-muscoda-nara',
      src: '/gallery/wisconsin-river-muscoda-blue-river/wisconsin-river-muscoda-nara.jpg',
      alt: 'Canoes and paddlers reach Muscoda on the Wisconsin River during a 1973 historical river trip.',
      caption: 'Wisconsin River at Muscoda',
      credit: 'Ted Rozumalski / NARA via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'upper-iowa-river-cattle-creek-bluffton': [
    {
      id: 'upper-iowa-river-new-albin-commons',
      src: '/gallery/upper-iowa-river-cattle-creek-bluffton/upper-iowa-river-new-albin.jpg',
      ...upperIowaRiverNewAlbinCommonsMetadata,
    },
  ],
  'volga-river-osborne-mederville': [
    {
      id: 'mederville-bridge-volga-river-loc',
      src: '/gallery/volga-river-osborne-mederville/mederville-bridge-volga-river.jpg',
      ...medervilleBridgeVolgaRiverLocMetadata,
    },
  ],
  'volga-river-mederville-littleport': [
    {
      id: 'mederville-bridge-volga-river-loc',
      src: '/gallery/volga-river-mederville-littleport/mederville-bridge-volga-river.jpg',
      ...medervilleBridgeVolgaRiverLocMetadata,
    },
  ],
  'turkey-river-elkader-motor-mill': [
    {
      id: 'elkader-keystone-bridge-loc',
      src: '/gallery/turkey-river-elkader-motor-mill/elkader-keystone-bridge.jpg',
      ...elkaderKeystoneBridgeLocMetadata,
    },
  ],
  'yellow-river-volney-sixteen-bridge': [
    {
      id: 'yellow-river-effigy-mounds-goodfreephotos',
      src: '/gallery/yellow-river-volney-sixteen-bridge/yellow-river-effigy-mounds.jpg',
      alt: 'The Yellow River curves through a wooded valley below a high overlook in northeast Iowa.',
      caption: 'Yellow River in northeast Iowa',
      credit: 'Yinan Chen / GoodFreePhotos via Wikimedia Commons',
      takenLabel: 'Public domain dedication',
    },
  ],
  'yellow-river-sixteen-bridge-highway-76': [
    {
      id: 'yellow-river-effigy-mounds-goodfreephotos',
      src: '/gallery/yellow-river-sixteen-bridge-highway-76/yellow-river-effigy-mounds.jpg',
      alt: 'The Yellow River curves through a wooded valley below a high overlook in northeast Iowa.',
      caption: 'Yellow River near Effigy Mounds',
      credit: 'Yinan Chen / GoodFreePhotos via Wikimedia Commons',
      takenLabel: 'Public domain dedication',
    },
  ],
  'shiawassee-river-byron-brady-street': [
    {
      id: 'shiawassee-river-paddle-commons',
      src: '/gallery/shiawassee-river-byron-walnut-hills/shiawassee-river-paddle.jpg',
      ...shiawasseeRiverPaddleCommonsMetadata,
    },
  ],
  'shiawassee-river-mccurdy-cole-park': [
    {
      id: 'shiawassee-river-paddle-commons',
      src: '/gallery/shiawassee-river-mccurdy-harmon-patridge/shiawassee-river-paddle.jpg',
      ...shiawasseeRiverPaddleCommonsMetadata,
    },
  ],
  'milwaukee-river-newburg-fredonia': [
    {
      id: 'milwaukee-river-january-2026-commons',
      src: '/gallery/milwaukee-river-newburg-fredonia/milwaukee-river-january-2026.webp',
      alt: 'The Milwaukee River flows through an urban winter corridor with snowy banks and bare trees.',
      caption: 'Winter view of the Milwaukee River',
      credit: 'Michael Barera via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kinnickinnic-river-glen-park-state-park': [
    {
      id: 'kinnickinnic-winter-sunset-commons',
      src: '/gallery/kinnickinnic-river-glen-park-state-park/kinnickinnic-winter-sunset.jpg',
      alt: 'A winter sunset glows over the Kinnickinnic River where it meets the St. Croix River near Kinnickinnic State Park.',
      caption: 'Kinnickinnic River at Kinnickinnic State Park',
      credit: 'Tony Webster via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'wisconsin-river-sauk-city-arena': [
    {
      id: 'wisconsin-river-ferry-bluff-commons',
      src: '/gallery/wisconsin-river-sauk-city-arena/wisconsin-river-ferry-bluff.jpg',
      alt: 'The Wisconsin River winds through a wide sandy valley below Ferry Bluff near Sauk City.',
      caption: 'Wisconsin River from Ferry Bluff near Sauk City',
      credit: 'Gripper via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'wisconsin-river-blue-river-boscobel': [
    {
      id: 'wisconsin-river-boscobel-bridge-commons',
      src: '/gallery/wisconsin-river-blue-river-boscobel/wisconsin-river-boscobel-bridge.jpg',
      alt: 'The Wisconsin River flows north of Boscobel with the U.S. 61 bridge crossing the channel.',
      caption: 'Wisconsin River north of Boscobel',
      credit: 'Wikideas1 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC0',
    },
  ],
  'wisconsin-river-boscobel-bridgeport': [
    {
      id: 'bridgeport-bridge-wisconsin-river-commons',
      src: '/gallery/wisconsin-river-boscobel-bridgeport/bridgeport-bridge-wisconsin-river.jpg',
      alt: 'The Bridgeport bridge crosses the broad lower Wisconsin River near its final miles before the Mississippi.',
      caption: 'Bridgeport bridge over the Wisconsin River',
      credit: 'Wikideas1 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC0',
    },
  ],
  'grand-river-harpersfield-hidden-valley': [
    {
      id: 'grand-river-harpersfield-covered-bridge-commons',
      src: '/gallery/grand-river-harpersfield-hidden-valley/grand-river-harpersfield-covered-bridge.jpg',
      alt: 'The Harpersfield covered bridge and adjacent road bridge cross the Grand River above low ledges and brown spring water.',
      caption: 'Grand River at Harpersfield Covered Bridge',
      credit: 'Joanna Gilkeson/USFWS via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'vermilion-river-schoepfle-mill-hollow': [
    {
      id: 'vermilion-river-birmingham-commons',
      src: '/gallery/vermilion-river-schoepfle-mill-hollow/vermilion-river-birmingham.jpg',
      alt: 'The Vermilion River bends through dense summer woods at Schoepfle Garden Metropark near Birmingham.',
      caption: 'Vermilion River at Schoepfle Garden Metropark',
      credit: 'Tim Kiser via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.5',
    },
  ],
  'vermilion-river-mill-hollow-vermilion-boat-ramp': [
    {
      id: 'vermilion-river-birmingham-commons',
      src: '/gallery/vermilion-river-schoepfle-mill-hollow/vermilion-river-birmingham.jpg',
      alt: 'The Vermilion River bends through dense summer woods at Schoepfle Garden Metropark near Birmingham.',
      caption: 'Vermilion River corridor near Birmingham',
      credit: 'Tim Kiser via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.5',
    },
  ],
  'la-crosse-river-veterans-holiday-heights': [
    {
      id: 'la-crosse-river-trail-bridge-commons',
      src: '/gallery/la-crosse-river-veterans-holiday-heights/la-crosse-river-trail-bridge.jpg',
      alt: 'An aerial view shows the La Crosse River curving through a green corridor beside rail tracks and a trail bridge.',
      caption: 'La Crosse River trail corridor',
      credit: 'Wikideas1 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC0',
    },
  ],
  'kansas-river-lecompton-lawrence-riverfront': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-lecompton-lawrence-riverfront/kansas-river-lawrence.jpg',
      ...kansasRiverLawrenceCommonsMetadata,
    },
  ],
  'kansas-river-lawrence-8th-eudora': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-lawrence-8th-eudora/kansas-river-lawrence.jpg',
      ...kansasRiverLawrenceCommonsMetadata,
    },
  ],
  'kansas-river-eudora-de-soto': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-eudora-de-soto/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River curving past Lawrence with broad sandbars, wooded banks, and city bridges in the distance.',
      caption: 'Kansas River at Lawrence, upstream of this lower-Kaw route',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-de-soto-kaw-point': [
    {
      id: 'kansas-river-kansas-city-commons',
      src: '/gallery/kansas-river-de-soto-edwardsville/kansas-river-kansas-city.jpg',
      ...kansasRiverKansasCityCommonsMetadata,
    },
  ],
  'kansas-river-eudora-turner-bridge': [
    {
      id: 'kansas-river-kansas-city-commons',
      src: '/gallery/kansas-river-de-soto-edwardsville/kansas-river-kansas-city.jpg',
      ...kansasRiverKansasCityCommonsMetadata,
    },
  ],
  'kansas-river-junction-city-ogden': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-junction-city-ogden/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-junction-city-manhattan': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-junction-city-manhattan/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-junction-city-st-george': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-manhattan-st-george/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-ogden-manhattan': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-ogden-manhattan/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-ogden-st-george': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-ogden-st-george/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-ogden-wamego': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-manhattan-st-george/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-manhattan-belvue': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-manhattan-st-george/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-blue-river-belvue': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-manhattan-st-george/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-belvue-kaw-river-state-park': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-belvue-kaw-river-state-park/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kansas-river-topeka-water-plant-seward': [
    {
      id: 'kansas-river-lawrence-commons',
      src: '/gallery/kansas-river-topeka-water-plant-seward/kansas-river-lawrence.jpg',
      alt: 'An aerial view shows the Kansas River with broad sandbars, wooded banks, and bridges in the distance.',
      caption: 'Kansas River corridor context',
      credit: 'Dicklyon via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'current-river-cedar-grove-akers': [
    {
      id: 'current-river-welch-spring-commons',
      src: '/gallery/current-river-cedar-grove-akers/current-river-welch-spring.jpg',
      alt: 'The clear Current River flows below wooded Ozark hills between Welch Spring and Akers Ferry.',
      caption: 'Current River between Welch Spring and Akers Ferry',
      credit: 'Kbh3rd via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'current-river-akers-ferry-pulltite': [
    {
      id: 'current-river-welch-spring-commons',
      src: '/gallery/current-river-akers-ferry-pulltite/current-river-welch-spring.jpg',
      alt: 'The clear Current River flows below wooded Ozark hills with gravel bars along the channel.',
      caption: 'Upper Current River corridor near Welch Spring',
      credit: 'Kbh3rd via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'current-river-pulltite-round-spring': [
    {
      id: 'current-river-welch-spring-commons',
      src: '/gallery/current-river-pulltite-round-spring/current-river-welch-spring.jpg',
      alt: 'The clear Current River flows below wooded Ozark hills with gravel bars along the channel.',
      caption: 'Current River corridor near Welch Spring',
      credit: 'Kbh3rd via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'current-river-cedar-grove-pulltite': [
    {
      id: 'current-river-welch-spring-commons',
      src: '/gallery/current-river-cedar-grove-pulltite/current-river-welch-spring.jpg',
      alt: 'The clear Current River flows below wooded Ozark hills with gravel bars and shoals along the long Upper Current corridor.',
      caption: 'Upper Current River corridor near Welch Spring',
      credit: 'Kbh3rd via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'current-river-akers-ferry-round-spring': [
    {
      id: 'current-river-welch-spring-commons',
      src: '/gallery/current-river-akers-ferry-round-spring/current-river-welch-spring.jpg',
      alt: 'The clear Current River flows below wooded Ozark hills with gravel bars along the Upper Current corridor.',
      caption: 'Upper Current River corridor near Welch Spring',
      credit: 'Kbh3rd via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'current-river-cedar-grove-round-spring': [
    {
      id: 'current-river-welch-spring-commons',
      src: '/gallery/current-river-cedar-grove-round-spring/current-river-welch-spring.jpg',
      alt: 'The clear Current River flows below wooded Ozark hills along a long Ozark National Scenic Riverways continuation.',
      caption: 'Current River corridor near Welch Spring',
      credit: 'Kbh3rd via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'jacks-fork-river-alley-spring-chilton': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-alley-spring-chilton/jacks-fork-upper.jpg',
      ...jacksForkUpperCommonsMetadata,
    },
  ],
  'jacks-fork-river-highway-17-blue-spring': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-highway-17-blue-spring/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'jacks-fork-river-highway-17-bay-creek': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-highway-17-bay-creek/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'jacks-fork-river-blue-spring-rymers': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-blue-spring-rymers/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'jacks-fork-river-blue-spring-bay-creek': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-blue-spring-bay-creek/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'jacks-fork-river-rymers-bay-creek': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-rymers-bay-creek/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'jacks-fork-river-rymers-alley-spring': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-rymers-alley-spring/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'jacks-fork-river-highway-17-alley-spring': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-highway-17-alley-spring/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'jacks-fork-river-blue-spring-alley-spring': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-blue-spring-alley-spring/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'jacks-fork-river-bay-creek-alley-spring': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-bay-creek-alley-spring/jacks-fork-upper.jpg',
      ...jacksForkUpperCommonsMetadata,
    },
  ],
  'jacks-fork-river-bay-creek-chilton': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-bay-creek-chilton/jacks-fork-upper.jpg',
      ...jacksForkUpperCommonsMetadata,
    },
  ],
  'jacks-fork-river-highway-17-chilton': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-highway-17-chilton/jacks-fork-upper.jpg',
      ...jacksForkUpperCommonsMetadata,
    },
  ],
  'jacks-fork-river-blue-spring-chilton': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-blue-spring-chilton/jacks-fork-upper.jpg',
      ...jacksForkUpperCommonsMetadata,
    },
  ],
  'jacks-fork-river-rymers-chilton': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-rymers-chilton/jacks-fork-upper.jpg',
      ...jacksForkUpperCommonsMetadata,
    },
  ],
  'current-river-waymeyer-van-buren': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-waymeyer-van-buren/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-van-buren-big-spring': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-van-buren-big-spring/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-big-spring-cataract': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-big-spring-gooseneck/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-van-buren-cataract': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-van-buren-big-spring/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-big-spring-gooseneck': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-big-spring-gooseneck/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-cataract-gooseneck': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-big-spring-gooseneck/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-waymeyer-big-spring': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-waymeyer-van-buren/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-waymeyer-cataract': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-waymeyer-van-buren/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-van-buren-gooseneck': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-van-buren-big-spring/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'current-river-waymeyer-gooseneck': [
    {
      id: 'ozark-riverways-canoeing-nps',
      src: '/gallery/current-river-big-spring-gooseneck/ozark-riverways-canoeing.jpg',
      ...ozarkRiverwaysCanoeingNpsMetadata,
    },
  ],
  'eleven-point-river-greer-crossing-turner-mill': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-greer-crossing-turner-mill/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-greer-crossing-turner-mill-south': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-greer-crossing-turner-mill-south/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-greer-crossing-whitten': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-greer-crossing-whitten/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-greer-crossing-riverton': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-greer-crossing-riverton/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-greer-crossing-narrows': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-greer-crossing-narrows/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-turner-mill-south-whitten': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-turner-mill-south-whitten/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'meramec-river-onondaga-campbell-bridge': [
    {
      id: 'meramec-river-onondaga-commons',
      src: '/gallery/meramec-river-onondaga-campbell-bridge/meramec-river-onondaga.jpg',
      alt: 'The Meramec River runs past Onondaga Cave State Park with wooded banks and low gravel edges.',
      caption: 'Meramec River at Onondaga Cave State Park',
      credit: 'Kbh3rd via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'meramec-river-scotts-ford-riverview': [
    {
      id: 'meramec-river-onondaga-commons',
      src: '/gallery/meramec-river-scotts-ford-riverview/meramec-river-onondaga.jpg',
      ...meramecRiverOnondagaCommonsMetadata,
    },
  ],
  'meramec-river-campbell-bridge-sappington-bridge': [
    {
      id: 'meramec-river-onondaga-commons',
      src: '/gallery/meramec-river-campbell-bridge-sappington-bridge/meramec-river-onondaga.jpg',
      ...meramecRiverOnondagaCommonsMetadata,
    },
  ],
  'big-piney-river-east-gate-bookers-bend': [
    {
      id: 'big-piney-river-mo-17-commons',
      src: '/gallery/big-piney-river-east-gate-bookers-bend/big-piney-river-mo-17.jpg',
      ...bigPineyRiverMo17CommonsMetadata,
    },
  ],
  'big-piney-river-sandy-shoals-boiling-spring': [
    {
      id: 'big-piney-river-mo-17-commons',
      src: '/gallery/big-piney-river-sandy-shoals-boiling-spring/big-piney-river-mo-17.jpg',
      ...bigPineyRiverMo17CommonsMetadata,
    },
  ],
  'big-piney-river-mason-bridge-slabtown': [
    {
      id: 'big-piney-river-mo-17-commons',
      src: '/gallery/big-piney-river-mason-bridge-slabtown/big-piney-river-mo-17.jpg',
      ...bigPineyRiverMo17CommonsMetadata,
    },
  ],
  'big-piney-river-slabtown-ross': [
    {
      id: 'big-piney-river-mo-17-commons',
      src: '/gallery/big-piney-river-slabtown-ross/big-piney-river-mo-17.jpg',
      ...bigPineyRiverMo17CommonsMetadata,
    },
  ],
  'shoal-creek-tipton-ford-wildcat': [
    {
      id: 'shoal-creek-inspiration-point-commons',
      src: '/gallery/shoal-creek-tipton-ford-wildcat/shoal-creek-inspiration-point.jpg',
      alt: 'Shoal Creek bends below a wooded overlook near Joplin with a shallow riffled channel visible through the trees.',
      caption: 'Shoal Creek from Inspiration Point',
      credit: 'AbeEzekowitz via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 3.0',
    },
  ],
  'jacks-fork-river-buck-hollow-rymers': [
    {
      id: 'jacks-fork-upper-commons',
      src: '/gallery/jacks-fork-river-buck-hollow-rymers/jacks-fork-upper.jpg',
      alt: 'The upper Jacks Fork River winds below wooded Ozark hills with a gravel bar along the clear channel.',
      caption: 'Upper Jacks Fork River corridor',
      credit: 'Chris M Morris via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'eleven-point-river-whitten-riverton': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-whitten-riverton/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-riverton-narrows': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-riverton-narrows/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-turner-mill-south-riverton': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-turner-mill-south-riverton/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-turner-mill-south-narrows': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-turner-mill-south-narrows/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-whitten-narrows': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-whitten-narrows/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'north-fork-white-river-north-fork-blair': [
    {
      id: 'upper-north-fork-bridge-commons',
      src: '/gallery/north-fork-white-river-north-fork-blair/upper-north-fork-bridge.jpg',
      ...upperNorthForkBridgeCommonsMetadata,
    },
  ],
  'north-fork-white-river-blair-dawt': [
    {
      id: 'upper-north-fork-bridge-commons',
      src: '/gallery/north-fork-white-river-blair-dawt/upper-north-fork-bridge.jpg',
      ...upperNorthForkBridgeCommonsMetadata,
    },
  ],
  'meramec-river-sappington-bridge-meramec-state-park': [
    {
      id: 'meramec-valley-park-commons',
      src: '/gallery/meramec-river-sappington-bridge-meramec-state-park/meramec-valley-park.jpg',
      ...meramecValleyParkCommonsMetadata,
    },
  ],
  'meramec-river-state-park-sand-ford': [
    {
      id: 'meramec-valley-park-commons',
      src: '/gallery/meramec-river-state-park-sand-ford/meramec-valley-park.jpg',
      ...meramecValleyParkCommonsMetadata,
    },
  ],
  'bryant-creek-sycamore-warren-bridge': [
    {
      id: 'bryant-creek-state-park-commons',
      src: '/gallery/bryant-creek-sycamore-warren-bridge/bryant-creek-state-park.jpg',
      alt: 'Bryant Creek flows through a wooded Missouri state park corridor with gravel bars and clear shallow water.',
      caption: 'Bryant Creek State Park',
      credit: 'Missouri State Parks via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'james-river-delaware-town-shelvin-rock': [
    {
      id: 'james-river-springfield-commons',
      src: '/gallery/james-river-delaware-town-shelvin-rock/james-river-springfield.jpg',
      ...jamesRiverSpringfieldCommonsMetadata,
    },
  ],
  'james-river-shelvin-rock-hooten-town': [
    {
      id: 'james-river-springfield-commons',
      src: '/gallery/james-river-shelvin-rock-hooten-town/james-river-springfield.jpg',
      ...jamesRiverSpringfieldCommonsMetadata,
    },
  ],
  'skunk-creek-legacy-park-farm-field': [
    {
      id: 'skunk-creek-big-sioux-confluence-commons',
      src: '/gallery/skunk-creek-legacy-park-farm-field/skunk-creek-big-sioux-confluence.jpg',
      alt: 'Skunk Creek meets the Big Sioux River in Sioux Falls below grassy banks and a cloudy sky.',
      caption: 'Skunk Creek and Big Sioux River confluence',
      credit: 'BrianHagan via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'big-sioux-river-farm-field-rotary': [
    {
      id: 'big-sioux-southern-sioux-falls-bridge-commons',
      src: '/gallery/big-sioux-river-farm-field-rotary/big-sioux-southern-sioux-falls-bridge.jpg',
      alt: 'A former railroad bridge crosses the Big Sioux River in southern Sioux Falls, now used as a pathway.',
      caption: 'Big Sioux River in southern Sioux Falls',
      credit: 'Jerry via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'split-rock-creek-split-rock-park-palisades': [
    {
      id: 'palisades-split-rock-creek-commons',
      src: '/gallery/split-rock-creek-split-rock-park-palisades/palisades-split-rock-creek.jpg',
      alt: 'Split Rock Creek runs between pink quartzite walls at Palisades State Park in South Dakota.',
      caption: 'Split Rock Creek at Palisades State Park',
      credit: 'inkknife_2000 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'vermilion-river-lowell-oglesby': [
    {
      id: 'vermilion-river-pontiac-commons',
      src: '/gallery/vermilion-river-lowell-oglesby/vermilion-river-pontiac.jpg',
      alt: 'The Vermilion River reflects autumn trees and a pale sky along a wooded Illinois riverbank.',
      caption: 'Vermilion River at Pontiac, upstream of the whitewater reach',
      credit: 'Guyute82 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'kishwaukee-river-hickory-bills-distillery': [
    {
      id: 'kishwaukee-river-state-fish-wildlife-commons',
      src: '/gallery/kishwaukee-river-hickory-bills-distillery/kishwaukee-river-state-fish-wildlife-area.jpg',
      alt: 'A low bridge crosses the Kishwaukee River in a wooded state fish and wildlife area corridor.',
      caption: 'Kishwaukee River state fish and wildlife area',
      credit: 'Prburley via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 4.0',
    },
  ],
  'kishwaukee-river-marengo-siems-hwy23': [
    {
      id: 'kishwaukee-river-state-fish-wildlife-commons-context',
      src: '/gallery/kishwaukee-river-hickory-bills-distillery/kishwaukee-river-state-fish-wildlife-area.jpg',
      alt: 'A low bridge crosses the Kishwaukee River in a wooded state fish and wildlife area corridor.',
      caption: 'Kishwaukee River context; photographed in the state fish and wildlife area',
      credit: 'Prburley via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 4.0',
    },
  ],
  'clinton-river-budd-macarthur': [
    {
      id: 'clinton-river-macomb-county-commons',
      src: '/gallery/clinton-river-budd-shadyside/clinton-river-macomb-county.jpg',
      ...clintonRiverMacombCountyCommonsMetadata,
    },
  ],
  'clinton-river-rotary-budd': [
    {
      id: 'clinton-river-macomb-county-commons',
      src: '/gallery/clinton-river-rotary-budd/clinton-river-macomb-county.jpg',
      ...clintonRiverMacombCountyCommonsMetadata,
    },
  ],
  'clinton-river-budd-shadyside': [
    {
      id: 'clinton-river-macomb-county-commons',
      src: '/gallery/clinton-river-budd-shadyside/clinton-river-macomb-county.jpg',
      ...clintonRiverMacombCountyCommonsMetadata,
    },
  ],
  'clinton-river-shadyside-macarthur': [
    {
      id: 'clinton-river-macomb-county-commons',
      src: '/gallery/clinton-river-shadyside-macarthur/clinton-river-macomb-county.jpg',
      ...clintonRiverMacombCountyCommonsMetadata,
    },
  ],
  'clinton-river-macarthur-harley-ensign': [
    {
      id: 'clinton-river-macomb-county-commons',
      src: '/gallery/clinton-river-macarthur-harley-ensign/clinton-river-macomb-county.jpg',
      ...clintonRiverMacombCountyCommonsMetadata,
    },
  ],
  'flambeau-river-highway-w-hervas': [
    {
      id: 'flambeau-river-state-forest-commons',
      src: '/gallery/flambeau-river-highway-w-hervas/flambeau-river-state-forest.jpg',
      alt: 'The Flambeau River flows through forested banks with autumn color reflected in calm water.',
      caption: 'Flambeau River State Forest',
      credit: 'Jeff the quiet via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC0',
    },
  ],
  'flambeau-river-hervas-beaver-dam': [
    {
      id: 'flambeau-river-near-bruce-usgs',
      src: '/gallery/flambeau-river-hervas-beaver-dam/flambeau-river-near-bruce-usgs.jpg',
      alt: 'The Flambeau River near Bruce flows between wooded banks with a light riffled surface.',
      caption: 'Flambeau River near Bruce',
      credit: 'Kim Wickland / USGS',
      takenLabel: 'USGS image: public domain',
    },
  ],
  'buffalo-river-ponca-kyles-landing': [
    {
      id: 'buffalo-river-ponca-low-water-bridge-commons',
      src: '/gallery/buffalo-river-ponca-kyles-landing/buffalo-river-ponca-low-water-bridge.jpg',
      alt: 'The Buffalo River flows under the low-water bridge at Ponca with forested Ozark hills in the background.',
      caption: 'Buffalo River at Ponca low-water bridge',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-ponca-steel-creek': [
    {
      id: 'buffalo-river-ponca-steel-corridor-commons',
      src: '/gallery/buffalo-river-ponca-kyles-landing/buffalo-river-ponca-low-water-bridge.jpg',
      alt: 'The Buffalo River passes under the Ponca low-water bridge with wooded Ozark hills rising behind the upper-river corridor.',
      caption: 'Upper Buffalo River at Ponca',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-pruitt-hasty': [
    {
      id: 'buffalo-river-pruitt-landing-commons',
      src: '/gallery/buffalo-river-pruitt-hasty/buffalo-river-pruitt-landing.jpg',
      alt: 'The Buffalo River flows past the Pruitt landing with wooded Ozark hills rising beyond the riverbank.',
      caption: 'Buffalo River at Pruitt Landing',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-steel-creek-kyles-landing': [
    {
      id: 'buffalo-river-steel-kyles-corridor-commons',
      src: '/gallery/buffalo-river-ponca-kyles-landing/buffalo-river-ponca-low-water-bridge.jpg',
      alt: 'The upper Buffalo River flows through the Ponca corridor with forested hills and clear moving water.',
      caption: 'Upper Buffalo River corridor near Ponca',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-ponca-erbie': [
    {
      id: 'buffalo-river-ponca-erbie-corridor-commons',
      src: '/gallery/buffalo-river-ponca-kyles-landing/buffalo-river-ponca-low-water-bridge.jpg',
      alt: 'The Buffalo River passes under the Ponca low-water bridge with wooded Ozark hills above the broader upstream corridor toward Erbie.',
      caption: 'Upper Buffalo River at Ponca',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-ponca-pruitt': [
    {
      id: 'buffalo-river-ponca-pruitt-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River bends through wooded Ozark bluffs in the long upper-district corridor from Ponca toward Pruitt.',
      caption: 'Upper Buffalo River corridor toward Pruitt',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-ponca-ozark': [
    {
      id: 'buffalo-river-ponca-ozark-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River bends through wooded Ozark bluffs in the long upper-district corridor from Ponca toward Ozark.',
      caption: 'Upper Buffalo River corridor toward Ozark',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-kyles-landing-pruitt': [
    {
      id: 'buffalo-river-ozark-pruitt-trail-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River corridor near the Ozark-to-Pruitt trail shows forested bluffs and a broad river bend.',
      caption: 'Buffalo River corridor between Ozark and Pruitt',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-steel-creek-erbie': [
    {
      id: 'buffalo-river-steel-erbie-corridor-commons',
      src: '/gallery/buffalo-river-ponca-kyles-landing/buffalo-river-ponca-low-water-bridge.jpg',
      alt: 'The upper Buffalo River passes under the Ponca low-water bridge with wooded Ozark hills rising above the corridor used by the Steel Creek to Erbie continuation.',
      caption: 'Upper Buffalo River corridor near Ponca',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-kyles-landing-erbie': [
    {
      id: 'buffalo-river-kyles-erbie-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River winds past wooded Ozark bluffs in the same upper-river corridor used for the Kyles Landing to Erbie route.',
      caption: 'Upper Buffalo River corridor',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-erbie-ozark': [
    {
      id: 'buffalo-river-erbie-ozark-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River curves through a bluff-lined Ozark corridor similar to the Erbie to Ozark segment.',
      caption: 'Buffalo River corridor near Ozark',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-kyles-landing-ozark': [
    {
      id: 'buffalo-river-kyles-ozark-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River bends through a forested Ozark bluff corridor like the longer Kyle\'s Landing to Ozark continuation.',
      caption: 'Upper Buffalo River corridor below Kyle\'s Landing',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-steel-creek-ozark': [
    {
      id: 'buffalo-river-steel-ozark-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River winds through a bluff-lined Ozark corridor similar to the longer Steel Creek to Ozark continuation.',
      caption: 'Upper Buffalo River corridor toward Ozark',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-erbie-pruitt': [
    {
      id: 'buffalo-river-erbie-pruitt-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River runs between wooded bluffs in the Erbie to Pruitt corridor.',
      caption: 'Buffalo River corridor between Erbie and Pruitt',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-steel-creek-pruitt': [
    {
      id: 'buffalo-river-steel-pruitt-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River runs through broad bends and wooded bluffs in the longer Steel Creek to Pruitt upper-district corridor.',
      caption: 'Upper Buffalo River corridor toward Pruitt',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-steel-creek-hasty': [
    {
      id: 'buffalo-river-steel-hasty-pruitt-commons',
      src: '/gallery/buffalo-river-pruitt-hasty/buffalo-river-pruitt-landing.jpg',
      alt: 'The Buffalo River flows past Pruitt Landing with wooded Ozark hills above the bank in the same corridor used for the longer Steel Creek to Hasty continuation.',
      caption: 'Buffalo River at Pruitt Landing',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-ponca-hasty': [
    {
      id: 'buffalo-river-ponca-hasty-pruitt-commons',
      src: '/gallery/buffalo-river-pruitt-hasty/buffalo-river-pruitt-landing.jpg',
      alt: 'The Buffalo River flows past Pruitt Landing with wooded Ozark hills above the bank in the same corridor used by the full Ponca to Hasty continuation.',
      caption: 'Buffalo River at Pruitt Landing',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-kyles-landing-hasty': [
    {
      id: 'buffalo-river-kyles-hasty-pruitt-commons',
      src: '/gallery/buffalo-river-pruitt-hasty/buffalo-river-pruitt-landing.jpg',
      alt: 'The Buffalo River flows past Pruitt Landing with wooded Ozark hills above the bank in the same corridor used for the longer Kyles Landing to Hasty continuation.',
      caption: 'Buffalo River at Pruitt Landing',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-erbie-hasty': [
    {
      id: 'buffalo-river-erbie-hasty-pruitt-commons',
      src: '/gallery/buffalo-river-pruitt-hasty/buffalo-river-pruitt-landing.jpg',
      alt: 'The Buffalo River flows past Pruitt Landing with wooded Ozark hills above the bank in the same corridor used for the Erbie to Hasty continuation.',
      caption: 'Buffalo River at Pruitt Landing',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-ozark-hasty': [
    {
      id: 'buffalo-river-ozark-hasty-pruitt-commons',
      src: '/gallery/buffalo-river-pruitt-hasty/buffalo-river-pruitt-landing.jpg',
      alt: 'The Buffalo River flows past Pruitt Landing with wooded Ozark hills above the bank.',
      caption: 'Buffalo River at Pruitt Landing',
      credit: 'Chris Light via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'buffalo-river-ozark-pruitt': [
    {
      id: 'buffalo-river-ozark-pruitt-corridor-nps',
      src: '/gallery/buffalo-river-kyles-landing-pruitt/buffalo-river-ozark-pruitt-trail.jpg',
      alt: 'The Buffalo River corridor between Ozark and Pruitt shows broad water, forested bluffs, and a bend through the valley.',
      caption: 'Buffalo River corridor between Ozark and Pruitt',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-tyler-bend-gilbert': [
    {
      id: 'buffalo-river-gilbert-aerial-nps',
      src: '/gallery/buffalo-river-tyler-bend-gilbert/buffalo-river-gilbert-aerial.jpg',
      alt: 'An aerial view shows the Buffalo River winding past Gilbert with wooded hills and gravel bars nearby.',
      caption: 'Buffalo River at Gilbert',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'buffalo-river-tyler-bend-grinders-ferry': [
    {
      id: 'buffalo-river-tyler-grinders-corridor-nps',
      src: '/gallery/buffalo-river-tyler-bend-gilbert/buffalo-river-gilbert-aerial.jpg',
      alt: 'An aerial view shows the middle Buffalo River winding through gravel bars and wooded hills near the Tyler Bend and Grinders Ferry corridor.',
      caption: 'Middle Buffalo River near Gilbert',
      credit: 'NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'cossatot-river-ed-banks-highway-278': [
    {
      id: 'cossatot-river-usace',
      src: '/gallery/cossatot-river-ed-banks-highway-278/cossatot-river-usace.jpg',
      alt: 'The Cossatot River runs over a rocky channel with clear water and wooded banks in southwest Arkansas.',
      caption: 'Cossatot River in Arkansas',
      credit: 'Jamie Camp/U.S. Army Corps of Engineers via Wikimedia Commons',
      takenLabel: 'USACE asset: public domain',
    },
  ],
  'mulberry-river-redding-turner-bend': [
    {
      id: 'mulberry-river-bridge-commons',
      src: '/gallery/mulberry-river-redding-turner-bend/mulberry-river-bridge.webp',
      alt: 'A steel truss bridge crosses the Mulberry River above a rocky channel lined with spring-green trees.',
      caption: 'Mulberry River bridge near Turner Bend',
      credit: 'Valis55 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'ouachita-river-remmel-whitewater-park': [
    {
      id: 'remmel-dam-commons',
      src: '/gallery/ouachita-river-remmel-whitewater-park/remmel-dam.webp',
      alt: 'Remmel Dam spans the Ouachita River with release water below the concrete spillway and wooded banks nearby.',
      caption: 'Remmel Dam on the Ouachita River',
      credit: 'Valis55 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'gasconade-river-rollins-ferry-pointers-creek': [
    {
      id: 'gasconade-river-usgs',
      src: '/gallery/gasconade-river-rollins-ferry-pointers-creek/gasconade-river-usgs.jpg',
      ...gasconadeRiverUsgsMetadata,
    },
  ],
  'gasconade-river-pointers-creek-cooper-hill': [
    {
      id: 'gasconade-river-usgs',
      src: '/gallery/gasconade-river-pointers-creek-cooper-hill/gasconade-river-usgs.jpg',
      ...gasconadeRiverUsgsMetadata,
    },
  ],
  'big-piney-river-boiling-spring-mason-bridge': [
    {
      id: 'big-piney-river-mo-17-commons',
      src: '/gallery/big-piney-river-boiling-spring-mason-bridge/big-piney-river-mo-17.jpg',
      alt: 'The Big Piney River bends below a wooded bluff and gravel bar near Missouri Route 17.',
      caption: 'Big Piney River near Missouri Route 17',
      credit: 'Inklein via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'big-piney-river-dogs-bluff-mineral-springs': [
    {
      id: 'big-piney-river-mo-17-commons',
      src: '/gallery/big-piney-river-dogs-bluff-mineral-springs/big-piney-river-mo-17.jpg',
      alt: 'The Big Piney River bends below a wooded bluff and gravel bar near Missouri Route 17.',
      caption: 'Big Piney River near Missouri Route 17',
      credit: 'Inklein via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'james-river-hl-kerr-ralph-cox': [
    {
      id: 'james-river-springfield-commons',
      src: '/gallery/james-river-hl-kerr-ralph-cox/james-river-springfield.jpg',
      alt: 'The James River flows past a low wooded bank and calm water in Springfield, Missouri.',
      caption: 'James River in Springfield',
      credit: 'Cold417 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'floyds-fork-fisherville-cane-run': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-north-beckley-creekside': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-creekside-fisherville': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-cane-run-seaton-valley': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-creekside-seaton-valley': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-north-beckley-cane-run': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-north-beckley-seaton-valley': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-seaton-valley-broad-run-valley': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-seaton-valley-cliffside': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-broad-run-valley-cliffside': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-north-beckley-fisherville': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-north-beckley-broad-run-valley': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-fisherville-broad-run-valley': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-fisherville-cliffside': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-cane-run-cliffside': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
  'floyds-fork-north-beckley-cliffside': [
    {
      id: 'floyds-fork-april-2024-commons',
      src: '/gallery/floyds-fork-fisherville-cane-run/floyds-fork-april-2024.jpg',
      ...floydsForkApril2024CommonsMetadata,
    },
  ],
'south-fork-kentucky-river-oneida-fish-creek': [
    {
      id: 'south-fork-kentucky-river-bronner-bend-commons',
      src: '/gallery/south-fork-kentucky-river-rocky-branch-cedar-valley/south-fork-kentucky-river-bronner-bend.jpg',
      ...southForkKentuckyRiverBronnerBendCommonsMetadata,
    },
  ],
'south-fork-kentucky-river-rocky-branch-bishop-bend': [
    {
      id: 'south-fork-kentucky-river-bronner-bend-commons',
      src: '/gallery/south-fork-kentucky-river-rocky-branch-cedar-valley/south-fork-kentucky-river-bronner-bend.jpg',
      ...southForkKentuckyRiverBronnerBendCommonsMetadata,
    },
  ],
  'south-fork-kentucky-river-bishop-bend-hacker-branch': [
    {
      id: 'south-fork-kentucky-river-bronner-bend-commons',
      src: '/gallery/south-fork-kentucky-river-rocky-branch-cedar-valley/south-fork-kentucky-river-bronner-bend.jpg',
      ...southForkKentuckyRiverBronnerBendCommonsMetadata,
    },
  ],
'south-fork-kentucky-river-cedar-valley-bishop-bend': [
    {
      id: 'south-fork-kentucky-river-bronner-bend-commons',
      src: '/gallery/south-fork-kentucky-river-rocky-branch-cedar-valley/south-fork-kentucky-river-bronner-bend.jpg',
      ...southForkKentuckyRiverBronnerBendCommonsMetadata,
    },
  ],
  'south-fork-kentucky-river-hacker-branch-upper-wolf-creek': [
    {
      id: 'south-fork-kentucky-river-bronner-bend-commons',
      src: '/gallery/south-fork-kentucky-river-rocky-branch-cedar-valley/south-fork-kentucky-river-bronner-bend.jpg',
      ...southForkKentuckyRiverBronnerBendCommonsMetadata,
    },
  ],
  'south-fork-kentucky-river-hacker-branch-kay-wood': [
    {
      id: 'south-fork-kentucky-river-bronner-bend-commons',
      src: '/gallery/south-fork-kentucky-river-rocky-branch-cedar-valley/south-fork-kentucky-river-bronner-bend.jpg',
      ...southForkKentuckyRiverBronnerBendCommonsMetadata,
    },
  ],
  'south-fork-kentucky-river-upper-wolf-creek-kay-wood': [
    {
      id: 'south-fork-kentucky-river-bronner-bend-commons',
      src: '/gallery/south-fork-kentucky-river-rocky-branch-cedar-valley/south-fork-kentucky-river-bronner-bend.jpg',
      ...southForkKentuckyRiverBronnerBendCommonsMetadata,
    },
  ],
'slate-creek-lions-club-old-slate-furnace': [
    {
      id: 'slate-creek-owingsville-usgs',
      src: '/gallery/slate-creek-lions-club-old-slate-furnace/slate-creek-owingsville-usgs.jpg',
      alt: 'A USGS crew works along Slate Creek at Owingsville, Kentucky, with shallow water and wooded banks behind them.',
      caption: 'Slate Creek at Owingsville',
      credit: 'Andre Ferguson/USGS',
      takenLabel: 'USGS asset: public domain',
    },
  ],
  'levisa-fork-jubilee-island-creek': [
    {
      id: 'levisa-fork-pikeville-commons',
      src: '/gallery/levisa-fork-cedar-creek-thompson-road/levisa-fork-pikeville.jpg',
      ...levisaForkPikevilleCommonsMetadata,
    },
  ],
  'levisa-fork-cedar-creek-thompson-road': [
    {
      id: 'levisa-fork-pikeville-commons',
      src: '/gallery/levisa-fork-cedar-creek-thompson-road/levisa-fork-pikeville.jpg',
      ...levisaForkPikevilleCommonsMetadata,
    },
  ],
  'levisa-fork-jubilee-thompson-road': [
    {
      id: 'levisa-fork-pikeville-commons',
      src: '/gallery/levisa-fork-cedar-creek-thompson-road/levisa-fork-pikeville.jpg',
      ...levisaForkPikevilleCommonsMetadata,
    },
  ],
  'levisa-fork-prestonsburg-airport': [
    {
      id: 'levisa-fork-pikeville-commons',
      src: '/gallery/levisa-fork-cedar-creek-thompson-road/levisa-fork-pikeville.jpg',
      ...levisaForkPikevilleCommonsMetadata,
    },
  ],
  'levisa-fork-airport-boat-ramp': [
    {
      id: 'levisa-fork-pikeville-commons',
      src: '/gallery/levisa-fork-cedar-creek-thompson-road/levisa-fork-pikeville.jpg',
      ...levisaForkPikevilleCommonsMetadata,
    },
  ],
  'levisa-fork-prestonsburg-boat-ramp': [
    {
      id: 'levisa-fork-pikeville-commons',
      src: '/gallery/levisa-fork-cedar-creek-thompson-road/levisa-fork-pikeville.jpg',
      ...levisaForkPikevilleCommonsMetadata,
    },
  ],
  'elkhorn-creek-vpa-3-aw-access': [
    {
      id: 'north-fork-elkhorn-creek-commons',
      src: '/gallery/elkhorn-creek-vpa-3-aw-access/north-fork-elkhorn-creek.jpg',
      alt: 'North Elkhorn Creek flows through a leafy Kentucky creek corridor with a low wooded bank beside the water.',
      caption: 'North Elkhorn Creek in Georgetown',
      credit: 'Sydney Poore and Russell Poore via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'big-south-fork-burnt-mill-leatherwood': [
    {
      id: 'big-south-fork-leatherwood-ford-commons',
      src: '/gallery/big-south-fork-burnt-mill-leatherwood/big-south-fork-leatherwood-ford.webp',
      alt: 'The Big South Fork flows through the wooded Leatherwood Ford gorge corridor in Tennessee.',
      caption: 'Big South Fork at Leatherwood Ford',
      credit: 'Brian Stansberry via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 3.0',
    },
  ],
  'big-south-fork-blue-heron-yamacraw': [
    {
      id: 'big-south-fork-leatherwood-ford-commons',
      src: '/gallery/big-south-fork-blue-heron-yamacraw/big-south-fork-leatherwood-ford.webp',
      ...bigSouthForkLeatherwoodFordCommonsMetadata,
    },
  ],
  'big-south-fork-blue-heron-worley': [
    {
      id: 'big-south-fork-leatherwood-ford-commons',
      src: '/gallery/big-south-fork-blue-heron-yamacraw/big-south-fork-leatherwood-ford.webp',
      ...bigSouthForkLeatherwoodFordCommonsMetadata,
    },
  ],
  'big-south-fork-yamacraw-alum-ford': [
    {
      id: 'big-south-fork-leatherwood-ford-commons',
      src: '/gallery/big-south-fork-blue-heron-yamacraw/big-south-fork-leatherwood-ford.webp',
      ...bigSouthForkLeatherwoodFordCommonsMetadata,
    },
  ],
  'big-south-fork-blue-heron-alum-ford': [
    {
      id: 'big-south-fork-leatherwood-ford-commons',
      src: '/gallery/big-south-fork-blue-heron-yamacraw/big-south-fork-leatherwood-ford.webp',
      ...bigSouthForkLeatherwoodFordCommonsMetadata,
    },
  ],
  'tradewater-river-bellville-montezuma': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'tradewater-river-bellville-fishtrap': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'tradewater-river-bellville-vfw-bridge': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'tradewater-river-montezuma-fishtrap': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'tradewater-river-fishtrap-vfw-bridge': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'tradewater-river-vfw-bridge-granger-landing': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'tradewater-river-montezuma-vfw-bridge': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'tradewater-river-fishtrap-granger-landing': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'tradewater-river-montezuma-granger-landing': [
    {
      id: 'tradewater-river-commons',
      src: '/gallery/tradewater-river-bellville-montezuma/tradewater-river.webp',
      ...tradewaterRiverCommonsMetadata,
    },
  ],
  'south-chickamauga-creek-shallowford-sterchi': [
    {
      id: 'south-chickamauga-audubon-acres-nps',
      src: '/gallery/south-chickamauga-creek-shallowford-sterchi/south-chickamauga-audubon-acres.webp',
      alt: 'South Chickamauga Creek runs through a leafy corridor at Audubon Acres in Chattanooga, Tennessee.',
      caption: 'South Chickamauga Creek at Audubon Acres',
      credit: 'National Trails Office/NPS via Wikimedia Commons',
      takenLabel: 'NPS asset: public domain',
    },
  ],
  'pigeon-river-waterville-hartford': [
    {
      id: 'pigeon-river-hartford-commons',
      src: '/gallery/pigeon-river-waterville-hartford/pigeon-river-hartford.jpg',
      ...pigeonRiverHartfordCommonsMetadata,
    },
  ],
  'pigeon-river-hartford-denton': [
    {
      id: 'pigeon-river-hartford-commons',
      src: '/gallery/pigeon-river-hartford-denton/pigeon-river-hartford.jpg',
      ...pigeonRiverHartfordCommonsMetadata,
    },
  ],
  'youghiogheny-river-lower-yough-ohiopyle-bruner-run': [
    {
      id: 'lower-yough-kayaker-commons',
      src: '/gallery/youghiogheny-river-lower-yough-ohiopyle-bruner-run/lower-yough-kayaker.jpg',
      alt: 'A kayaker braces in whitewater on the Youghiogheny River in Ohiopyle State Park.',
      caption: 'Lower Yough whitewater in Ohiopyle State Park',
      credit: 'Andy from Pittsburgh via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'susquehanna-river-towanda-laceyville': [
    {
      id: 'susquehanna-river-laceyville-commons',
      src: '/gallery/susquehanna-river-laceyville-meshoppen/susquehanna-river-laceyville.jpg',
      alt: 'An aerial view shows the Susquehanna River bending past Laceyville through wooded banks and open Pennsylvania valley farmland.',
      caption: 'Susquehanna River near Laceyville',
      credit: 'Bjoertvedt via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'susquehanna-river-laceyville-west-falls': [
    {
      id: 'susquehanna-river-laceyville-commons',
      src: '/gallery/susquehanna-river-laceyville-meshoppen/susquehanna-river-laceyville.jpg',
      alt: 'An aerial view shows the Susquehanna River bending through the Laceyville corridor with wooded banks and open Pennsylvania valley farmland.',
      caption: 'Susquehanna River near Laceyville',
      credit: 'Bjoertvedt via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
    {
      id: 'susquehanna-river-tunkhannock-commons',
      src: '/gallery/susquehanna-river-tunkhannock-whites-ferry/susquehanna-river-tunkhannock.jpg',
      alt: 'An aerial view shows the Susquehanna River curving past the Tunkhannock valley with wooded banks, open hillsides, and broad channel water.',
      caption: 'Susquehanna River in the Tunkhannock corridor',
      credit: 'Bjoertvedt via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'eleven-point-river-cane-bluff-greer-crossing': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-cane-bluff-greer-crossing/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-cane-bluff-turner-mill': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-cane-bluff-turner-mill/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-cane-bluff-whitten': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-cane-bluff-whitten/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-cane-bluff-riverton': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-cane-bluff-riverton/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-cane-bluff-narrows': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-cane-bluff-narrows/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-thomasville-cane-bluff': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-thomasville-cane-bluff/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-thomasville-greer-crossing': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-thomasville-greer-crossing/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-thomasville-turner-mill-south': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-thomasville-turner-mill-south/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'eleven-point-river-thomasville-whitten': [
    {
      id: 'eleven-point-river-missouri-commons',
      src: '/gallery/eleven-point-river-thomasville-whitten/eleven-point-river-missouri.jpg',
      ...elevenPointRiverMissouriCommonsMetadata,
    },
  ],
  'village-creek-fm418-sh327': [
    {
      id: 'village-creek-silsbee-commons',
      src: '/gallery/village-creek-fm418-sh327/village-creek-near-silsbee.webp',
      alt: 'Village Creek runs through a sandy, wooded southeast Texas corridor near Silsbee.',
      caption: 'Village Creek near Silsbee',
      credit: 'Jill Carlson via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY 2.0',
    },
  ],
  'guadalupe-river-fm766-sh72': [
    {
      id: 'guadalupe-river-cuero-bridge-commons',
      src: '/gallery/guadalupe-river-fm766-sh72/guadalupe-river-cuero-bridge.webp',
      alt: 'A historic bridge crosses the Guadalupe River southeast of Cuero, Texas, above the broad channel.',
      caption: 'Guadalupe River southeast of Cuero',
      credit: '25or6to4 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'otter-tail-river-phelps-mill-west-lost-lake': [
    {
      id: 'phelps-mill-otter-tail-river-commons',
      src: '/gallery/otter-tail-river-phelps-mill-west-red-river-lake/phelps-mill-otter-tail-river.jpg',
      ...phelpsMillOtterTailRiverCommonsMetadata,
    },
  ],
  'otter-tail-river-friberg-hwy-210': [
    {
      id: 'otter-tail-phelps-mill-upstream-context-commons',
      src: '/gallery/otter-tail-river-phelps-mill-west-red-river-lake/phelps-mill-otter-tail-river.jpg',
      alt: 'The Otter Tail River flows past historic Phelps Mill beneath autumn trees.',
      caption: 'Otter Tail River character upstream at Phelps Mill',
      credit: 'Tony Webster via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'red-river-lindenwood-mb-johnson': [
    {
      id: 'red-river-fargo-corridor-commons',
      src: '/gallery/river-groups/red-river-of-the-north/red-river-fargo.webp',
      alt: 'The Red River of the North bends through Fargo beneath a winter sky.',
      caption: 'Red River of the North in the Fargo-Moorhead route corridor',
      credit: 'Jpkotta via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'red-river-lincoln-drive-downtown': [
    {
      id: 'red-river-north-city-context-commons',
      src: '/gallery/river-groups/red-river-of-the-north/red-river-fargo.webp',
      alt: 'The Red River of the North curves through an urban winter landscape.',
      caption: 'Red River of the North urban-river context; photographed in Fargo',
      credit: 'Jpkotta via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'mississippi-river-steamboat-county-road-72': [
    {
      id: 'mississippi-river-grand-rapids-nara',
      src: '/gallery/mississippi-river-steamboat-county-road-72/mississippi-river-grand-rapids.jpg',
      alt: 'The Mississippi River flows between dense green banks near Grand Rapids, Minnesota, beneath a cloud-filled sky.',
      caption: 'Mississippi River beside the Grand Rapids and Steamboat Landing route corridor',
      credit: 'S. Clyde / U.S. Department of Transportation via NARA and Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'vermilion-river-dam-twomile': [
    {
      id: 'vermilion-river-gorge-downstream-context-commons',
      src: '/gallery/river-groups/vermilion-river-minnesota/vermilion-river-gorge.webp',
      alt: 'The Vermilion River runs through a rocky, forested gorge in northern Minnesota.',
      caption: 'Vermilion River whitewater character farther downstream at Vermilion Gorge',
      credit: 'Tony Webster via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'otter-tail-river-phelps-mill-west-red-river-lake': [
    {
      id: 'phelps-mill-otter-tail-river-commons',
      src: '/gallery/otter-tail-river-phelps-mill-west-red-river-lake/phelps-mill-otter-tail-river.jpg',
      ...phelpsMillOtterTailRiverCommonsMetadata,
    },
  ],
  'wv-new-cunard-fayette-station': [newRiverCunardPhoto],
  'wv-new-tug-creek-hellems': [newRiverGorgeContextPhoto],
  'wv-new-glade-creek-grandview-sandbar': [newRiverGorgeContextPhoto],
  'wv-new-mccreery-stone-cliff': [newRiverGorgeContextPhoto],
  'wv-cheat-rowlesburg-preston-foc': [cheatRiverRowlesburgPhoto],
  'wv-cheat-holly-meadows-st-george': [cheatRiverHeadwatersPhoto],
  'wv-cheat-st-george-hannahsville': [cheatRiverHeadwatersPhoto],
  'wv-cheat-hannahsville-riverview': [cheatRiverHeadwatersPhoto],
  'wv-cheat-albright-jenkinsburg': [cheatRiverRowlesburgPhoto],
  'wv-greenbrier-talcott-willowwood': [greenbrierTalcottPhoto],
  'wv-greenbrier-willowwood-bellepoint': [greenbrierRiverWestVirginiaPhoto],
  'wv-greenbrier-spring-creek-anthony': [greenbrierRiverWestVirginiaPhoto],
  'wv-greenbrier-ronceverte-fort-spring': [greenbrierRiverWestVirginiaPhoto],
  'wv-greenbrier-fort-spring-alderson': [greenbrierTalcottPhoto],
  'wv-tygart-valley-falls-hammond': [tygartValleyFallsPhoto],
  'wv-cacapon-capon-bridge-wv127': [cacaponRoute127Photo],
  'wv-cacapon-rt127-cacapon-crossing': [cacaponRoute127Photo],
  'wv-cacapon-cacapon-crossing-fishers-ford': [cacaponRoute127Photo],
  'wv-cacapon-fishers-ford-power-plant': [cacaponRoute127Photo],
  'wv-new-thurmond-cunard': [newRiverGorgeContextPhoto],
  'hudson-river-corning-preserve-hudson-shores': [
    {
      id: 'hudson-river-watervliet-commons-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Views%20of%20the%20Hudson%20River%20from%20Watervliet%2C%20NY%20%2834614186213%29.jpg?width=1600',
      alt: 'The Hudson River viewed from Watervliet, New York, near the lower-Hudson water-trail route.',
      caption: 'Hudson River at Watervliet near Hudson Shores Park',
      credit: 'Capital District Tourism Gnome via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'hudson-river-north-river-riparius': [
    {
      id: 'hudson-river-north-river-riparius-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01315500.jpg',
      alt: 'The Hudson River at the USGS North Creek monitoring station in New York, used as same-river context for the North River to Riparius route.',
      caption: 'Hudson River at North Creek; North River–Riparius route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain station image',
    },
  ],
  'oriskany-creek-clinton': [
    {
      id: 'oriskany-creek-clinton-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01338000.jpg',
      alt: 'Oriskany Creek near Oriskany, New York, used as same-river context for the Clinton Class II(III) route.',
      caption: 'Oriskany Creek near Oriskany; Clinton route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain station image; same-river context',
    },
  ],
  'butternut-creek-jamesville-route-481': [
    {
      id: 'butternut-creek-jamesville-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04244000.jpg',
      alt: 'Chittenango Creek near Chittenango, New York, used as watershed-proxy context for the Butternut Creek Jamesville route.',
      caption: 'Chittenango Creek near Chittenango; Butternut Creek proxy-gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain station image; watershed-proxy context',
    },
  ],
  'chittenango-creek-falls-chittenango': [
    {
      id: 'chittenango-creek-falls-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04244000.jpg',
      alt: 'Chittenango Creek near Chittenango, New York, used as same-river context for the below-falls Chittenango Creek route.',
      caption: 'Chittenango Creek near Chittenango; below-falls route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain station image',
    },
  ],
  'chautauqua-lake-chadakoin-celoron-mccrea': [
    {
      id: 'chautauqua-lake-chadakoin-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/03014500.jpg',
      alt: 'The Chadakoin River at the USGS Falconer monitoring station in New York, used as downstream same-river context for the Chautauqua Lake outlet route.',
      caption: 'Chadakoin River at Falconer; Chautauqua Lake outlet route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain station image; downstream same-river context',
    },
  ],
  'ellicott-creek-park-eastern-park': [
    {
      id: 'ellicott-creek-park-eastern-park-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218518.jpg',
      alt: 'Ellicott Creek at the USGS below-Williamsville monitoring station in New York, used as same-creek context for the Tonawanda blueway route.',
      caption: 'Ellicott Creek below Williamsville; Tonawanda blueway route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain station image; same-creek context',
    },
  ],
  'beaver-river-canoe-route-moshier-high-falls': [
    {
      id: 'beaver-river-canoe-route-moshier-high-falls-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04258000.jpg',
      alt: 'The Beaver River at the USGS Croghan monitoring station in New York, used as regulated same-river context for the Moshier-to-High-Falls canoe route.',
      caption: 'Beaver River at Croghan; Moshier-to-High-Falls canoe route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain station image; downstream regulated context',
    },
  ],
  'nine-mile-creek-munro-pumphouse': [
    {
      id: 'nine-mile-creek-munro-pumphouse-aqueduct',
      src: 'https://upload.wikimedia.org/wikipedia/commons/2/2f/Ninemile_Aqueduct_arches.jpg',
      alt: 'The restored Nine Mile Creek Aqueduct arches at Camillus Erie Canal Park in New York.',
      caption: 'Nine Mile Creek Aqueduct route feature near Camillus',
      credit: 'Lvklock via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'nine-mile-creek-pumphouse-onondaga-outlet': [
    {
      id: 'nine-mile-creek-pumphouse-onondaga-outlet-aqueduct',
      src: 'https://upload.wikimedia.org/wikipedia/commons/2/2f/Ninemile_Aqueduct_arches.jpg',
      alt: 'The restored Nine Mile Creek Aqueduct arches at Camillus Erie Canal Park in New York, used as same-creek route context.',
      caption: 'Nine Mile Creek Aqueduct; same-creek lower-watershed context',
      credit: 'Lvklock via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'mattituck-creek-dec-waterway-access-route-48': [
    {
      id: 'mattituck-creek-dec-waterway-access-route-48-inlet',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/AER%2003.06%20INLET.JPG?width=1600',
      alt: 'Aerial Mattituck Inlet and Long Island Sound context in New York.',
      caption: 'Mattituck Inlet; aerial route context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Wikimedia Commons; license as listed on source page',
    },
  ],
  'old-place-creek-gulf-avenue-arthur-kill-out-and-back': [
    {
      id: 'old-place-creek-gulf-avenue-arthur-kill-out-and-back-mouth',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Old%20Place%20Creek%20%26%20AKVLB%20jeh.jpg?width=1600',
      alt: 'Old Place Creek and the Arthur Kill Vertical Lift Bridge on Staten Island, New York.',
      caption: 'Old Place Creek mouth and Arthur Kill bridge context',
      credit: 'Jim.henderson via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'lemon-creek-bayview-raritan-bay-out-and-back': [
    {
      id: 'lemon-creek-bayview-raritan-bay-out-and-back-channel',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Lemon%20Creek%20SI%20jeh.JPG?width=1600',
      alt: 'Lemon Creek tidal channel on Staten Island, New York.',
      caption: 'Lemon Creek tidal channel context',
      credit: 'Jim.henderson via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain',
    },
  ],
  'braddock-bay-hand-launch-lake-ontario-marsh-out-and-back': [
    {
      id: 'braddock-bay-hand-launch-lake-ontario-marsh-out-and-back-aerial',
      src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/thumbnails/image/pointcloud.PNG',
      alt: 'USGS public-domain aerial context of Braddock Bay and the Lake Ontario shoreline in New York.',
      caption: 'Braddock Bay and Lake Ontario aerial route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS: public domain',
    },
  ],
  'raquette-river-forked-lake-deerland': [
    {
      id: 'raquette-river-forked-lake-deerland-sweeney-carry',
      src: 'https://upload.wikimedia.org/wikipedia/commons/0/0d/Raquette_River_-_at_Sweeney_Carry.jpg',
      alt: 'Canoes being portaged at Sweeney Carry on the Raquette River in New York, used as historical same-river context for the Forked Lake to Deerland route.',
      caption: 'Raquette River canoe portage at Sweeney Carry; historical same-river context',
      credit: 'Seneca Ray Stoddard via Library of Congress / Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public domain historical photograph',
    },
  ],
  'raquette-river-piercefield-parmenter': [
    {
      id: 'raquette-river-piercefield-parmenter-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04266500.jpg',
      alt: 'Raquette River at Piercefield USGS station photograph used as same-river context for the Piercefield to Parmenter whitewater route.',
      caption: 'Raquette River at Piercefield; route and gauge context',
      credit: 'USGS',
      takenLabel: 'USGS public-domain station photograph',
    },
  ],
  'genesee-river-lee-landing-st-helena': [
    {
      id: 'genesee-river-lee-landing-st-helena-aw-banner',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/007744d3-8bdb-4edb-e9e5-37cabb5c2600/large',
      alt: 'American Whitewater banner image for the Genesee River Letchworth Gorge reach from Lee’s Landing to St. Helena.',
      caption: 'Letchworth Gorge; Lee’s Landing to St. Helena route context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route-specific image',
    },
  ],
  'st-regis-middle-branch-fort-jackson-buckton': [
    {
      id: 'st-regis-middle-branch-fort-jackson-buckton-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04268800.jpg',
      alt: 'The West Branch St. Regis River at the USGS monitoring station near Parishville, New York.',
      caption: 'St. Regis River near Parishville; same-watershed proxy context for Fort Jackson to Buckton',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain',
    },
  ],
  'batten-kill-eagleville-battenville': [
    {
      id: 'batten-kill-eagleville-battenville-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01329490.jpg',
      alt: 'The Batten Kill at the USGS monitoring station near Battenville, New York.',
      caption: 'Batten Kill at Battenville; public-domain same-river context for the Eagleville-to-Battenville reach',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain',
    },
  ],
  'roeliff-jansen-kill-roe-jan-park-out-and-back': [
    {
      id: 'roeliff-jansen-kill-roe-jan-park-commons-context',
      src: 'https://commons.wikimedia.org/wikipedia/commons/thumb/2/25/ROELIFF_JANSEN_KILL_FROM_THE_PARKWAY_NORTHBOUND_OVERPASS%2C_DUTCHESS_COUNTY_MILE_MARKER_138.0%2C_VIEW_SE._-_Taconic_State_Parkway%2C_Poughkeepsie%2C_Dutchess_County%2C_NY_HAER_NY%2C14-POKEP.V%2C1-126_%28CT%29.tif/lossy-page1-1920px-thumbnail.tif.jpg',
      alt: 'Roeliff Jansen Kill viewed from the Taconic State Parkway in New York.',
      caption: 'Roeliff Jansen Kill; public-domain river-system context for the Roe-Jan Kill Park out-and-back',
      credit: 'David W. Haas / Historic American Engineering Record via Wikimedia Commons',
      takenLabel: 'Public domain',
    },
  ],
  'ganargua-creek-swifts-landing-norsen-bridge': [
    {
      id: 'ganargua-creek-macedon-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04234254.jpg',
      alt: 'Ganargua Creek at Macedon, New York, near the Swift’s Landing to Norsen Bridge blueway.',
      caption: 'Ganargua Creek at Macedon near the lower blueway corridor',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain station image',
    },
  ],
  'irondequoit-creek-ellison-lasalles': [
    {
      id: 'irondequoit-creek-ellison-park-context',
      src: 'https://upload.wikimedia.org/wikipedia/commons/a/a7/Irondequoit_Creek_in_Ellison_Park.jpg',
      alt: 'Irondequoit Creek winding through Ellison Park in Penfield, New York.',
      caption: 'Irondequoit Creek at Ellison Park',
      credit: 'Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: public image',
    },
  ],
  'onondaga-creek-meachem-inner-harbor': [
    {
      id: 'onondaga-creek-city-kayaker-context',
      src: 'https://www.syr.gov/files/sharedassets/public/v/1/2-departments/parks-recreation/images/parks/onondaga-creekwalk/creekwalk-kayaker.jpg',
      alt: 'Kayaker on Onondaga Creek in Syracuse, New York.',
      caption: 'Kayaking on Onondaga Creek in Syracuse',
      credit: 'City of Syracuse',
      takenLabel: 'City of Syracuse Creekwalk photo',
    },
  ],
  'cayuga-inlet-treman-cass-park': [
    {
      id: 'cayuga-inlet-ithaca-kayakers-context',
      src: 'https://images.squarespace-cdn.com/content/v1/68d2e97c14d9e63740433b34/3694ea8e-6348-4c6e-a961-dc66b7255f4e/Inlet-768x576.png',
      alt: 'Kayakers paddling on the Cayuga Inlet in Ithaca, New York.',
      caption: 'Kayakers on the Ithaca-area inlet',
      credit: 'Ithaca Tompkins International Airport',
      takenLabel: 'Ithaca-area paddling context photo',
    },
  ],
  'oak-orchard-creek-route-63-knowlesville': [
    {
      id: 'oak-orchard-creek-usgs-bridges-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/0422018610.jpg',
      alt: 'Oak Orchard Creek at The Bridges in western New York.',
      caption: 'Oak Orchard Creek at The Bridges',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS same-creek station context photo',
    },
  ],
  'oak-orchard-creek-medina-lake-ontario': [
    {
      id: 'oak-orchard-creek-medina-lake-ontario-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/0422018610.jpg',
      alt: 'Oak Orchard Creek at The Bridges in western New York.',
      caption: 'Oak Orchard Creek lower-corridor context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS same-creek station context photo',
    },
  ],
  'schroon-river-warrensburg-thurman-station': [
    {
      id: 'schroon-river-warrensburg-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01317000.jpg',
      alt: 'Schroon River at Riverbank in Warren County, New York.',
      caption: 'Schroon River Riverbank context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS same-river station context photo',
    },
  ],
  'schroon-river-schroon-falls-schroon-lake': [
    {
      id: 'schroon-river-schroon-lake-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01317000.jpg',
      ...schroonRiverSchroonLakeUsgsContextMetadata,
    },
  ],
  'schroon-river-south-horicon-starbuckville': [
    {
      id: 'schroon-river-south-horicon-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01317000.jpg',
      ...schroonRiverSchroonLakeUsgsContextMetadata,
    },
  ],
  'buffalo-river-harlem-ohio-street': [
    {
      id: 'buffalo-river-blueway-harlem-context',
      src: 'https://buffaloblueway.com/wp-content/uploads/2026/04/Media-1.jpg',
      alt: 'Public Harlem Road launch on the Buffalo River in West Seneca, New York.',
      caption: 'Harlem Road Buffalo River launch',
      credit: 'Buffalo Blueway',
      takenLabel: 'Current Buffalo Blueway access photo',
    },
  ],
  'oswego-canal-lock-island-indian-point': [
    {
      id: 'oswego-canal-phoenix-fulton-context',
      src: 'https://upload.wikimedia.org/wikipedia/commons/c/c6/Erie-canal_oswego-canal.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled',
      alt: 'The Oswego Canal in New York.',
      caption: 'Oswego Canal Phoenix-to-Fulton corridor context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: Oswego Canal context photo',
    },
  ],
  'oswego-canal-indian-point-lock-o8': [
    {
      id: 'oswego-canal-fulton-oswego-context',
      src: 'https://upload.wikimedia.org/wikipedia/commons/c/c6/Erie-canal_oswego-canal.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled',
      alt: 'The Oswego Canal in New York.',
      caption: 'Oswego Canal Fulton-to-Oswego corridor context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: Oswego Canal context photo',
    },
  ],
  'cayuga-seneca-canal-oak-island-locks-cs2-3': [
    {
      id: 'cayuga-seneca-canal-seneca-falls-lock-context',
      src: 'https://eriecanalway.org/application/files/2816/3130/6102/Cay-Sen_Paddlers_SenacaFallsCS2_569x384.jpg',
      alt: 'Paddlers moving through the Cayuga-Seneca Canal lock in Seneca Falls, New York.',
      caption: 'Cayuga-Seneca Canal Waterloo-to-Seneca Falls lock context',
      credit: 'Erie Canalway National Heritage Corridor',
      takenLabel: 'Official Erie Canalway route photograph',
    },
  ],
  'old-erie-canal-cedar-bay-chittenango-landing': [
    {
      id: 'old-erie-canal-chittenango-landing-context',
      src: 'https://eriecanalway.org/application/files/7416/2931/7848/Chittenango_CanalBoatMuseum_569.jpg',
      alt: 'Chittenango Landing Canal Boat Museum beside the Old Erie Canal in New York.',
      caption: 'Old Erie Canal Cedar Bay-to-Chittenango Landing corridor context',
      credit: 'Erie Canalway National Heritage Corridor',
      takenLabel: 'Official Erie Canalway route photograph',
    },
  ],
  'erie-canal-mays-point-montezuma-aqueduct': [
    {
      id: 'erie-canal-richmond-aqueduct-context',
      src: 'https://www.eriecanal.org/traces/SenecaRiverAqueduct/SenecaRiverAqueduct-2007.jpg',
      alt: 'Richmond Aqueduct ruins over the Seneca River near Montezuma, New York.',
      caption: 'Mays Point to Montezuma Richmond Aqueduct route context',
      credit: 'Traces of the Erie Canal',
      takenLabel: 'Richmond Aqueduct route-context photograph',
    },
  ],
  'erie-canal-fairport-bushnells-basin': [
    {
      id: 'erie-canal-bushnells-basin-docks-context',
      src: 'https://eriecanalway.org/application/files/4916/3007/5859/BushnellsBasin_docks_JMackay12.jpg',
      alt: 'Bushnell’s Basin docks beside the Erie Canal in Pittsford, New York.',
      caption: 'Fairport to Bushnell’s Basin Erie Canal route context',
      credit: 'Erie Canalway National Heritage Corridor',
      takenLabel: 'Official Erie Canalway destination photograph',
    },
  ],
  'champlain-canal-moreau-lock-c5': [
    {
      id: 'champlain-canal-moreau-lock-c5-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01327750.jpg',
      alt: 'Hudson River at Fort Edward, New York, near the upstream Champlain Canal corridor.',
      caption: 'Moreau to Lock C5 Champlain Canal route and upstream Hudson River context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river proxy context',
    },
  ],
  'champlain-canal-lock-c5-stillwater': [
    {
      id: 'champlain-canal-hudson-crossing-context',
      src: 'https://eriecanalway.org/application/files/4814/5359/5259/Schuylerville_HudsonCrossingPark_CleanSweep.jpg',
      alt: 'Hudson Crossing Park on Lock C5 Island beside the Champlain Canal and Hudson River in Schuylerville, New York.',
      caption: 'Lock C5 to Stillwater Champlain Canal route context',
      credit: 'Erie Canalway National Heritage Corridor',
      takenLabel: 'Official Erie Canalway destination photograph',
    },
  ],
  'champlain-canal-stillwater-mechanicville': [
    {
      id: 'champlain-canal-stillwater-mechanicville-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01327750.jpg',
      alt: 'Hudson River at Fort Edward, New York, used as regional proxy context for the Champlain Canal corridor.',
      caption: 'Stillwater to Mechanicville Champlain Canal route and Hudson River proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river proxy context',
    },
  ],
  'champlain-canal-mechanicville-waterford': [
    {
      id: 'champlain-canal-mechanicville-waterford-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01327750.jpg',
      alt: 'Hudson River at Fort Edward, New York, used as regional proxy context for the lower Champlain Canal corridor.',
      caption: 'Mechanicville to Waterford Champlain Canal route and Hudson River proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river proxy context',
    },
  ],
  'erie-canal-waterford-flight': [
    {
      id: 'erie-canal-waterford-flight-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01358000.jpg',
      alt: 'Hudson River at Green Island, New York, used as regional proxy context for the Waterford Flight.',
      caption: 'Waterford Flight Erie Canal route and Capital Region Hudson proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; downstream proxy context',
    },
  ],
  'erie-canal-lock-e7-waterford-flight': [
    {
      id: 'erie-canal-lock-e7-waterford-flight-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01358000.jpg',
      alt: 'Hudson River at Green Island, New York, used as regional proxy context for the Erie Canal near Vischer Ferry and Waterford.',
      caption: 'Lock E7 to Waterford Flight Erie Canal route and Capital Region proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; downstream proxy context',
    },
  ],
  'erie-canal-tonawanda-amherst': [
    {
      id: 'erie-canal-tonawanda-amherst-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218000.jpg',
      alt: 'Tonawanda Creek at Rapids, New York, used as watershed proxy context for the western Erie Canal.',
      caption: 'Tonawanda to Amherst Erie Canal route and Tonawanda Creek proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; watershed proxy context',
    },
  ],
  'erie-canal-amherst-lockport': [
    {
      id: 'erie-canal-amherst-lockport-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218000.jpg',
      alt: 'Tonawanda Creek at Rapids, New York, used as watershed proxy context for the Amherst to Lockport Erie Canal.',
      caption: 'Amherst to Lockport Erie Canal route and Tonawanda Creek proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; watershed proxy context',
    },
  ],
  'erie-canal-lockport-gasport': [
    {
      id: 'erie-canal-lockport-gasport-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218000.jpg',
      alt: 'Tonawanda Creek at Rapids, New York, used as watershed proxy context for the Lockport to Gasport Erie Canal.',
      caption: 'Lockport to Gasport Erie Canal route and Tonawanda Creek proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; watershed proxy context',
    },
  ],
  'erie-canal-gasport-medina': [
    {
      id: 'erie-canal-gasport-medina-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218000.jpg',
      alt: 'Tonawanda Creek at Rapids, New York, used as watershed proxy context for the Gasport to Medina Erie Canal.',
      caption: 'Gasport to Medina Erie Canal route and Tonawanda Creek proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; watershed proxy context',
    },
  ],
  'erie-canal-medina-albion': [
    {
      id: 'erie-canal-medina-albion-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218000.jpg',
      alt: 'Tonawanda Creek at Rapids, New York, used as watershed proxy context for the Medina to Albion Erie Canal.',
      caption: 'Medina to Albion Erie Canal route and Tonawanda Creek proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; watershed proxy context',
    },
  ],
  'erie-canal-albion-san-souci': [
    {
      id: 'erie-canal-albion-san-souci-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218000.jpg',
      alt: 'Tonawanda Creek at Rapids, New York, used as watershed proxy context for the Albion to San Souci Erie Canal.',
      caption: 'Albion to San Souci Erie Canal route and Tonawanda Creek proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; watershed proxy context',
    },
  ],
  'erie-canal-brockport-spencerport': [
    {
      id: 'erie-canal-brockport-spencerport-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for Brockport to Spencerport.',
      caption: 'Brockport to Spencerport Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-spencerport-genesee-river': [
    {
      id: 'erie-canal-spencerport-genesee-river-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for Spencerport to Genesee River.',
      caption: 'Spencerport to Genesee River Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-genesee-river-bushnells-basin': [
    {
      id: 'erie-canal-genesee-river-bushnells-basin-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Genesee River to Bushnell’s Basin section.',
      caption: 'Genesee River to Bushnell’s Basin Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-bushnells-basin-macedon': [
    {
      id: 'erie-canal-bushnells-basin-macedon-context',
      src: 'https://eriecanalway.org/application/files/4916/3007/5859/BushnellsBasin_docks_JMackay12.jpg',
      alt: 'Bushnell’s Basin docks beside the Erie Canal in Pittsford, New York, used as endpoint context for the Bushnell’s Basin to Macedon section.',
      caption: 'Bushnell’s Basin to Macedon Erie Canal route endpoint context',
      credit: 'Erie Canalway National Heritage Corridor',
      takenLabel: 'Official Erie Canalway destination photograph',
    },
  ],
  'erie-canal-macedon-newark': [
    {
      id: 'erie-canal-macedon-newark-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Macedon to Newark section.',
      caption: 'Macedon to Newark Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-newark-lyons': [
    {
      id: 'erie-canal-newark-lyons-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Newark to Lyons section.',
      caption: 'Newark to Lyons Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-lyons-seneca-county-line': [
    {
      id: 'erie-canal-lyons-seneca-county-line-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Lyons to Seneca County Line section.',
      caption: 'Lyons to Seneca County Line Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-montezuma-nwr': [
    {
      id: 'erie-canal-montezuma-nwr-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Montezuma National Wildlife Refuge section.',
      caption: 'Montezuma National Wildlife Refuge Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-seneca-river-mentz-brutus': [
    {
      id: 'erie-canal-seneca-river-mentz-brutus-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Mentz to Brutus Seneca River section.',
      caption: 'Mentz to Brutus Seneca River route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-baldwinsville-three-rivers': [
    {
      id: 'erie-canal-baldwinsville-three-rivers-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Baldwinsville to Three Rivers section.',
      caption: 'Baldwinsville to Three Rivers Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-three-rivers-brewerton': [
    {
      id: 'erie-canal-three-rivers-brewerton-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Three Rivers to Brewerton section.',
      caption: 'Three Rivers to Brewerton Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'seneca-river-howland-island-loop': [
    {
      id: 'seneca-river-howland-island-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04237496.jpg',
      alt: 'The Seneca River at the USGS monitoring station near Baldwinsville, New York, used as route-system context for the Northern Montezuma loop.',
      caption: 'Seneca River near Baldwinsville; Northern Montezuma route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'hudson-river-tivoli-north-bay-loop': [
    {
      id: 'hudson-river-tivoli-north-bay-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01358000.jpg',
      alt: 'The Hudson River at the USGS Green Island monitoring station in New York, used as same-river context for the Tivoli North Bay tidal-marsh loop.',
      caption: 'Hudson River at Green Island; Tivoli North Bay route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'rondout-creek-kingston-eddyville-loop': [
    {
      id: 'rondout-creek-kingston-eddyville-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Rondout%20Creek%20near%20mouth%2C%20Kingston%2C%20NY.jpg?width=1600',
      alt: 'Rondout Creek near its mouth in Kingston, New York, used as same-route context for the Kingston-to-Eddyville loop.',
      caption: 'Rondout Creek near Kingston; lower-creek route context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Same-river context image',
    },
  ],
  'rondout-creek-high-falls-rosendale': [
    {
      id: 'rondout-creek-high-falls-rosendale-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Rondout%20Creek%20near%20mouth%2C%20Kingston%2C%20NY.jpg?width=1600',
      alt: 'Rondout Creek near Kingston, New York, used as same-river context for the High Falls Dam to Rosendale whitewater reach.',
      caption: 'Rondout Creek near Kingston; High Falls–Rosendale route context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Same-river context image',
    },
  ],
  'grass-river-woods-bridge-route47': [
    {
      id: 'grass-river-woods-bridge-route47-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04265432.jpg',
      alt: 'Grass River at the USGS Chase Mills station in New York, used as same-river context for the Woods Bridge Road to Route 47 reach.',
      caption: 'Grass River at Chase Mills; Woods Bridge–Route 47 route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'otselic-river-willet-landers-corners': [
    {
      id: 'otselic-river-cincinnatus-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01510000.jpg',
      alt: 'Otselic River at the Cincinnatus USGS station in New York, used as same-river context for the Willet to Landers Corners route.',
      caption: 'Otselic River at Cincinnatus; Willet-to-Landers Corners route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'chenango-river-north-norwich-greene': [
    {
      id: 'chenango-river-greene-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01507000.jpg',
      alt: 'Chenango River at the Greene USGS station in New York, used as same-river context for the North Norwich to Greene route.',
      caption: 'Chenango River at Greene; North Norwich-to-Greene route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'chenango-river-sherburne-north-norwich': [
    {
      id: 'chenango-river-sherburne-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01505000.jpg',
      alt: 'Chenango River at the Sherburne USGS station in New York, used as same-river context for the Sherburne to North Norwich route.',
      caption: 'Chenango River at Sherburne; Sherburne-to-North-Norwich route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'fishkill-creek-jean-van-pelt-sarah-taylor': [
    {
      id: 'fishkill-creek-van-pelt-launch',
      src: 'https://images.squarespace-cdn.com/content/v1/66319ef6d52ccf17319148f4/e7168f0f-d60b-4b86-9478-c798f9f9b1c0/Kayak%2BVan%2BPelt%2B1.png',
      alt: 'Kayak on Fishkill Creek at the Jean Van Pelt Park launch in New York.',
      caption: 'Fishkill Creek at Jean Van Pelt Park; Van Pelt-to-Sarah Taylor route context',
      credit: 'Fishkill Creek Watershed Alliance',
      takenLabel: 'Route-specific image; source page attribution',
    },
  ],
  'catskill-creek-kiwanis-dutchmans': [
    {
      id: 'catskill-creek-kiwanis-canoe',
      src: 'https://images.squarespace-cdn.com/content/v1/5cec0723a613da0001c31544/1563819990122-6I75WN6F97SFI7Q83EP6/IMG-2529.JPG?format=750w',
      alt: 'Canoe on Catskill Creek near the Hudson River Art Trail site in Catskill, New York.',
      caption: 'Catskill Creek near the village access; Kiwanis Park to Dutchman’s Landing route context',
      credit: 'Hudson River School / Hudson River Art Trail',
      takenLabel: 'Route-specific image; source page attribution',
    },
  ],
  'tioughnioga-river-itaska-chenango-forks': [
    {
      id: 'tioughnioga-river-itaska-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01509000.jpg',
      alt: 'The Tioughnioga River at the USGS Cortland monitoring station in New York, used as same-river context for the Itaska to Chenango Forks section.',
      caption: 'Tioughnioga River at Cortland; Itaska to Chenango Forks route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'south-sandy-creek-lakeview-outlet': [
    {
      id: 'south-sandy-creek-lakeview-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04250750.jpg',
      alt: 'Sandy Creek near Adams, New York, used as same-system context for the Lakeview WMA South Sandy Creek paddle.',
      caption: 'Sandy Creek near Adams; Lakeview WMA South Sandy Creek route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-system context',
    },
  ],
  'schoharie-creek-burtonsville-fort-hunter': [
    {
      id: 'schoharie-creek-burtonsville-fort-hunter-nws-context',
      src: 'https://www.weather.gov/images/nerfc/gallery/brtn6_2.jpg',
      alt: 'Schoharie Creek flowing through Burtonsville, New York, used as same-river context for the Burtonsville to Fort Hunter route.',
      caption: 'Schoharie Creek at Burtonsville; Burtonsville to Fort Hunter route context',
      credit: 'National Weather Service Northeast River Forecast Center',
      takenLabel: 'U.S. government public domain; same-river context',
    },
  ],
  'hudson-river-riparius-glen': [
    {
      id: 'hudson-river-riparius-glen-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01316031.jpg',
      alt: 'Hudson River at The Glen, New York, used as same-river context for the Riparius to The Glen route.',
      caption: 'Hudson River at The Glen; Riparius to The Glen route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'black-river-forestport-hawkinsville': [
    {
      id: 'black-river-forestport-hawkinsville-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04252500.jpg',
      alt: 'Black River near Boonville, New York, used as same-river context for the Forestport Reservoir to Hawkinsville route.',
      caption: 'Black River near Boonville; Forestport to Hawkinsville route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'black-river-hawkinsville-norton-road': [
    {
      id: 'black-river-hawkinsville-norton-road-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04252500.jpg',
      alt: 'Black River near Boonville, New York, used as same-river context for the Hawkinsville to Norton Road route.',
      caption: 'Black River near Boonville; Hawkinsville to Norton Road route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'erie-canal-sylvan-beach': [
    {
      id: 'erie-canal-sylvan-beach-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Sylvan Beach section.',
      caption: 'Sylvan Beach Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-rome-marcy': [
    {
      id: 'erie-canal-rome-marcy-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Rome to Marcy section.',
      caption: 'Rome to Marcy Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-lock-e20-frankfort': [
    {
      id: 'erie-canal-lock-e20-frankfort-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Lock E20 to Frankfort section.',
      caption: 'Lock E20 to Frankfort Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-frankfort-lock-e18': [
    {
      id: 'erie-canal-frankfort-lock-e18-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Frankfort to Lock E18 section.',
      caption: 'Frankfort to Lock E18 Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-german-flatts-st-johnsville': [
    {
      id: 'erie-canal-german-flatts-st-johnsville-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the German Flatts to St. Johnsville section.',
      caption: 'German Flatts to St. Johnsville Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-st-johnsville-canajoharie': [
    {
      id: 'erie-canal-st-johnsville-canajoharie-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the St. Johnsville to Canajoharie section.',
      caption: 'St. Johnsville to Canajoharie Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-canajoharie-fultonville': [
    {
      id: 'erie-canal-canajoharie-fultonville-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Canajoharie to Fultonville section.',
      caption: 'Canajoharie to Fultonville Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-fultonville-amsterdam': [
    {
      id: 'erie-canal-fultonville-amsterdam-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Fultonville to Amsterdam section.',
      caption: 'Fultonville to Amsterdam Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-amsterdam-rotterdam-junction': [
    {
      id: 'erie-canal-amsterdam-rotterdam-junction-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal west of the Genesee River at Rochester, New York, used as same-canal proxy context for the Amsterdam to Rotterdam Junction section.',
      caption: 'Amsterdam to Rotterdam Junction Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-rotterdam-junction-freemans-bridge': [
    {
      id: 'erie-canal-rotterdam-junction-freemans-bridge-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01354330.jpg',
      alt: 'Mohawk River at USGS Lock 8 near Schenectady, used as direct same-corridor context for the Rotterdam Junction to Freeman’s Bridge section.',
      caption: 'Mohawk River at Lock 8 near Schenectady; direct regulated-stage context for Erie Canalway Section 27',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; direct same-river context',
    },
  ],
  'erie-canal-freemans-bridge-lock-e7': [
    {
      id: 'erie-canal-freemans-bridge-lock-e7-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal near the USGS Rochester station, used as same-canal context for the Freeman’s Bridge to Lock E7 section.',
      caption: 'Freeman’s Bridge to Lock E7 Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'erie-canal-lock-e7-waterford-flight-south': [
    {
      id: 'erie-canal-lock-e7-waterford-flight-south-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal near the USGS Rochester station, used as same-canal context for the south-side Lock E7 to Waterford Flight section.',
      caption: 'South-side Lock E7 to Waterford Flight Erie Canal route and same-canal proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'waterford-hudson-confluence-lansingburgh': [
    {
      id: 'waterford-hudson-confluence-lansingburgh-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01358000.jpg',
      alt: 'Hudson River at Green Island, New York, used as regional proxy context for the Waterford to Lansingburgh confluence crossing.',
      caption: 'Waterford to Lansingburgh Hudson–Mohawk confluence route and regional proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; regional Hudson proxy context',
    },
  ],
  'glens-falls-feeder-canal-queensbury-hudson-falls': [
    {
      id: 'glens-falls-feeder-canal-queensbury-hudson-falls-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01327750.jpg',
      alt: 'Hudson River at Fort Edward, New York, used as regional proxy context for the Glens Falls Feeder Canal route.',
      caption: 'Glens Falls Feeder Canal Queensbury to Hudson Falls route and regional proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; regional Hudson/Champlain proxy context',
    },
  ],
  'nissequogue-river-paul-given-state-park': [
    {
      id: 'nissequogue-river-paul-given-state-park-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01304000.jpg',
      alt: 'Nissequogue River near Smithtown, New York, used as same-river context for the Paul T. Given to Nissequogue River State Park tidal route.',
      caption: 'Paul T. Given to Nissequogue River State Park tidal route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'carmans-river-montauk-beaverdam': [
    {
      id: 'carmans-river-montauk-beaverdam-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01305000.jpg',
      alt: 'Carmans River at Yaphank, New York, used as same-river freshwater context for the lower Carmans tidal route.',
      caption: 'Montauk Highway to Beaver Dam Road Carmans River route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'connetquot-river-great-river-heckscher': [
    {
      id: 'connetquot-river-great-river-heckscher-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Connetquot-River.jpg?width=1600',
      alt: 'Connetquot River in Suffolk County, New York, used as same-river context for the lower estuary route.',
      caption: 'Great River Ramp to Heckscher Field 7 lower Connetquot route context',
      credit: 'Americasroof via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons image; CC BY-SA 3.0; same-river context',
    },
  ],
  'catatonk-creek-candor-owego': [
    {
      id: 'catatonk-creek-candor-owego-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01514000.jpg',
      alt: 'Owego Creek near Owego, New York, used as same-river gauge context for the Catatonk Creek to Owego route.',
      caption: 'Owego Creek near Owego; Catatonk/Owego route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'owego-creek-lower-owego-out-and-back': [
    {
      id: 'owego-creek-lower-owego-out-and-back-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01514000.jpg',
      alt: 'Owego Creek near Owego, New York, used as same-river gauge context for the lower Owego Creek out-and-back route.',
      caption: 'Owego Creek near Owego; lower Owego Creek route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'canisteo-river-canisteo-addison': [
    {
      id: 'canisteo-river-canisteo-addison-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01525500.jpg',
      alt: 'Canisteo River at West Cameron, New York, used as same-river gauge context for the Canisteo-to-Addison route.',
      caption: 'Canisteo River at West Cameron; Canisteo-to-Addison route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'cazenovia-creek-west-falls-mill-road': [
    {
      id: 'cazenovia-creek-west-falls-mill-road-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04215500.jpg',
      alt: 'Cazenovia Creek at Ebenezer, New York, used as same-river gauge context for the West Falls to Mill Road route.',
      caption: 'Cazenovia Creek at Ebenezer; West Falls-to-Mill Road route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'cazenovia-creek-mill-road-cazenovia-park': [
    {
      id: 'cazenovia-creek-mill-road-cazenovia-park-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04215500.jpg',
      alt: 'Cazenovia Creek at Ebenezer, New York, used as same-river context for the Mill Road Park to Cazenovia Park route.',
      caption: 'Cazenovia Creek at Ebenezer; Mill Road-to-Cazenovia Park route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'cazenovia-creek-cazenovia-park-thomas-higgins': [
    {
      id: 'cazenovia-creek-cazenovia-park-thomas-higgins-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04215500.jpg',
      alt: 'Cazenovia Creek at Ebenezer, New York, used as same-river context for the Cazenovia Park to Thomas Higgins Park route.',
      caption: 'Cazenovia Creek at Ebenezer; lower urban blueway route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'west-branch-oswegatchie-jerden-kimballs': [
    {
      id: 'west-branch-oswegatchie-jerden-kimballs-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04262500.jpg',
      alt: 'West Branch Oswegatchie River near Harrisville, New York, used as branch and proxy-gauge context for the Jerden Falls Road to Kimballs Mills route.',
      caption: 'West Branch Oswegatchie near Harrisville; Jerden Falls-to-Kimballs Mills route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-branch proxy context',
    },
  ],
  'keuka-outlet-penn-yan-dresden': [
    {
      id: 'keuka-outlet-penn-yan-dresden-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04232482.jpg',
      alt: 'Keuka Lake Outlet at Dresden, New York, used as direct-gauge context for the Penn Yan to Dresden route.',
      caption: 'Keuka Lake Outlet at Dresden; Penn Yan-to-Dresden route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'black-river-watertown-dexter-canyon': [
    {
      id: 'black-river-watertown-dexter-canyon-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04260500.jpg',
      alt: 'Black River at Watertown, New York, used as direct-gauge context for the Watertown to Dexter canyon route.',
      caption: 'Black River at Watertown; Watertown-to-Dexter canyon route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'flint-creek-orleans-phelps': [
    {
      id: 'flint-creek-orleans-phelps-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04235250.jpg',
      alt: 'Flint Creek at Phelps, New York, used as same-river gauge context for the Orleans-to-Phelps route.',
      caption: 'Flint Creek at Phelps; Orleans-to-Phelps route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'kinderhook-creek-east-nassau-valatie': [
    {
      id: 'kinderhook-creek-east-nassau-valatie-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01361000.jpg',
      alt: 'Kinderhook Creek at Rossman, New York, used as same-river gauge context for the East Nassau-to-Valatie route.',
      caption: 'Kinderhook Creek at Rossman; East Nassau-to-Valatie route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'kayaderosseras-creek-grays-crossing-driscoll-road': [
    {
      id: 'kayaderosseras-creek-grays-crossing-driscoll-road-context',
      src: 'https://kayadeross.org/wp-content/uploads/2023/05/title-grays.jpg',
      alt: 'Kayaderosseras Creek at Gray’s Crossing, used as route context for the Gray’s Crossing to Driscoll Road blueway segment.',
      caption: 'Gray’s Crossing on Kayaderosseras Creek; route context for the Driscoll Road segment',
      credit: 'Friends of the Kayaderosseras',
      takenLabel: 'Courtesy of Friends of the Kayaderosseras',
    },
  ],
  'kinderhook-creek-stuyvesant-falls-stockport': [
    {
      id: 'kinderhook-creek-stuyvesant-falls-stockport-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01361000.jpg',
      alt: 'Kinderhook Creek at Rossman, New York, used as same-river gauge context for the Stuyvesant Falls to Stockport route.',
      caption: 'Kinderhook Creek at Rossman; Stuyvesant Falls to Stockport route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'hudson-river-schodack-island-catskill': [
    {
      id: 'hudson-river-schodack-island-catskill-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Views%20of%20the%20Hudson%20River%20from%20Watervliet%2C%20NY%20%2834614186213%29.jpg?width=1600',
      alt: 'Hudson River view used as same-river estuary context for the Schodack Island to Catskill route.',
      caption: 'Hudson River estuary; Schodack Island to Catskill route context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Same-river context image',
    },
  ],
  'ramshorn-livingston-sanctuary-dutchmans': [
    {
      id: 'ramshorn-livingston-sanctuary-dutchmans-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Views%20of%20the%20Hudson%20River%20from%20Watervliet%2C%20NY%20%2834614186213%29.jpg?width=1600',
      alt: 'Hudson River view used as same-estuary context for the RamsHorn-Livingston Sanctuary to Dutchman’s Landing route.',
      caption: 'Hudson River estuary; RamsHorn-Livingston to Dutchman’s Landing route context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Same-estuary context image',
    },
  ],
  'independence-river-bailey-donnattsburg': [
    {
      id: 'independence-river-bailey-donnattsburg-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04256000.jpg',
      alt: 'Independence River at Donnattsburg, New York, used as same-river context for the Bailey Road to Donnattsburg upper reach.',
      caption: 'Independence River at Donnattsburg; Bailey Road to Donnattsburg route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'bog-river-flow-lower-dam-lows-lake': [
    {
      id: 'bog-river-flow-lower-dam-lows-lake-context',
      src: 'https://upload.wikimedia.org/wikipedia/commons/7/7e/Low%27s_Lake_from_Grass_Pond_Mountain.jpg',
      alt: 'Lows Lake in the Adirondacks, used as route context for the Bog River Flow Lower Dam to Lows Lake canoe route.',
      caption: 'Lows Lake from Grass Pond Mountain; Bog River Flow route context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Same-route context image',
    },
  ],
  'bog-river-lower-dam-bog-river-falls': [
    {
      id: 'bog-river-lower-dam-bog-river-falls-context',
      src: 'https://upload.wikimedia.org/wikipedia/commons/7/7e/Low%27s_Lake_from_Grass_Pond_Mountain.jpg',
      alt: 'Lows Lake in the Adirondacks, used as same-water context for the advanced Bog River Lower Dam to Bog River Falls reach.',
      caption: 'Lows Lake and Bog River Complex context; lower Bog River route begins below Lows Lower Dam',
      credit: 'Wikimedia Commons',
      takenLabel: 'Same-water context image',
    },
  ],
  'bog-river-lows-oswegatchie-inlet': [
    {
      id: 'bog-river-lows-oswegatchie-inlet-context',
      src: 'https://upload.wikimedia.org/wikipedia/commons/7/7e/Low%27s_Lake_from_Grass_Pond_Mountain.jpg',
      alt: 'Lows Lake in the Adirondacks, used as same-water context for the Lows Lower Dam to Oswegatchie Inlet wilderness traverse.',
      caption: 'Lows Lake from Grass Pond Mountain; Bog River–Oswegatchie traverse context',
      credit: 'Wikimedia Commons',
      takenLabel: 'Same-water route-context image',
    },
  ],
  'sangerfield-river-nine-mile-park-out-and-back': [
    {
      id: 'sangerfield-river-nine-mile-park-out-and-back-context',
      src: 'https://live.staticflickr.com/65535/40100302831_ffb91383de.jpg',
      alt: 'The Sangerfield River flowing through Nine Mile Swamp in Madison County, New York.',
      caption: 'Sangerfield River in Nine Mile Swamp; 9-Mile Park route context',
      credit: 'Will Parson / Chesapeake Bay Program via Flickr',
      takenLabel: 'Chesapeake Bay Program photographic archive; permission and credit required',
    },
  ],
  'fish-creek-wma-route-184-pope-mills': [
    {
      id: 'fish-creek-wma-route-184-pope-mills-context',
      src: 'https://dec.ny.gov/sites/default/files/styles/hero_background/public/2025-10/fishcreek.jpg?h=19f14c2c&itok=NXXmiquX&upd=1788381224',
      alt: 'Fish Creek Wildlife Management Area in St. Lawrence County, New York, used as route context for the Route 184 to Pope Mills wetland paddle.',
      caption: 'Fish Creek Wildlife Management Area; Route 184 to Pope Mills route context',
      credit: 'NYSDEC',
      takenLabel: 'Current NYSDEC Fish Creek WMA page image; route-context only',
    },
  ],
  'oswegatchie-east-branch-inlet-wanakena': [
    {
      id: 'oswegatchie-east-branch-inlet-wanakena-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04260910.jpg',
      alt: 'East Branch Oswegatchie River at Wanakena, New York, used as same-river context for the Inlet to Wanakena whitewater reach.',
      caption: 'East Branch Oswegatchie River at Wanakena; Inlet to Wanakena route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'indian-river-hall-road-rossie-falls-out-and-back': [
    {
      id: 'indian-river-hall-road-rossie-falls-out-and-back-context',
      src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/thumbnails/image/LK00-BI701-Fig2.png',
      alt: 'Indian River in New York with boulders and a railroad bridge, used as context for the Hall Road to Rossie Falls day paddle.',
      caption: 'Indian River, New York; Hall Road to Rossie Falls route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public-domain Indian River image; route-context only',
    },
  ],
  'oswegatchie-east-branch-flat-rock-edwards': [
    {
      id: 'oswegatchie-east-branch-flat-rock-edwards-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04262500.jpg',
      alt: 'West Branch Oswegatchie River near Harrisville, New York, used as same-watershed context for the East Branch Flat Rock to Edwards whitewater reach.',
      caption: 'West Branch Oswegatchie River near Harrisville; East Branch Flat Rock to Edwards proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-watershed proxy context',
    },
  ],
  'saranac-river-union-falls-casey-road': [
    {
      id: 'saranac-river-union-falls-casey-road-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04273500.jpg',
      alt: 'Saranac River at Plattsburgh, New York, used as same-river context for the Union Falls to Casey Road whitewater reach.',
      caption: 'Saranac River at Plattsburgh; Union Falls to Casey Road route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'saranac-river-kent-falls-military-turnpike': [
    {
      id: 'saranac-river-kent-falls-military-turnpike-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04273500.jpg',
      alt: 'Saranac River at Plattsburgh, New York, used as same-river context for the Foot of Kent Falls to Military Turnpike moving-water segment.',
      caption: 'Saranac River at Plattsburgh; Foot of Kent Falls to Military Turnpike route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'saranac-river-military-turnpike-imperial-mill': [
    {
      id: 'saranac-river-military-turnpike-imperial-mill-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04273500.jpg',
      alt: 'Saranac River at Plattsburgh, New York, used as same-river context for the Military Turnpike to Imperial Mill whitewater segment.',
      caption: 'Saranac River at Plattsburgh; Military Turnpike to Imperial Mill route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'saranac-river-imperial-mill-lake-champlain': [
    {
      id: 'saranac-river-imperial-mill-lake-champlain-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04273500.jpg',
      alt: 'Saranac River at Plattsburgh, New York, used as same-river context for the Imperial Mill Dam to Lake Champlain whitewater segment.',
      caption: 'Saranac River at Plattsburgh; Imperial Mill Dam to Lake Champlain route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'peconic-river-river-road-edwards-avenue': [
    {
      id: 'peconic-river-river-road-edwards-avenue-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01304500.jpg',
      alt: 'Peconic River at Riverhead, New York, used as same-river context for the River Road to Edwards Avenue upper reach.',
      caption: 'River Road to Edwards Avenue Peconic River upper-reach context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'peconic-river-forge-pond-upper-mills': [
    {
      id: 'peconic-river-forge-pond-upper-mills-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01304500.jpg',
      alt: 'Peconic River at Riverhead, New York, used as same-river context for the Forge Pond to Upper Mills lower freshwater route.',
      caption: 'Forge Pond to Upper Mills Peconic River lower-freshwater context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'peconic-river-upper-mills-weeping-willow': [
    {
      id: 'peconic-river-upper-mills-weeping-willow-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01304500.jpg',
      alt: 'Peconic River at Riverhead, New York, used as same-river context for the Upper Mills to Weeping Willow lower Blueway section.',
      caption: 'Upper Mills to Weeping Willow Peconic River lower-reach context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'peconic-river-weeping-willow-indian-island': [
    {
      id: 'peconic-river-weeping-willow-indian-island-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01304500.jpg',
      alt: 'Peconic River at Riverhead, New York, used as same-river context for the Weeping Willow to Indian Island tidal route.',
      caption: 'Weeping Willow to Indian Island Peconic River tidal reach context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'schoharie-creek-middleburgh-central-bridge': [
    {
      id: 'schoharie-creek-middleburgh-central-bridge-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01350750.jpg',
      alt: 'Schoharie Creek at Schoharie, New York, used as same-river context for the Middleburgh to Central Bridge route.',
      caption: 'Middleburgh to Central Bridge Schoharie Creek route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'cobleskill-creek-warnerville-central-bridge': [
    {
      id: 'cobleskill-creek-south-grand-street-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01351298.jpg',
      alt: 'Cobleskill Creek at South Grand Street in Cobleskill, New York, used as same-river context for the Warnerville to Central Bridge route.',
      caption: 'Cobleskill Creek at South Grand Street; Warnerville-to-Central Bridge route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river context',
    },
  ],
  'schoharie-creek-central-bridge-esperance': [
    {
      id: 'schoharie-creek-central-bridge-esperance-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01351450.jpg',
      alt: 'Schoharie Creek at Esperance, New York, used as same-river context for the Central Bridge to Esperance route.',
      caption: 'Central Bridge to Esperance Schoharie Creek route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'esopus-creek-phoenicia-boiceville': [
    {
      id: 'esopus-creek-phoenicia-boiceville-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01362500.jpg',
      alt: 'Esopus Creek at Coldbrook, New York, used as same-river context for the Phoenicia to Boiceville route.',
      caption: 'Phoenicia to Boiceville Esopus Creek route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'wappinger-creek-cady-greenvale': [
    {
      id: 'wappinger-creek-cady-greenvale-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01372500.jpg',
      alt: 'Wappinger Creek near Wappingers Falls, New York, used as same-river context for the Cady/Pleasant Valley to Greenvale Park route.',
      caption: 'Cady/Pleasant Valley to Greenvale Park Wappinger Creek route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'wallkill-river-popp-gardiner': [
    {
      id: 'wallkill-river-popp-gardiner-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01371500.jpg',
      alt: 'Wallkill River at Gardiner, New York, used as same-river context for the Popp Park to Gardiner route.',
      caption: 'Popp Park to Gardiner Wallkill River route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'wallkill-river-new-paltz-rosendale': [
    {
      id: 'wallkill-river-new-paltz-rosendale-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01371500.jpg',
      alt: 'Wallkill River at Gardiner, New York, used as same-river context for the New Paltz to Rosendale route.',
      caption: 'New Paltz to Rosendale Wallkill River route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'oswegatchie-river-heuvelton-ogdensburg': [
    {
      id: 'oswegatchie-river-heuvelton-ogdensburg-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04263000.jpg',
      alt: 'Oswegatchie River near Heuvelton, New York, used as same-river context for the Heuvelton to Ogdensburg route.',
      caption: 'Heuvelton to Ogdensburg Oswegatchie River route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'raquette-river-raymondville-massena-springs': [
    {
      id: 'raquette-river-raymondville-massena-springs-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04268000.jpg',
      alt: 'Raquette River at Raymondville USGS station photograph used as same-river context for the Raymondville to Massena Springs route.',
      caption: 'Raquette River at Raymondville; route and gauge context',
      credit: 'USGS',
      takenLabel: 'USGS public-domain station photograph',
    },
  ],
  'east-canada-creek-powley-place-out-and-back': [
    {
      id: 'east-canada-creek-powley-place-out-and-back-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01348000.jpg',
      alt: 'East Canada Creek at the USGS monitoring station near East Creek, New York, used as same-river context for the Powley Place out-and-back.',
      caption: 'East Canada Creek; route and gauge context',
      credit: 'USGS',
      takenLabel: 'USGS public-domain station photograph',
    },
  ],
  'sacandaga-river-speculator-duck-bay-loop': [
    {
      id: 'sacandaga-river-speculator-duck-bay-loop-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01321000.jpg',
      alt: 'Sacandaga River near Hope USGS station photograph used as same-river context for the Speculator to Duck Bay flatwater loop.',
      caption: 'Sacandaga River; route and gauge context',
      credit: 'USGS',
      takenLabel: 'USGS public-domain station photograph',
    },
  ],
  'kunjamuk-river-speculator-elm-lake-out-and-back': [
    {
      id: 'kunjamuk-river-speculator-elm-lake-out-and-back-route-context',
      src: 'https://www.experienceouradirondacks.com/f/styles/swiper_desktop/public/listing/7725/images/6e4115b52c00c5adf186d09deb5d7604.jpg?itok=kG8-7k_p',
      alt: 'Kunjamuk River route photograph used as route-specific context for the Speculator to Elm Lake out-and-back.',
      caption: 'Kunjamuk River to Elm Lake paddling context',
      credit: 'Experience Our Adirondacks',
      takenLabel: 'Route-specific trip photograph; context only',
    },
  ],
  'marion-river-blue-mountain-raquette-lake': [
    {
      id: 'marion-river-blue-mountain-raquette-lake-route-context',
      src: 'https://www.experienceouradirondacks.com/f/styles/swiper_desktop/public/listing/7718/images/6bfec7e46177f173a796cdbbe1a45ecd.jpg?itok=QB7Nebde',
      alt: 'Blue Mountain Lake public beach photograph used as route-specific context for the Blue Mountain Lake to Raquette Lake Marion River linked-lake route.',
      caption: 'Blue Mountain Lake to Raquette Lake paddling context',
      credit: 'Experience Our Adirondacks',
      takenLabel: 'Route-endpoint photograph; context only',
    },
  ],
  'dead-creek-route-3-headwaters-out-and-back': [
    {
      id: 'dead-creek-route-3-headwaters-out-and-back-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04267500.jpg',
      alt: 'Raquette River at the USGS South Colton station photograph used as same-system context for the Dead Creek Route 3 marsh out-and-back.',
      caption: 'Dead Creek and Raquette Boreal paddling context',
      credit: 'USGS',
      takenLabel: 'Public-domain same-system context photograph; not the Dead Creek reach',
    },
  ],
  'osgood-river-osgood-pond-out-and-back': [
    {
      id: 'osgood-river-osgood-pond-out-and-back-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04268600.jpg',
      alt: 'East Branch St. Regis River at the USGS station photograph used as nearby watershed context for the Osgood Pond and Osgood River out-and-back.',
      caption: 'Osgood Pond and Osgood River paddling context',
      credit: 'USGS',
      takenLabel: 'Public-domain nearby watershed context photograph; not the Osgood River reach',
    },
  ],
  'north-branch-saranac-river-north-branch-road-out-and-back': [
    {
      id: 'north-branch-saranac-river-north-branch-road-out-and-back-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04273500.jpg',
      alt: 'Saranac River at the USGS Plattsburgh station photograph used as same-river context for the North Branch Saranac River out-and-back.',
      caption: 'North Branch Saranac River paddling context',
      credit: 'USGS',
      takenLabel: 'Public-domain same-river context photograph; not the North Branch reach',
    },
  ],
  'piseco-outlet-route-10-west-branch-out-and-back': [
    {
      id: 'piseco-outlet-route-10-west-branch-out-and-back-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01321000.jpg',
      alt: 'Sacandaga River near Hope USGS station photograph used as same-system context for the Piseco Outlet Route 10 to West Branch Sacandaga out-and-back.',
      caption: 'Piseco Outlet and West Branch Sacandaga paddling context',
      credit: 'USGS',
      takenLabel: 'USGS public-domain same-system context photograph; not the Piseco Outlet reach',
    },
  ],
  'south-branch-black-river-south-lake-out-and-back': [
    {
      id: 'south-branch-black-river-south-lake-out-and-back-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04252500.jpg',
      alt: 'Black River near Boonville USGS station photograph used as same-system context for the South Branch Black River South Lake to Black River out-and-back.',
      caption: 'South Branch Black River paddling context',
      credit: 'USGS',
      takenLabel: 'USGS public-domain downstream same-system context photograph; not the South Branch reach',
    },
  ],
  'mongaup-river-rio-powerhouse-delaware': [
    {
      id: 'mongaup-river-rio-powerhouse-delaware-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01433500.jpg',
      alt: 'Mongaup River Near Mongaup USGS station photograph used as direct gauge context for the Rio Powerhouse to Upper Delaware release reach.',
      caption: 'Mongaup River Rio Reach release-route context',
      credit: 'USGS',
      takenLabel: 'USGS public-domain direct-gauge context photograph; not a substitute for release-day conditions',
    },
  ],
  'grass-river-degrasse-pyrites': [
    {
      id: 'grass-river-degrasse-pyrites-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04265432.jpg',
      alt: 'Grass River at the USGS Chase Mills station photograph used as downstream same-river context for the DeGrasse-to-Pyrites route.',
      caption: 'Grass River DeGrasse-to-Pyrites paddling context',
      credit: 'USGS',
      takenLabel: 'Public-domain downstream same-river context photograph; not the DeGrasse-to-Pyrites reach',
    },
  ],
  'boquet-river-route-73-split-rock': [
    {
      id: 'boquet-river-route-73-split-rock-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Split_Rock_Falls_(Boquet_River,_eastern_Adirondack_Mountains,_New_York_State,_USA)_1_(23308130914).jpg?width=1600',
      alt: 'Split Rock Falls on the Boquet River, used as route-specific context for the Route 73 to Split Rock Falls whitewater reach.',
      caption: 'Split Rock Falls on the Boquet River',
      credit: 'Wikimedia Commons',
      takenLabel: 'Route-specific public-domain/Commons context photograph; falls are a mandatory endpoint boundary',
    },
  ],
  'boquet-river-beaver-meadow-northway': [
    {
      id: 'boquet-river-beaver-meadow-northway-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04276500.jpg',
      alt: 'Boquet River at Willsboro USGS station context for the Beaver Meadow Brook to Northway route.',
      caption: 'Boquet River at Willsboro gauge context',
      credit: 'USGS New York Water Science Center',
      takenLabel: 'USGS public-domain station photograph',
    },
  ],
  'boquet-river-northway-boquet': [
    {
      id: 'boquet-river-northway-boquet-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04276500.jpg',
      alt: 'Boquet River at Willsboro USGS station context for the Northway to Boquet route.',
      caption: 'Boquet River at Willsboro gauge context',
      credit: 'USGS New York Water Science Center',
      takenLabel: 'USGS public-domain station photograph',
    },
  ],
  'little-river-youngs-streeter-lake-road': [
    {
      id: 'little-river-youngs-streeter-lake-road-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04262000.jpg',
      alt: 'Oswegatchie River at the USGS near-Oswegatchie station, used as downstream watershed context for the Little River Youngs Road to Streeter Lake Road paddle.',
      caption: 'Little River and Oswegatchie watershed paddling context',
      credit: 'USGS',
      takenLabel: 'Public-domain downstream watershed context photograph; not the Little River reach',
    },
  ],
  'susquehanna-river-west-oneonta-otego': [
    {
      id: 'susquehanna-river-west-oneonta-otego-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01502632.jpg',
      alt: 'Susquehanna River at the USGS Bainbridge station, used as same-river context for the West Oneonta to Otego paddle.',
      caption: 'Susquehanna River West Oneonta to Otego paddling context',
      credit: 'USGS',
      takenLabel: 'Public-domain same-river context photograph; not the West Oneonta–Otego reach',
    },
  ],
  'susquehanna-river-emmons-west-oneonta': [
    {
      id: 'susquehanna-river-emmons-west-oneonta-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01500500.jpg',
      alt: 'Susquehanna River at the USGS Unadilla station, used as downstream same-river context for the Emmons to West Oneonta paddle.',
      caption: 'Susquehanna River Emmons to West Oneonta paddling context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'Public-domain downstream same-river context photograph; not the Emmons–West Oneonta reach',
    },
  ],
  'susquehanna-river-otego-unadilla': [
    {
      id: 'susquehanna-river-otego-unadilla-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01500500.jpg',
      alt: 'Susquehanna River at the USGS Unadilla station, used as same-river context for the Otego to Unadilla paddle.',
      caption: 'Susquehanna River Otego to Unadilla paddling context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'Public-domain same-river station photograph; not a current condition or safety guarantee',
    },
  ],
  'susquehanna-river-unadilla-sidney': [
    {
      id: 'susquehanna-river-unadilla-sidney-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01500500.jpg',
      alt: 'Susquehanna River at the USGS Unadilla station, used as same-river context for the Unadilla to Sidney paddle.',
      caption: 'Susquehanna River Unadilla to Sidney paddling context',
      credit: 'USGS',
      takenLabel: 'Public-domain same-river station photograph; not a current condition or safety guarantee',
    },
  ],
  'jessup-river-route-30-indian-lake': [
    {
      id: 'jessup-river-route-30-indian-lake-context',
      src: 'https://www.jimmuller.com/wp-content/uploads/2016/05/P1060347.jpg',
      alt: 'Indian Lake arm near the Jessup River in the Adirondacks, used as route-specific context for the Jessup River to Indian Lake paddle.',
      caption: 'Jessup River to Indian Lake paddling context',
      credit: 'JimMuller.com route documentation',
      takenLabel: 'Route-specific trip photograph; context only',
    },
  ],
  'miami-river-lewey-lake-out-and-back': [
    {
      id: 'miami-river-lewey-lake-out-and-back-context',
      src: 'https://images.squarespace-cdn.com/content/v1/5592dfa8e4b08369d0200646/5e5691c6-82cd-4a71-b57f-7658ba2b1145/2023-08-paddling-07-1500px.jpg',
      alt: 'Canoe on the Miami River near Lewey Lake in the Adirondacks, used as route-specific context for the Lewey Lake and Miami River paddle.',
      caption: 'Lewey Lake and Miami River paddling context',
      credit: 'Upstate Sports / Rich Macha',
      takenLabel: 'Route-specific feature photograph; context only',
    },
  ],
  'genesee-river-waterways-center-corn-hill': [
    {
      id: 'genesee-river-ford-street-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04231600.jpg',
      alt: 'Genesee River at the Ford Street Bridge in Rochester, New York.',
      caption: 'Genesee Waterways Center to Corn Hill urban river route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'genesee-river-turning-point-port-of-rochester': [
    {
      id: 'genesee-river-ford-street-lower-harbor-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04231600.jpg',
      alt: 'Genesee River at the Ford Street Bridge in Rochester, New York, used as same-river context for the lower Genesee Turning Point Park to Port of Rochester route.',
      caption: 'Lower Genesee River harbor route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'oatka-creek-leroy-mumford': [
    {
      id: 'oatka-creek-garbutt-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04230500.jpg',
      alt: 'Oatka Creek at the Garbutt USGS station in New York, used as same-river context for the Le Roy to Mumford route.',
      caption: 'Le Roy to Mumford Oatka Creek route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'erie-canal-brockport-holley': [
    {
      id: 'erie-canal-brockport-holley-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218700.jpg',
      alt: 'Erie Barge Canal near the USGS Rochester station, used as same-canal context for the Brockport to Holley route.',
      caption: 'Brockport to Holley Erie Canal route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-canal proxy context',
    },
  ],
  'buffalo-river-canalside-red-jacket': [
    {
      id: 'buffalo-river-canalside-red-jacket-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/0421580305.jpg',
      alt: 'Buffalo River at its mouth in Buffalo, New York, used as same-river context for the Canalside to Red Jacket route.',
      caption: 'Canalside to Red Jacket Buffalo River route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river mouth proxy context',
    },
  ],
  'erie-canal-ransom-creek-lockport': [
    {
      id: 'erie-canal-ransom-creek-lockport-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04218000.jpg',
      alt: 'Tonawanda Creek at Rapids, New York, used as downstream watershed context for the Ransom Creek to Lockport route.',
      caption: 'Ransom Creek to Lockport Erie Canal route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; downstream proxy context',
    },
  ],
  'champlain-canal-whitehall-fort-ann': [
    {
      id: 'champlain-canal-whitehall-fort-ann-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01327750.jpg',
      alt: 'Hudson River at Fort Edward, New York, used as regional proxy context for the Whitehall to Fort Ann Champlain Canal route.',
      caption: 'Whitehall to Fort Ann Champlain Canal route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; regional proxy context',
    },
  ],
  'champlain-canal-fort-ann-fort-edward': [
    {
      id: 'champlain-canal-fort-ann-fort-edward-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01327750.jpg',
      alt: 'Hudson River at Fort Edward, New York, used as regional proxy context for the Fort Ann to Fort Edward Champlain Canal route.',
      caption: 'Fort Ann to Fort Edward Champlain Canal route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; regional proxy context',
    },
  ],
  'fall-creek-route-13-flat-rock': [
    {
      id: 'fall-creek-route-13-flat-rock-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04234000.jpg',
      alt: 'Fall Creek at the USGS near-Ithaca monitoring station in New York, used as same-river context for the Route 13 to Flat Rock reach.',
      caption: 'Fall Creek near Ithaca; Route 13 to Flat Rock same-river context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'salmon-river-route-2a-black-hole': [
    {
      id: 'salmon-river-route-2a-black-hole-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/7674b2fa-7e54-422e-5ae0-2af825269500/large',
      alt: 'The Salmon River Route 2A to Black Hole reach through Pulaski, New York, shown in American Whitewater route context.',
      caption: 'Salmon River Route 2A to Black Hole; route-specific context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'salmon-river-pineville-compactor': [
    {
      id: 'salmon-river-pineville-compactor-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04250200.jpg',
      alt: 'Salmon River at the USGS Pineville monitoring station in New York, used as same-river context for the Pineville to Compactor Pool section.',
      caption: 'Salmon River at Pineville; Pineville to Compactor Pool same-river context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'west-canada-creek-route-28-middleville': [
    {
      id: 'west-canada-creek-route-28-middleville-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01346000.jpg',
      alt: 'West Canada Creek at the USGS Kast Bridge monitoring station in New York, used as downstream same-river context for the Route 28 to Middleville section.',
      caption: 'West Canada Creek at Kast Bridge; Route 28 to Middleville same-river context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; downstream same-river context',
    },
  ],
  'susquehanna-river-colliersville-emmons': [
    {
      id: 'susquehanna-river-colliersville-emmons-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01500500.jpg',
      alt: 'Susquehanna River at the USGS Unadilla monitoring station in New York, used as downstream same-river context for the Colliersville to Emmons section.',
      caption: 'Susquehanna River at Unadilla; Colliersville to Emmons downstream context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; downstream same-river context',
    },
  ],
  'unadilla-river-new-berlin-mount-upton': [
    {
      id: 'unadilla-river-new-berlin-mount-upton-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01502500.jpg',
      alt: 'Unadilla River at the USGS Rockdale monitoring station in New York, used as downstream same-river context for the New Berlin to Mount Upton section.',
      caption: 'Unadilla River at Rockdale; New Berlin to Mount Upton downstream context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; downstream same-river context',
    },
  ],
  'unadilla-river-guilford-rockdale': [
    {
      id: 'unadilla-river-guilford-rockdale-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01502500.jpg',
      alt: 'Unadilla River at the USGS Rockdale monitoring station in New York, used as downstream context for the Guilford to Rockdale section.',
      caption: 'Unadilla River at Rockdale; Guilford to Rockdale route context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; route-boundary context',
    },
  ],
  'grass-river-downerville-russell': [
    {
      id: 'grass-river-downerville-russell-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04265432.jpg',
      alt: 'Grass River at the USGS Chase Mills monitoring station in New York, used as same-river context for the Downerville to Russell reach.',
      caption: 'Grass River at Chase Mills; Downerville to Russell same-river context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'salmon-creek-ludlowville-cayuga-lake': [
    {
      id: 'salmon-creek-ludlowville-cayuga-lake-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/7e97304b-5d57-47c3-6069-be127a463a00/large',
      alt: 'Salmon Creek from Ludlowville Falls to Cayuga Lake in New York, shown in American Whitewater route context.',
      caption: 'Salmon Creek Ludlowville Falls to Cayuga Lake; route-specific context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'raquette-river-helenbrooks-hole': [
    {
      id: 'raquette-river-helenbrooks-hole-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/e993fa67-0c2a-4410-1827-e896fa063600/large',
      alt: 'Raquette River Helenbrooks Hole in South Colton, New York, shown in American Whitewater route context.',
      caption: 'Raquette River Helenbrooks Hole; route-specific context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'ausable-river-ausable-chasm-us9': [
    {
      id: 'ausable-river-ausable-chasm-us9-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/291816ef-c316-4671-945d-e4259be20a00/large',
      alt: 'Ausable Chasm on the Ausable River in New York, shown in American Whitewater route context.',
      caption: 'Ausable Chasm; route-specific Class IV+ context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'sacandaga-river-stewarts-bridge-hudson': [
    {
      id: 'sacandaga-river-stewarts-bridge-hudson-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/b2e3dde4-9e65-46af-4212-f0811a249100/large',
      alt: 'The lower Sacandaga River below Stewarts Bridge in New York, shown in American Whitewater route context.',
      caption: 'Sacandaga Stewarts Bridge to Hudson; route-specific Class II–III release context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'south-branch-west-canada-creek-fayle-nobleboro': [
    {
      id: 'south-branch-west-canada-creek-fayle-nobleboro-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/ccff837f-d787-4389-16f3-791b68fe0300/large',
      alt: 'The South Branch of West Canada Creek from Fayle Road to Nobleboro in New York, shown in American Whitewater route context.',
      caption: 'South Branch West Canada Creek Fayle to Nobleboro; route-specific Class II–III+ context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'west-branch-sacandaga-chub-lake-shaker-place': [
    {
      id: 'west-branch-sacandaga-chub-lake-shaker-place-commons-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/West%20Branch%20of%20Sacandaga.jpg?width=1600',
      alt: 'A kayaker paddles the West Branch of the Sacandaga River in the Adirondack Mountains of New York.',
      caption: 'West Branch Sacandaga Chub Lake to Shaker Place; route-specific river context',
      credit: 'MJPlante1 via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
    },
  ],
  'west-branch-sacandaga-whitehouse-campsite': [
    {
      id: 'west-branch-sacandaga-whitehouse-campsite-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/0c9188db-37c2-4cd1-ce13-214747504b00/large',
      alt: 'The West Branch Sacandaga River Whitehouse to Sacandaga Campsite reach in New York, shown in American Whitewater route context.',
      caption: 'West Branch Sacandaga Whitehouse to Blackbridge; route-specific Class II–III context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'east-branch-sacandaga-griffin-gorge': [
    {
      id: 'east-branch-sacandaga-griffin-gorge-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/392bff16-e7fa-425d-49fa-6810e1c0d400/large',
      alt: 'Griffin Gorge on the East Branch Sacandaga River in New York, shown in American Whitewater route context.',
      caption: 'East Branch Sacandaga Griffin Gorge; route-specific Class III+(V) context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'cedar-river-pelon-outer-gooley': [
    {
      id: 'cedar-river-pelon-outer-gooley-commons-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Cedar%20River%20Flow%20dam.JPG?width=1600',
      alt: 'Wakely Dam on Cedar River Flow in the Adirondack Cedar River system of New York.',
      caption: 'Cedar River Flow; same-river Adirondack context for the Pelon to Outer Gooley route',
      credit: 'Wildhart via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'indian-river-abanakee-dam-outer-gooley': [
    {
      id: 'indian-river-abanakee-dam-outer-gooley-commons-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/FMIB%2043138%20Indian%20River%20Dam%20Upper%20side.jpeg?width=1600',
      alt: 'Historical view of the upper side of the Indian River Dam in New York.',
      caption: 'Indian River Dam; historical dam and river context for the Abanakee to Outer Gooley route',
      credit: 'New York State Commissioners of Fisheries, Game and Forests via Wikimedia Commons',
      takenLabel: 'Public domain',
    },
  ],
  'black-creek-churchville-black-creek-park': [
    {
      id: 'black-creek-churchville-black-creek-park-nws-context',
      src: 'https://weather.gov/images/nerfc/gallery/Black_Cr_nr_park.jpg',
      alt: 'Black Creek near Churchville, New York, in the National Weather Service river-gauge gallery.',
      caption: 'Black Creek at Churchville; federal gauge-area context for the Churchville Park to Black Creek Park route',
      credit: 'National Weather Service Northeast River Forecast Center',
      takenLabel: 'U.S. government image',
    },
  ],
  'south-branch-moose-river-rock-dam-mckeever': [
    {
      id: 'south-branch-moose-river-rock-dam-mckeever-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/40dc38a8-48aa-4915-f7dc-ba9a53b4a500/large',
      alt: 'South Branch Moose River from Rock Dam to McKeever in New York, shown in American Whitewater route context.',
      caption: 'South Branch Moose River Rock Dam to McKeever; route-specific context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'moose-river-mckeever-iron-bridge': [
    {
      id: 'moose-river-mckeever-iron-bridge-aw-context',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/b6f2590c-5093-4505-6991-e08eb68b2700/large',
      alt: 'Moose River McKeever to Iron Bridge in New York, shown in American Whitewater route context.',
      caption: 'Moose River McKeever to Iron Bridge; route-specific context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route image',
    },
  ],
  'east-branch-delaware-river-downsville-shinhopple': [
    {
      id: 'east-branch-delaware-river-downsville-shinhopple-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01417000.jpg',
      alt: 'The East Branch Delaware River at the USGS Downsville monitoring station in New York, used as direct same-river context for the Downsville to Shinhopple route.',
      caption: 'East Branch Delaware River at Downsville; Downsville to Shinhopple route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'west-river-marsh-sunnyside-out-and-back': [
    {
      id: 'west-river-marsh-sunnyside-out-and-back-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04234398.jpg',
      alt: 'West River at Middlesex, New York, in the USGS station photograph used as direct same-river context for the Sunnyside Road marsh out-and-back.',
      caption: 'West River at Middlesex; Sunnyside marsh route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'chemung-river-elmira-chemung': [
    {
      id: 'chemung-river-elmira-chemung-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01531000.jpg',
      alt: 'Chemung River at Chemung, New York, in the USGS station photograph used as direct same-river context for the Elmira-to-Chemung route.',
      caption: 'Chemung River at Chemung; Elmira-to-Chemung route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'susquehanna-river-bainbridge-afton': [
    {
      id: 'susquehanna-river-bainbridge-afton-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01502632.jpg',
      alt: 'Susquehanna River at Bainbridge, New York, in the USGS station photograph used as direct same-river context for the Bainbridge-to-Afton route.',
      caption: 'Susquehanna River at Bainbridge; Bainbridge-to-Afton route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; same-river context',
    },
  ],
  'susquehanna-river-afton-nineveh': [
    {
      id: 'susquehanna-river-afton-nineveh-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01502632.jpg',
      alt: 'Susquehanna River at Bainbridge, New York, in the USGS station photograph used as upstream same-river context for the Afton-to-Nineveh route.',
      caption: 'Susquehanna River at Bainbridge; Afton-to-Nineveh route and upstream proxy-gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS station photograph; upstream same-river context',
    },
  ],
  'chenango-river-chenango-forks-port-crane': [
    {
      id: 'chenango-river-chenango-forks-port-crane-commons-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chenango%20River%20as%20seen%20from%20Court%20Street%20bridge%2C%20Binghamton%2C%20New%20York%2C%20Thanksgiving%202019.jpg?width=1600',
      alt: 'The Chenango River beneath Court Street Bridge in Binghamton, New York, used as downstream same-river context for the Chenango Forks-to-Port Crane route.',
      caption: 'Chenango River at Court Street; Chenango Forks-to-Port Crane route context',
      credit: 'Andre Carrotflower via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0; downstream same-river context',
    },
  ],
  'chenango-river-port-crane-chenango-bridge': [
    {
      id: 'chenango-river-port-crane-commons-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chenango%20River%20as%20seen%20from%20Court%20Street%20bridge%2C%20Binghamton%2C%20New%20York%2C%20Thanksgiving%202019.jpg?width=1600',
      alt: 'The Chenango River beneath Court Street Bridge in Binghamton, New York, used as downstream same-river context for the Port Crane-to-Chenango Bridge route.',
      caption: 'Chenango River at Court Street; Port Crane-to-Chenango Bridge route context',
      credit: 'Andre Carrotflower via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0; downstream same-river context',
    },
  ],
  'chenango-river-chenango-bridge-port-dickinson': [
    {
      id: 'chenango-river-chenango-bridge-port-dickinson-commons-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chenango%20River%20as%20seen%20from%20Court%20Street%20bridge%2C%20Binghamton%2C%20New%20York%2C%20Thanksgiving%202019.jpg?width=1600',
      alt: 'The Chenango River beneath Court Street Bridge in Binghamton, New York, used as downstream same-river context for the Chenango Bridge-to-Port Dickinson route.',
      caption: 'Chenango River at Court Street; Chenango Bridge-to-Port Dickinson downstream route context',
      credit: 'Andre Carrotflower via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 4.0; downstream same-river context',
    },
  ],
  'genesee-river-scottsville-genesee-valley-park': [
    {
      id: 'genesee-river-scottsville-genesee-valley-park-avon-context',
      src: 'https://weather.gov/images/nerfc/gallery/Genesee_Avon2.jpg',
      alt: 'Genesee River at Avon, New York, used as upstream same-river context for the Scottsville-to-Genesee Valley Park route.',
      caption: 'Genesee River at Avon; Scottsville-to-Genesee Valley Park upstream proxy context',
      credit: 'Northeast River Forecast Center / National Weather Service',
      takenLabel: 'Approved public-domain upstream same-river context',
    },
  ],
  'tioga-river-lindley-mulholland': [
    {
      id: 'tioga-river-lindley-mulholland-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01520500.jpg',
      alt: 'Tioga River at Lindley, New York, in the USGS station photograph used as direct gauge and same-river context for the Lindley-to-Mulholland route.',
      caption: 'Tioga River at Lindley; Lindley-to-Mulholland route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; direct same-river context',
    },
  ],
  'otselic-river-landers-upper-lisle': [
    {
      id: 'otselic-river-landers-upper-lisle-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01510000.jpg',
      alt: 'Otselic River at Cincinnatus, New York, in the USGS station photograph used as direct same-river context for the Landers Corners to Upper Lisle route.',
      caption: 'Otselic River at Cincinnatus; Landers Corners to Upper Lisle route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; direct same-river context',
    },
  ],
  'fish-creek-westdale-camden': [
    {
      id: 'fish-creek-westdale-camden-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04242640.jpg',
      alt: 'Fish Creek at Becks Grove, New York, in the USGS station photograph used as downstream proxy context for the Westdale to Camden route.',
      caption: 'Fish Creek at Becks Grove; Westdale-to-Camden downstream proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; downstream same-basin proxy context',
    },
  ],
  'tioughnioga-river-marathon-whitney-point': [
    {
      id: 'tioughnioga-river-marathon-whitney-point-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01509305.jpg',
      alt: 'Tioughnioga River at Marathon, New York, in the USGS station photograph used as direct same-river context for the Marathon to Whitney Point route.',
      caption: 'Tioughnioga River at Marathon; Marathon-to-Whitney Point route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; direct same-river context',
    },
  ],
  'eighteenmile-creek-burt-newfane': [
    {
      id: 'eighteenmile-creek-burt-newfane-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04219768.jpg',
      alt: 'Eighteenmile Creek at Burt, New York, in the USGS station photograph used as direct same-river context for the Burt to Newfane Marina route.',
      caption: 'Eighteenmile Creek at Burt; Burt-to-Newfane Marina route and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; direct same-river context',
    },
  ],
  'saranac-river-moose-pond-permanent-rapids': [
    {
      id: 'saranac-river-moose-pond-permanent-rapids-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04273500.jpg',
      alt: 'Saranac River at Plattsburgh, New York, in the USGS station photograph used as downstream proxy context for the Moose Pond Bridge to Permanent Rapids route.',
      caption: 'Saranac River at Plattsburgh; Moose Pond to Permanent Rapids downstream proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; downstream same-river proxy context',
    },
  ],
  'saranac-river-saranac-lake-moose-pond-footbridge': [
    {
      id: 'saranac-river-saranac-lake-moose-pond-footbridge-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04273500.jpg',
      alt: 'Saranac River at Plattsburgh, New York, in the USGS station photograph used as same-river proxy context for the Saranac Lake to Moose Pond Footbridge route.',
      caption: 'Saranac River at Plattsburgh; Saranac Lake-to-Moose Pond route proxy context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; same-river proxy context',
    },
  ],
  'bronx-river-219th-soundview': [
    {
      id: 'bronx-river-219th-soundview-alliance-context',
      src: 'https://bronxriver.org/wp-content/uploads/2021/05/Flotilla-2021-Person-8.jpeg',
      alt: 'Paddlers on the Bronx River during a Bronx River Alliance event.',
      caption: 'Bronx River Blueway paddling context',
      credit: 'Bronx River Alliance',
      takenLabel: 'Official Bronx River Alliance route-context image',
    },
  ],
  'cohocton-river-campbell-kinsella': [
    {
      id: 'cohocton-river-campbell-kinsella-paddle607-context',
      src: 'https://map.paddle607.com/images/locations/launch_sites/NY-Susquehanna-Basin-Water-Trail_Cohocton_Kinsella_1_Aerial.jpg',
      alt: 'Kayakers paddle the Cohocton River near Kinsella Park in the Southern Tier of New York.',
      caption: 'Cohocton River Campbell-to-Kinsella route context',
      credit: 'New York Susquehanna Basin Water Trail / Paddle 607',
      takenLabel: 'Paddle 607 route image; source page credited',
    },
  ],
  'cedar-river-flow-cedar-river-out-and-back': [
    {
      id: 'cedar-river-flow-cedar-river-out-and-back-commons-context',
      src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Cedar%20River%20Flow%20dam.JPG?width=1600',
      alt: 'Wakely Dam on Cedar River Flow in the Adirondack Cedar River system of New York.',
      caption: 'Cedar River Flow and Wakely Dam; same-river context for the Flow-to-Cedar-River out-and-back',
      credit: 'Wildhart via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
    },
  ],
  'la-chute-river-bicentennial-fort-ticonderoga': [
    {
      id: 'la-chute-river-bicentennial-fort-ticonderoga-lake-champlain-region',
      src: 'https://www.lakechamplainregion.com/f/styles/960x530/public/Listings/86122/images/f76a93d454729f5ff8484651052a3a5a.jpg?itok=X5PvhNi8',
      alt: 'La Chute River near Ticonderoga, New York, below the falls toward Lake Champlain.',
      caption: 'Lower La Chute River route context',
      credit: 'Lake Champlain Region',
      takenLabel: 'Current Lake Champlain Region route photography',
    },
  ],
  'fishing-brook-pickwickett-county-line-flow': [
    {
      id: 'fishing-brook-pickwickett-county-line-flow-experience-adirondacks',
      src: 'https://www.experienceouradirondacks.com/f/styles/swiper_desktop/public/listing/7821/images/fb2b52aaaf079499afe242a89c339669.jpg?itok=FHktpe1t',
      alt: 'Fishing Brook in the Adirondacks, New York, varying from wide calm water to a narrow channel.',
      caption: 'Fishing Brook Pickwickett-to-County-Line route context',
      credit: 'Experience Our Adirondacks / NYSDEC',
      takenLabel: 'Current Experience Our Adirondacks route photography',
    },
  ],
  'moose-river-nelson-lake-out-and-back': [
    {
      id: 'moose-river-nelson-lake-out-and-back-joe-geronimo',
      src: 'https://adirondackjoe.wordpress.com/wp-content/uploads/2019/10/nelson-lake-minnehaha-ny-september-25th-2019_01c2a9.jpg?w=740',
      alt: 'Nelson Lake in the Black River Wild Forest near Old Forge, New York.',
      caption: 'Nelson Lake and Middle Branch Moose River route context',
      credit: 'Joe Geronimo',
      takenLabel: 'Local route photography credited to source page',
    },
  ],
  'genesee-river-petten-lower-falls-out-and-back': [
    {
      id: 'genesee-river-petten-lower-falls-out-and-back-aw',
      src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/87a76822-22c1-4d87-4e4a-21571560ad00/medium',
      alt: 'Lower Falls on the Genesee River near Rochester, New York, used as the upstream hazard boundary for the Petten Street out-and-back route.',
      caption: 'Genesee River Lower Falls boundary; Petten Street out-and-back route context',
      credit: 'American Whitewater',
      takenLabel: 'American Whitewater route-specific image',
    },
  ],
  'delaware-river-hancock-lordville': [
    {
      id: 'delaware-river-hancock-lordville-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
      alt: 'The Delaware River at the USGS Callicoon monitoring station, used as same-river proxy context for the Hancock-to-Lordville route in New York.',
      caption: 'Upper Delaware River at Callicoon; Hancock-to-Lordville proxy-gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled proxy-gauge context',
    },
  ],
  'delaware-river-lordville-long-eddy': [
    {
      id: 'delaware-river-lordville-long-eddy-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
      alt: 'The Delaware River at the USGS Callicoon monitoring station, used as same-river proxy context for the Lordville-to-Long Eddy route in New York.',
      caption: 'Upper Delaware River at Callicoon; Lordville-to-Long Eddy proxy-gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled proxy-gauge context',
    },
  ],
  'wallkill-river-walden-popp': [
    {
      id: 'wallkill-river-walden-popp-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01371500.jpg',
      alt: 'The Wallkill River at the USGS Gardiner monitoring station, used as same-river proxy context for the Walden-to-Popp route in New York.',
      caption: 'Wallkill River at Gardiner; Walden-to-Popp proxy-gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled proxy-gauge context',
    },
  ],
  'batten-kill-greenwich-schuylerville': [
    {
      id: 'batten-kill-greenwich-schuylerville-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01329490.jpg',
      alt: 'The Batten Kill at the USGS Battenville monitoring station, used as same-river proxy context for the Greenwich-to-Schuylerville route in New York.',
      caption: 'Batten Kill at Battenville; Greenwich-to-Schuylerville proxy-gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled proxy-gauge context',
    },
  ],
  'allegheny-river-allegany-olean': [
    {
      id: 'allegheny-river-allegany-olean-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/03010820.jpg',
      alt: 'The Allegheny River at the USGS Olean monitoring station, used as direct same-river context for the Allegany-to-Olean route in New York.',
      caption: 'Allegheny River at Olean; Allegany-to-Olean direct-gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled direct same-river context',
    },
  ],
  'allegheny-river-olean-portville': [
    {
      id: 'allegheny-river-olean-portville-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/03010820.jpg',
      alt: 'The Allegheny River at the USGS Olean monitoring station, used as direct same-river context for the Olean-to-Portville route in New York.',
      caption: 'Allegheny River at Olean; Olean-to-Portville direct-gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled direct same-river context',
    },
  ],
  'mohawk-river-freemans-bridge-lock-7': [
    {
      id: 'mohawk-river-freemans-bridge-lock-7-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01354500.jpg',
      alt: 'The Mohawk River at USGS Freeman\'s Bridge near Schenectady, used as direct same-river context for the Freeman\'s Bridge to Lock 7 route in New York.',
      caption: 'Mohawk River at Freeman\'s Bridge; direct stage-station context for Freeman\'s Bridge to Lock 7',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled direct same-river context',
    },
  ],
  'west-branch-delaware-river-airport-hale-eddy': [
    {
      id: 'west-branch-delaware-river-airport-hale-eddy-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01426500.jpg',
      alt: 'The West Branch Delaware River at USGS Hale Eddy, used as direct same-river context for the Airport Road to Hale Eddy route in New York.',
      caption: 'West Branch Delaware River at Hale Eddy; direct stage-station context for Airport Road to Hale Eddy',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled direct same-river context',
    },
  ],
  'delaware-river-balls-eddy-hancock': [
    {
      id: 'delaware-river-balls-eddy-hancock-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01427000.jpg',
      alt: 'The West Branch Delaware River at USGS Hancock, used as direct same-river context for the Balls Eddy to Hancock route in New York.',
      caption: 'West Branch Delaware River at Hancock; direct stage-station context for Balls Eddy to Hancock',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled direct same-river context',
    },
  ],
  'st-lawrence-river-louisville-massena': [
    {
      id: 'st-lawrence-river-louisville-massena-stlc-context',
      src: 'https://growthzonecmsprodeastus.azureedge.net/sites/1717/2023/06/paddle-canoe-st-lawrence-county1-09360373-188a-436d-87ed-95ee1e384761.jpg',
      alt: 'Canoeists paddling on St. Lawrence County water, used as route-context imagery for the Louisville to Massena St. Lawrence River paddle in New York.',
      caption: 'St. Lawrence County paddling context for Louisville to Massena',
      credit: 'Visit St. Lawrence County',
      takenLabel: 'Approved source image; clearly labeled route-context imagery',
    },
  ],
  'niagara-river-lewiston-fort-niagara': [
    {
      id: 'niagara-river-lewiston-fort-niagara-youngstown-commons',
      src: 'https://live.staticflickr.com/8447/7992643303_a494578d95_o.jpg',
      alt: 'The Niagara River at Youngstown, New York, used as route-context imagery for the Lewiston to Fort Niagara lower Niagara River paddle.',
      caption: 'Niagara River at Youngstown; lower Niagara route-context image',
      credit: 'Ken Lund via Wikimedia Commons',
      takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
    },
  ],
  'st-regis-middle-branch-route-458-st-regis-falls': [
    {
      id: 'st-regis-middle-branch-route-458-st-regis-falls-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04268800.jpg',
      alt: 'The West Branch St. Regis River at the USGS monitoring station near Parishville, New York, used as same-watershed proxy context for the Route 458 to St. Regis Falls Middle Branch reach.',
      caption: 'St. Regis River near Parishville; same-watershed proxy context for Route 458 to St. Regis Falls',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled same-watershed proxy context',
    },
  ],
  'west-branch-st-regis-five-mile-hand-launches': [
    {
      id: 'west-branch-st-regis-five-mile-hand-launches-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04268800.jpg',
      alt: 'The West Branch St. Regis River at the USGS monitoring station near Parishville, New York, used as direct same-branch route context for the Five Mile Conservation Easement paddle.',
      caption: 'West Branch St. Regis River near Parishville; Five Mile route-context image',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled route-context imagery',
    },
  ],
  'lake-champlain-rouses-point-great-chazy': [
    {
      id: 'lake-champlain-rouses-point-great-chazy-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04295000.jpg',
      alt: 'Lake Champlain at Rouses Point, New York, used as route-context imagery for the Rouses Point to Great Chazy blueway.',
      caption: 'Lake Champlain at Rouses Point; northern blueway route-context image',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled route-context imagery',
    },
  ],
  'great-chazy-river-point-au-roche': [
    {
      id: 'great-chazy-river-point-au-roche-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04271500.jpg',
      alt: 'The Great Chazy River at Perry Mills, New York, used as same-river context for the Great Chazy River to Point au Roche blueway.',
      caption: 'Great Chazy River at Perry Mills; same-river route-context image',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled same-river route context',
    },
  ],
  'st-regis-river-winthrop-route-92': [
    {
      id: 'st-regis-river-winthrop-route-92-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04269000.jpg',
      alt: 'The St. Regis River at the USGS Brasher Center monitoring station in New York, used as same-river route-context imagery for the Winthrop to Route 92 reach.',
      caption: 'St. Regis River at Brasher Center; same-river route-context image',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled same-river route-context imagery',
    },
  ],
  'ausable-west-branch-adirondak-loj-route-73': [
    {
      id: 'ausable-west-branch-adirondak-loj-route-73-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04275500.jpg',
      alt: 'The Ausable River near Au Sable Forks, New York, used as same-system route-context imagery for the Adirondak Loj Road to Route 73 West Branch reach.',
      caption: 'Ausable River near Au Sable Forks; same-system route-context image for the upper West Branch',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled same-system route-context imagery',
    },
  ],
  'ausable-west-branch-monument-high-falls': [
    {
      id: 'ausable-west-branch-monument-high-falls-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04275500.jpg',
      alt: 'The Ausable River near Au Sable Forks, New York, used as same-system route-context imagery for the Monument to High Falls West Branch reach.',
      caption: 'Ausable River near Au Sable Forks; same-system route-context image for Monument to High Falls',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled same-system route-context imagery',
    },
  ],
  'hudson-river-thurman-station-hadley': [
    {
      id: 'hudson-river-thurman-station-hadley-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01318500.jpg',
      alt: 'The Hudson River at Hadley, New York, used as same-river route-context imagery for the Thurman Station to Hadley paddle.',
      caption: 'Hudson River at Hadley; same-river route-context image for Thurman Station to Hadley',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled same-river route-context imagery',
    },
  ],
  'hudson-river-spier-falls-out-and-back': [
    {
      id: 'hudson-river-spier-falls-out-and-back-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01327750.jpg',
      alt: 'The Hudson River at Fort Edward, New York, used as same-river route-context imagery for the Spier Falls same-launch outing.',
      caption: 'Hudson River at Fort Edward; same-river route-context image for the Spier Falls outing',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled same-river route-context imagery',
    },
  ],
  'hudson-river-fish-hatchery-thurman-station': [
    {
      id: 'hudson-river-fish-hatchery-thurman-station-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/01318500.jpg',
      alt: 'The Hudson River at Hadley, New York, used as same-river context for the Fish Hatchery to Thurman Station connector.',
      caption: 'Hudson River at Hadley; same-river route context for Fish Hatchery to Thurman Station',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled same-river route-context imagery',
    },
  ],
  'balsam-pond-carry-south-branch-grass-river': [
    {
      id: 'balsam-pond-carry-south-branch-grass-river-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04265432.jpg',
      alt: 'The Grass River at Chase Mills, New York, used as downstream same-river proxy context for the Balsam Pond carry to Route 3 South Branch connector.',
      caption: 'Grass River at Chase Mills; downstream proxy context for the Balsam Pond–Route 3 connector',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled downstream proxy-gauge context',
    },
  ],
  'catharine-creek-wma-marsh-connector': [
    {
      id: 'catharine-creek-wma-marsh-connector-usgs-context',
      src: 'https://ny.water.usgs.gov/images/StationPictures/04232200.jpg',
      alt: 'Catharine Creek at Montour Falls, New York, used as direct same-creek context for the Catharine Creek WMA marsh connector.',
      caption: 'Catharine Creek at Montour Falls; WMA marsh connector and gauge context',
      credit: 'U.S. Geological Survey',
      takenLabel: 'USGS public domain; clearly labeled direct same-creek context',
    },
  ],
  'catawba-river-fort-mill-rock-hill': [{
    id: 'catawba-river-landsford-canal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:FilePath/IMGP4146%20(5776045073).jpg',
    ...catawbaRiverLandsfordCanalCommonsMetadata,
  }],
  'catawba-river-rock-hill-landsford': [{
    id: 'catawba-river-landsford-canal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:FilePath/IMGP4146%20(5776045073).jpg',
    ...catawbaRiverLandsfordCanalCommonsMetadata,
  }],
  'catawba-river-landsford-sc9': [{
    id: 'catawba-river-landsford-canal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:FilePath/IMGP4146%20(5776045073).jpg',
    ...catawbaRiverLandsfordCanalCommonsMetadata,
  }],
  'catawba-river-fort-mill-landsford': [{
    id: 'catawba-river-landsford-canal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:FilePath/IMGP4146%20(5776045073).jpg',
    ...catawbaRiverLandsfordCanalCommonsMetadata,
  }],
  'catawba-river-rock-hill-sc9': [{
    id: 'catawba-river-landsford-canal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:FilePath/IMGP4146%20(5776045073).jpg',
    ...catawbaRiverLandsfordCanalCommonsMetadata,
  }],
  'catawba-river-fort-mill-sc9': [{
    id: 'catawba-river-landsford-canal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:FilePath/IMGP4146%20(5776045073).jpg',
    ...catawbaRiverLandsfordCanalCommonsMetadata,
  }],
  'san-juan-river-among-waters-westland-park': [{
    id: 'san-juan-river-farmington-access-commons',
    src: '/gallery/san-juan-river-farmington-access/san-juan-river-navajo-dam.jpg',
    ...sanJuanRiverFarmingtonAccessCommonsMetadata,
  }],
  'san-juan-river-westland-lions-park': [{
    id: 'san-juan-river-farmington-access-commons',
    src: '/gallery/san-juan-river-farmington-access/san-juan-river-navajo-dam.jpg',
    ...sanJuanRiverFarmingtonAccessCommonsMetadata,
  }],
  'san-juan-river-among-waters-lions-park': [{
    id: 'san-juan-river-farmington-access-commons',
    src: '/gallery/san-juan-river-farmington-access/san-juan-river-navajo-dam.jpg',
    alt: 'The San Juan River below Navajo Dam in New Mexico, about 40 river miles upstream of the Farmington access chain.',
    caption: 'San Juan River near Navajo Dam; same-river context well upstream of this Farmington-to-Kirtland trip, not an endpoint or current-conditions photo',
    credit: 'Phil Slattery via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0; source page and license linked in image sourcing records',
  }],
  'san-juan-river-vereda-westland-park': [{
    id: 'san-juan-river-farmington-access-commons',
    src: '/gallery/san-juan-river-farmington-access/san-juan-river-navajo-dam.jpg',
    alt: 'The San Juan River below Navajo Dam in New Mexico, upstream of the Vereda del Rio launch.',
    caption: 'San Juan River near Navajo Dam; same-river context upstream of this route, not an endpoint or current-conditions photo',
    credit: 'Phil Slattery via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0; source page and license linked in image sourcing records',
  }],
  'san-juan-river-vereda-lions-park': [{
    id: 'san-juan-river-farmington-access-commons',
    src: '/gallery/san-juan-river-farmington-access/san-juan-river-navajo-dam.jpg',
    alt: 'The San Juan River below Navajo Dam in New Mexico, upstream of the Vereda del Rio launch.',
    caption: 'San Juan River near Navajo Dam; same-river context upstream of this route, not an endpoint or current-conditions photo',
    credit: 'Phil Slattery via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0; source page and license linked in image sourcing records',
  }],
  'east-fork-carson-hangmans-bridge-washoe-road': [{
    id: 'east-fork-carson-rafting-commons',
    src: '/gallery/nevada-east-fork-carson/east-fork-carson-rafting.jpg',
    alt: 'A raft floats on the East Fork Carson River below snow-covered Sierra Nevada slopes.',
    caption: 'Rafting the East Fork Carson River; same-river route context, not an access-point or current-conditions photo',
    credit: 'Matkatamiba via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0; image source and license recorded with the gallery asset',
  }],
  'animas-river-cedar-hill-aztec-riverside': [{
    id: 'animas-river-aztec-usgs-public-domain',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/thumbnails/image/animas6.jpg',
    alt: 'The Animas River at Aztec, New Mexico, near the Cedar Hill to Riverside Park route takeout.',
    caption: 'Animas River at Aztec near this route’s downstream end; river context, not current conditions',
    credit: 'Tyson Hatch / U.S. Geological Survey New Mexico Water Science Center',
    takenLabel: 'U.S. Geological Survey: Public Domain',
  }],
  'animas-river-cedar-hill-penny-lane': [{
    id: 'animas-river-cedar-hill-commons',
    src: '/gallery/animas-cedar-hill-corridor/animas-river-cedar-hill.jpg',
    ...animasRiverCedarHillCommonsMetadata,
  }],
  'animas-river-cedar-hill-animas-park': [{
    id: 'animas-river-cedar-hill-commons',
    src: '/gallery/animas-cedar-hill-corridor/animas-river-cedar-hill.jpg',
    ...animasRiverCedarHillCommonsMetadata,
  }],
  'animas-river-cedar-hill-boyd-park': [{
    id: 'animas-river-cedar-hill-commons',
    src: '/gallery/animas-cedar-hill-corridor/animas-river-cedar-hill.jpg',
    ...animasRiverCedarHillCommonsMetadata,
  }],
};

export function getApprovedRoutePhotos(slug: string): RouteGalleryPhoto[] {
  const reviewed = reviewedRoutes.get(slug);
  const photos = approvedRoutePhotosBySlug[slug] ?? (reviewed ? [reviewed] : []);
  return photos.map((photo) => ({ ...photo, src: staticAssetUrl(photo.src) }));
}

export function getRouteGalleryPhotos(route: RoutePhotoTarget): RouteGalleryPhoto[] {
  const approvedPhotos = getApprovedRoutePhotos(route.slug);
  if (approvedPhotos.length > 0) {
    return approvedPhotos;
  }

  const preview = getRoutePreviewPhoto(route);
  if (preview.isPlaceholder) {
    return [];
  }

  return [
    {
      id: `${preview.id}-gallery`,
      src: preview.src,
      alt: preview.alt,
      caption:
        preview.sourceKind === 'river'
          ? `${preview.caption} — not necessarily this exact reach.`
          : preview.caption,
      credit: preview.credit,
      takenLabel: preview.takenLabel,
      attribution: preview.attribution,
    },
  ];
}

// Some river systems have approved photography on only one or two routes. Reuse
// that same-river context before falling back to a generic river placeholder.
const approvedRiverFallbackRouteById: Record<string, string> = {
  'erie-canal': 'erie-canal-frankfort-lock-e18',
  'chattahoochee-river': 'chattahoochee-river-powers-island-paces-mill',
  'big-fork-river': 'big-fork-river-highway-6-north-big-falls-east',
  'big-sioux-river': 'big-sioux-river-farm-field-rotary',
  'boone-river': 'boone-river-albright-tunnel-mill',
  'bryant-creek': 'bryant-creek-sycamore-warren-bridge',
  'cannon-river': 'cannon-river-welch',
  'chippewa-river-minnesota': 'chippewa-river-lentz-watson-lions-park',
  'clinton-river': 'clinton-river-macarthur-harley-ensign',
  'floyds-fork': 'floyds-fork-broad-run-valley-cliffside',
  'guadalupe-river': 'guadalupe-river-fm766-sh72',
  'james-river': 'james-river-delaware-town-shelvin-rock',
  'kettle-river': 'kettle-river-lower-kettle-5-to-6',
  'kickapoo-river': 'kickapoo-river-ontario-rockton',
  'la-crosse-river': 'la-crosse-river-veterans-holiday-heights',
  'levisa-fork': 'levisa-fork-airport-boat-ramp',
  'little-fork-river': 'little-fork-river-dentaybow-devereaux',
  'little-miami-river': 'little-miami-river-rogers-ballpark-carl-rahe',
  'maquoketa-river': 'maquoketa-river-backbone-dundee',
  'middle-river': 'middle-river-forest-park-schildberg',
  'milwaukee-river': 'milwaukee-river-newburg-fredonia',
  'minnesota-river': 'minnesota-river-henderson-belle-plaine',
  'namekagon-river': 'namekagon-river-big-bend-trego',
  'north-fork-crow-river': 'north-fork-crow-river-rockford-riverside',
  'otter-tail-river': 'otter-tail-river-phelps-mill-west-lost-lake',
  'ouachita-river': 'ouachita-river-remmel-whitewater-park',
  'red-lake-river': 'red-lake-river-crookston-fisher',
  'sauk-river': 'sauk-river-eagle-heims-mill',
  'south-fork-crow-river': 'south-fork-crow-river-rick-johnson-lake-rebecca',
  'south-skunk-river': 'south-skunk-river-ames-13th-street',
  'juniata-river': 'juniata-river-granville-mifflin',
  'susquehanna-river': 'susquehanna-river-laceyville-west-falls',
  'chemung-river': 'chemung-river-cohocton-street-bottchers',
  'unadilla-river': 'unadilla-river-rockdale-sidney',
  'west-branch-delaware-river': 'west-branch-delaware-river-hale-eddy-balls-eddy',
  'tioughnioga-river': 'tioughnioga-river-cortland-marathon',
  'schoharie-creek': 'schoharie-creek-esperance-burtonsville',
  'genesee-river': 'genesee-river-avon-scottsville',
  'wallkill-river': 'wallkill-river-gardiner-new-paltz',
  'batten-kill': 'batten-kill-battenville-clarks-mills',
  'esopus-creek': 'esopus-creek-mount-marion-saugerties',
  'salmon-river': 'salmon-river-altmar-pineville',
  'black-river': 'black-river-lyons-falls-carthage',
  'turkey-river': 'turkey-river-big-spring-elkader',
  'upper-iowa-river': 'upper-iowa-river-kendallville-bluffton',
  'village-creek': 'village-creek-fm418-sh327',
  'volga-river': 'volga-river-mederville-littleport',
  'wisconsin-river': 'wisconsin-river-blue-river-boscobel',
  'white-river-indiana': 'west-fork-white-river-barlow-mcculloch',
  'youghiogheny-river': 'youghiogheny-river-lower-yough-ohiopyle-bruner-run',
};

// A few small Pennsylvania tributaries have no rights-cleared same-river
// photograph in the current library. Keep those routes visibly illustrated,
// but label the image as regional context so it is never mistaken for an
// endpoint, access, or conditions photograph.
const approvedRegionalContextPhotosByRiverId: Record<string, RouteGalleryPhoto> = {
  'blacklick-creek': {
    id: 'pennsylvania-stream-regional-context',
    src: 'https://www.goodfreephotos.com/united-states/pennsylvania/sinnemahoning-state-park/pennsylvania-landscape.jpg',
    alt: 'A clear Pennsylvania stream runs through a wooded state-park corridor.',
    caption: 'Pennsylvania stream corridor; regional context only, not the Blacklick Creek reach',
    credit: 'Good Free Photos',
    takenLabel: 'CC0 / public domain; regional context only',
  },
  'south-fork-tenmile-creek': {
    id: 'pennsylvania-stream-regional-context',
    src: 'https://www.goodfreephotos.com/united-states/pennsylvania/sinnemahoning-state-park/pennsylvania-landscape.jpg',
    alt: 'A clear Pennsylvania stream runs through a wooded state-park corridor.',
    caption: 'Pennsylvania stream corridor; regional context only, not the South Fork Tenmile Creek reach',
    credit: 'Good Free Photos',
    takenLabel: 'CC0 / public domain; regional context only',
  },
  'two-lick-creek': {
    id: 'pennsylvania-stream-regional-context',
    src: 'https://www.goodfreephotos.com/united-states/pennsylvania/sinnemahoning-state-park/pennsylvania-landscape.jpg',
    alt: 'A clear Pennsylvania stream runs through a wooded state-park corridor.',
    caption: 'Pennsylvania stream corridor; regional context only, not the Two Lick Creek reach',
    credit: 'Good Free Photos',
    takenLabel: 'CC0 / public domain; regional context only',
  },
  'little-pine-creek': {
    id: 'pennsylvania-stream-regional-context',
    src: 'https://www.goodfreephotos.com/united-states/pennsylvania/sinnemahoning-state-park/pennsylvania-landscape.jpg',
    alt: 'A clear Pennsylvania stream runs through a wooded state-park corridor.',
    caption: 'Pennsylvania stream corridor; regional context only, not the Little Pine Creek reach',
    credit: 'Good Free Photos',
    takenLabel: 'CC0 / public domain; regional context only',
  },
  'laurel-hill-creek': {
    id: 'pennsylvania-stream-regional-context',
    src: 'https://www.goodfreephotos.com/united-states/pennsylvania/sinnemahoning-state-park/pennsylvania-landscape.jpg',
    alt: 'A clear Pennsylvania stream runs through a wooded state-park corridor.',
    caption: 'Pennsylvania stream corridor; regional context only, not the Laurel Hill Creek reach',
    credit: 'Good Free Photos',
    takenLabel: 'CC0 / public domain; regional context only',
  },
  'ocmulgee-river': {
    id: 'ocmulgee-river-usgs-commons-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Ocmulgee%20River.jpg?width=1600',
    alt: 'The Ocmulgee River near Macon, Georgia.',
    caption: 'Ocmulgee River near Macon; same-river context, not an endpoint or current-conditions photograph',
    credit: 'U.S. Geological Survey via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
};

// River-level context images are used only when no route-specific or dedicated
// river-group image exists. Captions deliberately identify the image as
// context when it was taken elsewhere on the same river.
const commonsRiverPhoto = (file: string): string =>
  `https://commons.wikimedia.org/wiki/Special:Redirect/file/${file}?width=1600`;

const approvedRiverContextPhotosByRiverId: Record<string, RouteGalleryPhoto> = {
  'james-river-virginia': {
    id: 'james-river-virginia-state-park-context',
    src: '/gallery/james-river-bent-creek-state-park/james-river-state-park.jpg',
    alt: 'The James River reflects autumn foliage beside a bench at James River State Park.',
    caption: 'James River at James River State Park; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Virginia State Parks staff via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'ichetucknee-river-florida': {
    id: 'ichetucknee-river-florida-commons',
    src: commonsRiverPhoto('IchetuckneeRiv2006.jpg'),
    alt: 'A paddler floats the clear Ichetucknee River at Ichetucknee Springs State Park in Florida.',
    caption: 'Ichetucknee River at Ichetucknee Springs State Park; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Tim Ross via Wikimedia Commons',
    takenLabel: 'Public domain',
  },
  'suwannee-river-florida': {
    id: 'suwannee-river-florida-commons',
    src: commonsRiverPhoto('Suwannee_River.jpg'),
    alt: 'The Suwannee River flows beneath a shaded Florida canopy.',
    caption: 'Suwannee River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'U.S. Geological Survey via Wikimedia Commons',
    takenLabel: 'Public domain',
  },
  'santa-fe-river-florida': {
    id: 'santa-fe-river-florida-commons',
    src: commonsRiverPhoto('Santa_Fe_River%2C_Gilchrist_County.JPG'),
    alt: 'The Santa Fe River flows through Santa Fe River Park in Gilchrist County, Florida.',
    caption: 'Santa Fe River at Santa Fe River Park; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Michael Rivera via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0',
  },
  'peace-river-florida': {
    id: 'peace-river-florida-commons',
    src: commonsRiverPhoto('Homeland_FL_Peace_River01.jpg'),
    alt: 'The Peace River flows near Homeland, Florida.',
    caption: 'Peace River near Homeland; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Ebyabe via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'willamette-river-oregon': {
    id: 'willamette-river-oregon-commons',
    src: commonsRiverPhoto('Willamette_River_at_Molalla_SP_eb.jpg'),
    alt: 'The Willamette River flows through a wooded Oregon corridor.',
    caption: 'Willamette River at Molalla River State Park; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'tualatin-river-oregon': {
    id: 'tualatin-river-oregon-commons',
    src: commonsRiverPhoto('Tualatin_River_at_Rood_Bridge_Park_-_Hillsboro%2C_Oregon.jpg'),
    alt: 'The Tualatin River passes through Rood Bridge Park near Hillsboro, Oregon.',
    caption: 'Tualatin River at Rood Bridge Park; same-river context, not an endpoint or current-conditions photograph',
    credit: 'M.O. Stevens via Wikimedia Commons',
    takenLabel: 'CC BY-SA 3.0',
  },
  'lynches-river': {
    id: 'lynches-river-south-carolina-commons',
    src: commonsRiverPhoto('Lynches_River_Johonsonville_Winter.jpg'),
    alt: 'The Lynches River flows through a wooded corridor near Johnsonville.',
    caption: 'Lynches River near Johnsonville; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'north-fork-edisto-river': {
    id: 'north-fork-edisto-river-south-carolina-commons',
    src: commonsRiverPhoto('Edisto_River_near_Canadys.jpg'),
    alt: 'The Edisto River moves through a lowland South Carolina forest.',
    caption: 'Edisto River near Canadys; same-river system context, not the North Fork endpoints or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'edisto-river-south-carolina': {
    id: 'edisto-river-south-carolina-commons',
    src: commonsRiverPhoto('Edisto_River_-_panoramio_-_KenB.jpg'),
    alt: 'The Edisto River flows through a wooded South Carolina floodplain.',
    caption: 'Edisto River near Branchville; same-river context, not an endpoint or current-conditions photograph',
    credit: 'KenB via Wikimedia Commons',
    takenLabel: 'CC BY-SA 3.0',
  },
  'rio-chama-new-mexico': {
    id: 'rio-chama-new-mexico-commons',
    src: commonsRiverPhoto('Rio_Chama_River.jpg'),
    alt: 'The Rio Chama flows through a rocky New Mexico canyon near Abiquiu.',
    caption: 'Rio Chama near Abiquiu, New Mexico; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Matt Walter via Wikimedia Commons',
    takenLabel: 'CC BY 2.0',
  },
  'little-pee-dee-river': {
    id: 'little-pee-dee-river-south-carolina-commons',
    src: commonsRiverPhoto('Little_pee_dee_river_2139.JPG'),
    alt: 'The Little Pee Dee River flows through a quiet South Carolina floodplain.',
    caption: 'Little Pee Dee River near Dillon; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'saluda-river': {
    id: 'saluda-river-south-carolina-commons',
    src: commonsRiverPhoto('South_Saluda_River.jpg'),
    alt: 'The South Saluda River runs through a wooded South Carolina corridor.',
    caption: 'South Saluda River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'CC BY-SA 4.0',
  },
  'black-river-south-carolina': {
    id: 'black-river-south-carolina-scdnr',
    src: 'https://www.dnr.sc.gov/water/river/scenic/images/blackriver.jpg',
    alt: 'The Black Scenic River winds through cypress swamp and dark blackwater in South Carolina.',
    caption: 'Black Scenic River in South Carolina; same-river context, not an endpoint or current-conditions photograph',
    credit: 'South Carolina Department of Natural Resources',
    takenLabel: 'State government source',
  },
  'deerfield-river-massachusetts': {
    id: 'deerfield-river-massachusetts-commons',
    src: commonsRiverPhoto('Deerfield_River_Valley.jpg'),
    alt: 'The Deerfield River winds through a forested valley in western Massachusetts.',
    caption: 'Deerfield River valley near Charlemont; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'CC BY-SA 4.0',
  },
  'connecticut-river-massachusetts': {
    id: 'connecticut-river-turners-falls-massachusetts-commons',
    src: commonsRiverPhoto('CT_River_at_Turners_Falls.jpg'),
    alt: 'The Connecticut River at Turners Falls, Massachusetts, below the hydropower bypass corridor.',
    caption: 'Connecticut River at Turners Falls; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Marc N. Belanger via Wikimedia Commons',
    takenLabel: 'Public domain',
  },
  'millers-river-massachusetts': {
    id: 'millers-river-massachusetts-commons',
    src: commonsRiverPhoto('MillersRiverMA.jpg'),
    alt: 'The Millers River flows through Athol, Massachusetts.',
    caption: 'Millers River at Athol; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Richard B. via Wikimedia Commons',
    takenLabel: 'CC BY-SA 3.0',
  },
  'verde-river-arizona': {
    id: 'verde-river-arizona-commons',
    src: commonsRiverPhoto('Verde_River-Arizona.jpg'),
    alt: 'The Verde River runs through a rugged Arizona canyon corridor.',
    caption: 'Verde River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Jennifer Horn via Wikimedia Commons',
    takenLabel: 'Public domain',
  },
  'salt-river-arizona': {
    id: 'salt-river-arizona-commons',
    src: commonsRiverPhoto('Salt_River.jpg'),
    alt: 'The Salt River flows through the Arizona desert below the mountains.',
    caption: 'Salt River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'CC BY-SA 3.0',
  },
  'hatchet-creek': {
    id: 'hatchet-creek-alabama-outdoor-alabama',
    src: 'https://www.outdooralabama.com/sites/default/files/fishing/Freshwater%20Fishing/Rivers/HatchetCreek540.jpg',
    alt: 'Hatchet Creek passes through a forested corridor in central Alabama.',
    caption: 'Hatchet Creek; official Alabama river photograph, exact route reach and current conditions not claimed',
    credit: 'Alabama Department of Conservation and Natural Resources',
    takenLabel: 'Official Outdoor Alabama image',
  },
  'cahaba-river-alabama': {
    id: 'cahaba-river-alabama-commons',
    src: commonsRiverPhoto('CahabaRiverNWR1.jpg'),
    alt: 'The Cahaba River moves through the Cahaba River National Wildlife Refuge in Alabama.',
    caption: 'Cahaba River National Wildlife Refuge; same-river context, not an endpoint or current-conditions photograph',
    credit: 'U.S. Fish and Wildlife Service via Wikimedia Commons',
    takenLabel: 'Public domain',
  },
  'flint-river-alabama': {
    id: 'flint-river-alabama-commons',
    src: commonsRiverPhoto('Hays_Nature_Preserve_-_Flint_River_from_Bridge.jpg'),
    alt: 'The Flint River passes below a bridge at Hays Nature Preserve in Alabama.',
    caption: 'Flint River at Hays Nature Preserve; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'sipsey-fork-alabama': {
    id: 'sipsey-fork-alabama-rivers-gov',
    src: 'https://www.fws.gov/rivers/rivers/apps/sites/rivers/files/2022-09/sipsey_fork_west_fork_river.jpg',
    alt: 'The Sipsey Fork flows through a forested canyon in northwestern Alabama.',
    caption: 'Sipsey Fork of the West Fork River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Alan Cressler / U.S. Fish and Wildlife Service via Rivers.gov',
    takenLabel: 'Federal agency image; public-domain context photograph',
  },
  'mulberry-fork-alabama': {
    id: 'mulberry-fork-alabama-garden-city-park',
    src: 'https://www.outdooralabama.com/sites/default/files/styles/full_size/public/Rainer%20articles/Garden%20City%20RIver%20Park%20%28Rainer%29%2002.jpg?itok=ZzXDabIW',
    alt: 'A kayak launch and rocky bank at Garden City River Park on the Mulberry Fork in Alabama.',
    caption: 'Garden City River Park on the Mulberry Fork; same-river access context, not a route-conditions photograph',
    credit: 'Outdoor Alabama / Alabama Department of Conservation and Natural Resources',
    takenLabel: 'Outdoor Alabama editorial image',
  },
  'locust-fork-alabama': {
    id: 'locust-fork-alabama-commons',
    src: 'https://upload.wikimedia.org/wikipedia/commons/f/ff/Locust_Fork_River.jpg',
    alt: 'The Locust Fork River flows through a wooded corridor in Blount County, Alabama.',
    caption: 'Locust Fork River in Alabama; same-river context, not a route-conditions photograph',
    credit: 'Maria Brindle via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0',
  },
  'coosa-river-alabama': {
    id: 'coosa-river-alabama-commons',
    src: 'https://upload.wikimedia.org/wikipedia/commons/1/16/CoosaRiverPipelineFallsSection.JPG',
    alt: 'Pipeline Falls on the Coosa River near Wetumpka, Alabama.',
    caption: 'Coosa River Pipeline Falls near Wetumpka; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Mike Cline via Wikimedia Commons',
    takenLabel: 'Public domain',
  },
  'tallapoosa-river-alabama': {
    id: 'tallapoosa-river-alabama-aces',
    src: 'https://www.aces.edu/wp-content/uploads/2020/02/KSB4118upper-scaled.jpg',
    alt: 'A canoeist paddles the Harold Banks Canoe Trail on Alabama’s Tallapoosa River.',
    caption: 'Harold Banks Canoe Trail on the Tallapoosa River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Alabama Cooperative Extension System',
    takenLabel: 'Alabama Extension editorial image',
  },
  'american-river-california': {
    id: 'american-river-california-commons',
    src: commonsRiverPhoto('American_River_at_Sutter%27s_Mill.JPG'),
    alt: 'The American River runs past Sutter’s Mill in California.',
    caption: 'American River at Sutter’s Mill; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'russian-river-california': {
    id: 'russian-river-california-commons',
    src: commonsRiverPhoto('2019_Russian_River_by_Jenner_village.jpg'),
    alt: 'The Russian River broadens near Jenner on California’s north coast.',
    caption: 'Russian River near Jenner; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'american-river-south-fork-california': {
    id: 'south-fork-american-river-california-commons',
    src: commonsRiverPhoto('South_Fork_of_the_American_River_%2827269569874%29.jpg'),
    alt: 'The South Fork American River runs through the foothills near Coloma, California.',
    caption: 'South Fork American River near Marshall Gold Discovery Park; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'Public domain',
  },
  'farmington-river-connecticut': {
    id: 'farmington-river-connecticut-commons',
    src: commonsRiverPhoto('Farmington_River_Trail_bridge_over_the_Farmington_River%2C_Collinsville_CT.jpg'),
    alt: 'The Farmington River passes beneath a trail bridge in Collinsville, Connecticut.',
    caption: 'Farmington River at Collinsville; same-river context, not an endpoint or current-conditions photograph',
    credit: 'John Phelan via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0',
  },
  'housatonic-river-connecticut': {
    id: 'housatonic-river-connecticut-commons',
    src: commonsRiverPhoto('Housatonic_river.jpg'),
    alt: 'The Housatonic River flows through a wooded Connecticut valley.',
    caption: 'Housatonic River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Public domain',
  },
  'quinebaug-river-connecticut': {
    id: 'quinebaug-river-connecticut-commons',
    src: commonsRiverPhoto('Quinebaug_River_Thompson_CT.jpg'),
    alt: 'The Quinebaug River flows through Thompson, Connecticut.',
    caption: 'Quinebaug River at Thompson; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'CC BY-SA 4.0',
  },
  'willimantic-river-connecticut': {
    id: 'willimantic-river-connecticut-commons',
    src: commonsRiverPhoto('Willimantic_River_with_bridge.jpg'),
    alt: 'The Willimantic River passes beneath a bridge in Connecticut.',
    caption: 'Willimantic River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'clark-fork-river-montana': {
    id: 'clark-fork-river-montana-commons',
    src: commonsRiverPhoto('Fall_Clark_Fork.jpg'),
    alt: 'The Clark Fork flows through a broad Montana valley in fall.',
    caption: 'Clark Fork River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Sooter via Wikimedia Commons',
    takenLabel: 'CC BY-SA 3.0',
  },
  'blackfoot-river-montana': {
    id: 'blackfoot-river-montana-commons',
    src: commonsRiverPhoto('Blackfoot_River_in_Missoula,_Montana_(50428461452).jpg'),
    alt: 'The Blackfoot River flows through the Missoula, Montana valley.',
    caption: 'Blackfoot River near Missoula; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Bob Wick, Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'bogue-chitto-river-louisiana': {
    id: 'bogue-chitto-river-louisiana-commons',
    src: commonsRiverPhoto('Bogue_Chitto_River.jpg'),
    alt: 'The Bogue Chitto River winds through a wooded Louisiana corridor.',
    caption: 'Bogue Chitto River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'mcandrus via Wikimedia Commons',
    takenLabel: 'CC BY 2.0',
  },
  'bayou-teche-river-louisiana': {
    id: 'bayou-teche-river-louisiana-commons',
    src: commonsRiverPhoto('Bayou_Teche.jpg'),
    alt: 'Bayou Teche winds through a shaded corridor in St. Landry Parish, Louisiana.',
    caption: 'Bayou Teche in St. Landry Parish; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Shane K. Bernard via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'yakima-river-washington': {
    id: 'yakima-river-washington-commons',
    src: 'https://upload.wikimedia.org/wikipedia/commons/b/b9/Yakima_River_Panorama.jpg',
    alt: 'The Yakima River runs through a broad Washington canyon and valley.',
    caption: 'Yakima River along Highway 821; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'snoqualmie-river-washington': {
    id: 'snoqualmie-river-washington-commons',
    src: commonsRiverPhoto('Snoqualmie_River_-_Flickr_-_oldsport500.jpg'),
    alt: 'The Snoqualmie River flows through a forested Washington valley.',
    caption: 'Snoqualmie River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'oldsport500 via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'skagit-river-washington': {
    id: 'skagit-river-washington-commons',
    src: commonsRiverPhoto('Skagit_River_-_Marblemount_to_O%27Brien-Riggs_State_Park_06.jpg'),
    alt: 'The Skagit River flows through the North Cascades near Marblemount, Washington.',
    caption: 'Skagit River between Marblemount and O’Brien-Riggs State Park; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Joe Mabel via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0',
  },
  'stillaguamish-river-washington': {
    id: 'stillaguamish-river-washington-commons',
    src: commonsRiverPhoto('Arlington%2C_WA_-_rail_bridge_over_the_Stillaguamish_River.jpg'),
    alt: 'The Stillaguamish River beneath a former rail and Centennial Trail bridge in Arlington, Washington.',
    caption: 'Stillaguamish River at Arlington; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Joe Mabel via Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0',
  },
  'pemigewasset-river-new-hampshire': {
    id: 'pemigewasset-river-new-hampshire-commons',
    src: commonsRiverPhoto('New_Hampshire-00762B_-_Pemigewasset_River_%28Done_Here%29_%2815120164070%29.jpg'),
    alt: 'The Pemigewasset River runs through a forested New Hampshire valley.',
    caption: 'Pemigewasset River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'contoocook-river-new-hampshire': {
    id: 'contoocook-river-new-hampshire-commons',
    src: commonsRiverPhoto('Contoocook_River%2C_Antrim%2C_NH.jpg'),
    alt: 'The Contoocook River flows through Antrim, New Hampshire.',
    caption: 'Contoocook River at Antrim; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'saco-river-new-hampshire': {
    id: 'saco-river-new-hampshire-wilderness-portal',
    src: 'https://images.paddling101.com/routes/d713e09cb99668859fe8e58f43ff4221.jpg',
    alt: 'The Saco River runs through the White Mountains near Bartlett, New Hampshire.',
    caption: 'Saco River near Bartlett; same-river context, not an endpoint or current-conditions photograph',
    credit: 'EgorovaSvetlana via Wilderness Portal / Wikimedia Commons',
    takenLabel: 'CC BY-SA 4.0',
  },
  'black-creek-mississippi': {
    id: 'black-creek-mississippi-commons',
    src: 'https://upload.wikimedia.org/wikipedia/commons/f/f8/Black_Creek_MS.jpg',
    alt: 'Black Creek passes through a forested Mississippi corridor.',
    caption: 'Black Creek; same-river context, not an endpoint or current-conditions photograph',
    credit: 'National Wild and Scenic Rivers System via Wikimedia Commons',
    takenLabel: 'Public domain',
  },
  'bartram-canoe-trail-alabama': {
    id: 'bartram-canoe-trail-alabama-commons',
    src: commonsRiverPhoto('Tensaw_at_Blakeley.jpg'),
    alt: 'The Tensaw River flows through Alabama’s Mobile-Tensaw Delta.',
    caption: 'Tensaw River in the Mobile-Tensaw Delta; same-delta context, not an endpoint or current-conditions photograph',
    credit: 'JodyB via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'terrapin-creek-alabama': {
    id: 'terrapin-creek-alabama-piedmont',
    src: 'https://www.piedmontcity.org/images/photos/terrapin-creek.jpg',
    alt: 'Terrapin Creek winds through wooded banks near Piedmont, Alabama.',
    caption: 'Terrapin Creek near Piedmont; same-river context, not an endpoint or current-conditions photograph',
    credit: 'City of Piedmont, Alabama',
    takenLabel: 'City of Piedmont image; verify current use terms on source page',
  },
  'autauga-creek-alabama': {
    id: 'autauga-creek-alabama-encyclopedia',
    src: 'https://encyclopediaofalabama.org/wp-content/uploads/2023/04/Autauga-Creek.jpg',
    alt: 'Autauga Creek flows through a wooded corridor near Prattville, Alabama.',
    caption: 'Autauga Creek Canoe Trail near Prattville; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Alabama Scenic River Trail / Chan Connelly via Encyclopedia of Alabama',
    takenLabel: 'Image credit and use terms on linked source page',
  },
  'pascagoula-river-mississippi': {
    id: 'pascagoula-river-mississippi-commons',
    src: commonsRiverPhoto('Pascagoula_River%2C_from_Pascagoula%2C_Mississippi.jpg'),
    alt: 'The Pascagoula River flows through Pascagoula, Mississippi.',
    caption: 'Pascagoula River in Pascagoula; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'winooski-river-vermont': {
    id: 'winooski-river-vermont-commons',
    src: commonsRiverPhoto('Montpelier_VT_-_Winooski_River.jpg'),
    alt: 'The Winooski River passes through Montpelier, Vermont.',
    caption: 'Winooski River at Montpelier; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Michael Calore via Wikimedia Commons',
    takenLabel: 'CC BY 2.0',
  },
  'missisquoi-river-vermont': {
    id: 'missisquoi-river-vermont-commons',
    src: commonsRiverPhoto('Missisquoi_River_%284752238690%29.jpg'),
    alt: 'The Missisquoi River flows through a wetland corridor in Vermont.',
    caption: 'Missisquoi River; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'lamoille-river-vermont': {
    id: 'lamoille-river-vermont-commons',
    src: commonsRiverPhoto('Lamoille_River_near_Wolcott,_Vermont.jpg'),
    alt: 'The Lamoille River flows through a wooded corridor near Wolcott, Vermont.',
    caption: 'Lamoille River near Wolcott; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'otter-creek-vermont': {
    id: 'otter-creek-vermont-commons',
    src: commonsRiverPhoto('Otter_Creek_VT.jpg'),
    alt: 'Otter Creek flows through the Weybridge corridor in Vermont.',
    caption: 'Otter Creek north of the Lemon Fair River in Weybridge; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Jonathan Leo Connor via Wikimedia Commons',
    takenLabel: 'CC0 public domain dedication',
  },
  'colorado-river-nevada': {
    id: 'colorado-river-nevada-commons',
    src: commonsRiverPhoto('Black_Canyon%2C_Colorado_River_from_Hoover_Dam%2C_Lake_Mead_National_Recreation_Area%2C_Arizona-Nevada_Border_%282640237568%29.jpg'),
    alt: 'The Colorado River runs through Black Canyon below Hoover Dam on the Arizona-Nevada border.',
    caption: 'Colorado River in Black Canyon; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'CC BY-SA 2.0',
  },
  'bitterroot-river-montana': {
    id: 'bitterroot-river-montana-commons',
    src: commonsRiverPhoto('Bitterroot_River.jpg'),
    alt: 'The Bitterroot River flows through the Bitterroot Valley in Montana.',
    caption: 'Bitterroot River in the Bitterroot Valley; same-river context, not an endpoint or current-conditions photograph',
    credit: 'John David Stutts via Wikimedia Commons',
    takenLabel: 'CC BY 1.0',
  },
  'truckee-river-nevada': {
    id: 'truckee-river-nevada-commons',
    src: commonsRiverPhoto('Truckee_River%2C_Verdi%2C_Nevada_%28526891249%29.jpg'),
    alt: 'The Truckee River passes through a high-desert Nevada corridor near Verdi.',
    caption: 'Truckee River near Verdi; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'CC BY-SA 2.0',
  },
  'carson-river-nevada': {
    id: 'carson-river-nevada-commons',
    src: commonsRiverPhoto('Carson_River_East_of_Dayton%2C_Nevada_%2815702627385%29.jpg'),
    alt: 'The Carson River flows through the high-desert landscape east of Dayton, Nevada.',
    caption: 'Carson River east of Dayton; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'east-walker-river-nevada': {
    id: 'east-walker-river-nevada-commons',
    src: commonsRiverPhoto('East_Walker_River%2C_Mason_Valley%2C_Nevada_%2815700694231%29.jpg'),
    alt: 'The East Walker River flows through Mason Valley, Nevada.',
    caption: 'East Walker River in Mason Valley; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  },
  'gila-river-arizona': {
    id: 'gila-river-arizona-commons',
    src: commonsRiverPhoto('Gila_River_in_the_Gila_Box_National_Conservation_Area_%2855125890639%29.jpg'),
    alt: 'The Gila River flows through the Gila Box National Conservation Area in Arizona.',
    caption: 'Gila River in the Gila Box National Conservation Area; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Bureau of Land Management Arizona via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'pawcatuck-river-rhode-island': {
    id: 'pawcatuck-river-rhode-island-commons',
    src: commonsRiverPhoto('Pawcatuck_River%2C_Westerly%2C_RI_%2831327490374%29.jpg'),
    alt: 'The Pawcatuck River flows through Westerly, Rhode Island.',
    caption: 'Pawcatuck River at Westerly; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'woonasquatucket-river-rhode-island': {
    id: 'woonasquatucket-river-rhode-island-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Woonasquatucket_River_in_Valley%2C_Providence%2C_RI.jpg?width=1600',
    alt: 'The Woonasquatucket River in Providence, Rhode Island.',
    caption: 'Woonasquatucket River in Providence; same-river corridor context',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'blackstone-river-rhode-island': {
    id: 'blackstone-river-rhode-island-commons',
    src: 'https://www.weather.gov/images/nerfc/gallery/005_Blackstone_at_Pawtucket_Looking_Upstream_061108.jpg',
    alt: 'The Blackstone River flows through Pawtucket, Rhode Island.',
    caption: 'Blackstone River at Pawtucket; same-river context, not an endpoint or current-conditions photograph',
    credit: 'National Weather Service',
    takenLabel: 'U.S. government source',
  },
  'rio-grande-new-mexico': {
    id: 'rio-grande-new-mexico-commons',
    src: commonsRiverPhoto('Rio_Grande_Wild_and_Scenic_River%2C_New_Mexico_%2836516703051%29.jpg'),
    alt: 'The Rio Grande runs through the Rio Grande Gorge in northern New Mexico.',
    caption: 'Rio Grande Wild and Scenic River in northern New Mexico; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'san-juan-river-new-mexico': {
    id: 'san-juan-river-new-mexico-usbr',
    src: 'https://www.usbr.gov/uc/img/crsp/navajo.jpg',
    alt: 'The San Juan River below Navajo Dam in New Mexico.',
    caption: 'San Juan River below Navajo Dam; same-river context, not an endpoint or current-conditions photograph',
    credit: 'U.S. Bureau of Reclamation',
    takenLabel: 'U.S. government source',
  },
  'animas-river-new-mexico': {
    id: 'animas-river-new-mexico-farmington',
    src: 'https://farmingtonnm.org/uploads/images/family_rafting_2.jpg',
    alt: 'Paddlers rafting on the Animas River near Farmington, New Mexico.',
    caption: 'Family rafting on the Animas River near Farmington; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Visit Farmington',
    takenLabel: 'Local tourism source',
  },
  'malad-river-idaho': {
    id: 'malad-river-idaho-snake-watershed-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'The Snake River runs through a broad southern Idaho canyon landscape.',
    caption: 'Snake River / southern Idaho context; not the Lower Malad endpoints or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page; regional context only',
  },
  'portneuf-river-idaho': {
    id: 'portneuf-river-idaho-highway-30-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/DSCN6277%20portneufriver%20e.jpg?width=1600',
    alt: 'The Portneuf River in southeastern Idaho near Lava Hot Springs.',
    caption: 'Portneuf River near Lava Hot Springs; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Matthew Trump via Wikimedia Commons',
    takenLabel: 'CC BY-SA 3.0; linked file page documents the license',
  },
  'little-salmon-river-idaho': {
    id: 'little-salmon-idaho-salmon-watershed-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'The Salmon River watershed runs through a broad Idaho mountain corridor.',
    caption: 'Salmon River watershed near Challis; regional context only, not the Little Salmon reach or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'johnson-creek-idaho': {
    id: 'johnson-creek-idaho-salmon-watershed-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'A clear Idaho river runs through a dry mountain corridor in the Salmon River watershed.',
    caption: 'Salmon River watershed near Challis; regional context only, not the Johnson Creek reach or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'south-fork-snake-river-idaho': {
    id: 'south-fork-snake-idaho-commons-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'The Snake River runs through an Idaho canyon landscape.',
    caption: 'Snake River in Idaho; regional same-river context, not an endpoint or current-conditions photograph',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'snake-river-milner-idaho': {
    id: 'snake-river-milner-idaho-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'The Snake River runs through a steep Idaho canyon corridor.',
    caption: 'Snake River in southern Idaho; same-river context, not the Milner Mile reach or current release conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'snake-river-hagerman-idaho': {
    id: 'snake-river-hagerman-idaho-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'The Snake River forms a broad canyon corridor in southern Idaho.',
    caption: 'Snake River in southern Idaho; same-river context, not the Hagerman reach or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'snake-river-auger-idaho': {
    id: 'snake-river-auger-idaho-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'The Snake River forms a broad canyon corridor near Twin Falls, Idaho.',
    caption: 'Snake River near Twin Falls; same-river context, not the Auger Falls run or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'snake-river-birds-of-prey-idaho': {
    id: 'snake-river-birds-of-prey-idaho-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'The Snake River forms a broad canyon corridor in southern Idaho.',
    caption: 'Snake River in southern Idaho; regional context only, not the Swan Falls–Walters Ferry reach or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'teton-river-idaho': {
    id: 'teton-river-idaho-american-rivers-context',
    src: 'https://www.americanrivers.org/wp-content/uploads/2022/12/Teton_river_in_South_East_Idaho-1024x576.jpg',
    alt: 'The Teton River winds through a scenic southeast Idaho canyon and valley corridor.',
    caption: 'Teton River in southeast Idaho; same-river context, not the Highway 33/Felt/Spring Hollow endpoints or current conditions',
    credit: 'American Rivers',
    takenLabel: 'American Rivers image on linked page',
  },
  'pine-creek-idaho': {
    id: 'pine-creek-idaho-teton-watershed-context',
    src: 'https://www.americanrivers.org/wp-content/uploads/2022/12/Teton_river_in_South_East_Idaho-1024x576.jpg',
    alt: 'The Teton watershed winds through a scenic southeast Idaho canyon and valley corridor.',
    caption: 'Teton watershed context; not the Pine Creek endpoint or current conditions',
    credit: 'American Rivers',
    takenLabel: 'American Rivers image on linked page',
  },
  'bitch-creek-idaho': {
    id: 'bitch-creek-idaho-teton-watershed-context',
    src: 'https://www.americanrivers.org/wp-content/uploads/2022/12/Teton_river_in_South_East_Idaho-1024x576.jpg',
    alt: 'The Teton River watershed runs through an eastern Idaho canyon and valley corridor.',
    caption: 'Teton River watershed in southeast Idaho; regional context only, not the Bitch Creek canyon or current conditions',
    credit: 'American Rivers',
    takenLabel: 'American Rivers image on linked page',
  },
  'payette-river-idaho': {
    id: 'payette-river-idaho-nara-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/2/2d/Payette_River_Scenic_Byway_-_Payette_River%27s_Allure_-_NARA_-_7720998.jpg',
    alt: 'The Payette River follows its forested scenic byway in Idaho.',
    caption: 'Payette River Scenic Byway; same-river context, not an endpoint or current-conditions photograph',
    credit: 'National Archives and Records Administration via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'south-fork-payette-river-idaho': {
    id: 'south-fork-payette-idaho-nara-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/2/2d/Payette_River_Scenic_Byway_-_Payette_River%27s_Allure_-_NARA_-_7720998.jpg',
    alt: 'The Payette River follows its forested scenic byway in Idaho.',
    caption: 'Payette River system; regional context only, not the South Fork endpoint or current conditions',
    credit: 'National Archives and Records Administration via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'middle-fork-payette-river-idaho': {
    id: 'middle-fork-payette-idaho-nara-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/2/2d/Payette_River_Scenic_Byway_-_Payette_River%27s_Allure_-_NARA_-_7720998.jpg',
    alt: 'The Payette River follows its forested scenic byway in Idaho.',
    caption: 'Payette River system; same-watershed context, not the Middle Fork endpoint or current conditions',
    credit: 'National Archives and Records Administration via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'boise-river-idaho': {
    id: 'boise-river-idaho-commons-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/-IDAHO-B-0002-%20Boise%20River%20-%20Boise%20%285563104954%29.jpg?width=1600',
    alt: 'The Boise River passes through Boise, Idaho.',
    caption: 'Boise River in Boise; same-river context, not an endpoint or current-conditions photograph',
    credit: 'WaterArchives.org via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'north-fork-boise-river-idaho': {
    id: 'north-fork-boise-idaho-commons-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/-IDAHO-B-0002-%20Boise%20River%20-%20Boise%20%285563104954%29.jpg?width=1600',
    alt: 'The Boise River flows through an Idaho mountain and valley corridor.',
    caption: 'Boise River watershed context; not the North Fork reach or current-conditions photograph',
    credit: 'WaterArchives.org via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'upper-salmon-river-idaho': {
    id: 'upper-salmon-idaho-blm-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'The Salmon River winds through dry mountains north of Challis, Idaho.',
    caption: 'Salmon River north of Challis; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'south-fork-salmon-river-idaho': {
    id: 'south-fork-salmon-idaho-blm-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'The Salmon River watershed runs through a dry Idaho mountain corridor.',
    caption: 'Salmon River watershed near Challis; regional context only, not the Goat Creek reach or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'middle-fork-salmon-river-idaho': {
    id: 'middle-fork-salmon-idaho-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'The Salmon River winds through dry Idaho mountains.',
    caption: 'Salmon River watershed context; not a Middle Fork endpoint or current-conditions photograph',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'main-salmon-river-idaho': {
    id: 'main-salmon-idaho-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'The Salmon River winds through dry Idaho mountains.',
    caption: 'Salmon River watershed context; not a Main Salmon endpoint or current-conditions photograph',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'lower-salmon-river-idaho': {
    id: 'lower-salmon-idaho-blm-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'The Salmon River winds through dry Idaho mountains.',
    caption: 'Salmon River near Challis; regional same-river context only, not a Lower Salmon endpoint or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'st-joe-river-idaho': {
    id: 'st-joe-idaho-usfs-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'The St. Joe River runs through forest at Red Ives, Idaho.',
    caption: 'St. Joe River at Red Ives; same-river context, not an endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'smith-creek-idaho': {
    id: 'smith-creek-idaho-panhandle-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested northern Idaho river corridor in the Idaho Panhandle.',
    caption: 'Idaho Panhandle river context; not a Smith Creek endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'deadwood-river-idaho': {
    id: 'deadwood-river-idaho-boise-basin-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/-IDAHO-B-0002-%20Boise%20River%20-%20Boise%20%285563104954%29.jpg?width=1600',
    alt: 'The Deadwood River lies in a forested Boise National Forest mountain basin.',
    caption: 'Boise basin context; not the Upper Deadwood endpoint or current-conditions photograph',
    credit: 'WaterArchives.org via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'north-fork-coeur-dalene-idaho': {
    id: 'north-fork-coeur-dalene-idaho-panhandle-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested northern Idaho river corridor in the Idaho Panhandle.',
    caption: 'Idaho Panhandle river context; not a Jordan Camp-to-Teepee endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'secesh-river-idaho': {
    id: 'secesh-river-idaho-salmon-watershed-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'A forested Idaho Salmon River watershed corridor.',
    caption: 'Central Idaho Salmon watershed context; not a Secesh endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'little-north-fork-coeur-dalene-idaho': {
    id: 'little-north-fork-coeur-dalene-idaho-panhandle-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested northern Idaho river corridor in the Idaho Panhandle.',
    caption: 'Idaho Panhandle river context; not a Little North Fork Coeur d’Alene endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'st-maries-river-idaho': {
    id: 'st-maries-river-idaho-panhandle-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested northern Idaho river corridor in the Idaho Panhandle.',
    caption: 'Idaho Panhandle river context; not a St. Maries endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'south-fork-coeur-dalene-river-idaho': {
    id: 'south-fork-coeur-dalene-idaho-panhandle-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested northern Idaho river corridor in the Idaho Panhandle.',
    caption: 'Idaho Panhandle river context; not a South Fork Coeur d’Alene endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'pack-river-idaho': {
    id: 'pack-river-idaho-north-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested northern Idaho river corridor in the Panhandle.',
    caption: 'North Idaho watershed context; not a Pack River endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'marble-creek-idaho': {
    id: 'marble-creek-idaho-st-joe-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested St. Joe watershed corridor in northern Idaho near Marble Creek.',
    caption: 'St. Joe watershed context; not a Marble Creek endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'slate-creek-idaho': {
    id: 'slate-creek-idaho-st-joe-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested St. Joe watershed corridor in northern Idaho near Slate Creek.',
    caption: 'St. Joe watershed context; not a Slate Creek endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'henrys-lake-idaho': {
    id: 'henrys-lake-idaho-commons-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Henry%27s%20Lake%20State%20Park%2C%20Idaho%20--%20looking%20across%20the%20lake%20towards%20Henrys%20Lake%20Mountains.jpg?width=1600',
    alt: 'Henrys Lake lies below the Henrys Lake Mountains in Idaho.',
    caption: 'Henrys Lake from the state park; same-lake context, not the South Shore launch or current conditions',
    credit: 'James Postema via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  },
  'fall-river-idaho': {
    id: 'fall-river-idaho-henrys-fork-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Henry%27s%20Lake%20State%20Park%2C%20Idaho%20--%20looking%20across%20the%20lake%20towards%20Henrys%20Lake%20Mountains.jpg?width=1600',
    alt: 'The Fall River basin sits in the broader Henrys Fork landscape of eastern Idaho.',
    caption: 'Henrys Fork basin context; not the Fall River reach or current conditions',
    credit: 'James Postema via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  },
  'north-fork-payette-river-idaho': {
    id: 'north-fork-payette-idaho-nara-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/2/2d/Payette_River_Scenic_Byway_-_Payette_River%27s_Allure_-_NARA_-_7720998.jpg',
    alt: 'The Payette River follows its forested scenic byway in Idaho.',
    caption: 'Payette River system; same-watershed context, not the Cabarton reach or current conditions',
    credit: 'National Archives and Records Administration via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'lochsa-river-idaho': {
    id: 'lochsa-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested Idaho river corridor in the northern Rocky Mountains.',
    caption: 'Northern Idaho river corridor; regional context only, not the Lochsa reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'crooked-fork-idaho': {
    id: 'crooked-fork-idaho-lochsa-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested northern Idaho river corridor in the Lochsa watershed.',
    caption: 'Lochsa watershed context; regional context only, not the Crooked Fork reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'north-fork-st-joe-river-idaho': {
    id: 'north-fork-st-joe-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested North Fork St. Joe river corridor in northern Idaho.',
    caption: 'North Fork St. Joe context; not the Loop Creek reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'priest-river-idaho': {
    id: 'priest-river-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested northern Idaho river corridor near Priest River.',
    caption: 'Northern Idaho river corridor; regional context only, not the Priest River outlet reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'selway-river-idaho': {
    id: 'selway-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested Idaho river corridor in the northern Rocky Mountains.',
    caption: 'Northern Idaho river corridor; regional context only, not the Selway reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'henrys-fork-idaho': {
    id: 'henrys-fork-idaho-commons-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Henry%27s%20Lake%20State%20Park%2C%20Idaho%20--%20looking%20across%20the%20lake%20towards%20Henrys%20Lake%20Mountains.jpg?width=1600',
    alt: 'The Henrys Fork watershed lies below the Henrys Lake Mountains in Idaho.',
    caption: 'Henrys Fork watershed context; not the Riverside-to-Hatchery Ford reach or current conditions',
    credit: 'James Postema via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  },
  'big-wood-river-idaho': {
    id: 'big-wood-river-idaho-central-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'An Idaho river runs through a dry mountain corridor in the central Idaho watershed.',
    caption: 'Central Idaho river watershed context; not the Big Wood Chocolate Gulch reach or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'camas-creek-idaho': {
    id: 'camas-creek-idaho-southern-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'A broad southern Idaho river corridor below mountain foothills.',
    caption: 'Southern Idaho river context; not the Camas Creek Blaine-to-Moonstone reach or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'mores-creek-idaho': {
    id: 'mores-creek-idaho-boise-basin-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/-IDAHO-B-0002-%20Boise%20River%20-%20Boise%20%285563104954%29.jpg?width=1600',
    alt: 'The Boise River basin forms a forested and dry mountain corridor in Idaho.',
    caption: 'Boise basin river context; not the Mores Creek Big Gulch reach or current conditions',
    credit: 'WaterArchives.org via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'potlatch-river-idaho': {
    id: 'potlatch-river-idaho-clearwater-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'The Clearwater watershed forms a forested Idaho river corridor.',
    caption: 'Clearwater watershed context; not the Potlatch Canyon endpoints or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'bear-valley-creek-idaho': {
    id: 'bear-valley-creek-idaho-middle-fork-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon_River_north_of_Challis%2C_Idaho_%2823600914631%29.jpg?width=1600',
    alt: 'A central Idaho river corridor in the Salmon River watershed.',
    caption: 'Central Idaho Salmon watershed context; not the Bear Valley Creek endpoints or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'big-creek-middle-fork-salmon-idaho': {
    id: 'big-creek-middle-fork-salmon-idaho-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'A central Idaho river corridor in the Salmon River watershed.',
    caption: 'Central Idaho Salmon watershed context; not a Big Creek endpoint or current-conditions photograph',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain',
  },
  'big-bear-creek-idaho': {
    id: 'big-bear-creek-idaho-clearwater-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'A forested Idaho river corridor in the Clearwater watershed.',
    caption: 'Clearwater watershed context; not the Big Bear Creek endpoints or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'boundary-creek-idaho': {
    id: 'boundary-creek-idaho-panhandle-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested North Idaho river corridor in the St. Joe and Kaniksu mountain region.',
    caption: 'North Idaho Panhandle river context; not the Boundary Creek endpoints or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'boulder-creek-idaho': {
    id: 'boulder-creek-idaho-panhandle-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested North Idaho Panhandle river corridor near the Kootenai watershed.',
    caption: 'North Idaho Panhandle context; not the Boulder Creek endpoint or current-conditions photograph',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'lightning-creek-idaho': {
    id: 'lightning-creek-idaho-panhandle-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/St%20Joe%20River%20at%20Red%20Ives.jpg?width=1600',
    alt: 'A forested North Idaho river corridor near the Lightning Creek drainage.',
    caption: 'North Idaho Panhandle river context; not the Lightning Creek endpoints or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'weiser-river-idaho': {
    id: 'weiser-river-idaho-payette-basin-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Payette%20River%20Scenic%20Byway%20-%20Payette%20River%27s%20Allure%20-%20NARA%20-%207720998.jpg?width=1600',
    alt: 'A forested Idaho river corridor in the Payette-Weiser basin.',
    caption: 'Payette-Weiser basin river corridor; regional context only, not the Weiser reach or current conditions',
    credit: 'National Archives via Wikimedia Commons',
    takenLabel: 'U.S. government work / public domain; regional context only',
  },
  'warm-springs-creek-idaho': {
    id: 'warm-springs-creek-idaho-central-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Salmon%20River%20north%20of%20Challis%2C%20Idaho%20%2823600914631%29.jpg?width=1600',
    alt: 'A central Idaho river corridor in the surrounding watershed.',
    caption: 'Central Idaho watershed context; regional context only, not the Warm Springs Creek reach or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'U.S. government work / regional context only',
  },
  'blackfoot-river-idaho': {
    id: 'blackfoot-river-idaho-snake-watershed-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'The Snake River watershed forms a broad Idaho river corridor below mountain foothills.',
    caption: 'Snake River watershed context; not the Blackfoot Wolverine Canyon endpoints or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'south-fork-boise-river-idaho': {
    id: 'south-fork-boise-idaho-commons-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/-IDAHO-B-0002-%20Boise%20River%20-%20Boise%20%285563104954%29.jpg?width=1600',
    alt: 'The Boise River passes through an Idaho canyon and valley landscape.',
    caption: 'Boise River watershed context; not the South Fork Boise canyon or current conditions',
    credit: 'WaterArchives.org via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'bear-river-idaho': {
    id: 'bear-river-idaho-regional-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/32/Snake_River_view_near_Twin_Falls%2C_Idaho.jpg',
    alt: 'A broad Idaho river corridor below mountain foothills.',
    caption: 'Southeast Idaho river context; not the Oneida Narrows reach or current conditions',
    credit: 'Wikimedia Commons contributor',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'north-fork-clearwater-river-idaho': {
    id: 'north-fork-clearwater-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'The Clearwater River runs through a forested Idaho canyon corridor.',
    caption: 'Clearwater watershed context; not the North Fork reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'clearwater-little-north-fork-idaho': {
    id: 'little-north-fork-clearwater-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'The Clearwater basin forms a forested Idaho river corridor.',
    caption: 'Clearwater watershed context; not the Little North Fork reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons via linked file page',
  },
  'kelly-creek-idaho': {
    id: 'kelly-creek-clearwater-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'The Clearwater basin forms a forested Idaho river corridor.',
    caption: 'Clearwater watershed context; not the Kelly Creek reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons via linked file page',
  },
  'south-fork-clearwater-river-idaho': {
    id: 'south-fork-clearwater-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'The Clearwater basin forms a forested Idaho river corridor.',
    caption: 'Clearwater basin context; not the South Fork reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'clearwater-river-idaho': {
    id: 'clearwater-river-idaho-regional-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'The Clearwater River runs through a forested Idaho river corridor.',
    caption: 'Clearwater River corridor context; not the McKay\'s Bend-to-Pink House reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons via linked file page',
  },
  'moyie-river-idaho': {
    id: 'moyie-river-idaho-north-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'A forested North Idaho river corridor provides watershed context for the Moyie River.',
    caption: 'North Idaho watershed context; not the Moyie River endpoints or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons via linked file page',
  },
  'bruneau-river-idaho': {
    id: 'bruneau-idaho-canyon-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Bruneau_Canyon%2C_Idaho.jpg?width=1600',
    alt: 'The Bruneau River cuts through a high desert canyon in Idaho.',
    caption: 'Bruneau Canyon context; not the Indian Hot Springs reach or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'jarbidge-river-idaho': {
    id: 'jarbidge-idaho-canyon-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Bruneau_Canyon%2C_Idaho.jpg?width=1600',
    alt: 'The Jarbidge and Bruneau rivers cut through a high desert canyon in Idaho.',
    caption: 'Jarbidge/Bruneau canyon context; not the Jarbidge Falls reach or current conditions',
    credit: 'Bureau of Land Management via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'north-fork-owyhee-river-idaho': {
    id: 'north-fork-owyhee-idaho-rivers-context',
    src: 'https://rivers.gov/sites/rivers/files/2022-12/owyhee_river_nf_idaho.jpg',
    alt: 'The North Fork Owyhee River winds through a rugged Idaho basalt canyon.',
    caption: 'North Fork Owyhee same-river context; not an endpoint or current-conditions photograph',
    credit: 'National Wild and Scenic Rivers System',
    takenLabel: 'Rivers.gov image on linked river page',
  },
  'owyhee-river-idaho': {
    id: 'owyhee-river-idaho-rivers-context',
    src: 'https://rivers.gov/sites/rivers/files/2022-12/owyhee_river_nf_idaho.jpg',
    alt: 'The Owyhee River runs through a rugged Wild and Scenic canyon corridor.',
    caption: 'Owyhee River canyon context; not the Crutcher Crossing endpoint or current-conditions photograph',
    credit: 'National Wild and Scenic Rivers System',
    takenLabel: 'Rivers.gov image on linked river page',
  },
  'lolo-creek-idaho': {
    id: 'lolo-creek-idaho-clearwater-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clearwater_River_near_Orofino%2C_Idaho.jpg?width=1600',
    alt: 'A forested Clearwater basin river corridor in north-central Idaho.',
    caption: 'Clearwater basin context; not the Lolo Creek reach or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'snake-river-hells-canyon-idaho': {
    id: 'snake-river-hells-canyon-idaho-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Hells_Canyon%2C_Idaho.jpg?width=1600',
    alt: 'The Snake River runs through the steep Hells Canyon corridor on the Idaho border.',
    caption: 'Hells Canyon Snake River context; not the launch, campsite, or current conditions',
    credit: 'U.S. Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons license on linked file page',
  },
  'lehigh-river': {
    id: 'lehigh-river-jim-thorpe-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Lehigh%20River.JPG?width=1600',
    alt: 'The Lehigh River near Jim Thorpe, Pennsylvania, in the Lehigh Gorge corridor.',
    caption: 'Lehigh River near Jim Thorpe; same-river context, not an endpoint or current-conditions photograph',
    credit: 'Seth Werkheiser via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  },
  'conodoguinet-creek': {
    id: 'conodoguinet-creek-west-shore-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/2010%20Aerial%20West%20Shore%20Conodoguinet%20Creek.jpg?width=1600',
    alt: 'An aerial view shows Conodoguinet Creek and the West Shore in Pennsylvania.',
    caption: 'Conodoguinet Creek West Shore; same-creek context, not an endpoint or current-conditions photograph',
    credit: 'Doc Searls via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'french-creek': {
    id: 'french-creek-us-19-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/French%20Creek%20Pennsylvania.jpg?width=1600',
    alt: 'French Creek passes beneath the U.S. Route 19 corridor in Pennsylvania.',
    caption: 'French Creek at U.S. Route 19; same-creek context, not an endpoint or current-conditions photograph',
    credit: 'Doug Kerr via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  },
  'redbank-creek': {
    id: 'redbank-creek-long-run-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Redbank%20Creek%20Panaramic%20.jpg?width=1600',
    alt: 'Redbank Creek forms a broad wooded bend near the mouth of Long Run in Pennsylvania.',
    caption: 'Redbank Creek near Long Run; same-creek context, not an endpoint or current-conditions photograph',
    credit: 'Americaneditor23 via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'slippery-rock-creek': {
    id: 'slippery-rock-creek-mcconnells-mill-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/McConnells%20Mill%20Covered%20Bridge2.jpg?width=1600',
    alt: 'McConnell’s Mill Covered Bridge spans Slippery Rock Creek in Lawrence County, Pennsylvania.',
    caption: 'Slippery Rock Creek at McConnell’s Mill; same-creek context, not an endpoint or current-conditions photograph',
    credit: 'Tim Engleman via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  },
  'loyalhanna-creek': {
    id: 'loyalhanna-creek-latrobe-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Loyalhanna%20Creek%20-%20panoramio.jpg?width=1600',
    alt: 'Loyalhanna Creek flows through a wooded corridor in Westmoreland County, Pennsylvania.',
    caption: 'Loyalhanna Creek; same-creek context, not an endpoint or current-conditions photograph',
    credit: 'R london via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'maury-river': {
    id: 'maury-river-goshen-pass-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Maury%20River%20-%20Goshen%20Pass.jpg?width=1600',
    alt: 'The Maury River cuts through Goshen Pass in Rockbridge County, Virginia.',
    caption: 'Maury River at Goshen Pass; same-river context',
    credit: 'Waldo Jaquith via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  },
  'clinch-river': {
    id: 'clinch-river-speers-ferry-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clinch%20River.jpg?width=1600',
    alt: 'The Clinch River at U.S. Highway 23/58/421 near Speers Ferry in Scott County, Virginia.',
    caption: 'Clinch River at Speers Ferry; same-river context',
    credit: 'NOAA via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'rappahannock-river': {
    id: 'rappahannock-river-route-3-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Crossing%20Rappahannock%20River%2C%20Virginia%20State%20Route%203%20%2814462997706%29.jpg?width=1600',
    alt: 'The Rappahannock River viewed from Virginia State Route 3 in eastern Virginia.',
    caption: 'Rappahannock River at Route 3; same-river context',
    credit: 'Ken Lund via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  },
  'appomattox-river': {
    id: 'appomattox-river-loc-boat-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Appomattox%20River%2C%20Virginia.%20Boat%20on%20the%20Appomattox%20River%20LOC%20cwpb.02061.jpg?width=1600',
    alt: 'A historic boat scene on the Appomattox River in Virginia.',
    caption: 'Appomattox River boat scene; same-river historical context',
    credit: 'Library of Congress via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'north-river': {
    id: 'north-river-wild-oak-trail-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/North%20River%20%28South%20Fork%20Shenandoah%20River%29.jpg?width=1600',
    alt: 'The North River, a South Fork Shenandoah River tributary, viewed from the Wild Oak Trail in Virginia.',
    caption: 'North River from the Wild Oak Trail; same-river context',
    credit: 'Omarcheeseboro via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'south-river': {
    id: 'south-river-waynesboro-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/South%20River%20in%20Waynesboro%2C%20Virginia.jpg?width=1600',
    alt: 'The South River flows through downtown Waynesboro, Virginia.',
    caption: 'South River at Waynesboro; same-river context',
    credit: 'Ben Schumin via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'rivanna-river': {
    id: 'rivanna-river-crofton-union-mills-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Rivanna_River_at_Union_Mills.jpg?width=1600',
    alt: 'The Rivanna River viewed downstream from Crofton Boat Ramp near Union Mills, Virginia.',
    caption: 'Rivanna River at Crofton/Union Mills; same-river context',
    credit: 'Nyttend via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'logan-creek': {
    id: 'logan-creek-pender-bridge-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pender%2C%20Nebraska%20Logan%20Creek%20bridge%201.JPG?width=1600',
    alt: 'Logan Creek passes beneath the Nebraska Highway 94 bridge in Pender, Nebraska.',
    caption: 'Logan Creek at Pender; same-river context',
    credit: 'Ammodramus via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'platte-river': {
    id: 'platte-river-grand-island-cr8-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Platte%20River%202016-07-12%20117.jpg?width=1600',
    alt: 'The Platte River passes beneath County Road 8 near Grand Island, Nebraska.',
    caption: 'Platte River near Grand Island; same-river context',
    credit: 'Chris Light via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  },
  'loup-river': {
    id: 'loup-river-highway-39-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Loup%20River%20at%20Nebraska%20Hwy%2039%20looking%20DS.JPG?width=1600',
    alt: 'The Loup River flows downstream beneath Nebraska Highway 39 south of Genoa, Nebraska.',
    caption: 'Loup River near Genoa; same-river context',
    credit: 'Ammodramus via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'chemung-river': {
    id: 'chemung-river-corning-brisco-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chemung%20River%20as%20seen%20from%20Brisco%20Bridge%2C%20Corning%2C%20New%20York%20-%2020221012%20-%2001%20%28westward%20view%29.jpg?width=1600',
    alt: 'The Chemung River flows through downtown Corning, New York, beneath the Centerway Walking Bridge.',
    caption: 'Chemung River at Corning; same-river context',
    credit: 'Andre Carrotflower via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'chenango-river': {
    id: 'chenango-river-court-street-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chenango%20River%20as%20seen%20from%20Court%20Street%20bridge%2C%20Binghamton%2C%20New%20York%2C%20Thanksgiving%202019.jpg?width=1600',
    alt: 'The Chenango River flows beneath Court Street Bridge in Binghamton, New York.',
    caption: 'Chenango River at Court Street; same-river context',
    credit: 'Andre Carrotflower via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'unadilla-river': {
    id: 'unadilla-river-rockdale-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01502500.jpg',
    alt: 'The Unadilla River at the USGS Rockdale monitoring station in New York.',
    caption: 'Unadilla River at Rockdale; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'west-branch-delaware-river': {
    id: 'west-branch-delaware-hale-eddy-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Hale%20Eddy%2C%20NY%20bridge%20over%20Delaware%20River%2C%20April%202025.jpg?width=1600',
    alt: 'The Hale Eddy bridge crosses the West Branch Delaware River in New York.',
    caption: 'West Branch Delaware River at Hale Eddy; same-river context',
    credit: 'Mr. Matté via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'east-branch-delaware-river': {
    id: 'east-branch-delaware-fishs-eddy-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01421000.jpg',
    alt: "The East Branch Delaware River at the USGS Fish's Eddy monitoring station in New York.",
    caption: "East Branch Delaware River at Fish's Eddy; route and historical gauge context",
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'delaware-river': {
    id: 'delaware-river-callicoon-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01427510.jpg',
    alt: 'The Delaware River at the USGS Callicoon monitoring station in the Upper Delaware corridor.',
    caption: 'Delaware River at Callicoon; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'cattaraugus-creek': {
    id: 'cattaraugus-creek-gowanda-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04213500.jpg',
    alt: 'Cattaraugus Creek at the USGS Gowanda monitoring station in New York.',
    caption: 'Cattaraugus Creek at Gowanda; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'canandaigua-outlet': {
    id: 'canandaigua-outlet-chapin-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04235000.jpg',
    alt: 'The Canandaigua Outlet at the USGS Chapin monitoring station in New York.',
    caption: 'Canandaigua Outlet at Chapin; same-river gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'allen-creek': {
    id: 'allens-creek-corbett-glen-aw-context',
    src: 'https://imagedelivery.net/9yYWo39lGAwm3FrK9Fr0bQ/f94238d4-121f-40bf-583f-8a6c35107600/large',
    alt: 'Allens Creek flowing through the Corbett’s Glen ledge section near Rochester, New York.',
    caption: 'Allens Creek at Corbett’s Glen; American Whitewater route context',
    credit: 'American Whitewater',
    takenLabel: 'American Whitewater route image',
  },
  'caroga-creek': {
    id: 'caroga-creek-sacandaga-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01321000.jpg',
    alt: 'The Sacandaga River near Hope, New York, used as the American Whitewater proxy context for Caroga Creek.',
    caption: 'Sacandaga River near Hope; Caroga Creek proxy-gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain; same-region proxy context',
  },
  'chittenango-creek': {
    id: 'chittenango-creek-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04244000.jpg',
    alt: 'Chittenango Creek at the USGS monitoring station near Chittenango, New York.',
    caption: 'Chittenango Creek near Chittenango; direct-gauge route context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'honeoye-creek': {
    id: 'honeoye-creek-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04229500.jpg',
    alt: 'Honeoye Creek at the USGS monitoring station at Honeoye Falls, New York.',
    caption: 'Honeoye Creek at Honeoye Falls; direct-gauge lower-route context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'oatka-creek': {
    id: 'oatka-creek-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04230500.jpg',
    alt: 'Oatka Creek at the USGS monitoring station at Garbutt, New York.',
    caption: 'Oatka Creek at Garbutt; direct-gauge lower-route context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'neversink-river': {
    id: 'neversink-river-godeffroy-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01437500.jpg',
    alt: 'The Neversink River at the USGS Godeffroy monitoring station in New York.',
    caption: 'Neversink River at Godeffroy; same-river gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'oswegatchie-river': {
    id: 'oswegatchie-river-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04262000.jpg',
    alt: 'The Oswegatchie River at the USGS monitoring station near Oswegatchie, New York.',
    caption: 'Oswegatchie River near Oswegatchie; same-river gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'raquette-river': {
    id: 'raquette-river-axton-landing-context',
    src: 'https://www.tupperlake.com/f/styles/listing_header_image/public/Listings/685063/images/fa21f6f9330b74c3c971adc2e6fbd7ce_0.jpg.webp?itok=JhAcDeyN',
    alt: 'A kayaker paddles the Raquette River at Axton Landing in the Adirondacks.',
    caption: 'Raquette River at Axton Landing; route-level context',
    credit: 'Tupper Lake / regional tourism source',
    takenLabel: 'Regional tourism image; source page credited',
  },
  'jordan-river': {
    id: 'jordan-river-raquette-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04267500.jpg',
    alt: 'The Raquette River at the USGS monitoring station near South Colton, New York, shown as watershed context for the Jordan River route.',
    caption: 'Raquette River near South Colton; regulated proxy context for the Jordan River route',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain; proxy-gauge context',
  },
  'anthony-kill': {
    id: 'anthony-kill-tenandeho-derby-context',
    src: 'https://www.tenandeho.org/2019/pictures/200_img_2019.jpeg',
    alt: 'Paddlers navigate moving water during the Tenandeho White Water Derby on Anthony Kill in New York.',
    caption: 'Anthony Kill during the Tenandeho White Water Derby; route-level whitewater context',
    credit: 'Tenandeho Canoe Association',
    takenLabel: 'Tenandeho Canoe Association race photograph; source page credited',
  },
  'cohocton-river': {
    id: 'cohocton-river-kinsella-paddle607-context',
    src: 'https://map.paddle607.com/images/locations/launch_sites/NY-Susquehanna-Basin-Water-Trail_Cohocton_Kinsella_1_Aerial.jpg',
    alt: 'Kayakers paddle the Cohocton River through the Southern Tier of New York.',
    caption: 'Cohocton River near Kinsella Park; same-river water-trail context',
    credit: 'New York Susquehanna Basin Water Trail / Paddle 607',
    takenLabel: 'Paddle 607 route image; source page credited',
  },
  'mohawk-river': {
    id: 'mohawk-river-little-falls-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01347000.jpg',
    alt: 'The Mohawk River near Little Falls, New York.',
    caption: 'Mohawk River near Little Falls; route-level context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'saranac-river': {
    id: 'saranac-river-northern-forest-canoe-trail-context',
    src: 'https://www.northernforestcanoetrail.org/wp-content/uploads/2023/10/1.png',
    alt: 'Paddlers travel the Saranac River beneath autumn foliage.',
    caption: 'Saranac River; route-level context',
    credit: 'Northern Forest Canoe Trail',
    takenLabel: 'Northern Forest Canoe Trail image; source page credited',
  },
  'ausable-west-branch': {
    id: 'ausable-west-branch-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04275500.jpg',
    alt: 'The Ausable River near Au Sable Forks, New York.',
    caption: 'Ausable River near Au Sable Forks; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'ausable-east-branch': {
    id: 'ausable-east-branch-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04275500.jpg',
    alt: 'The Ausable River near Au Sable Forks, New York.',
    caption: 'Ausable River near Au Sable Forks; East Branch route context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'tioughnioga-river': {
    id: 'tioughnioga-river-cortland-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01509000.jpg',
    alt: 'The Tioughnioga River at the USGS Cortland monitoring station in New York.',
    caption: 'Tioughnioga River at Cortland; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'schoharie-creek': {
    id: 'schoharie-creek-burtonsville-nws-context',
    src: 'https://www.weather.gov/images/nerfc/gallery/brtn6_2.jpg',
    alt: 'Schoharie Creek flows through Burtonsville, New York, beneath wooded banks.',
    caption: 'Schoharie Creek at Burtonsville; route and gauge context',
    credit: 'National Weather Service Northeast River Forecast Center',
    takenLabel: 'U.S. government public domain',
  },
  'genesee-river': {
    id: 'genesee-river-avon-nws-context',
    src: 'https://weather.gov/images/nerfc/gallery/Genesee_Avon2.jpg',
    alt: 'The Genesee River flows near Avon, New York, beneath wooded banks.',
    caption: 'Genesee River at Avon; route and gauge context',
    credit: 'National Weather Service Northeast River Forecast Center',
    takenLabel: 'U.S. government public domain',
  },
  'beaver-kill': {
    id: 'beaver-kill-cooks-falls-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01420500.jpg',
    alt: 'The Beaver Kill at the USGS Cooks Falls monitoring station in New York.',
    caption: 'Beaver Kill at Cooks Falls; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'wallkill-river': {
    id: 'wallkill-river-gardiner-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01371500.jpg',
    alt: 'The Wallkill River at the USGS Gardiner monitoring station in New York.',
    caption: 'Wallkill River at Gardiner; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'batten-kill': {
    id: 'batten-kill-battenville-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01329490.jpg',
    alt: 'The Batten Kill at the USGS Battenville monitoring station in New York.',
    caption: 'Batten Kill at Battenville; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'esopus-creek': {
    id: 'esopus-creek-mount-marion-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01364500.jpg',
    alt: 'Esopus Creek at the USGS Mount Marion monitoring station in New York.',
    caption: 'Esopus Creek at Mount Marion; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'salmon-river': {
    id: 'salmon-river-pineville-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04250200.jpg',
    alt: 'The Salmon River at the USGS Pineville monitoring station in New York.',
    caption: 'Salmon River at Pineville; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'black-river': {
    id: 'black-river-watertown-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04260500.jpg',
    alt: 'The Black River at the USGS Watertown monitoring station in New York.',
    caption: 'Black River at Watertown; same-river proxy context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'grass-river': {
    id: 'grass-river-chase-mills-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04265432.jpg',
    alt: 'The Grass River at the USGS Chase Mills monitoring station in New York.',
    caption: 'Grass River at Chase Mills; same-river proxy context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'hudson-river': {
    id: 'hudson-river-hadley-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01318500.jpg',
    alt: 'The Hudson River at the USGS Hadley monitoring station in New York.',
    caption: 'Hudson River at Hadley; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'sacandaga-river': {
    id: 'sacandaga-river-hope-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01321000.jpg',
    alt: 'The Sacandaga River at the USGS near Hope monitoring station in New York.',
    caption: 'Sacandaga River near Hope; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'boquet-river': {
    id: 'boquet-river-willsboro-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04276500.jpg',
    alt: 'The Boquet River at the USGS monitoring station in Willsboro, New York.',
    caption: 'Boquet River at Willsboro; lower Boquet route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'croton-river': {
    id: 'croton-river-new-croton-dam-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01375000.jpg',
    alt: 'The Croton River at the USGS New Croton Dam monitoring station in New York.',
    caption: 'Croton River at New Croton Dam; advanced route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'ramapo-river': {
    id: 'ramapo-river-suffern-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01387420.jpg',
    alt: 'The Ramapo River at the USGS Suffern monitoring station in New York.',
    caption: 'Ramapo River at Suffern; Tuxedo route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'hoosic-river': {
    id: 'hoosic-river-eagle-bridge-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01334500.jpg',
    alt: 'The Hoosic River at the USGS monitoring station near Eagle Bridge, New York.',
    caption: 'Hoosic River near Eagle Bridge; lower Hoosic route proxy-gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'schroon-river': {
    id: 'schroon-river-riverbank-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01317000.jpg',
    alt: 'The Schroon River at the USGS Riverbank monitoring station in New York.',
    caption: 'Schroon River at Riverbank; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'east-kill': {
    id: 'east-kill-jewett-center-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01349700.jpg',
    alt: 'East Kill at the USGS monitoring station near Jewett Center, New York.',
    caption: 'East Kill near Jewett Center; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'east-canada-creek': {
    id: 'east-canada-creek-east-creek-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01348000.jpg',
    alt: 'East Canada Creek at the USGS monitoring station near East Creek, New York.',
    caption: 'East Canada Creek at East Creek; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'west-canada-creek': {
    id: 'west-canada-creek-kast-bridge-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/01346000.jpg',
    alt: 'West Canada Creek at the USGS Kast Bridge monitoring station in New York.',
    caption: 'West Canada Creek at Kast Bridge; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'south-sandy-creek': {
    id: 'south-sandy-creek-adams-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04250750.jpg',
    alt: 'Sandy Creek near Adams, New York, at the USGS monitoring station.',
    caption: 'Sandy Creek near Adams; route and gauge context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'st-regis-river': {
    id: 'st-regis-river-parishville-usgs-context',
    src: 'https://ny.water.usgs.gov/images/StationPictures/04268800.jpg',
    alt: 'The West Branch St. Regis River at the USGS monitoring station near Parishville, New York.',
    caption: 'St. Regis River near Parishville; Silver Staircase route context',
    credit: 'U.S. Geological Survey',
    takenLabel: 'USGS public domain',
  },
  'clear-creek': {
    id: 'clear-creek-idaho-springs-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Clear_Creek_%28Idaho_Springs%2C_Colorado%2C_USA%29_1_%2821090593198%29.jpg?width=1600',
    alt: 'Clear Creek flows through Idaho Springs, Colorado, between rocky banks.',
    caption: 'Clear Creek at Idaho Springs; same-river context',
    credit: 'James St. John via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'blackwater-river': {
    id: 'blackwater-river-virginia-canoe-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/BlackwaterRiverCanoe5.jpg?width=1600',
    alt: 'Canoeists paddle on the Blackwater River in Virginia.',
    caption: 'Blackwater River canoeing in Virginia; same-river context',
    credit: 'Rlevse via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'nottoway-river': {
    id: 'nottoway-river-virginia-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Nottoway%20River.jpg?width=1600',
    alt: 'Nottoway River in Virginia.',
    caption: 'Nottoway River in Virginia; same-river route context, not current endpoint conditions',
    credit: 'Kubigula via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'reed-creek': {
    id: 'reed-creek-forest-service-logs-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Moving-logs-reed-creek-va.jpg?width=1600',
    alt: 'Moving logs on Reed Creek in Virginia.',
    caption: 'Reed Creek wood/debris context; not current endpoint conditions',
    credit: 'United States Forest Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'chestnut-creek': {
    id: 'chestnut-creek-cliffview-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chestnut%20Creek%20near%20Cliffview%20at%20New%20River%20Trail%20State%20Park%20KB%20%2826792860054%29.jpg?width=1600',
    alt: 'Chestnut Creek near Cliffview at New River Trail State Park in Virginia.',
    caption: 'Chestnut Creek near Cliffview; same-river route context, not current endpoint conditions',
    credit: 'Virginia State Parks via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'pigg-river': {
    id: 'pigg-river-historical-dam-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Power%20dam%20on%20the%20Pigg%20River%20just%20outside%20the%20Town%20of%20Rocky%20Mount%20in%20Franklin%20County%2C%20Virginia.%20Credit-%20USFWS.%20%288090024472%29.jpg?width=1600',
    alt: 'Historical view of a power dam on the Pigg River near Rocky Mount, Virginia.',
    caption: 'Pigg River power-dam context; historical structure image, not current endpoint conditions',
    credit: 'U.S. Fish and Wildlife Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'banister-river': {
    id: 'banister-river-kings-bridge-halifax-tourism',
    src: 'https://gohalifaxva.com/site/wp-content/uploads/2024/07/KBL-JS-Easley-Bridge-on-Banister-artphoto-medrez.jpg',
    alt: 'A bridge crosses the Banister River near King’s Bridge in Halifax County, Virginia.',
    caption: 'Banister River near King’s Bridge; route-level context, not current endpoint conditions',
    credit: 'Discover Halifax / Halifax County Tourism',
    takenLabel: 'Official tourism image; source page credited',
  },
  'north-fork-holston': {
    id: 'north-fork-holston-weber-city-noaa-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/North%20Fork%20Holston%20River.jpg?width=1600',
    alt: 'The North Fork Holston River near Weber City, Virginia.',
    caption: 'North Fork Holston River near Weber City; route-level context, not current endpoint conditions',
    credit: 'NOAA via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain U.S. government image',
  },
  'south-fork-holston': {
    id: 'south-fork-holston-south-holston-dam-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/South-holston-dam-tva1.jpg?width=1600',
    alt: 'South Holston Dam on the South Fork Holston River.',
    caption: 'South Fork Holston / South Holston Lake context; not current route conditions',
    credit: 'U.S. Government via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'cass-river': {
    id: 'cass-river-frankenmuth-bavarian-belle-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Bavarian%20Belle.jpg?width=1600',
    alt: 'A tour boat travels on the Cass River in Frankenmuth, Michigan.',
    caption: 'Cass River at Frankenmuth',
    credit: 'Rmhermen via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'east-fork-white-river': {
    id: 'east-fork-white-river-columbus-historical-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Construction%20of%20the%20water%20filter%20in%20Columbus%2C%20Indiana.jpg?width=1600',
    alt: 'A historical view of the East Fork White River at the Second Street Bridge in Columbus, Indiana.',
    caption: 'East Fork White River at Columbus; historical river context',
    credit: 'Unknown author via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'elkhorn-river': {
    id: 'elkhorn-river-neligh-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Elkhorn%20River%20%28southeast%20of%20Neligh%2C%20Nebraska%2C%20USA%29%20%2820033558145%29.jpg?width=1600',
    alt: 'The Elkhorn River flows beneath a bridge near Neligh, Nebraska.',
    caption: 'Elkhorn River near Neligh; river-level context',
    credit: 'James St. John via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'horicon-marsh-paddle-trail': {
    id: 'horicon-marsh-wetland-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Dawn%20Patrol%20Horicon%20Marsh%20Wisconsin%20%2829563659%29.jpeg?width=1600',
    alt: 'Birds fly over the open wetlands of Horicon Marsh in Wisconsin.',
    caption: 'Horicon Marsh wetland context',
    credit: 'Charles Skip Martin via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 3.0',
  },
  'iroquois-river': {
    id: 'iroquois-river-usgs-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Iroquois%20River.jpg?width=1600',
    alt: 'The Iroquois River in Newton County, Indiana.',
    caption: 'Iroquois River in Newton County',
    credit: 'U.S. Geological Survey via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'kalamazoo-river': {
    id: 'kalamazoo-river-saugatuck-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Kalamazoo%20River.jpg?width=1600',
    alt: 'The Kalamazoo River at Saugatuck, Michigan.',
    caption: 'Kalamazoo River at Saugatuck; river-level context',
    credit: 'Terry Johnston via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'snake-river-wyoming': {
    id: 'snake-river-wyoming-nps-context',
    src: 'https://www.nps.gov/common/uploads/cropped_image/primary/67D000DD-F7BB-5870-21E7B02F45C04310.jpg?width=1600&quality=90&mode=crop',
    alt: 'The Snake River flows through the Grand Teton corridor in Wyoming.',
    caption: 'Snake River in Grand Teton National Park; same-river context, not current endpoint conditions',
    credit: 'Grand Teton National Park / NPS',
    takenLabel: 'U.S. public domain',
  },
  'green-river-wyoming': {
    id: 'green-river-wyoming-seedskadee-context',
    src: 'https://www.fws.gov/sites/default/files/banner_images/2022-03/Green-River-sunrise-fog-seedskadee-nwr-from-Lombard-Ferry-tom-koerner-usfws.jpg',
    alt: 'Mist rises from the Green River at Seedskadee National Wildlife Refuge in Wyoming.',
    caption: 'Green River at Seedskadee National Wildlife Refuge; same-river context, not current endpoint conditions',
    credit: 'Tom Koerner / USFWS',
    takenLabel: 'U.S. Fish and Wildlife Service public domain',
  },
  'north-platte-river-wyoming': {
    id: 'north-platte-river-wyoming-commons-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/9/93/North_Platte_River_at_Glendo_Wyoming_%2852696646003%29.jpg?width=1600',
    alt: 'The North Platte River flows through a Wyoming canyon corridor.',
    caption: 'North Platte River in Wyoming; same-river context, not current endpoint conditions',
    credit: 'Tony Webster via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'bighorn-river-wyoming': {
    id: 'bighorn-river-wyoming-thermopolis-context',
    src: 'https://upload.wikimedia.org/wikipedia/commons/d/de/Thermopolis_%28Wyoming%29_Bighorn_River_13-09-2014_14-55-13.jpg?width=1600',
    alt: 'The Bighorn River flows near Thermopolis, Wyoming.',
    caption: 'Bighorn River near Thermopolis; same-river context, not current endpoint conditions',
    credit: 'Paul Hermans via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'string-leigh-lakes-wyoming': {
    id: 'string-leigh-lakes-wyoming-nps-context',
    src: 'https://www.nps.gov/common/uploads/cropped_image/primary/67D000DD-F7BB-5870-21E7B02F45C04310.jpg?width=1600&quality=90&mode=crop',
    alt: 'Grand Teton National Park waterway context for the String and Leigh Lakes paddle.',
    caption: 'Grand Teton waterway context; not a photograph of the exact String–Leigh carry or current conditions',
    credit: 'Grand Teton National Park / NPS',
    takenLabel: 'U.S. public domain',
  },
  'jackson-lake-wyoming': {
    id: 'jackson-lake-wyoming-nps-context',
    src: 'https://www.nps.gov/common/uploads/cropped_image/primary/67D000DD-F7BB-5870-21E7B02F45C04310.jpg?width=1600&quality=90&mode=crop',
    alt: 'Grand Teton National Park lake context for a Jackson Lake paddle.',
    caption: 'Grand Teton waterway context; not a photograph of the Colter Bay–Hermitage reach or current conditions',
    credit: 'Grand Teton National Park / NPS',
    takenLabel: 'U.S. public domain',
  },
  'green-river-lakes-wyoming': {
    id: 'green-river-lakes-wyoming-usfs-context',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Green%20River%20Lakes.jpg?width=1600',
    alt: 'Upper Green River Lake and Squaretop Mountain in Wyoming.',
    caption: 'Green River Lakes and Squaretop Mountain; route-area context, not current launch conditions',
    credit: 'Bridger-Teton National Forest via Wikimedia Commons',
    takenLabel: 'U.S. Forest Service public domain',
  },
  'fontenelle-reservoir-wyoming': {
    id: 'fontenelle-reservoir-wyoming-usgs-context',
    src: 'https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/styles/medium/public/media/images/IMG_0008.JPG?itok=rnVTHNM9',
    alt: 'Fontenelle Reservoir tailwater in Wyoming.',
    caption: 'Fontenelle Reservoir/Green River context; not a photograph of the BLM ramp or current reservoir conditions',
    credit: 'Wyoming-Montana Water Science Center / USGS',
    takenLabel: 'U.S. public domain',
  },
  'boysen-reservoir-wyoming': {
    id: 'boysen-reservoir-wyoming-commons',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/39/Boysen_Reservoir.jpg?width=1600',
    alt: 'Boysen Reservoir in Boysen State Park, Wyoming.',
    caption: 'Boysen Reservoir route context; not a photograph of the Fremont Bay ramp or current conditions',
    credit: 'Charles Willgren via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'jenny-lake-wyoming': {
    id: 'jenny-lake-wyoming-nps-context',
    src: 'https://www.nps.gov/common/uploads/cropped_image/primary/67D000DD-F7BB-5870-21E7B02F45C04310.jpg?width=1600&quality=90&mode=crop',
    alt: 'Grand Teton National Park lake context for a Jenny Lake paddle.',
    caption: 'Grand Teton waterway context; not a photograph of the Lupine Meadows launch or current conditions',
    credit: 'Grand Teton National Park / NPS',
    takenLabel: 'U.S. public domain',
  },
  'lewis-river-channel-wyoming': {
    id: 'lewis-river-channel-wyoming-nps-context',
    src: 'https://www.nps.gov/common/uploads/cropped_image/primary/67D000DD-F7BB-5870-21E7B02F45C04310.jpg?width=1600&quality=90&mode=crop',
    alt: 'Yellowstone National Park lake context for the Lewis River Channel paddle.',
    caption: 'Yellowstone lake context; not a photograph of the Lewis Channel or current conditions',
    credit: 'Yellowstone National Park / NPS',
    takenLabel: 'U.S. public domain',
  },
  'glendo-reservoir-wyoming': {
    id: 'glendo-reservoir-wyoming-commons',
    src: 'https://upload.wikimedia.org/wikipedia/commons/8/80/Glendo_State_Park_Laramie_Peak.jpg?width=1600',
    alt: 'Glendo Reservoir and Laramie Peak in Wyoming.',
    caption: 'Glendo Reservoir route context; not a photograph of the Sandy Beach ramp or current conditions',
    credit: 'Wusel007 via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'cache-la-poudre-river': {
    id: 'cache-la-poudre-fort-collins-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Cache%20La%20Poudre%20River%20as%20it%20flows%20through%20northern%20Fort%20Collins%2C%20Colorado.jpg?width=1600',
    alt: 'The Cache la Poudre River flows through northern Fort Collins, Colorado.',
    caption: 'Cache la Poudre River near Fort Collins; same-river context',
    credit: 'Matthew Trump via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'yampa-river': {
    id: 'yampa-river-state-park-boat-ramp-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Yampa%20River%20State%20Park%20boat%20ramp.JPG?width=1600',
    alt: 'A boat ramp at Yampa River State Park in Colorado.',
    caption: 'Yampa River State Park boat ramp; same-river context',
    credit: 'Jeffrey Beall via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  },
  'dan-river': {
    id: 'dan-river-danville-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Dan_River_Danville_Virginia.JPG?width=1600',
    alt: 'The Dan River at Danville, Virginia.',
    caption: 'Dan River at Danville; same-river context',
    credit: 'MarmadukePercy via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'jackson-river': {
    id: 'jackson-river-hidden-valley-public-domain',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Jackson%20River%20in%20Hidden%20Valley%2C%20upstream.jpg?width=1600',
    alt: 'The Jackson River flows through Hidden Valley in Bath County, Virginia.',
    caption: 'Jackson River in Hidden Valley; same-river context',
    credit: 'Nyttend via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'cowpasture-river': {
    id: 'cowpasture-river-public-domain',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Cowpasture%20River.jpg?width=1600',
    alt: 'The Cowpasture River flows through a rural Virginia valley.',
    caption: 'Cowpasture River; same-river context',
    credit: 'Hamiltonl via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'french-broad-river': {
    id: 'french-broad-morning-paddle-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/2019%20French%20Broad%201%20%2848024024663%29.jpg?width=1600',
    alt: 'A canoeist paddles on the French Broad River in North Carolina.',
    caption: 'French Broad River morning paddle; same-river context',
    credit: 'anoldent via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  },
  'haw-river': {
    id: 'haw-river-bynum-dam-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Dam%20at%20Bynum.jpg?width=1600',
    alt: 'Water flows over the dam on the Haw River at Bynum, North Carolina.',
    caption: 'Haw River dam at Bynum; same-river context',
    credit: 'Mx. Granger via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC0',
  },
  'cape-fear-river': {
    id: 'cape-fear-raven-rock-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Raven%20Rock%20State%20Park%20Cape%20Fear%20River.jpg?width=1600',
    alt: 'The Cape Fear River as seen from Raven Rock State Park in Harnett County, North Carolina.',
    caption: 'Cape Fear River at Raven Rock State Park; same-river context',
    credit: 'Sarah and Jason via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 2.0',
  },
  'tuckasegee-river': {
    id: 'tuckasegee-river-dillsboro-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/US%2023%20and%20US%20441%20cross%20the%20Tuckasegee%20River%20in%20Dillsboro%2C%20North%20Carolina.jpg?width=1600',
    alt: 'The Tuckasegee River at the US 23 and US 441 crossing in Dillsboro, North Carolina.',
    caption: 'Tuckasegee River at Dillsboro; same-river context',
    credit: 'Harrison Keely via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'looking-glass-river': {
    id: 'looking-glass-river-kayak-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/From%20kayak.jpg?width=1600',
    alt: 'A view from a kayak on the Looking Glass River in Michigan.',
    caption: 'Looking Glass River from a kayak',
    credit: 'Fergu186 via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'middle-fork-vermilion-river': {
    id: 'middle-fork-vermilion-river-forest-preserve-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Middle%20Fork%20of%20the%20Vermilion%20River%20within%20the%20Middle%20Fork%20River%20Forest%20Preserve%201.jpg?width=1600',
    alt: 'The Middle Fork of the Vermilion River runs through the Middle Fork River Forest Preserve in Illinois.',
    caption: 'Middle Fork Vermilion River forest preserve context',
    credit: 'Pngdeity via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  },
  'valley-river': {
    id: 'valley-river-murphy-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Valley%20River%20in%20Murphy%2C%20N.C.%2C%20on%20July%203%2C%202023.jpg?width=1600',
    alt: 'The Valley River in Murphy, North Carolina.',
    caption: 'Valley River in Murphy; same-river context',
    credit: 'Warren LeMay via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  },
  'niobrara-river': {
    id: 'niobrara-river-spencer-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Niobrara%20River%20%28southeast%20of%20Spencer%2C%20Nebraska%2C%20USA%29%20%2824503631460%29.jpg?width=1600',
    alt: 'The Niobrara River flows past rocky banks near Spencer, Nebraska.',
    caption: 'Niobrara River near Spencer; river-level context',
    credit: 'James St. John via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'north-loup-river': {
    id: 'north-loup-river-ord-aerial-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/2022-03-24%2017%2037%2036%20UTC%20minus%205%20View%20down%20from%20an%20airplane%20across%20western%20Greeley%20County%20and%20eastern%20Valley%20County%20in%20Nebraska%2C%20with%20the%20North%20Loup%20River%2C%20town%20of%20Ord%20%28center%20left%29%20and%20town%20of%20North%20Loup%20%28lower%20center%29%20all%20visible.jpg?width=1600',
    alt: 'An aerial view shows the North Loup River and Ord, Nebraska.',
    caption: 'North Loup River near Ord; aerial river context',
    credit: 'Famartin via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'muskegon-river': {
    id: 'muskegon-river-big-rapids-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Muskegon%20River.jpg?width=1600',
    alt: 'The Muskegon River at Big Rapids, Michigan.',
    caption: 'Muskegon River at Big Rapids; river-level context',
    credit: 'Mojnsen via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'pere-marquette-river': {
    id: 'pere-marquette-river-fall-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pere%20Marquette%20River%20in%20Fall%20Manistee%20National%20Forest.JPG?width=1600',
    alt: 'The Pere Marquette River runs through Manistee National Forest in autumn.',
    caption: 'Pere Marquette River in Manistee National Forest; river-level context',
    credit: 'Yetiwriter via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'pigeon-river-ottawa': {
    id: 'pigeon-river-hemlock-crossing-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pigeon%20River%20Ottawa%20County%20Michigan.jpg?width=1600',
    alt: 'The Pigeon River as viewed from a pedestrian bridge in Hemlock Crossing Park, Ottawa County, Michigan.',
    caption: 'Pigeon River at Hemlock Crossing Park; river-level context',
    credit: 'Tim Kiser via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 4.0',
  },
  'paw-paw-river': {
    id: 'paw-paw-river-watervliet-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Paw%20Paw%20River%20PA210041.jpg?width=1600',
    alt: 'The Paw Paw River near Watervliet, Michigan.',
    caption: 'Paw Paw River near Watervliet; river-level context',
    credit: 'Chris Light via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 4.0',
  },
  'red-cedar-river-east-lansing': {
    id: 'red-cedar-river-msu-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Red%20Cedar%20River%20Michigan%20State%20University%2027%20October%202014.jpg?width=1600',
    alt: 'The Red Cedar River viewed from a pedestrian bridge at Michigan State University in East Lansing.',
    caption: 'Red Cedar River at Michigan State University',
    credit: 'Tim Kiser via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC0',
  },
  'spearfish-creek': {
    id: 'spearfish-creek-city-park-gage-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/United%20States%20Geological%20Survey_stream_gaging_station_along_Spearfish_Creek_at_City%20Park%20in%20Spearfish%2C%20South%20Dakota.jpg?width=1600',
    alt: 'A USGS stream-gaging station stands along Spearfish Creek at City Park in Spearfish, South Dakota.',
    caption: 'Spearfish Creek at City Park',
    credit: 'Mr. Satterly via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: WTFPL',
  },
  'new-river': newRiverGorgeContextPhoto,
  'lumber-river': {
    id: 'lumber-river-state-park-context',
    src: 'https://files.nc.gov/parks/styles/barrio_carousel_full/public/images/2026-01/LURI_Scenic_CPeek.jpg?VersionId=GKBAJ9i2CSEdW5AHwllgdbTT65ydSr2h&itok=Xu_VWN4X',
    alt: 'A wooded blackwater reach of the Lumber River in Lumber River State Park, North Carolina.',
    caption: 'Lumber River State Park blackwater corridor; same-river context',
    credit: 'North Carolina State Parks',
    takenLabel: 'Official park image; context only',
  },
  'south-fork-catawba-river': {
    id: 'south-fork-catawba-goat-island-context',
    src: 'https://files.aptuitivcdn.com/JVXM9wad0E-1708/images/trails/trail-system/South-Fork-River-at-Goat-Island-57-2.1742840549.jpg',
    alt: 'The South Fork Catawba River near Goat Island Park in Cramerton, North Carolina.',
    caption: 'South Fork Catawba River at Goat Island; same-river context',
    credit: 'Carolina Thread Trail',
    takenLabel: 'Trail source image; context only',
  },
  'hammocks-beach': {
    id: 'hammocks-beach-paddlefest-context',
    src: 'https://files.nc.gov/parks/styles/barrio_carousel_full/public/images/2022-08/hammocks-beach-paddlefest-m-kane-photofiles.jpg?VersionId=.3OMu1PoQqf.9QVXnllZOdptz7e772Mi&itok=-hQM4G-E',
    alt: 'Paddlers at Hammocks Beach State Park in North Carolina.',
    caption: 'Hammocks Beach State Park coastal paddling; same-park context',
    credit: 'North Carolina State Parks / M. Kane',
    takenLabel: 'Official park image; context only',
  },
  'neuse-river': {
    id: 'neuse-river-raleigh-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Neuse%20River%20-%20panoramio%20%281%29.jpg?width=1600',
    alt: 'The Neuse River near Raleigh, North Carolina.',
    caption: 'Neuse River near Raleigh; same-river context',
    credit: 'James Willamor via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'mayo-river': {
    id: 'mayo-river-us-220-access-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/US%20220%20access%20Mayo%20River%20NC%20SP%209646.jpg?width=1600',
    alt: 'The Mayo River at the U.S. 220 access in Mayo River State Park, North Carolina.',
    caption: 'Mayo River State Park U.S. 220 access; same-river context',
    credit: 'bobistraveling via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 2.0',
  },
  'roanoke-river': {
    id: 'roanoke-river-usgs-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/View%20of%20Roanoke%20River.jpg?width=1600',
    alt: 'A USGS view of the Roanoke River in Virginia.',
    caption: 'Roanoke River in Virginia; same-river context',
    credit: 'U.S. Geological Survey via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'smith-river': {
    id: 'smith-river-henry-county-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Smith%20River%20in%20fog%20Henry%20County%20Virginia.JPG?width=1600',
    alt: 'The Smith River in fog in Henry County, Virginia.',
    caption: 'Smith River in Henry County; same-river context',
    credit: 'MarmadukePercy via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY-SA 3.0',
  },
  'staunton-river': {
    id: 'staunton-river-brookneal-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Roanoke%20River%20by%20Brookneal.jpg?width=1600',
    alt: 'The Roanoke River near Brookneal, Virginia, looking toward Cat Rock Sluice.',
    caption: 'Roanoke River by Brookneal; same-river context for the Staunton reach',
    credit: 'Nyttend via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'yadkin-river': {
    id: 'yadkin-river-elkin-noaa-commons',
    src: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Yadkin%20River%20Elkin.jpg?width=1600',
    alt: 'The Yadkin River viewed upstream from Elkin, North Carolina.',
    caption: 'Yadkin River at Elkin; same-river context',
    credit: 'NOAA / National Weather Service via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: public domain',
  },
  'greenbrier-river': greenbrierRiverWestVirginiaPhoto,
  'cheat-river': cheatRiverHeadwatersPhoto,
  'tygart-valley-river': tygartValleyFallsPhoto,
  'cacapon-river': cacaponRoute127Photo,
};

// Audit follow-ups for featured state cards. These entries are intentionally
// route-specific so a state-level fallback cannot make a photo appear to be
// from a different named river.
const auditCommonsPhoto = (
  id: string,
  file: string,
  alt: string,
  caption: string,
  credit: string,
  takenLabel: string,
): RouteGalleryPhoto => ({
  id,
  src: commonsRiverPhoto(file),
  alt,
  caption,
  credit,
  takenLabel,
});

const auditExternalPhoto = (
  id: string,
  src: string,
  alt: string,
  caption: string,
  credit: string,
  takenLabel: string,
): RouteGalleryPhoto => ({ id, src, alt, caption, credit, takenLabel });

Object.assign(approvedRoutePhotosBySlug, {
  'rio-grande-red-river-confluence-john-dunn': [auditCommonsPhoto(
    'rio-grande-la-junta-big-arsenic-commons',
    'Big_Arsenic_Springs_-_Flickr_-_aspidoscelis_%281%29.jpg',
    'The Rio Grande canyon at Big Arsenic Springs in the Wild Rivers access area of northern New Mexico.',
    'Rio Grande Canyon at Big Arsenic Springs, in the La Junta access corridor; nearby river context rather than a photograph of the rapids or current conditions',
    'Patrick Alexander via Wikimedia Commons',
    'Wikimedia Commons: CC0 1.0',
  )],
  'rio-grande-ute-mountain': [auditCommonsPhoto(
    'rio-grande-ute-mountain-blm-commons',
    'Ute_Mountain_and_upper_Rio_Grande_gorge.jpg',
    'Ute Mountain above the upper Rio Grande gorge in New Mexico.',
    'Ute Mountain and upper Rio Grande gorge; same-river and reach-area context, not an endpoint or current-conditions photograph',
    'Bureau of Land Management via Wikimedia Commons',
    'U.S. federal government work: public domain',
  )],
  'rio-grande-ute-mountain-stateline-lee': [auditCommonsPhoto(
    'rio-grande-ute-mountain-stateline-lee-blm-commons',
    'Ute_Mountain_and_upper_Rio_Grande_gorge.jpg',
    'Ute Mountain above the upper Rio Grande gorge in New Mexico.',
    'Ute Mountain and upper Rio Grande gorge; same-river and reach-area context, not an endpoint or current-conditions photograph',
    'Bureau of Land Management via Wikimedia Commons',
    'U.S. federal government work: public domain',
  )],
  'hoosic-river-ashton-laurens-launch': [{
    id: 'hoosic-river-north-adams-commons',
    src: '/gallery/hoosic-river-ashton-lauren/hoosic-river-north-adams.jpg',
    alt: 'The Hoosic River upstream from West Main Street in North Adams, Massachusetts.',
    caption: 'Hoosic River upstream of the Ashton-to-Lauren’s Launch reach; same-river context, not an endpoint or current-conditions photograph',
    credit: 'John Phelan (Faolin42) via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 3.0',
  }],
  'quaboag-river-lucy-stone-route-67': [auditCommonsPhoto(
    'quaboag-river-three-rivers-commons',
    'Chicopee%2C_Ware%2C_Quaboag_Rivers%2C_Three_Rivers_MA.jpg',
    'The Quaboag River joins the Ware and Chicopee Rivers at Three Rivers, Massachusetts.',
    'Quaboag River at Three Rivers; same-river context for the Lucy Stone to Route 67 reach',
    'John Phelan via Wikimedia Commons',
    'Wikimedia Commons: CC BY 3.0',
  )],
  'quaboag-river-west-warren-route-67': [auditCommonsPhoto(
    'quaboag-river-west-warren-commons',
    'Chicopee%2C_Ware%2C_Quaboag_Rivers%2C_Three_Rivers_MA.jpg',
    'The Quaboag River joins the Ware and Chicopee Rivers at Three Rivers, Massachusetts.',
    'Quaboag River at Three Rivers; downstream same-river context for the West Warren to Route 67 reach',
    'John Phelan via Wikimedia Commons',
    'Wikimedia Commons: CC BY 3.0',
  )],
  'ware-river-park-new-furnace': [{
    id: 'ware-river-main-street-gilbertville-commons',
    src: '/gallery/ware-river-park-new-furnace/ware-river-gilbertville.jpg',
    alt: 'The Ware River flows through Gilbertville near Main Street and New Furnace.',
    caption: 'Ware River at Main Street in Gilbertville, just downstream of the New Furnace access; same-reach context, not a current-conditions photograph',
    credit: 'John Phelan (Faolin42) via Wikimedia Commons',
    takenLabel: 'Wikimedia Commons: CC BY 3.0',
  }],
  'little-missouri-rough-rider-medora-bridge': [auditCommonsPhoto(
    'little-missouri-theodore-roosevelt-commons',
    'Little%20Missouri%20in%20Theodore%20Roosevelt%20NP%20north%20unit%20ND.jpg',
    'The Little Missouri River winds through Theodore Roosevelt National Park in North Dakota.',
    'Little Missouri River in Theodore Roosevelt National Park; same-river context',
    'Acroterion via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'wv-elk-webster-springs-clifton-ford': [auditCommonsPhoto(
    'elk-river-west-virginia-usda-commons',
    'RPN%20All%20Imagery%20%2820230525-USDA-RD-WV-LSC-0752%29.jpg',
    'The Elk River Water Trail runs through a forested West Virginia corridor.',
    'Elk River Water Trail in West Virginia; same-river context',
    'Lance Cheung / U.S. Department of Agriculture via Wikimedia Commons',
    'U.S. government work / public domain',
  )],
  'wv-big-coal-dartmont-sproul': [auditCommonsPhoto(
    'big-coal-river-whitesville-commons',
    'Whitesville-Big-Coal-River-wv.jpg',
    'The Big Coal River passes through Whitesville, West Virginia.',
    'Big Coal River at Whitesville; same-river context',
    'Brian Stansberry via Wikimedia Commons',
    'Wikimedia Commons: CC BY 4.0',
  )],
  'wv-big-coal-orgas-john-slack': [auditCommonsPhoto(
    'big-coal-river-whitesville-bridge-commons',
    'Whitesville-bridge-wv.jpg',
    'A bridge crosses the Big Coal River at Whitesville, West Virginia.',
    'Big Coal River at Whitesville; same-river context',
    'Brian Stansberry via Wikimedia Commons',
    'Wikimedia Commons license on linked file page',
  )],
  'wv-big-coal-whitesville-orgas': [auditCommonsPhoto(
    'big-coal-river-whitesville-commons-upstream',
    'Whitesville-Big-Coal-River-wv.jpg',
    'The Big Coal River passes through Whitesville, West Virginia.',
    'Big Coal River at Whitesville; same-river context',
    'Brian Stansberry via Wikimedia Commons',
    'Wikimedia Commons: CC BY 4.0',
  )],
  'wv-big-coal-john-slack-dartmont': [auditCommonsPhoto(
    'big-coal-river-whitesville-bridge-commons-middle',
    'Whitesville-bridge-wv.jpg',
    'A bridge crosses the Big Coal River at Whitesville, West Virginia.',
    'Big Coal River at Whitesville; same-river context',
    'Brian Stansberry via Wikimedia Commons',
    'Wikimedia Commons license on linked file page',
  )],
  'wv-big-coal-sproul-lions-park': [auditCommonsPhoto(
    'big-coal-river-whitesville-commons-lower',
    'Whitesville-Big-Coal-River-wv.jpg',
    'The Big Coal River passes through Whitesville, West Virginia.',
    'Big Coal River at Whitesville; same-river context',
    'Brian Stansberry via Wikimedia Commons',
    'Wikimedia Commons: CC BY 4.0',
  )],
  'lower-mountain-fork-reregulation-dam-us70': [auditCommonsPhoto(
    'lower-mountain-fork-broken-bow-commons',
    'Taxodium%20distichum%20Lower%20Mt%20Fork%20River%20Oklahoma%202.jpg',
    'The Lower Mountain Fork River flows through Broken Bow, Oklahoma.',
    'Lower Mountain Fork River at Broken Bow; same-river context',
    'MPF via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
  'blue-river-hwy7-cheadle-falls': [auditCommonsPhoto(
    'blue-river-oklahoma-noaa-commons',
    'Blue%20River%20Oklahoma.jpg',
    'The Blue River flows through Bryan County, Oklahoma.',
    'Blue River in Oklahoma; same-river context',
    'NOAA via Wikimedia Commons',
    'U.S. government work / public domain',
  )],
  'green-river-flaming-gorge-dam-little-hole': [auditCommonsPhoto(
    'green-river-flaming-gorge-nara-commons',
    'Flaming%20Gorge-Uintas%20National%20Scenic%20Byway%20-%20Rafting%20on%20the%20Green%20River%20Below%20Flaming%20Gorge%20Dam%20-%20NARA%20-%207718379.jpg',
    'Rafts travel the Green River below Flaming Gorge Dam in Utah.',
    'Green River below Flaming Gorge Dam; same-river context',
    'U.S. Forest Service via Wikimedia Commons',
    'U.S. government work / public domain',
  )],
  'green-river-little-hole-indian-crossing': [auditCommonsPhoto(
    'green-river-desolation-canyon-commons',
    'A%20BLM%20employee%20navigates%20the%20Green%20River%20in%20Utah%27s%20Desolation%20Canyon%20Area.jpg',
    'A raft travels the Green River through Utah’s Desolation Canyon.',
    'Green River in Desolation Canyon; same-river context',
    'Bureau of Land Management via Wikimedia Commons',
    'U.S. government work / public domain',
  )],
  'ogden-river-lorin-farr-crystal-wave': [auditCommonsPhoto(
    'ogden-river-utah-commons',
    'Utah%2C%20scene%20of%20the%20Ogden%20River%2C%20C.R.%20Savage%2C%20Photo..jpg',
    'The Ogden River flows through Ogden, Utah.',
    'Ogden River in Utah; same-river context',
    'C.R. Savage via Wikimedia Commons',
    'Wikimedia Commons: public domain',
  )],
  'big-river-mammoth-merrill-horse': [auditCommonsPhoto(
    'big-river-missouri-commons',
    'BigRiver.jpg',
    'The Big River flows through a wooded corridor in Missouri.',
    'Big River in Missouri; same-river context',
    'Wikimedia Commons contributor',
    'Wikimedia Commons license on linked file page',
  )],
  'androscoggin-river-canton-turner': [auditCommonsPhoto(
    'androscoggin-river-leeds-commons',
    'Androscoggin%20River%2014.JPG',
    'The Androscoggin River near Leeds, Maine.',
    'Androscoggin River near Leeds; same-river context',
    'AlexiusHoratius via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 3.0',
  )],
  'roaring-fork-south-gate-north-star': [roaringForkSlaughterhousePhoto],
  'broad-creek-fisher-phillips': [auditExternalPhoto(
    'broad-creek-laurel-delaware-state',
    'https://wmap.blogs.delaware.gov/files/2019/03/flooding-broad-creek.jpg',
    'Broad Creek flows through Laurel, Delaware.',
    'Broad Creek in Laurel; same-river context',
    'Ed Lewandowski / State of Delaware',
    'State of Delaware public-agency image',
  )],
  'wabash-river-linn-grove-hale-street': [auditCommonsPhoto(
    'wabash-river-indiana-commons',
    'Forks%20of%20the%20Wabash.jpg',
    'The Wabash River meets the Little Wabash River in Indiana.',
    'Wabash River in Indiana; same-river context',
    'Wikimedia Commons contributor',
    'Wikimedia Commons license on linked file page',
  )],
  'conococheague-creek-kemps-mill-williamsport': [auditCommonsPhoto(
    'conococheague-creek-aqueduct-commons',
    'C%26O%20Canal%20-%20Conococheague%20Creek%20Aqueduct.jpg',
    'The C&O Canal aqueduct crosses Conococheague Creek near Williamsport, Maryland.',
    'Conococheague Creek aqueduct near Williamsport; same-creek context',
    'Wikimedia Commons contributor',
    'Wikimedia Commons license on linked file page',
  )],
  'big-pipe-creek-hapes-mill-double-pipe-park': [auditCommonsPhoto(
    'big-pipe-creek-detour-road-bridge-commons',
    'Detour%20Road%20Bridge%2C%20built%20about%201872%20over%20Big%20Pipe%20Creek%2C%20Catoctin%2C%20Maryland%20LCCN2011633731.tif',
    'The historic Detour Road Bridge crosses Big Pipe Creek in Catoctin, Maryland.',
    'Big Pipe Creek at Detour Road Bridge; same-creek context',
    'Carol M. Highsmith / Library of Congress via Wikimedia Commons',
    'Wikimedia Commons: Public domain',
  )],
  'corkers-creek-blackwater-canoe-trail': [marylandPocomokeContextPhoto],
  'corsica-river-mill-stream-trail': [auditCommonsPhoto(
    'corsica-river-centreville-commons',
    'Corsica%20River%20at%20Centreville%20MD1.jpg',
    'The Corsica River at Centreville, Maryland.',
    'Corsica River at Centreville; same-river context',
    'Acroterion via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'corsica-river-yellow-bank-stream-trail': [auditCommonsPhoto(
    'corsica-river-centreville-commons-yellow-bank',
    'Corsica%20River%20at%20Centreville%20MD1.jpg',
    'The Corsica River at Centreville, Maryland.',
    'Corsica River at Centreville; same-river context',
    'Acroterion via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'corsica-river-alder-branch-trail': [auditCommonsPhoto(
    'corsica-river-centreville-commons-alder',
    'Corsica%20River%20at%20Centreville%20MD1.jpg',
    'The Corsica River at Centreville, Maryland.',
    'Corsica River at Centreville; same-river context',
    'Acroterion via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'prairie-river-prairie-lake-nottawa': [auditCommonsPhoto(
    'prairie-river-michigan-commons',
    'Prairie%20River%2C%20Michigan.jpg',
    'The Prairie River flows through southern Michigan.',
    'Prairie River in Michigan; same-river context',
    'Wikimedia Commons contributor',
    'Wikimedia Commons license on linked file page',
  )],
  'cuyahoga-river-lock-29-boston-store': [auditCommonsPhoto(
    'cuyahoga-river-kayakers-commons',
    'Kayakers%20in%20the%20Cuyahoga%20%28ada06579-c633-4f99-925b-56b060918d69%29.jpg',
    'Two paddlers kayak on the Cuyahoga River in Cuyahoga Valley National Park, Ohio.',
    'Cuyahoga River in Cuyahoga Valley National Park; same-river context',
    'National Park Service via Wikimedia Commons',
    'Wikimedia Commons license on linked file page',
  )],
});

Object.assign(approvedRiverContextPhotosByRiverId, {
  'connecticut-river-new-hampshire': auditCommonsPhoto(
    'connecticut-river-new-hampshire-commons',
    'ConnecticuttRiverNearColebrook.jpg',
    'The Connecticut River near Colebrook, New Hampshire.',
    'Connecticut River in northern New Hampshire; same-river context',
    'Mike Cline via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 3.0',
  ),
  'spokane-river-washington': auditCommonsPhoto(
    'spokane-river-washington-commons',
    'Spokane_Washington_Spokane_River.jpg',
    'The Spokane River flows beneath the SkyRide in Spokane, Washington.',
    'Spokane River same-river context; exact endpoint not claimed',
    'ARCloud via Wikimedia Commons',
    'Wikimedia Commons license on linked file page',
  ),
  'androscoggin-river-new-hampshire': auditCommonsPhoto(
    'androscoggin-river-new-hampshire-commons',
    'Androscoggin%20River%2014.JPG',
    'The Androscoggin River near Leeds, Maine.',
    'Androscoggin River same-river context; exact New Hampshire reach not claimed',
    'AlexiusHoratius via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 3.0',
  ),
  'merrimack-river-new-hampshire': auditCommonsPhoto(
    'merrimack-river-new-hampshire-commons',
    'Thorntons_Ferry_landing_site%2C_Merrimack_river%2C_New_Hampshire_01.jpg',
    'The Merrimack River at Thornton’s Ferry in New Hampshire.',
    'Merrimack River in New Hampshire; same-river context, not an endpoint or current-conditions photograph',
    'Wikimedia Commons contributor',
    'Wikimedia Commons license on linked file page',
  ),
  'wisconsin-river': auditCommonsPhoto(
    'wisconsin-river-rhinelander-commons',
    'Wisconsin%20River%20below%20Rhinelander.jpg',
    'The Wisconsin River flows through a forested corridor below Rhinelander, Wisconsin.',
    'Wisconsin River below Rhinelander; same-river context',
    'Jeff the quiet via Wikimedia Commons',
    'CC0 / public domain',
  ),
  'bear-river-idaho': auditCommonsPhoto(
    'bear-river-alexander-reservoir-usgs-commons',
    'Bear%20River%20below%20Alexander%20Reservoir%2C%20Idaho.jpg',
    'The Bear River below Alexander Reservoir in Idaho.',
    'Bear River below Alexander Reservoir; same-river context',
    'Steven J. Gerner / U.S. Geological Survey via Wikimedia Commons',
    'U.S. government work / public domain',
  ),
  'black-creek-mississippi': auditExternalPhoto(
    'black-creek-mississippi-usda-forest-service',
    'https://www.fs.usda.gov/sites/nfs/files/r08/mississippi/image/De%20Soto-Black-Creek-Rvier-man-in-canoe-mississippi.JPG',
    'A canoeist paddles Black Creek in De Soto National Forest, Mississippi.',
    'Black Creek in De Soto National Forest; same-river context',
    'U.S. Forest Service / USDA',
    'U.S. government image / public domain',
  ),
  'hatchet-creek': auditExternalPhoto(
    'hatchet-creek-alabama-extension-flickr',
    'https://live.staticflickr.com/65535/53074643847_104f2e5edc_b.jpg',
    'A kayaker paddles Hatchet Creek in Alabama.',
    'Hatchet Creek; same-river context',
    'Bruce Dupree / Alabama Extension via Flickr',
    'Flickr: Public domain',
  ),
  'elk-river': auditCommonsPhoto(
    'elk-river-usda-forest-service',
    'RPN%20All%20Imagery%20%2820230525-USDA-RD-WV-LSC-0752%29.jpg',
    'The Elk River Water Trail passes through West Virginia.',
    'Elk River Water Trail; same-river context',
    'Lance Cheung / USDA via Wikimedia Commons',
    'Wikimedia Commons: Public domain',
  ),
  'coal-river': auditCommonsPhoto(
    'coal-river-tornado-commons',
    'Coal%20River%20Tornado.jpg',
    'The Coal River at Tornado, West Virginia.',
    'Coal River at Tornado; same-river context',
    'Wikimedia Commons contributor',
    'Wikimedia Commons: Public domain',
  ),
  'guyandotte-river': auditCommonsPhoto(
    'guyandotte-river-west-logan-commons',
    'West-Logan-Guyandotte-River-wv.jpg',
    'The Guyandotte River at West Logan, West Virginia.',
    'Guyandotte River at West Logan; same-river context',
    'Wikimedia Commons contributor',
    'Wikimedia Commons: CC BY 4.0',
  ),
  'gauley-river': auditCommonsPhoto(
    'gauley-river-summersville-commons',
    'Gauley%20River-27527.jpg',
    'The Gauley River near Summersville Dam in West Virginia.',
    'Gauley River near Summersville Dam; same-river context',
    'Wikimedia Commons contributor',
    'Wikimedia Commons: Public domain',
  ),
  'west-fork-river': auditCommonsPhoto(
    'west-fork-river-clarksburg-commons',
    'West%20Fork%20River%20Clarksburg.jpg',
    'The West Fork River at River Bend City Park in Clarksburg, West Virginia.',
    'West Fork River at Clarksburg; same-river context',
    'Wikimedia Commons contributor',
    'Wikimedia Commons: CC BY-SA 2.5',
  ),
});

Object.assign(approvedRoutePhotosBySlug, {
  'skagit-river-goodell-copper': [auditCommonsPhoto(
    'skagit-river-obrien-riggs-commons',
    'Skagit%20River%20-%20Marblemount%20to%20O%27Brien-Riggs%20State%20Park%2006.jpg',
    'The Skagit River corridor between Marblemount and O’Brien-Riggs State Park in Washington.',
    'Skagit River between Marblemount and O’Brien-Riggs State Park; same-river context',
    'Joe Mabel via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'skagit-river-copper-marblemount': [auditCommonsPhoto(
    'skagit-river-marblemount-conservation-commons',
    'Skagit%20River%20near%20Marblemount%20Conservation%20Area%2003.jpg',
    'The Skagit River passes the Marblemount Conservation Area in Washington.',
    'Skagit River near Marblemount Conservation Area; same-river context',
    'Joe Mabel via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'skagit-river-marblemount-howard-miller': [auditCommonsPhoto(
    'skagit-river-downstream-marblemount-commons',
    'Skagit%20River%20-%20downstream%20at%20Marblemount%2C%20Washington.jpg',
    'The Skagit River at Marblemount, Washington, below the Cascade River Road Bridge.',
    'Skagit River at Marblemount; same-river context',
    'Joe Mabel via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'skagit-river-copper-howard-miller': [auditCommonsPhoto(
    'skagit-river-obrien-riggs-02-commons',
    'Skagit%20River%20-%20Marblemount%20to%20O%27Brien-Riggs%20State%20Park%2002.jpg',
    'The Skagit River corridor between Marblemount and O’Brien-Riggs State Park in Washington.',
    'Skagit River between Marblemount and O’Brien-Riggs State Park; same-river context',
    'Joe Mabel via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'skagit-river-goodell-marblemount': [auditCommonsPhoto(
    'skagit-river-obrien-riggs-08-commons',
    'Skagit%20River%20-%20Marblemount%20to%20O%27Brien-Riggs%20State%20Park%2008.jpg',
    'The Skagit River corridor between Marblemount and O’Brien-Riggs State Park in Washington.',
    'Skagit River between Marblemount and O’Brien-Riggs State Park; same-river context',
    'Joe Mabel via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'skagit-river-goodell-howard-miller': [auditCommonsPhoto(
    'skagit-river-obrien-riggs-09-commons',
    'Skagit%20River%20-%20Marblemount%20to%20O%27Brien-Riggs%20State%20Park%2009.jpg',
    'The Skagit River corridor between Marblemount and O’Brien-Riggs State Park in Washington.',
    'Skagit River between Marblemount and O’Brien-Riggs State Park; same-river context',
    'Joe Mabel via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'susquehanna-river-towanda-laceyville': [auditCommonsPhoto(
    'susquehanna-river-pennsylvania-postcard-commons',
    'Susquehanna%20River%2C%20Pennsylvania%20%2865410%29.jpg',
    'The Susquehanna River in Pennsylvania.',
    'Susquehanna River in Pennsylvania; card-safe regional context',
    'The Mebane Greeting Card Co. via Wikimedia Commons',
    'Wikimedia Commons: Public domain',
  )],
  'susquehanna-river-laceyville-west-falls': [auditCommonsPhoto(
    'susquehanna-river-pennsylvania-postcard-commons-west-falls',
    'Susquehanna%20River%2C%20Pennsylvania%20%2865410%29.jpg',
    'The Susquehanna River in Pennsylvania.',
    'Susquehanna River in Pennsylvania; card-safe regional context',
    'The Mebane Greeting Card Co. via Wikimedia Commons',
    'Wikimedia Commons: Public domain',
  )],
  'big-sioux-river-farm-field-rotary': [auditCommonsPhoto(
    'big-sioux-river-brandon-commons',
    'Big%20Sioux%20River%20at%20Big%20Sioux%20Recreation%20Area%2C%20Brandon%2C%20South%20Dakota.jpg',
    'The Big Sioux River at Big Sioux Recreation Area near Brandon, South Dakota.',
    'Big Sioux River at Big Sioux Recreation Area; same-river context',
    'Votesmall via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'big-sioux-river-rec-area-south-highway-42': [auditCommonsPhoto(
    'big-sioux-river-brandon-commons-rec-area',
    'Big%20Sioux%20River%20at%20Big%20Sioux%20Recreation%20Area%2C%20Brandon%2C%20South%20Dakota.jpg',
    'The Big Sioux River at Big Sioux Recreation Area near Brandon, South Dakota.',
    'Big Sioux River at Big Sioux Recreation Area; same-river context',
    'Votesmall via Wikimedia Commons',
    'Wikimedia Commons: CC BY-SA 4.0',
  )],
  'big-sioux-river-highway-42-grandview': [auditCommonsPhoto(
    'big-sioux-river-state-line-commons',
    'Big%20Sioux%20River%2C%20Iowa%20-%20South%20Dakota%20State%20Line%20%2845842294301%29.jpg',
    'The Big Sioux River winds between Iowa and South Dakota.',
    'Big Sioux River near the Iowa–South Dakota state line; same-river context',
    'Tony Webster via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
  'big-sioux-river-grandview-klondike-south': [auditCommonsPhoto(
    'big-sioux-river-state-line-commons-klondike',
    'Big%20Sioux%20River%2C%20Iowa%20-%20South%20Dakota%20State%20Line%20%2845842294301%29.jpg',
    'The Big Sioux River winds between Iowa and South Dakota.',
    'Big Sioux River near the Iowa–South Dakota state line; same-river context',
    'Tony Webster via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
  'big-sioux-river-oak-ridge-oak-grove': [auditCommonsPhoto(
    'big-sioux-river-state-line-commons-oak-ridge',
    'Big%20Sioux%20River%2C%20Iowa%20-%20South%20Dakota%20State%20Line%20%2845842294301%29.jpg',
    'The Big Sioux River winds between Iowa and South Dakota.',
    'Big Sioux River near the Iowa–South Dakota state line; same-river context',
    'Tony Webster via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
  'big-sioux-river-oak-grove-carrs-landing': [auditCommonsPhoto(
    'big-sioux-river-state-line-commons-carrs',
    'Big%20Sioux%20River%2C%20Iowa%20-%20South%20Dakota%20State%20Line%20%2845842294301%29.jpg',
    'The Big Sioux River winds between Iowa and South Dakota.',
    'Big Sioux River near the Iowa–South Dakota state line; same-river context',
    'Tony Webster via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
  'big-sioux-river-carrs-landing-big-sioux-county-park': [auditCommonsPhoto(
    'big-sioux-river-state-line-commons-county-park',
    'Big%20Sioux%20River%2C%20Iowa%20-%20South%20Dakota%20State%20Line%20%2845842294301%29.jpg',
    'The Big Sioux River winds between Iowa and South Dakota.',
    'Big Sioux River near the Iowa–South Dakota state line; same-river context',
    'Tony Webster via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
  'big-sioux-river-big-sioux-county-park-akron': [auditCommonsPhoto(
    'big-sioux-river-state-line-commons-akron',
    'Big%20Sioux%20River%2C%20Iowa%20-%20South%20Dakota%20State%20Line%20%2845842294301%29.jpg',
    'The Big Sioux River winds between Iowa and South Dakota.',
    'Big Sioux River near the Iowa–South Dakota state line; same-river context',
    'Tony Webster via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
  'big-sioux-river-akron-ron-wilmot': [auditCommonsPhoto(
    'big-sioux-river-state-line-commons-wilmot',
    'Big%20Sioux%20River%2C%20Iowa%20-%20South%20Dakota%20State%20Line%20%2845842294301%29.jpg',
    'The Big Sioux River winds between Iowa and South Dakota.',
    'Big Sioux River near the Iowa–South Dakota state line; same-river context',
    'Tony Webster via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
  'big-sioux-river-ron-wilmot-ia-3-sd-50': [auditCommonsPhoto(
    'big-sioux-river-state-line-commons-ia3',
    'Big%20Sioux%20River%2C%20Iowa%20-%20South%20Dakota%20State%20Line%20%2845842294301%29.jpg',
    'The Big Sioux River winds between Iowa and South Dakota.',
    'Big Sioux River near the Iowa–South Dakota state line; same-river context',
    'Tony Webster via Wikimedia Commons',
    'Wikimedia Commons: CC BY 2.0',
  )],
});

const kansasRiverManhattanAuditPhoto = auditCommonsPhoto(
  'kansas-river-manhattan-linear-trail-commons',
  'Linear%20Trail%20on%20the%20Kansas%20River%20in%20Manhattan%2C%20Kansas.jpg',
  'The Kansas River corridor near Manhattan, Kansas.',
  'Kansas River near Manhattan; same-river context',
  'John P Salvatore via Wikimedia Commons',
  'Wikimedia Commons: CC BY-SA 4.0',
);

Object.assign(approvedRoutePhotosBySlug, {
  'kansas-river-junction-city-ogden': [kansasRiverManhattanAuditPhoto],
  'kansas-river-junction-city-manhattan': [kansasRiverManhattanAuditPhoto],
  'kansas-river-junction-city-st-george': [kansasRiverManhattanAuditPhoto],
  'kansas-river-ogden-manhattan': [kansasRiverManhattanAuditPhoto],
  'kansas-river-ogden-st-george': [kansasRiverManhattanAuditPhoto],
  'kansas-river-ogden-wamego': [kansasRiverManhattanAuditPhoto],
  'kansas-river-manhattan-belvue': [kansasRiverManhattanAuditPhoto],
  'kansas-river-blue-river-belvue': [kansasRiverManhattanAuditPhoto],
  'kansas-river-belvue-kaw-river-state-park': [kansasRiverManhattanAuditPhoto],
  'kansas-river-topeka-water-plant-seward': [kansasRiverManhattanAuditPhoto],
});

const elkRiverWvAuditPhoto = auditCommonsPhoto(
  'elk-river-wv-usda-context',
  'RPN%20All%20Imagery%20%2820230525-USDA-RD-WV-LSC-0752%29.jpg',
  'The Elk River Water Trail passes through West Virginia.',
  'Elk River Water Trail; same-river context',
  'Lance Cheung / USDA via Wikimedia Commons',
  'Wikimedia Commons: Public domain',
);
const coalRiverWvAuditPhoto = auditCommonsPhoto(
  'coal-river-wv-tornado-context',
  'Coal%20River%20Tornado.jpg',
  'The Coal River at Tornado, West Virginia.',
  'Coal River at Tornado; same-river context',
  'Wikimedia Commons contributor',
  'Wikimedia Commons: Public domain',
);
const guyandotteRiverWvAuditPhoto = auditCommonsPhoto(
  'guyandotte-river-wv-west-logan-context',
  'West-Logan-Guyandotte-River-wv.jpg',
  'The Guyandotte River at West Logan, West Virginia.',
  'Guyandotte River at West Logan; same-river context',
  'Wikimedia Commons contributor',
  'Wikimedia Commons: CC BY 4.0',
);
const gauleyRiverWvAuditPhoto = auditCommonsPhoto(
  'gauley-river-wv-summersville-context',
  'Gauley%20River-27527.jpg',
  'The Gauley River near Summersville Dam in West Virginia.',
  'Gauley River near Summersville Dam; same-river context',
  'Wikimedia Commons contributor',
  'Wikimedia Commons: Public domain',
);
const westForkRiverWvAuditPhoto = auditCommonsPhoto(
  'west-fork-river-wv-clarksburg-context',
  'West%20Fork%20River%20Clarksburg.jpg',
  'The West Fork River at River Bend City Park in Clarksburg, West Virginia.',
  'West Fork River at Clarksburg; same-river context',
  'Wikimedia Commons contributor',
  'Wikimedia Commons: CC BY-SA 2.5',
);

Object.assign(approvedRoutePhotosBySlug, {
  'wv-elk-frametown-duck': [elkRiverWvAuditPhoto],
  'wv-elk-king-shoals-queen-shoals': [elkRiverWvAuditPhoto],
  'wv-elk-queen-shoals-clendenin-north': [elkRiverWvAuditPhoto],
  'wv-elk-clendenin-south-blue-creek': [elkRiverWvAuditPhoto],
  'wv-elk-blue-creek-charleston': [elkRiverWvAuditPhoto],
  'wv-coal-meadowood-lower-falls': [coalRiverWvAuditPhoto],
  'wv-coal-lower-falls-st-albans': [coalRiverWvAuditPhoto],
  'wv-coal-forks-lions-park': [coalRiverWvAuditPhoto],
  'wv-gauley-curtin-persinger': [gauleyRiverWvAuditPhoto],
  'wv-west-fork-weston-jacksons-mill': [westForkRiverWvAuditPhoto],
  'wv-west-fork-good-hope-west-milford': [westForkRiverWvAuditPhoto],
  'wv-west-fork-worthington-monongah': [westForkRiverWvAuditPhoto],
  'wv-west-fork-jacksons-mill-good-hope': [westForkRiverWvAuditPhoto],
  'wv-guyandotte-pineville-baileysville': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-mullens-pineville': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-baileysville-rd-bailey-campground': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-branchland-west-hamlin': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-west-hamlin-salt-rock': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-salt-rock-barboursville': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-barboursville-farmdale': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-farmdale-ohio': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-wylo-man': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-man-earling': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-earling-three-mile-curve': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-three-mile-curve-four-seasons': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-four-seasons-peach-creek': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-peach-creek-farmers-market': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-farmers-market-chapmanville': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-chapmanville-harts': [guyandotteRiverWvAuditPhoto],
  'wv-guyandotte-harts-branchland': [guyandotteRiverWvAuditPhoto],
});

const clintonRiverUticaAuditPhoto = auditCommonsPhoto(
  'clinton-river-utica-postcard-commons',
  'Clinton%20River%20at%20Utica%2C%20Michigan%2C%20not%20later%20than%201916.jpg',
  'The Clinton River at Utica, Michigan.',
  'Clinton River at Utica; same-river context',
  'Wikimedia Commons contributor',
  'Wikimedia Commons: Public domain',
);
const clintonRiverPontiacAuditPhoto = auditCommonsPhoto(
  'clinton-river-pontiac-commons',
  'Clinton%20River%20in%20Pontiac%2C%20Michigan%2C%201921-02-06.jpg',
  'The Clinton River in Pontiac, Michigan.',
  'Clinton River in Pontiac; same-river context',
  'Wikimedia Commons contributor',
  'Wikimedia Commons: Public domain',
);
const clintonRiverBridgeAuditPhoto = auditCommonsPhoto(
  'clinton-river-gillespie-bridge-commons',
  'Gillespie%20Street-Clinton%20River%20Bridge%20Pontiac%20MI.JPG',
  'The Clinton River passes beneath Gillespie Street Bridge in Pontiac, Michigan.',
  'Clinton River at Gillespie Street Bridge; same-river context',
  'Wikimedia Commons contributor',
  'Wikimedia Commons: CC BY-SA 3.0',
);

Object.assign(approvedRoutePhotosBySlug, {
  'clinton-river-downtown-utica-budd': [clintonRiverUticaAuditPhoto],
  'clinton-river-macarthur-harley-ensign': [clintonRiverPontiacAuditPhoto],
  'clinton-river-shadyside-macarthur': [clintonRiverBridgeAuditPhoto],
  'blackstone-river-kelly-house-pratt': [auditExternalPhoto(
    'blackstone-kelly-house-pratt-wx',
    'https://www.weather.gov/images/nerfc/gallery/005_Blackstone_at_Pawtucket_Looking_Upstream_061108.jpg',
    'The Blackstone River corridor in Pawtucket, Rhode Island.',
    'Blackstone River corridor near the Kelly House to Pratt reach; same-river context',
    'National Weather Service',
    'U.S. government source',
  )],
  'blackstone-river-pratt-central-falls': [auditExternalPhoto(
    'blackstone-pratt-central-falls-wx',
    'https://www.weather.gov/images/nerfc/gallery/005_Blackstone_at_Pawtucket_Looking_Upstream_061108.jpg',
    'The Blackstone River corridor in Pawtucket, Rhode Island.',
    'Blackstone River corridor near the Pratt to Central Falls reach; same-river context',
    'National Weather Service',
    'U.S. government source',
  )],
  'blackstone-river-central-falls-chocolateville': [auditExternalPhoto(
    'blackstone-central-falls-chocolateville-wx',
    'https://www.weather.gov/images/nerfc/gallery/005_Blackstone_at_Pawtucket_Looking_Upstream_061108.jpg',
    'The Blackstone River corridor in Pawtucket, Rhode Island.',
    'Blackstone River corridor near the Central Falls to Chocolateville reach; same-river context',
    'National Weather Service',
    'U.S. government source',
  )],
  'black-river-gilland-mill': [auditExternalPhoto(
    'black-river-gilland-mill-scdnr',
    'https://www.dnr.sc.gov/water/river/scenic/images/blackriver.jpg',
    'The Black Scenic River winds through cypress swamp in South Carolina.',
    'Black Scenic River near the Kingstree access sequence; same-river context',
    'South Carolina Department of Natural Resources',
    'State government source',
  )],
  'black-river-pump-house-pine': [auditExternalPhoto(
    'black-river-pump-house-pine-scdnr',
    'https://www.dnr.sc.gov/water/river/scenic/images/blackriver.jpg',
    'The Black Scenic River winds through cypress swamp in South Carolina.',
    'Black Scenic River Pump House to Pine Tree corridor; same-river context',
    'South Carolina Department of Natural Resources',
    'State government source',
  )],
  'black-river-pine-pea-house': [auditExternalPhoto(
    'black-river-pine-pea-house-scdnr',
    'https://www.dnr.sc.gov/water/river/scenic/images/blackriver.jpg',
    'The Black Scenic River winds through cypress swamp in South Carolina.',
    'Black Scenic River near Pine Tree and Pea House landings; same-river context',
    'South Carolina Department of Natural Resources',
    'State government source',
  )],
  'black-river-pump-house-pea-house': [auditExternalPhoto(
    'black-river-pump-house-pea-house-scdnr',
    'https://www.dnr.sc.gov/water/river/scenic/images/blackriver.jpg',
    'The Black Scenic River winds through cypress swamp in South Carolina.',
    'Black River East corridor from Pump House to Pea House; same-river context',
    'South Carolina Department of Natural Resources',
    'State government source',
  )],
  'suwannee-river-lafayette-blue-peacock-slough': [auditExternalPhoto(
    'suwannee-lafayette-blue-peacock-commons',
    'https://commons.wikimedia.org/wiki/Special:Redirect/file/Suwannee_River.jpg?width=1600',
    'The Suwannee River flows beneath a shaded Florida canopy near the Lafayette Blue to Peacock Slough corridor.',
    'Suwannee River; same-river corridor context for the Lafayette Blue to Peacock Slough reach',
    'U.S. Geological Survey via Wikimedia Commons',
    'Public domain; same-river context',
  )],
  'quinebaug-river-lafreniere-fish-hatchery': [auditExternalPhoto(
    'quinebaug-lafreniere-fish-hatchery-commons',
    'https://commons.wikimedia.org/wiki/Special:Redirect/file/Quinebaug_River_Thompson_CT.jpg?width=1600',
    'The Quinebaug River flows through a wooded Connecticut corridor.',
    'Quinebaug River corridor; same-river context for the LaFreniere to Fish Hatchery reach',
    'Wikimedia Commons contributor',
    'Wikimedia Commons license on linked file page; same-river context',
  )],
  'quinebaug-river-lafreniere-robert-manship': [auditExternalPhoto(
    'quinebaug-lafreniere-robert-manship-commons',
    'https://commons.wikimedia.org/wiki/Special:Redirect/file/Quinebaug_River_Thompson_CT.jpg?width=1600',
    'The Quinebaug River flows through a wooded Connecticut corridor.',
    'Quinebaug River corridor; same-river context for the LaFreniere to Robert Manship reach',
    'Wikimedia Commons contributor',
    'Wikimedia Commons license on linked file page; same-river context',
  )],
  'quinebaug-river-lafreniere-butts-bridge': [auditExternalPhoto(
    'quinebaug-lafreniere-butts-bridge-commons',
    'https://commons.wikimedia.org/wiki/Special:Redirect/file/Quinebaug_River_Thompson_CT.jpg?width=1600',
    'The Quinebaug River flows through a wooded Connecticut corridor.',
    'Quinebaug River corridor; same-river context for the LaFreniere to Butts Bridge reach',
    'Wikimedia Commons contributor',
    'Wikimedia Commons license on linked file page; same-river context',
  )],
  'leaf-river-hwy-590-eastabuchie': [auditExternalPhoto(
    'leaf-river-hwy-590-eastabuchie-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_b99e951471034923b9e098a8244af701~mv2.jpg/v1/fill/w_1200,h_1600,al_c,q_85/7d3110_b99e951471034923b9e098a8244af701~mv2.jpg',
    'A canoeist pauses on a sandy Leaf River bank in Mississippi.',
    'Leaf River sandbar corridor near the Hwy 590 to Eastabuchie reach',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-eastabuchie-chain-park': [auditExternalPhoto(
    'leaf-river-eastabuchie-chain-park-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_b8d567b478064a2cb124490123c21017~mv2.jpeg/v1/fill/w_1200,h_968,al_c,q_85/IMG_4994_JPEG.jpeg',
    'The Leaf River flows through a wooded Mississippi blueway corridor.',
    'Upper Leaf Blueway from Eastabuchie to Chain Park',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-chain-park-sims-road': [auditExternalPhoto(
    'leaf-river-chain-park-sims-road-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_75a9e78390b74d0eb46c3cd553dd4645~mv2.png/v1/fill/w_1200,h_968,al_c,q_85/IMG_5003_JPEG.png',
    'The Leaf River moves beneath a wooded canopy along the Hattiesburg blueway.',
    'Middle Leaf Blueway from Chain Park to Sims Road',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-hwy-590-chain-park': [auditExternalPhoto(
    'leaf-river-hwy-590-chain-park-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_5884e721a6f146899881ad64337ce248~mv2.jpeg/v1/fill/w_1200,h_1008,al_c,q_85/IMG_5001_JPEG.jpeg',
    'A calm Leaf River reach winds through Mississippi bottomland forest.',
    'Consolidated upper Leaf route from Hwy 590 to Chain Park',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-hwy-590-sims-road': [auditExternalPhoto(
    'leaf-river-hwy-590-sims-road-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_c581916d6936468697e1f07092d51c88~mv2.jpeg/v1/fill/w_1200,h_988,al_c,q_85/IMG_5002_JPEG.jpeg',
    'A wooded Leaf River channel provides a long Mississippi paddling corridor.',
    'Consolidated upper and middle Leaf route from Hwy 590 to Sims Road',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-eastabuchie-sims-road': [auditExternalPhoto(
    'leaf-river-eastabuchie-sims-road-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_56e358cbb96148bda29f2bb937dedbbf~mv2.png/v1/fill/w_1200,h_1008,al_c,q_85/IMG_4995_JPEG.png',
    'The Leaf River blueway offers shaded paddling and sandy banks near Hattiesburg.',
    'Combined Upper and Middle Leaf Blueway from Eastabuchie to Sims Road',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-hwy-588-hwy-590': [auditExternalPhoto(
    'leaf-river-hwy-588-hwy-590-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_4c23bbb9221b4e8a88b62c1d03347fdf~mv2.jpeg/v1/fill/w_1200,h_968,al_c,q_85/IMG_5007_JPEG.jpeg',
    'The upper Leaf River winds through a rural Mississippi forest corridor.',
    'Upper Leaf River from Hwy 588 to Hwy 590',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-hwy-588-eastabuchie': [auditExternalPhoto(
    'leaf-river-hwy-588-eastabuchie-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_db95919d85d74ca791c08d617ada5276~mv2.jpeg/v1/fill/w_1200,h_1008,al_c,q_85/IMG_5011_JPEG.jpeg',
    'A sandy Leaf River shoreline provides a quiet Mississippi paddling corridor.',
    'Consolidated upper Leaf route from Hwy 588 to Eastabuchie',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-hwy-588-chain-park': [auditExternalPhoto(
    'leaf-river-hwy-588-chain-park-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_4037a33e86a84fdcad8612cfaf92ff5d~mv2.jpeg/v1/fill/w_1200,h_1008,al_c,q_85/IMG_5012_JPEG.jpeg',
    'The Leaf River blueway passes shaded banks and broad sandy bars in Mississippi.',
    'Consolidated upper Leaf route from Hwy 588 to Chain Park',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
  'leaf-river-hwy-588-sims-road': [auditExternalPhoto(
    'leaf-river-hwy-588-sims-road-seven-rivers',
    'https://static.wixstatic.com/media/7d3110_8e53430fc968449b87436b724d017bcc~mv2.jpeg/v1/fill/w_1200,h_1600,al_c,q_85/IMG_5017_JPEG.jpeg',
    'A Leaf River paddler explores the long upper-to-middle Mississippi corridor.',
    'Consolidated upper and middle Leaf route from Hwy 588 to Sims Road',
    'Seven Rivers Canoe Club',
    'Seven Rivers route page image',
  )],
});

const housatonicBerkshirePhoto = (
  id: string,
  file: string,
  alt: string,
  caption: string,
  credit: string,
  takenLabel: string,
): RouteGalleryPhoto => ({
  id,
  src: `/gallery/housatonic-berkshire/${file}`,
  alt,
  caption,
  credit,
  takenLabel,
});

Object.assign(approvedRoutePhotosBySlug, {
  'housatonic-river-fred-garner-decker': [housatonicBerkshirePhoto('housatonic-lenox-dale-upper-mainstem', 'housatonic-lenox-dale.jpg', 'The Housatonic River passes below a railroad bridge at Lenox Dale, Massachusetts.', 'Housatonic mainstem in Lenox Dale; nearby corridor context for the Fred Garner–Decker reach, not an endpoint or current-conditions photograph', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-decker-woods-pond': [housatonicBerkshirePhoto('housatonic-lenox-dale-decker-reach', 'housatonic-lenox-dale.jpg', 'The Housatonic River passes below a railroad bridge at Lenox Dale, Massachusetts.', 'Housatonic mainstem near Lenox Dale; same-river context for the Decker–Woods Pond reach, not an endpoint or current-conditions photograph', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-woods-pond-lee-athletic': [housatonicBerkshirePhoto('housatonic-lenox-dale-woods-pond-reach', 'housatonic-lenox-dale.jpg', 'The Housatonic River passes below a railroad bridge at Lenox Dale, Massachusetts.', 'Housatonic mainstem at Lenox Dale; same-river context for the Woods Pond–Lee reach, not a view of the dam or current conditions', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-fred-garner-woods-pond': [housatonicBerkshirePhoto('housatonic-lenox-dale-fred-garner-woods', 'housatonic-lenox-dale.jpg', 'The Housatonic River passes below a railroad bridge at Lenox Dale, Massachusetts.', 'Housatonic mainstem near Lenox Dale; upper-river corridor context, not an endpoint or current-conditions photograph', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-decker-lee-athletic': [housatonicBerkshirePhoto('housatonic-lenox-dale-decker-lee', 'housatonic-lenox-dale.jpg', 'The Housatonic River passes below a railroad bridge at Lenox Dale, Massachusetts.', 'Housatonic mainstem at Lenox Dale; same-river context for the Decker–Lee itinerary, not an endpoint or current-conditions photograph', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-fred-garner-lee-athletic': [
    housatonicBerkshirePhoto('housatonic-lenox-dale-fred-garner-lee', 'housatonic-lenox-dale.jpg', 'The Housatonic River passes below a railroad bridge at Lenox Dale, Massachusetts.', 'Housatonic mainstem at Lenox Dale; upper-section context for this full-day itinerary, not an endpoint or current-conditions photograph', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0'),
    housatonicBerkshirePhoto('housatonic-village-fred-garner-lee', 'housatonic-village.jpg', 'The Housatonic River flows through the village of Housatonic, Massachusetts.', 'Housatonic River in the village of Housatonic; downstream corridor context for this full-day itinerary, not an endpoint or current-conditions photograph', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY 3.0'),
  ],
  'housatonic-river-park-street-glendale-dam': [housatonicBerkshirePhoto('housatonic-village-stockbridge-corridor', 'housatonic-village.jpg', 'The Housatonic River flows through the village of Housatonic, Massachusetts.', 'Housatonic River in the village of Housatonic; downstream Berkshire corridor context for the Park Street–Glendale reach, not an endpoint or current-conditions photograph', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY 3.0')],
  'housatonic-river-below-glendale-rising-pond': [housatonicBerkshirePhoto('housatonic-village-glendale-rising-pond', 'housatonic-village.jpg', 'The Housatonic River flows through the village of Housatonic, Massachusetts.', 'Housatonic River in the village of Housatonic; nearby downstream corridor context, not a view of Glendale Dam or current conditions', 'John Phelan (Faolin42) via Wikimedia Commons', 'Wikimedia Commons: CC BY 3.0')],
  'housatonic-river-division-brookside': [housatonicBerkshirePhoto('housatonic-covered-bridge-division-brookside', 'housatonic-covered-bridge.jpg', 'The Housatonic River meanders below the historic covered bridge in Sheffield, Massachusetts.', 'Downstream Housatonic corridor near the Sheffield Covered Bridge; broad same-river context, not an endpoint or current-conditions photograph', 'MayorBatman via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-brookside-covered-bridge': [housatonicBerkshirePhoto('housatonic-covered-bridge-brookside', 'housatonic-covered-bridge.jpg', 'The Housatonic River meanders below the historic covered bridge in Sheffield, Massachusetts.', 'Housatonic at the downstream Covered Bridge access; same-river context near the Brookside–Covered Bridge route finish, not current conditions', 'MayorBatman via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-covered-bridge-rannapo': [housatonicBerkshirePhoto('housatonic-covered-bridge-rannapo', 'housatonic-covered-bridge.jpg', 'The Housatonic River meanders below the historic covered bridge in Sheffield, Massachusetts.', 'Housatonic at Sheffield Covered Bridge, the public upstream access for this long meandering reach; not an endpoint view of Rannapo or current conditions', 'MayorBatman via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-brookside-rannapo': [housatonicBerkshirePhoto('housatonic-covered-bridge-brookside-rannapo', 'housatonic-covered-bridge.jpg', 'The Housatonic River meanders below the historic covered bridge in Sheffield, Massachusetts.', 'Housatonic at the intermediate Covered Bridge access; same-river context for the long Brookside–Rannapo route, not current conditions', 'MayorBatman via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-division-covered-bridge': [housatonicBerkshirePhoto('housatonic-covered-bridge-division', 'housatonic-covered-bridge.jpg', 'The Housatonic River meanders below the historic covered bridge in Sheffield, Massachusetts.', 'Housatonic at the public Covered Bridge take-out, downstream context for the Great Barrington–Sheffield route, not current conditions', 'MayorBatman via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-east-sheffield-covered-bridge': [housatonicBerkshirePhoto('housatonic-covered-bridge-east-sheffield', 'housatonic-covered-bridge.jpg', 'The Housatonic River meanders below the historic covered bridge in Sheffield, Massachusetts.', 'Housatonic at the public Covered Bridge access a short distance downstream; same-river context, not a current-conditions photograph', 'MayorBatman via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
  'housatonic-river-east-sheffield-rannapo': [housatonicBerkshirePhoto('housatonic-covered-bridge-east-sheffield-rannapo', 'housatonic-covered-bridge.jpg', 'The Housatonic River meanders below the historic covered bridge in Sheffield, Massachusetts.', 'Housatonic at the Covered Bridge access along this long lower-river route; same-river context, not a view of the East Sheffield ramp or current conditions', 'MayorBatman via Wikimedia Commons', 'Wikimedia Commons: CC BY-SA 4.0')],
});

function stablePhotoIndex(key: string, length: number): number {
  if (length <= 1) {
    return 0;
  }

  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) % length;
  }
  return hash;
}

export function getRoutePreviewPhoto(route: RoutePhotoTarget): RoutePreviewPhoto {
  const photo = routePreviewPhoto(route);
  return { ...photo, src: staticAssetUrl(photo.src) };
}

function routePreviewPhoto(route: RoutePhotoTarget): RoutePreviewPhoto {
  const approvedPhotos = getApprovedRoutePhotos(route.slug);
  const key = `${route.riverId ?? 'route'}:${route.slug}`;

  if (approvedPhotos.length > 0) {
    const photo = approvedPhotos[stablePhotoIndex(key, approvedPhotos.length)];
    return {
      ...photo,
      isPlaceholder: false,
      sourceKind: 'route',
    };
  }

  const reviewedFallback = reviewedRiverFallbacks.get(route.slug);
  if (reviewedFallback) {
    return { ...reviewedFallback, isPlaceholder: false, sourceKind: 'river' };
  }

  const marylandContextPhoto = route.state === 'Maryland' && route.riverId
    ? approvedMarylandContextPhotosByRiverId[route.riverId]
    : undefined;
  if (marylandContextPhoto) {
    return {
      ...marylandContextPhoto,
      id: `maryland-context-${route.riverId}-${marylandContextPhoto.id}`,
      isPlaceholder: false,
      sourceKind: 'river',
    };
  }

  const riverPhoto = getDedicatedRiverGroupHeroPhoto(route.riverId);
  if (riverPhoto) {
    return {
      id: `river-group-${route.riverId}`,
      src: riverPhoto.src,
      alt: riverPhoto.alt,
      caption: `${riverPhoto.caption} river-level photo`,
      credit: riverPhoto.credit,
      takenLabel: riverPhoto.licenseLabel,
      isPlaceholder: false,
      sourceKind: 'river',
    };
  }

  const riverContextPhoto = route.riverId
    ? approvedRiverContextPhotosByRiverId[route.riverId]
    : undefined;
  if (riverContextPhoto) {
    return {
      ...riverContextPhoto,
      id: `river-context-${route.riverId}-${riverContextPhoto.id}`,
      caption: `${riverContextPhoto.caption} river-level context`,
      isPlaceholder: false,
      sourceKind: 'river',
    };
  }

  const fallbackRouteSlug = route.riverId
    ? approvedRiverFallbackRouteById[route.riverId]
    : undefined;
  const sameRiverPhoto = fallbackRouteSlug
    ? getApprovedRoutePhotos(fallbackRouteSlug)[0]
    : undefined;
  if (sameRiverPhoto) {
    return {
      ...sameRiverPhoto,
      id: `river-route-${route.riverId}-${sameRiverPhoto.id}`,
      caption: `${sameRiverPhoto.caption} river-level photo`,
      isPlaceholder: false,
      sourceKind: 'river',
    };
  }

  const regionalContextPhoto = route.riverId
    ? approvedRegionalContextPhotosByRiverId[route.riverId]
    : undefined;
  if (regionalContextPhoto) {
    return {
      ...regionalContextPhoto,
      id: `regional-context-${route.riverId}-${regionalContextPhoto.id}`,
      isPlaceholder: false,
      sourceKind: 'river',
    };
  }

  const stateContextPhoto = route.state ? approvedStateContextPhotos[route.state] : undefined;
  if (stateContextPhoto) {
    return {
      ...stateContextPhoto,
      id: `state-context-${route.state}-${stateContextPhoto.id}`,
      caption: `${stateContextPhoto.caption}; route imagery unavailable`,
      isPlaceholder: false,
      sourceKind: 'river',
    };
  }

  const fallback = placeholderRoutePhotos[stablePhotoIndex(key, placeholderRoutePhotos.length)];
  const routeLabel = [route.name, route.reach].filter(Boolean).join(' - ');
  return {
    ...fallback,
    alt: routeLabel
      ? `Placeholder river image for ${routeLabel}.`
      : fallback.alt,
    isPlaceholder: true,
    sourceKind: 'placeholder',
  };
}
