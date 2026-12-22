// Explicit reach memberships from docs/audits/upper-water-2026-12-22.csv.
// These are USGS 00065 stops, independent of the route's 00060 minimum.
export interface StageRule {
  siteId: string;
  name: string;
  stopFeet: number;
  url: string;
  label: string;
  warning: string;
}

type Station = [siteId: string, name: string, feet: number, authorityOrNwsId: string, trips: string[]];

const stations: Station[] = [
  ['02423380', 'Cahaba River near Mountain Brook', 20, 'MTBA1', [
    'cahaba-river-moon-grants-mill',
  ]],
  ['10350000', 'Truckee River at Vista', 17, 'VISN2', [
    'truckee-river-lockwood-usa-parkway',
  ]],
  ['01081500', 'Merrimack River at Franklin Jct.', 16, 'FRJN3', [
    'merrimack-river-franklin-boscawen',
    'merrimack-river-boscawen-sewalls-falls',
    'merrimack-river-boscawen-everett-arena',
    'merrimack-river-franklin-sewalls-falls',
    'merrimack-river-franklin-everett-arena',
  ]],
  ['08279500', 'Rio Grande at Embudo', 10, 'EMBN5', [
    'rio-grande-county-line-embudo-gauge',
  ]],
  ['09355500', 'San Juan River near Archuleta', 7, 'ARCN5', [
    'san-juan-river-navajo-dam-blanco',
    'san-juan-river-navajo-dam-vereda',
  ]],
  ['09365000', 'San Juan River at Farmington', 8.5, 'FRMN5', [
    'san-juan-river-vereda-among-waters',
    'san-juan-river-navajo-dam-among-waters',
    'san-juan-river-blanco-among-waters',
    'san-juan-river-among-waters-westland-park',
    'san-juan-river-westland-lions-park',
    'san-juan-river-among-waters-lions-park',
    'san-juan-river-vereda-westland-park',
  ]],
  ['04293000', 'Missisquoi River at North Troy', 9, 'NTYV1', [
    'missisquoi-river-lowell-river-road',
    'missisquoi-river-lane-river-road',
  ]],
  ['09073400', 'Roaring Fork River near Aspen', 5, 'APNC2', [
    'roaring-fork-south-gate-north-star',
  ]],
  ['06752260', 'Cache La Poudre River (CO) at Fort Collins', 10, 'POUC2', [
    'cache-la-poudre-fort-collins-shields-legacy',
  ]],
  ['07346000', 'Big Cypress Creek above Jefferson', 20, 'JFET2', [
    'big-cypress-bayou-lake-o-pines-spillway-jefferson',
  ]],
  ['05474000', 'Skunk River at Augusta', 15, 'AGSI4', [
    'skunk-river-cottonwood-sycamore',
  ]],
  ['05471500', 'South Skunk River near Oskaloosa', 24.5, 'OOAI4', [
    'south-skunk-river-glendale-rose-hill',
  ]],
  ['05385000', 'Houston', 7, 'DNR', [
    'root-river-rushford-houston',
  ]],
  ['05454500', 'Iowa River at Iowa City', 23.5, 'IOWI4', [
    'iowa-river-sturgis-ferry-hills-access',
  ]],
  ['05543830', 'Fox River at Waukesha', 6, 'WKEW3', [
    'fox-river-frame-park-greenway-waukesha',
  ]],
  ['04073500', 'Fox River (North) at Berlin', 13, 'BERW3', [
    'fox-river-landing-road-riverside-berlin',
  ]],
  ['05387500', 'Upper Iowa River at Decorah', 12, 'DEHI4', [
    'upper-iowa-river-trout-run-lower-dam',
  ]],
  ['05355024', 'Cannon River at Northfield', 897, 'NRFM5', [
    'cannon-river-faribault-dundas',
  ]],
  ['04086600', 'Milwaukee River near Cedarburg', 11, 'CEDW3', [
    'milwaukee-river-lime-kiln-village-park',
    'milwaukee-river-waubedonia-veterans',
  ]],
  ['05382325', 'La Crosse River at Sparta', 8.5, 'SPAW3', [
    'la-crosse-river-fishermans-hammer',
  ]],
  ['05412020', 'Turkey River at Elkader', 12, 'EKDI4', [
    'turkey-river-big-spring-elkader',
    'turkey-river-gilbertson-elkader',
  ]],
  ['05412500', 'Turkey River at Garber', 17, 'GRBI4', [
    'turkey-river-motor-mill-garber',
    'turkey-river-elkader-garber',
  ]],
  ['07064533', 'Akers', 4, 'NPS', [
    'current-river-cedar-grove-pulltite',
    'current-river-cedar-grove-akers',
    'current-river-akers-ferry-pulltite',
  ]],
  ['07065200', 'Highway 17 (Buck Hollow)', 4, 'NPS', [
    'jacks-fork-river-buck-hollow-rymers',
    'jacks-fork-river-highway-17-blue-spring',
    'jacks-fork-river-highway-17-bay-creek',
    'jacks-fork-river-blue-spring-rymers',
    'jacks-fork-river-blue-spring-bay-creek',
    'jacks-fork-river-rymers-bay-creek',
    'jacks-fork-river-highway-17-alley-spring',
    'jacks-fork-river-highway-17-chilton',
  ]],
  ['07065495', 'Alley Spring', 5.4, 'NPS', [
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
  ['07066000', 'Eminence', 6.4, 'NPS', [
    'jacks-fork-river-bay-creek-chilton',
    'jacks-fork-river-highway-17-chilton',
    'jacks-fork-river-blue-spring-chilton',
    'jacks-fork-river-rymers-chilton',
    'jacks-fork-river-alley-spring-chilton',
  ]],
  ['07067000', 'Van Buren Bridge', 5, 'NPS', [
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
  ['07071500', 'Eleven Point River near Bardley', 10, 'EPGM7', [
    'eleven-point-river-cane-bluff-riverton',
    'eleven-point-river-greer-crossing-riverton',
    'eleven-point-river-turner-mill-south-riverton',
    'eleven-point-river-whitten-riverton',
    'eleven-point-river-riverton-narrows',
  ]],
  ['07013000', 'Meramec River near Steelville', 12, 'SEEM7', [
    'meramec-river-scotts-ford-riverview',
  ]],
  ['07058000', 'Bryant Creek near Tecumseh', 16, 'TBCM7', [
    'bryant-creek-sycamore-warren-bridge',
    'bryant-creek-warren-flo-cook',
  ]],
  ['06930000', 'Big Piney near Edgar Springs', 8.5, 'PINM7', [
    'big-piney-river-slabtown-ross',
  ]],
  ['07050700', 'James River (MO) near Springfield', 12, 'SGFM7', [
    'james-river-joe-crighton-lake-springfield',
  ]],
  ['07052250', 'James River (MO) near Boaz', 10, 'JAMM7', [
    'james-river-delaware-town-shelvin-rock',
  ]],
  ['07052500', 'James River (MO) at Galena', 15, 'GLNM7', [
    'james-river-hl-kerr-ralph-cox',
  ]],
  ['06934000', 'Gasconade River near Rich Fountain', 20, 'RIFM7', [
    'gasconade-river-rollins-ferry-pointers-creek',
  ]],
  ['07187000', 'Shoal Creek (MO) near Joplin', 11.5, 'JOPM7', [
    'shoal-creek-tipton-ford-wildcat',
  ]],
  ['06431500', 'Spearfish Creek at Spearfish', 10, 'SFHS2', [
    'spearfish-creek-city-park-jorgensen',
  ]],
  ['04151500', 'Cass River at Frankenmuth', 17, 'FRNM4', [
    'cass-river-tuscola-frankenmuth',
  ]],
  ['09180500', 'Colorado River near Cisco', 19, 'CLRU1', [
    'colorado-river-hittle-bottom-takeout-beach',
  ]],
  ['09234500', 'Green River near Greendale', 15.4, 'GRZU1', [
    'green-river-flaming-gorge-dam-little-hole',
  ]],
  ['03314000', 'Drakes Creek near Alvaton', 24, 'ALVK2', [
    'drakes-creek-romanza-johnson-phil-moore',
  ]],
  ['03567500', 'S. Chickamauga Creek near Chickamauga', 18, 'CHKT1', [
    'south-chickamauga-creek-shallowford-sterchi',
  ]],
  ['03334000', 'Wildcat Creek (IN) at Owasco', 9, 'OWCI3', [
    'wildcat-creek-knop-lake-mis-so-lah',
  ]],
  ['06793000', 'Loup River near Genoa', 10.5, 'GELN1', [
    'loup-river-george-syas-monroe',
  ]],
  ['08175800', 'Guadalupe River near Cuero', 24, 'CUET2', [
    'guadalupe-river-fm766-sh72',
    'guadalupe-river-sh72-fm236',
    'guadalupe-river-fm766-fm236',
  ]],
  ['08181800', 'San Antonio River at Elmendorf', 35, 'ELMT2', [
    'san-antonio-river-river-crossing-helton',
    'san-antonio-river-cr125-helton-nature-park',
  ]],
  ['08172000', 'San Marcos River at Luling', 20, 'LLGT2', [
    'san-marcos-river-sh90-zedler-mill',
  ]],
  ['08160400', 'Colorado River (TX) above La Grange', 26, 'LGRT2', [
    'colorado-river-plum-park-buffalo-trail',
  ]],
  ['08073700', 'Buffalo Bayou at Piney Point Village', 52, 'PPTT2', [
    'buffalo-bayou-west-sam-houston-woodway',
  ]],
  ['08074000', 'Buffalo Bayou at Shepherd Drive', 28, 'BBST2', [
    'buffalo-bayou-woodway-sabine-street',
    'buffalo-bayou-sabine-street-allens-landing',
  ]],
  ['08048000', 'West Fork Trinity River at Fort Worth', 8, 'FWOT2', [
    'west-fork-trinity-river-white-settlement-panther-island',
    'west-fork-trinity-river-panther-island-handley-ederville',
  ]],
  ['08375300', 'Rio Grande at Boquillas Crossing', 13, 'BOQT2', [
    'rio-grande-gravel-pit-rio-grande-village',
  ]],
  ['05407468', 'Kickapoo River at Ontario', 16, 'ONTW3', [
    'kickapoo-river-highway-131-ontario',
  ]],
  ['04060993', 'Brule River near Florence 4 NW', 9, 'FLRW3', [
    'brule-river-forest-road-2150-flowage',
  ]],
  ['05394500', 'Prairie River  near Merrill', 7, 'MRLW3', [
    'prairie-river-county-j-county-c',
  ]],
  ['05425500', 'Rock River at Watertown', 5.5, 'WATW3', [
    'rock-river-willow-street-johnson-creek',
  ]],
  ['05388250', 'Upper Iowa River at Dorchester', 14, 'DCHI4', [
    'upper-iowa-river-iverson-bridge-kumpf',
  ]],
  ['05416900', 'Maquoketa River at Manchester Hwy 20', 14, 'MCHI4', [
    'maquoketa-river-quaker-mill-baileys-ford',
  ]],
  ['05483600', 'Middle Raccoon River at Panora', 11, 'PANI4', [
    'middle-raccoon-river-lenon-mill-p28',
    'middle-raccoon-river-p28-cowles',
  ]],
  ['05544200', 'Mukwonago River at Mukwonago', 5, 'MUKW3', [
    'mukwonago-river-rainbow-springs-beulah-road',
  ]],
  ['05556500', 'Big Bureau Creek at Princeton', 14, 'PINI2', [
    'big-bureau-creek-red-covered-bridge-county-road-1150',
  ]],
  ['05539000', 'Hickory Creek at Joliet', 16.5, 'JHCI2', [
    'hickory-creek-pilcher-park-south-joliet-street',
  ]],
  ['04121500', 'Muskegon River at Evart', 12, 'EVRM4', [
    'muskegon-river-crawford-park-evart',
  ]],
  ['04122500', 'Pere Marquette River near Scottville', 5.5, 'SCTM4', [
    'pere-marquette-river-custer-scottville',
  ]],
  ['04112500', 'Red Cedar River at East Lansing', 7, 'ELNM4', [
    'red-cedar-river-roadside-msu',
  ]],
  ['04111379', 'Red Cedar River near Williamston', 9, 'WMSM4', [
    'red-cedar-river-mccormick-roadside',
  ]],
  ['04173500', 'Mill Creek near Dexter', 12, 'DEXM4', [
    'mill-creek-dexter-park-and-play',
  ]],
  ['03082500', 'Youghiogheny River at Connellsville', 12, 'CLLP1', [
    'youghiogheny-river-connellsville-dawson',
  ]],
  ['03045000', 'Loyalhanna Creek at Kingston', 17, 'KINP1', [
    'loyalhanna-creek-ligonier-nature-trail-kingston',
  ]],
  ['02054530', 'Roanoke River at Glenvar', 9, 'GNVV2', [
    'roanoke-river-eastern-montgomery-wayside',
    'roanoke-river-wayside-green-hill',
    'roanoke-river-green-hill-west-riverside',
    'roanoke-river-west-riverside-cardinal',
    'roanoke-river-cardinal-eddy',
    'roanoke-river-eddy-salem-rotary',
  ]],
  ['02055000', 'Roanoke River at Roanoke', 10, 'RONV2', [
    'roanoke-river-salem-rotary-wasena',
  ]],
  ['02056000', 'Roanoke River at Niagara', 13, 'NIAV2', [
    'roanoke-river-niagara-explore-park',
  ]],
  ['03164000', 'New River at Galax', 9, 'GAXV2', [
    'new-river-independence-baywood',
  ]],
  ['02080500', 'Roanoke River at Roanoke Rapids', 9, 'RRDN7', [
    'roanoke-river-gaston-weldon-outtake',
  ]],
  ['02087183', 'Neuse River Below Falls Dam', 6, 'NEUN7', [
    'neuse-river-falls-dam-thornton',
  ]],
  ['01437500', 'Neversink River at Godeffroy', 10, 'NEVN6', [
    'neversink-river-oakland-valley-us-209',
  ]],
  ['09211200', 'Green River (WY-UT-CO) below Fontenelle Dam', 16.5, 'GBFW4', [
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

const byTrip = new Map<string, StageRule[]>();
export const stageSites = new Set<string>();
for (const [siteId, name, stopFeet, id, trips] of stations) {
  stageSites.add(siteId);
  const source = stageSource(id);
  const rule = { ...source, siteId, name, stopFeet,
    warning: 'Skip at ' + stopFeet + ' ft or higher at ' + name + '. ' + source.warning };
  for (const slug of trips) {
    // Lower Jacks Fork trips also check the upstream stations along their route.
    byTrip.set(slug, [rule, ...(byTrip.get(slug) ?? [])]);
  }
}

export function reviewedStages(slug?: string): readonly StageRule[] {
  return (slug && byTrip.get(slug)) || [];
}
