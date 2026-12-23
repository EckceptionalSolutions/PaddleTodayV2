// Explicit reach memberships from docs/audits/upper-water-2026-12-22.csv.
// These are USGS 00065 stops, independent of the route's 00060 minimum.
export interface StageLimit {
  siteId: string;
  stopFeet: number;
  aboveOnly?: boolean;
}

export function stageStop(rule: StageLimit, feet: number) {
  return rule.aboveOnly ? feet > rule.stopFeet : feet >= rule.stopFeet;
}

export interface StageRule extends StageLimit {
  name: string;
  flood?: { feet: number; url: string; label: string; warning: string };
  url: string;
  label: string;
  warning: string;
}

type Station = [siteId: string, stopFeet: number, aboveOnly: boolean, trips: string[]];

const stations: Station[] = [
  ['02423380', 20, false, [
    'cahaba-river-moon-grants-mill',
  ]],
  ['10350000', 17, false, [
    'truckee-river-lockwood-usa-parkway',
  ]],
  ['01081500', 16, false, [
    'merrimack-river-franklin-boscawen',
    'merrimack-river-boscawen-sewalls-falls',
    'merrimack-river-boscawen-everett-arena',
    'merrimack-river-franklin-sewalls-falls',
    'merrimack-river-franklin-everett-arena',
  ]],
  ['08279500', 10, false, [
    'rio-grande-county-line-embudo-gauge',
  ]],
  ['09355500', 7, false, [
    'san-juan-river-navajo-dam-blanco',
    'san-juan-river-navajo-dam-vereda',
  ]],
  ['09365000', 8.5, false, [
    'san-juan-river-vereda-among-waters',
    'san-juan-river-navajo-dam-among-waters',
    'san-juan-river-blanco-among-waters',
    'san-juan-river-among-waters-westland-park',
    'san-juan-river-westland-lions-park',
    'san-juan-river-among-waters-lions-park',
    'san-juan-river-vereda-westland-park',
  ]],
  ['04293000', 9, false, [
    'missisquoi-river-lowell-river-road',
    'missisquoi-river-lane-river-road',
  ]],
  ['09073400', 5, false, [
    'roaring-fork-south-gate-north-star',
  ]],
  ['06752260', 10, false, [
    'cache-la-poudre-fort-collins-shields-legacy',
  ]],
  ['07346000', 20, false, [
    'big-cypress-bayou-lake-o-pines-spillway-jefferson',
  ]],
  ['05474000', 15, false, [
    'skunk-river-cottonwood-sycamore',
  ]],
  ['05471500', 24.5, false, [
    'south-skunk-river-glendale-rose-hill',
  ]],
  ['05385000', 7, false, [
    'root-river-rushford-houston',
  ]],
  ['05454500', 23.5, false, [
    'iowa-river-sturgis-ferry-hills-access',
  ]],
  ['05543830', 6, false, [
    'fox-river-frame-park-greenway-waukesha',
  ]],
  ['04073500', 13, false, [
    'fox-river-landing-road-riverside-berlin',
  ]],
  ['05387500', 12, false, [
    'upper-iowa-river-trout-run-lower-dam',
  ]],
  ['05355024', 897, false, [
    'cannon-river-faribault-dundas',
  ]],
  ['03339500', 5, false, [
    'sugar-creek-deers-mill-cox-ford',
  ]],
  ['04086600', 7.5, true, [
    'milwaukee-river-lime-kiln-village-park',
  ]],
  ['04086600', 11, false, [
    'milwaukee-river-waubedonia-veterans',
  ]],
  ['05382325', 8.5, false, [
    'la-crosse-river-fishermans-hammer',
  ]],
  ['05412020', 12, false, [
    'turkey-river-big-spring-elkader',
    'turkey-river-gilbertson-elkader',
  ]],
  ['05412500', 17, false, [
    'turkey-river-motor-mill-garber',
    'turkey-river-elkader-garber',
  ]],
  ['07064533', 4, false, [
    'current-river-cedar-grove-pulltite',
    'current-river-cedar-grove-akers',
    'current-river-akers-ferry-pulltite',
  ]],
  ['07065200', 4, false, [
    'jacks-fork-river-buck-hollow-rymers',
    'jacks-fork-river-highway-17-blue-spring',
    'jacks-fork-river-highway-17-bay-creek',
    'jacks-fork-river-blue-spring-rymers',
    'jacks-fork-river-blue-spring-bay-creek',
    'jacks-fork-river-rymers-bay-creek',
    'jacks-fork-river-highway-17-alley-spring',
    'jacks-fork-river-highway-17-chilton',
  ]],
  ['07065495', 5.4, false, [
    'jacks-fork-river-rymers-alley-spring',
    'jacks-fork-river-highway-17-alley-spring',
    'jacks-fork-river-blue-spring-alley-spring',
    'jacks-fork-river-bay-creek-alley-spring',
    'jacks-fork-river-bay-creek-chilton',
    'jacks-fork-river-highway-17-chilton',
    'jacks-fork-river-blue-spring-chilton',
    'jacks-fork-river-rymers-chilton',
    'jacks-fork-river-alley-spring-chilton',
  ]],
  ['07066000', 6.4, false, [
    'jacks-fork-river-bay-creek-chilton',
    'jacks-fork-river-highway-17-chilton',
    'jacks-fork-river-blue-spring-chilton',
    'jacks-fork-river-rymers-chilton',
    'jacks-fork-river-alley-spring-chilton',
  ]],
  ['07067000', 5, false, [
    'current-river-waymeyer-van-buren',
    'current-river-van-buren-big-spring',
    'current-river-big-spring-cataract',
    'current-river-van-buren-cataract',
    'current-river-big-spring-gooseneck',
    'current-river-cataract-gooseneck',
    'current-river-waymeyer-big-spring',
    'current-river-waymeyer-cataract',
    'current-river-van-buren-gooseneck',
    'current-river-waymeyer-gooseneck',
  ]],
  // Only trips including water below Greer Spring.
  ['07071500', 4, false, [
    'eleven-point-river-thomasville-turner-mill-south',
    'eleven-point-river-thomasville-whitten',
    'eleven-point-river-cane-bluff-turner-mill',
    'eleven-point-river-cane-bluff-whitten',
    'eleven-point-river-cane-bluff-riverton',
    'eleven-point-river-cane-bluff-narrows',
    'eleven-point-river-greer-crossing-turner-mill',
    'eleven-point-river-greer-crossing-turner-mill-south',
    'eleven-point-river-greer-crossing-whitten',
    'eleven-point-river-greer-crossing-riverton',
    'eleven-point-river-greer-crossing-narrows',
    'eleven-point-river-turner-mill-south-whitten',
    'eleven-point-river-turner-mill-south-riverton',
    'eleven-point-river-turner-mill-south-narrows',
    'eleven-point-river-whitten-riverton',
    'eleven-point-river-whitten-narrows',
    'eleven-point-river-riverton-narrows',
  ]],
  ['07013000', 12, false, [
    'meramec-river-scotts-ford-riverview',
  ]],
  ['07058000', 16, false, [
    'bryant-creek-sycamore-warren-bridge',
    'bryant-creek-warren-flo-cook',
  ]],
  ['06930000', 8.5, false, [
    'big-piney-river-slabtown-ross',
  ]],
  ['07050700', 12, false, [
    'james-river-joe-crighton-lake-springfield',
  ]],
  ['07052250', 10, false, [
    'james-river-delaware-town-shelvin-rock',
  ]],
  ['07052500', 7, false, [
    'james-river-hl-kerr-ralph-cox',
  ]],
  ['06934000', 20, false, [
    'gasconade-river-rollins-ferry-pointers-creek',
  ]],
  ['07187000', 11.5, false, [
    'shoal-creek-tipton-ford-wildcat',
  ]],
  ['06431500', 10, false, [
    'spearfish-creek-city-park-jorgensen',
  ]],
  ['04151500', 17, false, [
    'cass-river-tuscola-frankenmuth',
  ]],
  ['09180500', 19, false, [
    'colorado-river-hittle-bottom-takeout-beach',
  ]],
  ['09234500', 15.4, false, [
    'green-river-flaming-gorge-dam-little-hole',
  ]],
  ['03314000', 24, false, [
    'drakes-creek-romanza-johnson-phil-moore',
  ]],
  ['03567500', 18, false, [
    'south-chickamauga-creek-shallowford-sterchi',
  ]],
  ['03334000', 9, false, [
    'wildcat-creek-knop-lake-mis-so-lah',
  ]],
  ['06793000', 10.5, false, [
    'loup-river-george-syas-monroe',
  ]],
  ['08175800', 24, false, [
    'guadalupe-river-fm766-sh72',
    'guadalupe-river-sh72-fm236',
    'guadalupe-river-fm766-fm236',
  ]],
  ['08181800', 35, false, [
    'san-antonio-river-river-crossing-helton',
    'san-antonio-river-cr125-helton-nature-park',
  ]],
  ['08172000', 20, false, [
    'san-marcos-river-sh90-zedler-mill',
  ]],
  ['08160400', 26, false, [
    'colorado-river-plum-park-buffalo-trail',
  ]],
  ['08073700', 52, false, [
    'buffalo-bayou-west-sam-houston-woodway',
  ]],
  ['08074000', 28, false, [
    'buffalo-bayou-woodway-sabine-street',
    'buffalo-bayou-sabine-street-allens-landing',
  ]],
  // byTrip prepends entries. Keep Houston first as the primary gauge.
  ['08076700', 27, false, ['greens-bayou-brock-adventure-thomas-bell-foster']],
  ['08076000', 55, false, ['greens-bayou-brock-adventure-thomas-bell-foster']],
  ['08048000', 8, false, [
    'west-fork-trinity-river-white-settlement-panther-island',
    'west-fork-trinity-river-panther-island-handley-ederville',
  ]],
  ['08375300', 13, false, [
    'rio-grande-gravel-pit-rio-grande-village',
  ]],
  ['05407468', 16, false, [
    'kickapoo-river-highway-131-ontario',
  ]],
  ['04060993', 9, false, [
    'brule-river-forest-road-2150-flowage',
  ]],
  ['05394500', 7, false, [
    'prairie-river-county-j-county-c',
  ]],
  ['05425500', 5.5, false, [
    'rock-river-willow-street-johnson-creek',
  ]],
  ['05388250', 14, false, [
    'upper-iowa-river-iverson-bridge-kumpf',
  ]],
  ['05416900', 14, false, [
    'maquoketa-river-quaker-mill-baileys-ford',
  ]],
  ['05483600', 11, false, [
    'middle-raccoon-river-lenon-mill-p28',
    'middle-raccoon-river-p28-cowles',
  ]],
  ['05544200', 5, false, [
    'mukwonago-river-rainbow-springs-beulah-road',
  ]],
  ['05556500', 14, false, [
    'big-bureau-creek-red-covered-bridge-county-road-1150',
  ]],
  ['05539000', 16.5, false, [
    'hickory-creek-pilcher-park-south-joliet-street',
  ]],
  ['04121500', 12, false, [
    'muskegon-river-crawford-park-evart',
  ]],
  ['04122500', 5.5, false, [
    'pere-marquette-river-custer-scottville',
  ]],
  ['04112500', 7, false, [
    'red-cedar-river-roadside-msu',
  ]],
  ['04111379', 9, false, [
    'red-cedar-river-mccormick-roadside',
  ]],
  ['04173500', 12, false, [
    'mill-creek-dexter-park-and-play',
  ]],
  ['03082500', 4.5, true, [
    'youghiogheny-river-connellsville-dawson',
  ]],
  ['03045000', 5.7, true, [
    'loyalhanna-creek-ligonier-nature-trail-kingston',
  ]],
  ['02054530', 9, false, [
    'roanoke-river-eastern-montgomery-wayside',
    'roanoke-river-wayside-green-hill',
    'roanoke-river-green-hill-west-riverside',
    'roanoke-river-west-riverside-cardinal',
    'roanoke-river-cardinal-eddy',
    'roanoke-river-eddy-salem-rotary',
  ]],
  ['02055000', 10, false, [
    'roanoke-river-salem-rotary-wasena',
  ]],
  ['02056000', 13, false, [
    'roanoke-river-niagara-explore-park',
  ]],
  ['03164000', 2.5, true, [
    'new-river-independence-baywood',
  ]],
  ['02080500', 9, false, [
    'roanoke-river-gaston-weldon-outtake',
  ]],
  ['02087183', 6, false, [
    'neuse-river-falls-dam-thornton',
  ]],
  ['01437500', 10, false, [
    'neversink-river-oakland-valley-us-209',
  ]],
  ['09211200', 16.5, false, [
    'green-river-tailrace-slate-creek',
    'green-river-slate-creek-dodge-bottom',
  ]],
];

