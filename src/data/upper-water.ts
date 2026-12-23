import { floodSource, reviewedStages, upperStopLabel } from '@paddletoday/api-contract';
import type { River } from '../lib/types';

// Audit and station checks in docs/audits/upper-water-2026-12-22.csv.
// A maximum can be checked without implying a preferred range.
type Limit = [
  siteId: string, unit: 'ft' | 'cfs', high: number, source: 'guide-at' | 'guide-above' | 'aw-runnable' | 'flood-stage',
  label: string, note: string, url: string, slugs: string[],
];
export const navajoGuide = {
  label: 'New Mexico State Park Division, San Juan A, p. 62',
  url: 'https://static1.squarespace.com/static/5c5b8ca4b10f252423edffa4/t/60a599dda7a01358d9eb4450/1621465582718/New%2BMexico%2BWhitewater.pdf#page=66',
  note: 'The historic canoe and kayak guide flags particular danger above this flow between Navajo Dam and Blanco. Check releases separately. Diversions, fences and cables can require a portage well below this limit.',
};
const limits: Limit[] = [
  ['09355500', 'cfs', 2000, 'guide-above', navajoGuide.label, navajoGuide.note, navajoGuide.url, [
    'san-juan-river-navajo-dam-blanco',
    'san-juan-river-navajo-dam-vereda',
  ]],
  // Additional reach checks in docs/audits/paddling-limits-2026-12-22.csv
  ['02408540', 'cfs', 2000, 'aw-runnable',
    'American Whitewater runnable maximum', 'Applies to the Highway 280 to 231 leg. Use Rockford discharge, never a conversion from bridge markings. Check both the upstream shoals and downstream conditions.',
    'https://www.americanwhitewater.org/content/River/view/river-detail/2997/main', [
      'hatchet-creek-highway-280-highway-231',
      'hatchet-creek-highway-280-kings-bridge',
    ]],
  ['09502000', 'cfs', 2500, 'aw-runnable',
    'American Whitewater runnable maximum', 'Water Users to Granite Reef. Check dam releases, debris and the Verde inflow near Phon D Sutton. Fast water can start much earlier.',
    'https://www.americanwhitewater.org/content/River/view/river-detail/124/main', [
      'salt-river-water-users-goldfield',
      'salt-river-water-users-blue-point',
      'salt-river-blue-point-goldfield',
      'salt-river-goldfield-phon-d',
      'salt-river-blue-point-phon-d',
      'salt-river-phon-d-granite-reef',
      'salt-river-blue-point-granite-reef',
      'salt-river-water-users-phon-d',
      'salt-river-goldfield-granite-reef',
      'salt-river-water-users-granite-reef',
    ]],
  ['08329918', 'cfs', 1600, 'guide-at',
    'Adobe Whitewater Club', 'At Alameda the guide describes high water for experienced boaters from this point. Paddle Today stops here for these easy trips through Albuquerque.',
    'https://www.adobewhitewater.org/river-levels', [
      'rio-grande-calabacillas-central',
      'rio-grande-central-rio-bravo',
      'rio-grande-calabacillas-rio-bravo',
    ]],
  ['07346000', 'cfs', 3000, 'guide-at',
    'Canoeing in Texas', 'Paddle Today stops at the guide’s hazard level for Lake O’ the Pines to Caddo Lake at Ferrell’s Bridge Dam. Conditions can deteriorate before the expert maximum.',
    'https://www.noise.org/boyden/canoe/', [
      'big-cypress-bayou-lake-o-pines-spillway-jefferson',
    ]],
  ['05333500', 'cfs', 6000, 'guide-at',
    'Minnesota DNR, Danbury site 212', 'This is the upstream very high water threshold. Check local conditions and riverway alerts separately near Fox Landing and Highway 70.',
    'https://maps.dnr.state.mn.us/pat/river_levels/lib/river_level_sites.json', [
      'st-croix-river-fox-highway-70',
    ]],
  ['05470000', 'cfs', 600, 'guide-above',
    'Skunk River Paddlers via Story County', 'Local paddlers advise against canoe or kayak trips above this flow at West Riverside Road. Check snags and fast current even below this level.',
    'https://www.storycountyiowa.gov/DocumentCenter/View/13189/StoryCoWaterMonitoring2021Report', [
      'south-skunk-river-lekwa-sopers-mill',
      'south-skunk-river-sleepy-hollow-river-valley',
      'south-skunk-river-sopers-mill-peterson-park',
      'south-skunk-river-ames-13th-street',
    ]],
  ['07013000', 'cfs', 1000, 'guide-above',
    'Southwest Paddler, Meramec River', 'Use the Steelville maximum for this Meramec reach. Watch for fast rises and strainers even at lower flows.',
    'https://www.southwestpaddler.com/docs/meramec2.html', [
      'meramec-river-scotts-ford-riverview',
    ]],
  ['06482610', 'ft', 7, 'guide-above',
    'Midwest Paddler', 'The Split Rock Park guide warns of more demanding rapids above this reading at Corson. Paddle Today uses it as a stop for this moderate trip.',
    'https://midwestpaddler.wordpress.com/south-dakota/', [
      'split-rock-creek-split-rock-park-palisades',
    ]],
  ['07050500', 'ft', 6, 'guide-above',
    'Kings Crossing river guidance', 'Local guidance flags danger above this Berryville gauge level. Check conditions upstream at Rockhouse and Trigger Gap separately.',
    'https://www.kingscrossingrvparkandcampground.com/area-attractions-dining-shopping', [
      'kings-river-rockhouse-trigger-gap',
    ]],
  ['08175800', 'cfs', 2000, 'guide-at',
    'Canoeing in Texas', 'Paddle Today stops at the guide’s hazard level for Gonzales to Victoria at Cuero. Conditions can deteriorate before the expert maximum.',
    'https://www.noise.org/boyden/canoe/', [
      'guadalupe-river-fm766-sh72',
      'guadalupe-river-sh72-fm236',
      'guadalupe-river-fm766-fm236',
    ]],
  ['08171000', 'cfs', 1000, 'guide-at',
    'Canoeing in Texas', 'The Wimberley table reserves this level for experts and flags hazards from 700 cfs, below the 800 cfs whitewater floor. The entire trip requires skilled judgment and crossing checks.',
    'https://www.noise.org/boyden/canoe/', [
      'blanco-river-fischer-store-john-knox-ranch',
    ]],
  ['08172000', 'cfs', 1000, 'guide-at',
    'Canoeing in Texas', 'Paddle Today stops at the guide’s hazard level for the lower San Marcos at Luling. Conditions can deteriorate before the expert maximum.',
    'https://www.noise.org/boyden/canoe/', [
      'san-marcos-river-sh90-zedler-mill',
    ]],
  ['08158000', 'cfs', 3000, 'guide-at',
    'Canoeing in Texas', 'Paddle Today stops at the guide’s hazard level for the Austin to Columbus corridor at US 183. Conditions can deteriorate before the expert maximum.',
    'https://www.noise.org/boyden/canoe/', [
      'colorado-river-texas-river-school-fm973',
      'colorado-river-texas-river-school-little-webberville',
      'colorado-river-fm973-little-webberville',
      'colorado-river-little-webberville-big-webberville',
      'colorado-river-webberville-utley-bridge',
    ]],
  ['08048000', 'cfs', 2000, 'guide-above',
    'Texas Rivers Protection Association', 'Flow above 2,000 cfs at Fort Worth or Beach Street exceeds the West Fork guide maximum. Check each dam carry separately.',
    'https://txrivers.org/discover-texas-rivers/trinity-river/west-fork-trinity-river/', [
      'west-fork-trinity-river-panther-island-handley-ederville',
    ]],
  ['08147000', 'cfs', 2000, 'guide-at',
    'Canoeing in Texas', 'Paddle Today stops at the guide’s hazard level for the San Saba River confluence to Lake Buchanan at US 190. Conditions can deteriorate before the expert maximum.',
    'https://www.noise.org/boyden/canoe/', [
      'colorado-river-fm580-colorado-bend',
    ]],
  ['05331833', 'cfs', 650, 'guide-above',
    'National Park Service high water', 'The park marks higher flows at Leonards Bridge as high water. Check releases and alerts for this upper Namekagon trip.',
    'https://www.nps.gov/sacn/planyourvisit/current-conditions.htm', [
      'namekagon-river-namekagon-dam-hwy-63',
    ]],
  ['03081000', 'ft', 3.5, 'guide-above',
    'Western Pennsylvania Canoeing Guide', 'The historic canoeing table lists this upper stage for the Middle Yough to Ohiopyle. The guide cautions that channels change. Verify current conditions locally.',
    'https://canoedraft.shaw-weil.com/gauge/', [
      'youghiogheny-river-middle-ramcat-ohiopyle',
    ]],
  ['02054530', 'cfs', 3000, 'aw-runnable',
    'American Whitewater runnable maximum', 'Only for the Green Hill Park to Route 419 corridor at Glenvar. Scout obstructions, current and take-outs.',
    'https://www.americanwhitewater.org/content/River/view/river-detail/5079/main', [
      'roanoke-river-green-hill-west-riverside',
      'roanoke-river-west-riverside-cardinal',
      'roanoke-river-cardinal-eddy',
      'roanoke-river-eddy-salem-rotary',
    ]],
  ['02056000', 'cfs', 2000, 'aw-runnable',
    'American Whitewater runnable maximum', 'Roanoke Gorge from the Parkway to Rutrough Road. Check releases and the first rapids before launching.',
    'https://www.americanwhitewater.org/content/River/view/river-detail/5115/main', [
      'roanoke-river-niagara-explore-park',
    ]],
  ['13135000', 'cfs', 10000, 'guide-at',
    'How’s Your River', 'Landslide Rapid is upstream of Bliss Bridge and can reach Class IV. Paddle Today stops at the end of the guide’s lower-flow Class II–III description.',
    'https://www.howsyourriver.com/runs/g-lower-salmon-falls-dam-to-bliss-reservoir-snake-id', [
      'snake-river-lower-salmon-falls-bliss',
    ]],
  ['01197500', 'cfs', 1000, 'guide-at',
    'Housatonic Valley Association', 'The guide calls for extreme caution here. Paddle Today treats that warning as a stop for these flatwater trips.',
    'https://hvatoday.org/wp-content/uploads/2023/09/PaddleGuideBerkshire_2023UPDATES.pdf', [
      'housatonic-river-park-street-glendale-dam',
      'housatonic-river-below-glendale-rising-pond',
      'housatonic-river-division-brookside',
    ]],
  ['229', 'ft', 6.3, 'guide-at',
    'Minnesota DNR', 'Minnesota DNR site 229 rates this level very high and advises against paddling. Check conditions at the access even below this mark.',
    'https://maps.dnr.state.mn.us/pat/river_levels/lib/river_level_sites.json', [
      'snake-river-county-road-9-snake-bit',
    ]],
  ['05383950', 'ft', 11.5, 'guide-at',
    'Minnesota DNR', 'Minnesota DNR site 201 rates this level very high and advises against paddling. Check conditions at the access even below this mark.',
    'https://maps.dnr.state.mn.us/pat/river_levels/lib/river_level_sites.json', [
      'root-river-parsley-moens',
    ]],
  ['05340500', 'cfs', 11000, 'guide-at',
    'Minnesota DNR', 'Minnesota DNR site 236 rates this level very high and advises against paddling. Check conditions at the access even below this mark.',
    'https://maps.dnr.state.mn.us/pat/river_levels/lib/river_level_sites.json', [
      'st-croix-river-interstate-osceola',
    ]],
  ['04073365', 'cfs', 1000, 'guide-at',
    'Wisconsin River Trips estimate', 'The Princeton Locks guide suggests skipping at this flow. Check the dam and portage before launching.',
    'https://www.wisconsinrivertrips.com/segments/fox-river/princeton-locks', [
      'fox-river-princeton-locks-city-landing',
    ]],
  ['05405000', 'cfs', 1501, 'guide-at',
    'Wisconsin River Trips estimate', 'The guide considers this level likely too high. It also warns of significant risk from 1,001 cfs. Scout and check local conditions first.',
    'https://www.wisconsinrivertrips.com/segments/baraboo-river/baraboo-rapids', [
      'baraboo-river-haskins-glenville',
    ]],
  ['05405000', 'cfs', 1501, 'guide-at',
    'Wisconsin River Trips estimate', 'The guide considers this level likely too high. It also warns of significant risk from 1,001 cfs. Scout and check local conditions first.',
    'https://www.wisconsinrivertrips.com/segments/baraboo-river/giese-park', [
      'baraboo-river-giese-haskins',
    ]],
  ['05426000', 'cfs', 1401, 'guide-at',
    'Wisconsin River Trips estimate', 'The guide flags possible excessive flow at the downstream Milford gauge. Conditions upstream can differ.',
    'https://www.wisconsinrivertrips.com/segments/crawfish-river/goat-island', [
      'crawfish-river-county-i-county-g',
    ]],
  ['05430500', 'cfs', 1800, 'guide-above',
    'Wisconsin River Trips estimate', 'The guide reserves faster water for experienced paddlers. Stop earlier for a rise, strong bridge current or local restrictions.',
    'https://www.wisconsinrivertrips.com/segments/rock-river/janesville', [
      'rock-river-centerway-afton',
    ]],
  ['10194200', 'cfs', 600, 'guide-above',
    'RiverBrain', 'Published maximum for this run above the diversions. Check hazards and access before launching.',
    'https://www.riverbrain.com/runs/139', [
      'clear-creek-fish-creek-confluence-clear-creek-road',
    ]],
  ['08188500', 'cfs', 2000, 'guide-above',
    'Texas Rivers Protection Association', 'Published maximum at Goliad. Treat rising water and flows near the maximum as hazardous.',
    'https://txrivers.org/discover-texas-rivers/san-antonio-river/', [
      'san-antonio-river-riverdale-goliad-state-park',
    ]],
  ['08149900', 'cfs', 5000, 'guide-above',
    'Texas Rivers Protection Association', 'River-wide maximum at Flat Rock Lane. Crossings, strainers and park restrictions can require stopping much earlier.',
    'https://txrivers.org/discover-texas-rivers/south-llano/', [
      'south-llano-river-cupgrass-state-park',
      'south-llano-river-state-park-flatrock-lane',
      'south-llano-river-flatrock-lane-junction-city-park',
      'south-llano-river-state-park-junction-city-park',
      'south-llano-river-cupgrass-junction-city-park',
    ]],
  ['08159200', 'cfs', 3000, 'guide-at',
    'Bastrop River Co.', 'El Camino Real guidance warns of logjams and fast water. Check local conditions even below this level.',
    'https://apps.mycitybikes.org/usa-tx/bastrop/water-trails-map-3.php', [
      'colorado-river-fishermans-park-lost-pines',
    ]],
];

