import type { River, SourceLink } from '../../lib/types';
import { monthsInRange } from '../route-season';

const imagery = 'https://kyraster.ky.gov/arcgis/rest/services/ImageServices/Ky_KYAPED_Phase3_3IN_WGS84WM/ImageServer';
const site = (asid: number) => 'https://app.fw.ky.gov/fisheries/AccessSiteDetail.aspx?asid=' + asid;

function ramp(asid: number, id: string, name: string, latitude: number, longitude: number, note: string) {
  return { asid, point: { id, name, latitude, longitude }, note };
}

interface GreenTrip {
  id: string;
  region: string;
  launch: ReturnType<typeof ramp>;
  landing: ReturnType<typeof ramp>;
  miles: number;
  time: string;
  station: string;
  stationName: string;
  aliases?: string[];
  seasonMonths?: number[];
  rainfallSensitivity?: 'medium' | 'high';
  guide: SourceLink;
  support: SourceLink;
  evidence: string;
  summary: string;
  shuttle: string;
  accessCheck: string;
  difficulty: 'moderate' | 'hard';
  hazards: NonNullable<River['safetyProfile']>['hazards'];
  watchFor: string[];
}

type TripLevels = { low: number; high: number } | { proxy: string };

function greenTrip(t: GreenTrip & TripLevels): River {
  const { id, region, launch, landing, miles, station, stationName, guide, summary, watchFor } = t;
  const putIn = launch.point;
  const takeOut = landing.point;
  const detailUrl = 'https://waterdata.usgs.gov/monitoring-location/USGS-' + station + '/';
  const range = 'proxy' in t ? undefined : t.low + '–' + t.high + ' ft';
  const statusText = 'proxy' in t
    ? 'Planning only. ' + t.proxy + ' No local paddling range has been verified.'
    : 'Kentucky rates ' + range + ' at ' + stationName + ' as good for boating and fishing. Check the trend and the landing before launching. This range does not guarantee safe passage.';
  return {
    id, slug: id, riverId: 'green-river-kentucky', name: 'Green River', state: 'Kentucky', region,
    reach: putIn.name + ' to ' + takeOut.name,
    aliases: ['Green River ' + region, 'Green River ' + putIn.name + ' to ' + takeOut.name, ...(t.aliases ?? [])],
    latitude: putIn.latitude, longitude: putIn.longitude, putIn, takeOut,
    accessPoints: [
      { ...putIn, mileFromStart: 0, segmentKind: 'transition', note: launch.note },
      { ...takeOut, mileFromStart: miles, segmentKind: 'transition', note: landing.note },
    ],
    routeType: 'recreational', scoreEligibility: 'proxy' in t ? 'planning' : 'scored', summary, statusText,
    gaugeSource: {
      id: 'usgs-' + station, siteId: station, siteName: stationName, provider: 'usgs',
      metric: 'gage_height_ft', unit: 'ft', kind: 'proxy' in t ? 'proxy' : 'direct', detailUrl,
    },
    profile: {
      ...('proxy' in t ? {
        thresholdModel: 'minimum-only' as const, thresholdSource: guide, thresholdSourceStrength: 'derived' as const,
      } : {
        thresholdModel: 'two-sided' as const, tooLow: t.low, idealMin: t.low, idealMax: t.high, tooHigh: t.high,
        thresholdSource: guide, thresholdSourceStrength: 'official' as const,
      }),
      rainfallSensitivity: t.rainfallSensitivity ?? 'high',
      seasonMonths: t.seasonMonths ?? monthsInRange(4, 10),
      seasonNotes: 'Look for steady water and enough daylight for the full shuttle. Spring runoff can hide wood and summer lows can expose rocks.',
      difficulty: t.difficulty, difficultyNotes: watchFor[0], requiredAccessCheck: t.accessCheck,
      confidenceNotes: 'proxy' in t ? statusText : 'Paddle Today uses the local Kentucky Fish and Wildlife boating range for this reach. Check the water at both ramps because stage at one station cannot show local debris or bank conditions.',
    },
    safetyProfile: {
      riskLevel: t.difficulty === 'hard' ? 'advanced' : 'caution', reviewStatus: 'reviewed',
      hazards: ['strainers', 'fast_rise', 'cold_water', 'private_banks', 'low_water',
        ...t.hazards],
      safetyNotes: [...watchFor, 'Wear a fitted PFD and dress for immersion. Stay off private banks and skip the trip if the river is rising quickly.'],
    },
    logistics: {
      distanceLabel: 'About ' + miles + ' mi', estimatedPaddleTime: t.time, shuttle: t.shuttle, summary,
      permits: 'Kentucky lists both ramps as free. Check posted access rules, closures and Kentucky boating requirements before leaving a vehicle.',
      camping: 'Plan a day shuttle. No established on-route camping verified.', campingClassification: 'none',
      accessCaveats: [launch.note, landing.note], watchFor,
    },
    evidenceNotes: [
      { label: 'Route and distance', value: miles + ' miles', note: t.evidence, sourceUrl: guide.url },
      ...(range ? [{ label: 'Official level band', value: range, note: statusText, sourceUrl: guide.url }] : []),
      { label: 'Gauge relationship', value: 'USGS ' + station, note: 'proxy' in t ? t.proxy : stationName, sourceUrl: detailUrl },
      { label: 'Put-in access', value: putIn.name, note: launch.note, sourceUrl: site(launch.asid) },
      { label: 'Take-out access', value: takeOut.name, note: landing.note, sourceUrl: site(landing.asid) },
      { label: 'Access and safety review', value: '2026-12-29', note: t.accessCheck, sourceUrl: t.support.url },
    ],
    sourceLinks: [
      guide, t.support,
      { label: 'Kentucky Fish and Wildlife · ' + putIn.name, url: site(launch.asid), provider: 'local' },
      { label: 'Kentucky Fish and Wildlife · ' + takeOut.name, url: site(landing.asid), provider: 'local' },
      { label: 'KyFromAbove · aerial ramp locations', url: imagery, provider: 'local' },
      { label: 'USGS ' + station + ' · ' + stationName, url: detailUrl, provider: 'usgs' },
    ],
  };
}