export function floodSource(lid: string) {
  return {
    url: 'https://water.noaa.gov/gauges/' + lid,
    label: 'NOAA flood stage',
    warning: 'Flooding is a stop. Dangerous paddling conditions can begin much earlier.',
  };
}

function stageSource(id: string) {
  if (id === 'HCFCD-1620') return {
    label: 'Harris County flood warning system',
    url: 'https://www.harriscountyfws.org/GageDetail/Index/1620?View=mobile',
    warning: 'Flooding is possible here. Check tide and landing access even at lower levels.',
  };
  if (id === 'SUGAR') return {
    label: 'Friends of Sugar Creek',
    url: 'https://friendsofsugarcreek.org/news-%26-info',
    warning: 'Local guidance reserves 5 to 6 ft for experienced paddlers and warns against paddling above 6 ft. This easy trip stops at 5 ft.',
  };
  if (id === 'JAMM7') return {
    ...floodSource(id),
    label: 'NOAA canoe warning and flood stage',
    warning: 'NOAA warns that flows may endanger canoeists at this level. Check the Shelvin Rock landing even at lower levels.',
  };
  if (id === 'NPS') return {
    url: 'https://home.nps.gov/ozar/planyourvisit/levels.htm',
    label: 'National Park Service closure level',
    warning: 'Check park closures and every access along the trip. Rangers can close the river earlier.',
  };
  if (id === 'DNR') return {
    url: 'https://maps.dnr.state.mn.us/pat/river_levels/lib/river_level_sites.json',
    label: 'Minnesota DNR very high water',
    warning: 'The DNR advises against paddling at very high water (site 197).',
  };
  return floodSource(id);
}

