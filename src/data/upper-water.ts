import { floodSource, reviewedStages, upperStopLabel } from '@paddletoday/api-contract';
import type { River } from '../lib/types';

// Audit and station checks in docs/audits/upper-water-2026-12-22.csv.
// A maximum can be checked without implying a preferred range.
type Limit = [
  siteId: string, unit: 'ft' | 'cfs', high: number, source: 'guide-at' | 'guide-above' | 'flood-stage',
  label: string, note: string, url: string, slugs: string[],
];
const limits: Limit[] = [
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
for (const [siteId, , feet, lid, slugs] of floodStages) {
  const { label, warning, url } = floodSource(lid);
  limits.push([siteId, 'ft', feet, 'flood-stage', label, warning, url, slugs]);
}
for (const limit of limits) {
  const [, , , , , , , trips] = limit;
  for (const slug of trips) byTrip.set(slug, limit);
}

export function applyUpperWaterReview(route: River): River {
  const stages = reviewedStages(route.slug);
  const limit = byTrip.get(route.slug);
  if (!limit && !stages.length) return route;

  const { siteId, unit, provider } = route.gaugeSource;
  if (route.profile.tooHigh != null || route.profile.thresholdModel !== 'minimum-only' ||
      siteId !== (limit?.[0] ?? stages[0].siteId) || unit !== (limit?.[1] ?? 'cfs') ||
      provider !== (siteId === '229' ? 'mn_dnr' : 'usgs')) {
    throw new Error('Recheck upper water source for ' + route.slug);
  }
  if (limit) {
    const [, , tooHigh, upperLimitSource, label, note, sourceUrl] = limit;
    const value = upperStopLabel(upperLimitSource) + tooHigh.toLocaleString('en-US') + ' ' + unit;
    return {
      ...route,
      profile: { ...route.profile, tooHigh, upperLimitSource },
      evidenceNotes: [{ label, value: value + ' at ' + route.gaugeSource.siteName, note, sourceUrl }, ...route.evidenceNotes],
    };
  }
  return {
    ...route,
    evidenceNotes: [
      ...stages.map(({ label, stopFeet, name, warning, url }) => ({
        label, value: stopFeet + ' ft at ' + name, note: warning, sourceUrl: url,
      })),
      ...route.evidenceNotes,
    ],
  };
}