const morgantown = ramp(77, 'morgantown-ramp', 'Morgantown Ramp', 37.243017, -86.688097,
  'Launch at the multi-lane ramp off KY 79 on the town side of the bridge. The trail guide calls this Old River Road. Leave space for trailers in the unpaved lot.');
const cromwell = ramp(474, 'cromwell-old-ferry', 'Cromwell Old Ferry', 37.323254, -86.773063,
  'Use the old ferry approach at the end of KY 403 on river right. Trees screen the single lane from the water. Park off the ramp in the unpaved area.');
const highview = ramp(808, 'highview-hill-ramp', 'Highview Hill Ramp', 37.326638, -86.818287,
  'Barnes Road leads to a paved lot on river right. Find the narrow launch at the upstream end of the lot. Leave the single lane open for trailers.');
const reeds = ramp(78, 'reeds-ferry', 'Reed’s Ferry', 37.260265, -86.775208,
  'Use the KY 269 landing on river left on the Logansport side. Check with the ferry operator before setting the shuttle. Use the unpaved parking area clear of the vehicle queue.');
const rochester = {
  station: '03315850', stationName: 'Green River at Rochester, KY',
  proxy: 'Rochester measures stage farther downstream near the dam. Its trend provides context for this pool, but water depth and current at the ramps can differ.',
};
const trail = (slug: string): SourceLink => ({
  label: 'Cave Country Trails · Green River itinerary', url: 'https://cavecountrytrails.com/trails/' + slug + '/', provider: 'local',
});
const lowerAccess: SourceLink = {
  label: 'Kentucky Fish and Wildlife · Lower Green River access', url: 'https://app.fw.ky.gov/fisheries/waterbodydetail.aspx?wid=341', provider: 'local',
};