// Lower, paddling-specific thresholds on the same stage series. The NOAA
// thresholds above still apply. Never infer a discharge from a stage.
const canoeGuide = {
  label: 'Western Pennsylvania Canoeing Guide',
  url: 'https://canoedraft.shaw-weil.com/gauge/',
  warning: 'Historic canoeing maximum. Check current hazards and access locally.',
};
function paddlingStage(siteId: string, stopFeet: number) {
  switch (siteId) {
    case '04086600': return stopFeet === 7.5 ? {
      label: 'Treasures of Oz, route M-11',
      url: 'https://treasuresofoz.org/catalog/item/13-canoeing-kayaking-routes/42-route-m-11-milwaukee-river-grafton-to-mequon',
      warning: 'Above 7.5 ft the opening stretch from Lime Kiln Park to Garrison Glen is for experienced paddlers only. Check the dells and island split.',
    } : undefined;
    case '07052500': return {
      label: 'James River Outfitters, Galena',
      url: 'https://jamesriveroutfitters.com/james-river-water-levels-explained/',
      warning: 'Local guidance reserves 7 to 8 ft for experienced floaters and stops rentals above 8 ft. This easy trip stops at 7 ft.',
    };
    case '07071500': return {
      label: 'Missouri Scenic Rivers',
      url: 'https://missouriscenicrivers.com/eleven-point-river-levels',
      warning: 'The guide reserves 4–5 ft for experienced floaters. Check launches separately, especially above Greer Spring.',
    };
    case '03164000': return {
      label: 'Grayson County New River Water Trail',
      url: 'https://www.graysoncountyva.com/new-river-water-trail-app/',
      warning: 'The county advises against entering above this level. Check upstream conditions separately.',
    };
    case '03082500':
    case '03045000': return canoeGuide;
  }
}