const floodStages: [siteId: string, name: string, feet: number, lid: string, slugs: string[]][] = [
  ['02173500', 'N. Fork Edisto River at Orangeburg', 8, 'ORBS1', [
    'north-fork-edisto-baughmans-orangeburg',
  ]],
  ['01119500', 'Willimantic River at Coventry', 8, 'CVTC3', [
    'willimantic-river-river-park-eagleville-lake',
    'willimantic-river-eagleville-route-66',
    'willimantic-river-commuter-route-66',
  ]],
  ['03575100', 'Flint River (AL) at Brownsboro', 17, 'BSBA1', [
    'flint-river-ryland-talado',
    'flint-river-talado-little-cove',
    'flint-river-little-cove-hays',
    'flint-river-ryland-little-cove',
  ]],
  ['05544475', 'Fox River at Rochester', 6, 'RSRW3', [
    'fox-river-waterford-burlington',
  ]],
  ['05421740', 'Wapsipinicon River at Anamosa Shaw Rd', 14.5, 'ANSI4', [
    'wapsipinicon-river-state-park-newport-mills',
  ]],
  ['04064500', 'Pine River (WI) near Florence', 7, 'BRKW3', [
    'pine-river-county-n-wepco-5',
  ]],
  ['06481500', 'Skunk Creek at Sioux Falls', 11.5, 'SIFS2', [
    'skunk-creek-legacy-park-farm-field',
  ]],
  ['01567000', 'Juniata River at Newport', 22, 'NPTP1', [
    'juniata-river-greenwood-amity-hall',
    'juniata-river-millerstown-amity-hall',
  ]],
  ['01570000', 'Conodoguinet Creek near Hogestown', 8, 'HGSP1', [
    'conodoguinet-creek-willow-mill-vincent-difilippo',
    'conodoguinet-creek-willow-mill-good-hope',
    'conodoguinet-creek-vincent-difilippo-good-hope',
    'conodoguinet-creek-vincent-difilippo-acri-meadow',
    'conodoguinet-creek-good-hope-acri-meadow',
    'conodoguinet-creek-willow-mill-acri-meadow',
  ]],
  ['03354000', 'White River (IN) near Centerton', 12, 'CNTI3', [
    'west-fork-white-river-henderson-ford-paragon',
  ]],
  ['05587498', 'Mississippi River at Alton', 21, 'ALOI2', [
    'mississippi-river-piasa-harbor-alton-riverfront',
  ]],
  ['04102500', 'Paw Paw River at Riverside', 11, 'RIVM4', [
    'paw-paw-river-riverside-graham-avenue',
  ]],
  ['03081000', 'Youghiogheny River at Confluence', 12, 'CNFP1', [
    'youghiogheny-river-middle-ramcat-ohiopyle',
  ]],
  ['02024000', 'Maury River near Buena Vista', 17, 'BVSV2', [
    'maury-river-glen-maury-locher',
  ]],
  ['02062500', 'Roanoke River at Brookneal', 23, 'BROV2', [
    'staunton-river-long-island-brookneal',
  ]],
  ['01317000', 'Schroon River at Riverbank', 7, 'RVRN6', [
    'schroon-river-starbuckville-riverbank',
  ]],
];