export const greenRiverDownstream = [
  greenTrip({
    id: 'green-river-greensburg-city-ramp-glenview-road', region: 'Greensburg / Green County',
    aliases: ['Green River - Greensburg to Glenview', 'Upper Green Greensburg to Glenview', 'Glenview Road Carrydown'],
    launch: ramp(220, 'greensburg-city-ramp', 'Greensburg City Ramp', 37.258134, -85.505886,
      'Launch at the concrete ramp in Greensburg City Park. The small paved lot can fill early.'),
    landing: ramp(1080, 'glenview-road-carrydown', 'Glenview Ford (Glenview Road Carrydown)', 37.291124, -85.591311,
      'Land on river left where Glenview Road reaches the water. Carry up to the grassy parking area and stay on the road between the private banks.'),
    miles: 13.7, time: 'About 4–6.5 hours plus extra time in low water', difficulty: 'moderate',
    seasonMonths: monthsInRange(3, 11), rainfallSensitivity: 'medium',
    station: '03306500', stationName: 'Green River at Greensburg, KY', low: 1, high: 1.75,
    guide: { label: 'KDFWR · Pool 6 mileage and Greensburg levels', url: 'https://fw.ky.gov/Fish/Pages/Pool-6-%E2%80%93-Green-River.aspx', provider: 'local' },
    support: { label: 'KDFWR · Russell Creek and its confluence with the Green', url: 'https://fw.ky.gov/Fish/Pages/Russell_Creek.aspx', provider: 'local' },
    evidence: 'Kentucky lists 13.7 miles from Greensburg City Ramp to Glenview Ford. The mapped channel agrees.',
    summary: 'Paddle downstream from Greensburg past the mouth of Russell Creek. Save time for the carry up Glenview Road, where steep private banks narrow the landing.',
    shuttle: 'From Greensburg take KY 61 to KY 88. After crossing the river turn right onto KY 2765, then right onto Gabe-Webb Road. Follow Glenview Road to the water and inspect the landing before returning to the city ramp.',
    accessCheck: 'Walk the carry at Glenview and check for runoff from Russell Creek below the Greensburg gauge before committing.',
    hazards: ['wind'],
    watchFor: [
      'Allow a full day for shoals, long pools and exposed bends. Look for fresh wood after rain.',
      'Russell Creek can add current and debris downstream of the gauge. Skip the trip if the river is rising or the road-end landing is submerged.',
    ],
  }),
  greenTrip({
    id: 'green-river-brownsville-lock-dam-5', region: 'Brownsville / Warren County',
    launch: ramp(153, 'brownsville-city-park', 'Brownsville City Park', 37.196439, -86.275862,
      'Use Webb Road to the paved lot below the KY 259 bridge. Walk the ramp first. Its lower edge can be exposed.'),
    landing: ramp(623, 'lock-dam-5-ramp', 'Lock and Dam 5 Ramp', 37.169449, -86.399457,
      'Look on river left opposite the mouth of Bear Creek. The ramp keeps the name of the former dam. Leave room for trailers in the gravel lot.'),
    miles: 12, time: 'About 4–6 hours, longer in slow water', difficulty: 'moderate',
    station: '03311513', stationName: 'Green River at Hwy 259 at Brownsville, KY', low: 18, high: 19.5,
    guide: { label: 'KDFWR · Old Pool 5 mileage and Brownsville levels', url: 'https://fw.ky.gov/Fish/Pages/Pool-5---Green-River.aspx', provider: 'local' },
    support: { label: 'KDFWR · June 2026 ramp reopening', url: 'https://fw.ky.gov/News/Pages/Kentucky-Fish-and-Wildlife-reopens-boat-ramp-on-Green-River-in-Warren-County.aspx', provider: 'local' },
    evidence: 'Kentucky confirms 12 miles of paddlecraft access from Brownsville to the restored ramp. The two published distances either side of Alexander Creek are 4.8 and 7.2 miles.',
    summary: 'Start below the Mammoth Cave trips and follow the winding Green past Alexander Creek. Look for the left-bank ramp across from Bear Creek before the former dam site.',
    shuttle: 'Stage at Lock and Dam 5 first. From KY 185 take KY 1749 about a quarter mile and turn left onto the gravel road. Return to Webb Road in Brownsville to launch.',
    accessCheck: 'Check the exposed edge at Brownsville and confirm you can land at the restored Lock and Dam 5 ramp.',
    hazards: [],
    watchFor: [
      'Allow time to steer around submerged rock and wood in the shallows. The river has changed since dam removal.',
      'Plan to paddle all 12 miles. The steep riprap at Alexander Creek makes it an unreliable exit.',
    ],
  }),
  greenTrip({
    id: 'green-river-honakers-ferry-woodbury', region: 'Honakers Ferry / Woodbury',
    launch: ramp(622, 'honakers-ferry-ramp', 'Honakers Ferry Ramp', 37.154563, -86.40851,
      'Follow KY 1749 from KY 185 to the single concrete ramp. Park on the unpaved area at the top. The banks beside the ramp are steep and muddy.'),
    landing: ramp(81, 'woodbury-north-park-ramp-1', 'Woodbury Ramp (Butler County North Park #1)', 37.18053, -86.623519,
      'Turn left into the mouth of the Barren River and use the ramp on the Woodbury side, on your right as you face upstream on the Barren. Riverside ramp across the water has a different road shuttle.'),
    miles: 17.75, time: 'About 6–9 hours, longer with wind or stops', difficulty: 'hard',
    station: '03315500', stationName: 'Green River at Lock 4 at Woodbury, KY', low: 4, high: 6,
    guide: { label: 'KDFWR · Pool 4 mileage and Woodbury levels', url: 'https://fw.ky.gov/Fish/Pages/Green-River-Pool-4.aspx', provider: 'local' },
    support: { label: 'Cave Country Trails · Woodbury and the old lock', url: 'https://cavecountrytrails.com/trails/woodbury-morgantown/', provider: 'local' },
    evidence: 'Kentucky lists 17.75 miles to Woodbury. Use the mapped Butler County site 81 above the old lock. The Riverside facility across the Barren is site 631.',
    summary: 'Set aside a full day for long pools and scattered rock bars. Finish in the mouth of the Barren River at Woodbury, upstream of the breached Lock and Dam 4 site.',
    shuttle: 'Take KY 403 to Woodbury and follow Lock 4 Road to Butler County North Park Ramp #1. Walk to the ramp and identify the turn from the Green before driving back to Honakers Ferry.',
    accessCheck: 'Scout Ramp #1 and the turn into the Barren first. Skip the trip if the current or debris could prevent that turn.',
    hazards: ['dam', 'wind'],
    watchFor: [
      'Start early with a group comfortable paddling nearly 18 miles without a planned intermediate exit. A headwind can slow progress across the long pools.',
      'Set up for the left turn before the confluence. Watch for crossing boats and changing current where the rivers meet. Keep clear of the old lock and dam remnants downstream.',
    ],
  }),
  greenTrip({
    id: 'green-river-morgantown-cromwell', region: 'Morgantown / Cromwell',
    launch: morgantown, landing: cromwell, aliases: ['Old River Road to Cromwell Old Ferry'],
    miles: 9.6, time: 'About 3–5 hours', difficulty: 'moderate',
    station: '03315500', stationName: 'Green River at Lock 4 at Woodbury, KY',
    proxy: 'Woodbury is about eight river miles upstream of Morgantown. Watch its trend for incoming changes. The Pool 4 stage range ends upstream of this trip.',
    guide: trail('old-river-road-cromwell'), support: lowerAccess,
    evidence: 'Cave Country Trails lists 9 miles from Old River Road. The channel trace between the Morgantown and Cromwell ramps measures about 9.6 miles.',
    summary: 'Start by the KY 79 bridge in Morgantown and follow the bends to the old ferry road on the Cromwell side. Plan for nearly ten miles between ramps.',
    shuttle: 'From US 231 in Cromwell follow KY 403 about 0.8 mile to the old ferry landing. Leave a vehicle there and return to the Morgantown ramp at the traffic signal before the KY 79 bridge.',
    accessCheck: 'Identify the wooded KY 403 landing from the bank and check the ramp for mud before driving back to Morgantown.',
    hazards: ['wind'],
    watchFor: [
      'Budget for headwinds and slow water over the full distance. There is no planned intermediate pickup.',
      'Watch for bridge piers and powerboat wakes leaving Morgantown. Approach the right bank early enough to spot the old ferry road.',
    ],
  }),
  greenTrip({
    id: 'green-river-cromwell-highview-hill', region: 'Ohio County',
    launch: cromwell, landing: highview, ...rochester,
    miles: 3, time: 'About 1–2 hours', difficulty: 'moderate',
    guide: trail('cromwell-highview-hill-ramp'), support: lowerAccess,
    evidence: 'Cave Country Trails lists 3 miles from Cromwell Old Ferry. The mapped channel measures just under three miles.',
    summary: 'A short paddle between two right-bank ramps in Ohio County. Look for the opening in the trees at Highview Hill before you reach the length of the parking lot.',
    shuttle: 'Stage at Highview Hill first. From US 231 take KY 269 about 2.5 miles, then Barnes Road about a mile to the river. Return via US 231 and KY 403 to Cromwell.',
    accessCheck: 'Walk down the Highview Hill ramp and identify the opening from water level. Confirm that both single-lane ramps are clear.',
    hazards: ['wind'],
    watchFor: [
      'The short distance leaves little time to find the take-out. Check the right bank on the bend and allow room for trailers.',
      'Give powered boats room and avoid wood along the outside of bends, especially after rain.',
    ],
  }),
  greenTrip({
    id: 'green-river-highview-hill-reeds-ferry', region: 'Ohio / Butler counties',
    launch: highview, landing: reeds, ...rochester, aliases: ['Highview Hill to Reeds Ferry'],
    miles: 6.3, time: 'About 2–4 hours plus any ferry delay', difficulty: 'moderate',
    guide: trail('highview-hill-ramp-reeds-ferry'),
    support: { label: 'Kentucky Transportation Cabinet · ferry operations', url: 'https://transportation.ky.gov/MultimodalFreight/Pages/FERRYBOATS.aspx', provider: 'local' },
    evidence: 'Cave Country Trails lists 6 miles. The mapped channel to the Logansport side of the KY 269 crossing measures about 6.3 miles.',
    summary: 'Launch off Barnes Road and finish on the opposite bank at a working vehicle ferry. Arrange a clear landing with the operator before starting.',
    shuttle: 'Set the pickup on the Logansport side via KY 403 and KY 269. Confirm ferry service or plan a road detour via the Morgantown bridge to reach Barnes Road on the other bank.',
    accessCheck: 'Confirm the operator can accommodate a paddlecraft landing on the Logansport side. Skip the trip if you cannot land clear of ferry operations.',
    hazards: ['wind'],
    watchFor: [
      'Plan the move to river left well upstream of the crossing. Stay clear of the ferry, its equipment and the vehicle lane.',
      'Wait upstream in clear water until the operator signals that you can approach. Never cross the path of a moving ferry.',
    ],
  }),
];