// Keep names and attribution out of clients which only expire cached scores.
const stationInfo: Record<string, [name: string, authorityOrNwsId: string, floodFeet?: number]> = {
  '02423380': ['Cahaba River near Mountain Brook', 'MTBA1'],
  '10350000': ['Truckee River at Vista', 'VISN2'],
  '01081500': ['Merrimack River at Franklin Jct.', 'FRJN3'],
  '08279500': ['Rio Grande at Embudo', 'EMBN5'],
  '09355500': ['San Juan River near Archuleta', 'ARCN5'],
  '09365000': ['San Juan River at Farmington', 'FRMN5'],
  '04293000': ['Missisquoi River at North Troy', 'NTYV1'],
  '09073400': ['Roaring Fork River near Aspen', 'APNC2'],
  '06752260': ['Cache La Poudre River (CO) at Fort Collins', 'POUC2'],
  '07346000': ['Big Cypress Creek above Jefferson', 'JFET2'],
  '05474000': ['Skunk River at Augusta', 'AGSI4'],
  '05471500': ['South Skunk River near Oskaloosa', 'OOAI4'],
  '05385000': ['Houston', 'DNR'],
  '05454500': ['Iowa River at Iowa City', 'IOWI4'],
  '05543830': ['Fox River at Waukesha', 'WKEW3'],
  '04073500': ['Fox River (North) at Berlin', 'BERW3'],
  '05387500': ['Upper Iowa River at Decorah', 'DEHI4'],
  '05355024': ['Cannon River at Northfield', 'NRFM5'],
  '03339500': ['Sugar Creek at Crawfordsville', 'SUGAR'],
  '04086600': ['Milwaukee River near Cedarburg', 'CEDW3', 11],
  '05382325': ['La Crosse River at Sparta', 'SPAW3'],
  '05412020': ['Turkey River at Elkader', 'EKDI4'],
  '05412500': ['Turkey River at Garber', 'GRBI4'],
  '07064533': ['Akers', 'NPS'],
  '07065200': ['Highway 17 (Buck Hollow)', 'NPS'],
  '07065495': ['Alley Spring', 'NPS'],
  '07066000': ['Eminence', 'NPS'],
  '07067000': ['Van Buren Bridge', 'NPS'],
  '07071500': ['Eleven Point River near Bardley', 'EPGM7', 10],
  '07013000': ['Meramec River near Steelville', 'SEEM7'],
  '07058000': ['Bryant Creek near Tecumseh', 'TBCM7'],
  '06930000': ['Big Piney near Edgar Springs', 'PINM7'],
  '07050700': ['James River (MO) near Springfield', 'SGFM7'],
  '07052250': ['James River (MO) near Boaz', 'JAMM7'],
  '07052500': ['James River (MO) at Galena', 'GLNM7', 15],
  '06934000': ['Gasconade River near Rich Fountain', 'RIFM7'],
  '07187000': ['Shoal Creek (MO) near Joplin', 'JOPM7'],
  '06431500': ['Spearfish Creek at Spearfish', 'SFHS2'],
  '04151500': ['Cass River at Frankenmuth', 'FRNM4'],
  '09180500': ['Colorado River near Cisco', 'CLRU1'],
  '09234500': ['Green River near Greendale', 'GRZU1'],
  '03314000': ['Drakes Creek near Alvaton', 'ALVK2'],
  '03567500': ['S. Chickamauga Creek near Chickamauga', 'CHKT1'],
  '03334000': ['Wildcat Creek (IN) at Owasco', 'OWCI3'],
  '06793000': ['Loup River near Genoa', 'GELN1'],
  '08175800': ['Guadalupe River near Cuero', 'CUET2'],
  '08181800': ['San Antonio River at Elmendorf', 'ELMT2'],
  '08172000': ['San Marcos River at Luling', 'LLGT2'],
  '08160400': ['Colorado River (TX) above La Grange', 'LGRT2'],
  '08073700': ['Buffalo Bayou at Piney Point Village', 'PPTT2'],
  '08074000': ['Buffalo Bayou at Shepherd Drive', 'BBST2'],
  '08076000': ['Greens Bayou at Houston', 'GBHT2'],
  '08076700': ['Ley Road', 'HCFCD-1620'],
  '08048000': ['West Fork Trinity River at Fort Worth', 'FWOT2'],
  '08375300': ['Rio Grande at Boquillas Crossing', 'BOQT2'],
  '05407468': ['Kickapoo River at Ontario', 'ONTW3'],
  '04060993': ['Brule River near Florence 4 NW', 'FLRW3'],
  '05394500': ['Prairie River  near Merrill', 'MRLW3'],
  '05425500': ['Rock River at Watertown', 'WATW3'],
  '05388250': ['Upper Iowa River at Dorchester', 'DCHI4'],
  '05416900': ['Maquoketa River at Manchester Hwy 20', 'MCHI4'],
  '05483600': ['Middle Raccoon River at Panora', 'PANI4'],
  '05544200': ['Mukwonago River at Mukwonago', 'MUKW3'],
  '05556500': ['Big Bureau Creek at Princeton', 'PINI2'],
  '05539000': ['Hickory Creek at Joliet', 'JHCI2'],
  '04121500': ['Muskegon River at Evart', 'EVRM4'],
  '04122500': ['Pere Marquette River near Scottville', 'SCTM4'],
  '04112500': ['Red Cedar River at East Lansing', 'ELNM4'],
  '04111379': ['Red Cedar River near Williamston', 'WMSM4'],
  '04173500': ['Mill Creek near Dexter', 'DEXM4'],
  '03082500': ['Youghiogheny River at Connellsville', 'CLLP1', 12],
  '03045000': ['Loyalhanna Creek at Kingston', 'KINP1', 17],
  '02054530': ['Roanoke River at Glenvar', 'GNVV2'],
  '02055000': ['Roanoke River at Roanoke', 'RONV2'],
  '02056000': ['Roanoke River at Niagara', 'NIAV2'],
  '03164000': ['New River at Galax', 'GAXV2', 9],
  '02080500': ['Roanoke River at Roanoke Rapids', 'RRDN7'],
  '02087183': ['Neuse River Below Falls Dam', 'NEUN7'],
  '01437500': ['Neversink River at Godeffroy', 'NEVN6'],
  '09211200': ['Green River (WY-UT-CO) below Fontenelle Dam', 'GBFW4'],
};