const byTrip = new Map<string, Limit>();
for (const limit of limits) {
  for (const slug of limit[7]) {
    if (byTrip.has(slug)) throw new Error('Duplicate paddling limit for ' + slug);
    byTrip.set(slug, limit);
  }
}

const primaryFlood = new Map<string, Limit>();
for (const [siteId, , feet, lid, slugs] of floodStages) {
  const { label, warning, url } = floodSource(lid);
  for (const slug of slugs) {
    const guide = byTrip.get(slug);
    if (guide && (guide[0] !== siteId || guide[1] !== 'ft' || guide[2] >= feet)) {
      throw new Error('Paddling limit must precede flood stage for ' + slug);
    }
    primaryFlood.set(slug, [siteId, 'ft', feet, 'flood-stage', label, warning, url, slugs]);
  }
}

export function applyUpperWaterReview(route: River): River {
  const stages = reviewedStages(route.slug);
  const primary = [byTrip.get(route.slug), primaryFlood.get(route.slug)].filter((l): l is Limit => !!l);
  const limit = primary[0];
  if (!limit && !stages.length) return route;

  const { siteId, unit, provider, siteName } = route.gaugeSource;
  if (route.profile.tooHigh != null || route.profile.thresholdModel !== 'minimum-only' ||
      (limit && (siteId !== limit[0] || unit !== limit[1])) ||
      (stages.length && (siteId !== stages[0].siteId || unit !== 'cfs')) ||
      provider !== (siteId === '229' ? 'mn_dnr' : 'usgs')) {
    throw new Error('Recheck upper water source for ' + route.slug);
  }
  // A primary discharge limit and an independent stage check can both apply.
  // For limits in the same unit, the earlier stop also covers the flood level.
  return {
    ...route,
    profile: limit ? { ...route.profile, tooHigh: limit[2], upperLimitSource: limit[3] } : route.profile,
    evidenceNotes: [
      ...primary.map(([, , high, source, label, note, sourceUrl]) => ({
        label, note, sourceUrl,
        value: upperStopLabel(source) + high.toLocaleString('en-US') + ' ' + unit + ' at ' + siteName,
      })),
      ...stages.flatMap(({ label, stopFeet, name, warning, url, flood }) => [
        { label, value: stopFeet + ' ft at ' + name, note: warning, sourceUrl: url },
        ...(flood ? [{ label: flood.label, value: flood.feet + ' ft at ' + name, note: flood.warning, sourceUrl: flood.url }] : []),
      ]),
      ...route.evidenceNotes,
    ],
  };
}
