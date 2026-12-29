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
  low: number;
  high: number;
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

function greenTrip(t: GreenTrip): River {
  const { id, region, launch, landing, miles, station, stationName, low, high, guide, summary, watchFor } = t;
  const putIn = launch.point;
  const takeOut = landing.point;
  const detailUrl = 'https://waterdata.usgs.gov/monitoring-location/USGS-' + station + '/';
  const range = low + '–' + high + ' ft';
  const statusText = 'Kentucky rates ' + range + ' at ' + stationName + ' as good for boating and fishing. Check the trend and the landing before launching. This range does not guarantee safe passage.';
  return {
    id, slug: id, riverId: 'green-river-kentucky', name: 'Green River', state: 'Kentucky', region,
    reach: putIn.name + ' to ' + takeOut.name,
    aliases: ['Green River ' + region, 'Green River ' + putIn.name + ' to ' + takeOut.name],
    latitude: putIn.latitude, longitude: putIn.longitude, putIn, takeOut,
    accessPoints: [
      { ...putIn, mileFromStart: 0, segmentKind: 'transition', note: launch.note },
      { ...takeOut, mileFromStart: miles, segmentKind: 'transition', note: landing.note },
    ],
    routeType: 'recreational', scoreEligibility: 'scored', summary, statusText,
    gaugeSource: {
      id: 'usgs-' + station, siteId: station, siteName: stationName, provider: 'usgs',
      metric: 'gage_height_ft', unit: 'ft', kind: 'direct', detailUrl,
    },
    profile: {
      thresholdModel: 'two-sided', tooLow: low, idealMin: low, idealMax: high, tooHigh: high,
      thresholdSource: guide, thresholdSourceStrength: 'official', rainfallSensitivity: 'high',
      seasonMonths: monthsInRange(4, 10),
      seasonNotes: 'Look for steady water and enough daylight for the full shuttle. Spring runoff can hide wood and summer lows can expose rocks.',
      difficulty: t.difficulty, difficultyNotes: watchFor[0], requiredAccessCheck: t.accessCheck,
      confidenceNotes: 'Paddle Today uses the local Kentucky Fish and Wildlife boating range for this reach. Check the water at both ramps because stage at one station cannot show local debris or bank conditions.',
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
      { label: 'Official level band', value: range, note: statusText, sourceUrl: guide.url },
      { label: 'Gauge relationship', value: 'USGS ' + station, note: stationName, sourceUrl: detailUrl },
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

export const greenRiverDownstream = [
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
];