const byTrip = new Map<string, StageLimit[]>();
export const stageSites = new Set<string>();
for (const [siteId, stopFeet, aboveOnly, trips] of stations) {
  stageSites.add(siteId);
  for (const slug of trips) {
    // Lower Jacks Fork trips also check the upstream stations along their route.
    byTrip.set(slug, [{ siteId, stopFeet, aboveOnly }, ...(byTrip.get(slug) ?? [])]);
  }
}

export function reviewedLimits(slug?: string): readonly StageLimit[] {
  return (slug && byTrip.get(slug)) || [];
}

export function reviewedStages(slug?: string): readonly StageRule[] {
  return reviewedLimits(slug).map(({ siteId, stopFeet, aboveOnly }) => {
    const [name, id, flood] = stationInfo[siteId];
    // Some trips at Cedarburg only have a flood rule.
    const floodFeet = flood === stopFeet ? undefined : flood;
    const paddle = paddlingStage(siteId, stopFeet);
    if (Boolean(paddle) !== Boolean(floodFeet) || (floodFeet && stopFeet >= floodFeet)) {
      throw new Error('Review stage and flood sources at ' + siteId);
    }
    const source = paddle ?? stageSource(id);
    const limit = aboveOnly ? 'above ' + stopFeet + ' ft' : 'at ' + stopFeet + ' ft or higher';
    return {
      ...source, siteId, name, stopFeet, aboveOnly,
      flood: floodFeet ? { feet: floodFeet, ...floodSource(id) } : undefined,
      warning: 'Skip ' + limit + ' at ' + name + '. ' + source.warning,
    };
  });
}
