import type { River, RiverTripLogistics, SourceLink } from '../../lib/types';

function source(label: string, url: string): SourceLink {
  return { label, url, provider: 'local' };
}

function landing(name: string, latitude: number, longitude: number, note: string) {
  return { name, latitude, longitude, note };
}

const imagery = source('Esri World Imagery · ramp and shoreline check', 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer');
const marineBoard = source('Oregon Marine Board · boating access inventory', 'https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0');
const accessReport = source('Oregon boating access and advisories', 'https://www.oregon.gov/osmb/boater-info/pages/opportunities-and-access.aspx');
const paddlecraft = source('Oregon paddlecraft permits and equipment', 'https://www.oregon.gov/osmb/Pages/Propulsion-Landing-Pages/Go-Paddling.aspx');
const oregon = [marineBoard, accessReport, paddlecraft];
const oregonPermits = 'Check Oregon Waterway Access Permit rules for each boat. Allow for parking fees at both parks.';
const hayden = landing('Hayden Bridge boat ramp', 44.072537, -122.965084,
  'Use the Lane County ramp on the left bank just downstream of the road bridge. Keep the turnaround clear.');
const haydenPark = source('Lane County · Hayden Bridge', 'https://www.lanecountyor.gov/government/county_departments/public_works/parks/our_parks/hayden_bridge');
const trinityAccess = source('BLM · Trinity public river access map', 'https://www.blm.gov/sites/blm.gov/files/docs/2021-07/Trinity_Wild_And_Scenic_River_Map.pdf');
const trinity = [
  source('BLM · Trinity boating and hazards', 'https://www.blm.gov/programs/national-conservation-lands/california/trinity-wsr'),
  source('Trinity River Restoration Program · access panoramas', 'https://www.trrp.net/dataport/riverview-launch/'),
];
const trinityPermits = 'Check BLM day-use rules, posted fees and current restoration notices. Stay on signed public access roads.';
const trinitySeason = 'Check Lewiston releases, tributary runoff and active channel work. Cold releases persist in summer. Avoid rising water, smoke and winter storms.';
const flows = (site: string) => source('Dreamflows · reach-specific flow limits', 'https://www.dreamflows.com/triggerLevels.php#Site' + site);
const guide = (state: string, site: string) => source('Dreamflows · section, class and reference gauge', 'https://www.dreamflows.com/xlist-' + state + '.php#Site' + site);
const neece = landing('Neece Drive boat launch', 37.619322, -120.998472,
  'Use the concrete ramp on river right at 734 Neece Drive. Parking is limited and the gate locks overnight. Check for high-flow closures.');
const modesto = source('City of Modesto · Neece Drive and nearby boat launches', 'https://modestogov.com/2970/Neece-Drive-Boat-Launch');
const tuolumne = {
  name: 'Tuolumne River', riverId: 'tuolumne-river-california', state: 'California',
  station: '11289650', stationName: 'Tuolumne River below La Grange Dam near La Grange, CA',
  recreational: true, damRelease: true, thresholdSource: flows('081'),
  conditions: 'The Fox Grove to Riverdale guide references releases below La Grange Dam. Changes take time to reach Modesto. Check for local runoff, withdrawals and rising water at the ramps.',
  season: 'Choose stable releases with enough water to clear gravel bars. Avoid storm runoff, cold high releases, extreme heat and posted water-quality advisories.',
  permits: 'Check posted park hours and fees before staging a vehicle. Confirm that Neece Drive is open. Finish before dusk.',
  camping: 'Day use only. Plan to remove both vehicles before the gates close.',
  campingClassification: 'none',
  access: modesto,
} as const;

type DayTrip = {
  id: string;
  name: string;
  riverId: string;
  state: string;
  region: string;
  putIn: ReturnType<typeof landing>;
  takeOut: ReturnType<typeof landing>;
  miles: number;
  summary: string;
  station: string;
  stationName: string;
  limits: [low: number, preferredLow: number, preferredHigh: number, high: number];
  thresholdSource: SourceLink;
  calibration?: string;
  seasonMonths?: number[];
  conditions: string;
  safety: string[];
  season: string;
  time: string;
  shuttle: string;
  permits: string;
  camping: string;
  campingClassification: NonNullable<RiverTripLogistics['campingClassification']>;
  access: SourceLink;
  evidence: string;
  sources: SourceLink[];
  damRelease: boolean;
  recreational?: boolean;
};

function scoredDayTrip(t: DayTrip): River {
  const { id, name, riverId, state, region, summary, station, stationName, thresholdSource } = t;
  const { note: launch, ...putIn } = t.putIn;
  const { note: landingNote, ...takeOut } = t.takeOut;
  const [tooLow, idealMin, idealMax, tooHigh] = t.limits;
  const detailUrl = 'https://waterdata.usgs.gov/monitoring-location/USGS-' + station + '/';
  const calibrated = t.calibration ?? (thresholdSource.url.includes('dreamflows.com')
    ? 'PaddleToday narrows the published good range for scoring. The guide does not specify an optimum.'
    : 'The club lists 1,000 cfs as optimal. The narrow scoring band brackets that reference.');
  const range = `USGS ${station}: ${tooLow}–${tooHigh} cfs ${t.calibration ? 'scoring' : 'guide'} range. ${calibrated}`;
  return {
    id, slug: id, name, riverId, state, region, summary, putIn, takeOut,
    latitude: putIn.latitude, longitude: putIn.longitude,
    reach: putIn.name + ' to ' + takeOut.name,
    routeType: t.recreational ? 'recreational' : 'whitewater',
    scoreEligibility: 'scored', statusText: t.conditions,
    gaugeSource: {
      id: 'usgs-' + station, siteId: station, siteName: stationName, provider: 'usgs',
      metric: 'discharge_cfs', unit: 'cfs', kind: 'direct', detailUrl,
    },
    profile: {
      thresholdModel: 'two-sided', tooLow, idealMin, idealMax, tooHigh,
      thresholdSource, thresholdSourceStrength: 'community',
      rainfallSensitivity: 'high', windSensitivity: 0.2,
      seasonMonths: t.seasonMonths ?? [5, 6, 7, 8, 9, 10], seasonNotes: t.season,
      difficulty: 'moderate', difficultyNotes: t.safety[0],
      confidenceNotes: range + ' ' + t.conditions,
    },
    safetyProfile: {
      riskLevel: 'caution', reviewStatus: 'reviewed',
      hazards: ['strainers', 'fast_rise', 'cold_water', 'low_water', 'private_banks',
        ...(t.damRelease ? ['dam_release' as const] : []), ...(t.recreational ? [] : ['whitewater' as const])],
      safetyNotes: [...t.safety, 'Wear a fitted PFD and dress for immersion. Check closures and recent wood reports before committing.'],
    },
    accessPoints: [
      { ...putIn, id: id + '-put-in', mileFromStart: 0, segmentKind: 'transition', note: launch },
      { ...takeOut, id: id + '-take-out', mileFromStart: t.miles, segmentKind: 'transition', note: landingNote },
    ],
    logistics: {
      summary, distanceLabel: `About ${t.miles} river miles`, estimatedPaddleTime: t.time,
      shuttle: t.shuttle, permits: t.permits, camping: t.camping, campingClassification: t.campingClassification,
      accessCaveats: [launch, landingNote], watchFor: t.safety.slice(1),
    },
    evidenceNotes: [
      { label: 'Route and distance', value: `${t.miles} miles`, note: t.evidence, sourceUrl: t.access.url },
      { label: 'Numeric scoring evidence', value: `${tooLow}–${tooHigh} cfs`, note: range, sourceUrl: thresholdSource.url },
      { label: 'Gauge relationship', value: stationName, note: t.conditions, sourceUrl: detailUrl },
      { label: 'Launch coordinate provenance', value: 'Public water entries', note: launch + ' ' + landingNote, sourceUrl: imagery.url },
      { label: 'Access and safety review', value: '2026-12-20', note: t.safety.join(' '), sourceUrl: t.access.url },
      { label: 'Camping', value: t.campingClassification, note: t.camping },
    ],
    sourceLinks: [t.access, ...t.sources, thresholdSource, imagery,
      { label: 'USGS ' + station + ' · ' + stationName, url: detailUrl, provider: 'usgs' }],
  };
}

export const pacificDayTrips: River[] = [
  scoredDayTrip({
    id: 'clackamas-river-barton-carver', name: 'Clackamas River', riverId: 'clackamas-river-oregon',
    damRelease: true, state: 'Oregon', region: 'Portland / lower Clackamas',
    putIn: landing('Barton Park boat ramp', 45.381772, -122.412967, 'Launch on river right just above Barton Bridge. Keep clear of backing trailers.'),
    takeOut: landing('Carver Park boat ramp', 45.392287, -122.4964, 'Look left before Carver Bridge at the Clear Creek confluence. Identify the ramp before launching.'),
    miles: 5.3, summary: 'A short Clackamas run between two county ramps. Gravel bars and busy summer channels call for active steering.',
    station: '14210000', stationName: 'Clackamas River at Estacada, OR',
    limits: [650, 1000, 1800, 3000], thresholdSource: flows('291'),
    conditions: 'Use the Estacada reading for Barton to Carver. Releases and rain can reach Barton later. Check the trend and inspect the ramp before launching.',
    safety: [
      'Plan for Class II+ features and wear a helmet. The water trail describes milder rapids, but the river guide rates this section higher.',
      'Avoid outside bends with wood. Leave room for swimmers and rafts through the shallow splits.',
      'Set up early for the left-bank exit before the bridge. Stay off private banks.',
    ],
    season: 'Summer brings crowded ramps and shallow bars. Rain and reservoir releases can raise this cold river quickly.',
    time: 'Allow 2–4 hours for paddling and stops.', shuttle: 'Stage at Carver first. Use Springwater Road to reach Barton and confirm parking at both parks before unloading.',
    permits: oregonPermits, camping: 'Barton Park has a reservable campground at the launch. The paddle is a day trip with no planned overnight stop.',
    campingClassification: 'endpoint_campground',
    access: source('Clackamas Water Trail · Barton to Carver', 'https://clackamaswatertrail.org/itinerary-inspirations/lower-river-itineraries/itinerary-barton-park-to-carver-park/'),
    evidence: 'The water trail and ramp-to-ramp hydrography agree on 5.3 miles. Dreamflows lists 5.6 miles. Marine Board sites 1614 and 1615 identify the ramps.',
    sources: [...oregon, guide('or', '291'), source('Barton Park', 'https://www.clackamas.us/parks/barton'), source('Carver Park', 'https://www.clackamas.us/parks/carver')],
  }),
  scoredDayTrip({
    id: 'mckenzie-river-hayden-armitage', name: 'McKenzie River', riverId: 'mckenzie-river-oregon',
    damRelease: true, state: 'Oregon', region: 'Springfield / Eugene', recreational: true,
    putIn: hayden,
    takeOut: landing('Armitage Park boat landing', 44.112305, -123.047985, 'Scout the county park landing on river left by the Coburg Road crossing. Mark the exit from shore before the shuttle.'),
    miles: 7.7, summary: 'A Class I float from Springfield to Armitage Park through branching channels and wooded bends on the lower McKenzie.',
    station: '14165500', stationName: 'McKenzie River near Coburg, OR',
    limits: [900, 975, 1025, 3000], thresholdSource: source('WKCC · Hayden to Armitage at Coburg', 'https://levels.wkcc.org/description.php?h=H'),
    conditions: 'Coburg measures this section near the finish. Use the Hayden to Armitage guidance and check current conditions at Hayden before putting in.',
    safety: [
      'Class I moving water requires a controlled ferry and the ability to land before an obstruction.',
      'Scan side channels for fallen trees. Stay clear of bridge pilings and avoid being swept into submerged branches.',
      'Cold water and changing releases can make a short swim serious. Do not continue past the park without a separate plan.',
    ],
    season: 'Favor settled late spring through early fall. Cold runoff, summer shallows and winter floods can change the route.',
    time: 'Allow 3–5 hours including stops.', shuttle: 'Leave the return vehicle at Armitage Park off Coburg Road. Drive to Hayden Bridge and park above the ramp.',
    permits: oregonPermits, camping: 'Armitage Park has a campground at the finish. Reserve separately and use the designated sites.',
    campingClassification: 'endpoint_campground', access: haydenPark,
    evidence: 'Lane County names the float to Armitage. WKCC lists 7.7 miles and identifies the Coburg gauge. Marine Board sites 897 and 891 locate the accesses.',
    sources: [...oregon, source('Lane County · Armitage Park', 'https://www.lanecountyor.gov/cms/One.aspx?pageId=16383626&portalId=3585881')],
  }),
  scoredDayTrip({
    id: 'mckenzie-river-hendricks-hayden', name: 'McKenzie River', riverId: 'mckenzie-river-oregon',
    damRelease: true, state: 'Oregon', region: 'East Lane County / Springfield',
    putIn: landing('Hendricks Bridge boat ramp', 44.056154, -122.8296, 'Use the county ramp on the north bank above the highway crossing. Check for traffic under the bridge.'),
    takeOut: hayden, miles: 9.4,
    summary: 'An upstream Class II alternative to the Armitage float, with faster bends and several channels approaching Springfield.',
    station: '14163900', stationName: 'McKenzie River near Walterville, OR',
    limits: [900, 975, 1025, 3000], thresholdSource: source('WKCC · Hendricks to Hayden at Walterville', 'https://levels.wkcc.org/description.php?h=I'),
    conditions: 'Use Walterville for this reach. Diversions, return flows and releases can change the current below the gauge. Check actual water at Hendricks.',
    safety: [
      'Class II water calls for practiced eddy turns, ferrying, a helmet and moving-water rescue skills.',
      'Watch for logs at island heads, gravel bars and current pushing into brush. Avoid side channels with a blind exit.',
      'Inspect the left-bank take-out below Hayden Bridge before setting out. Watch for fishing boats and bridge pilings.',
    ],
    season: 'Look for stable releases and clear channels in the warmer months. Avoid cold runoff pulses and fast winter rises.',
    time: 'Allow 3–5 hours plus the shuttle.', shuttle: 'Park the return vehicle at Hayden Bridge, then follow the McKenzie Highway east to Hendricks Bridge Park.',
    permits: oregonPermits, camping: 'Plan a day trip. No designated overnight stop is included between the two county ramps.',
    campingClassification: 'none', access: source('Lane County · Hendricks Bridge', 'https://www.lanecountyor.gov/cms/One.aspx?pageId=20627081&portalId=3585881'),
    evidence: 'WKCC lists 9.4 miles for this exact pair. The mapped channel varies around islands. Marine Board sites 1086 and 897 identify the two county ramps.',
    sources: [...oregon, haydenPark],
  }),
  scoredDayTrip({
    id: 'skykomish-river-sultan-lewis-street', name: 'Skykomish River', riverId: 'skykomish-river-washington',
    damRelease: false, state: 'Washington', region: 'Snohomish County / Sultan to Monroe',
    putIn: landing('Sportsman Park launch, Sultan', 47.861215, -121.821342,
      'Start on the Sultan River at the city launch just above the bridges. Inspect the short approach to the Skykomish for debris and clearance.'),
    takeOut: landing('Lewis Street boat ramp, Monroe', 47.846416, -121.971604,
      'Use the WDFW concrete ramp on river right just downstream of the SR 203 bridge. Scout the turn into the ramp from shore.'),
    miles: 9.7, summary: 'Follow the lower Skykomish from the Sultan confluence to Monroe past gravel bars, wooded islands and shifting channels.',
    station: '12134500', stationName: 'Skykomish River near Gold Bar, WA',
    limits: [1300, 1800, 2800, 4400], thresholdSource: flows('281'),
    conditions: 'Dreamflows uses Gold Bar upstream for this trip. Flow at Monroe can differ sharply because the gauge misses the Sultan and other tributaries. Check both rivers and skip rapid changes.',
    safety: [
      'Prepare for Class I+ to II water. Wear a helmet and bring the skills to ferry across current and stop above wood.',
      'Inspect both bridges and the confluence before launching. The Sultan can rise independently of the Gold Bar gauge. Avoid channels blocked by trees or shallow bars.',
      'Watch for powerboats, cold snowmelt and riverbank erosion. Stay off private banks and line up early for the Monroe landing.',
    ],
    season: 'Avoid storm runoff, rising snowmelt and flood debris. In late summer check gravel bars and side channels for shallow passages.',
    time: 'Allow 3–5 hours plus the shuttle.', shuttle: 'Stage at the WDFW ramp in Monroe. Follow US 2 east to Sportsman Park on the west side of the Sultan River.',
    permits: 'Check WDFW vehicle access pass or Discover Pass rules for Lewis Street and posted city parking restrictions in Sultan.',
    camping: 'Plan a day shuttle. No established overnight stop is included at these launches or on the river.',
    campingClassification: 'none',
    access: source('WDFW · Lewis Street boat ramp', 'https://wdfw.wa.gov/places-to-go/water-access-sites/lewis-street-616'),
    evidence: 'Dreamflows gives 9.5 miles to the highway bridge. The 9.7-mile trace includes the short Sultan launch leg and the public ramp below the bridge.',
    sources: [
      guide('wa', '281'), source('City of Sultan · Sportsman Park launch', 'https://www.sultanwa.gov/402/Potential-Parks-Recreation-Levy'),
      source('American Whitewater · Sultan access', 'https://www.americanwhitewater.org/content/River/view/river-detail/point-of-interest/access/CJLV788RYqVF0tWVlmva3'),
      source('Snohomish County · Gold Bar flood information', 'https://www.snohomishcountywa.gov/1014/Skykomish-River'),
    ],
  }),
  scoredDayTrip({
    id: 'trinity-river-lewiston-indian-creek', name: 'Trinity River', riverId: 'trinity-river-california',
    damRelease: true, state: 'California', region: 'Trinity County / Lewiston',
    putIn: landing('Old Bridge river access, Lewiston', 40.707812, -122.808561,
      'Use the BLM access at the old bridge on river right. Launch downstream of the bridge and stay below the upstream weir.'),
    takeOut: landing('Indian Creek river access', 40.658341, -122.913221,
      'Identify the gravel landing on river left from the Highway 299 access before the trip. Finish here upstream of Douglas City.'),
    miles: 14.5, summary: 'A full day on the cold upper Trinity from the old Lewiston bridge to the Indian Creek landing, with forested banks and gravel riffles.',
    station: '11525500', stationName: 'Trinity River at Lewiston, CA',
    limits: [700, 900, 1300, 2000], thresholdSource: flows('008'),
    conditions: 'The Lewiston gauge measures dam releases at the top of the run. Watch for scheduled changes and additional tributary flow toward Indian Creek.',
    safety: [
      'Class I–II water over a long day calls for reliable boat control, a helmet and cold-water rescue skills.',
      'Steer away from brush on the outside of bends and check gravel splits for downed trees. Allow room for anglers.',
      'Check restoration notices and release schedules. Avoid active work zones and carry extra layers and a means of calling for help.',
    ],
    season: trinitySeason, time: 'Allow 5–8 hours with stops and daylight in reserve.',
    shuttle: 'Leave a vehicle at Indian Creek river access off Highway 299, then drive to Old Bridge in Lewiston. Confirm legal parking and retrieval before launch.',
    permits: trinityPermits, camping: 'Plan this as a day trip. Steel Bridge Campground is a separate seasonal option requiring advance checks with BLM.',
    campingClassification: 'nearby_basecamp', access: trinityAccess,
    evidence: 'The measured channel ends at the public Indian Creek access within the Lewiston to Douglas City guide section. It excludes the run to the highway bridge. TRRP panoramas 32 and 2133 locate the sites.',
    sources: [...trinity, guide('ca', '008')],
  }),
  scoredDayTrip({
    id: 'trinity-river-lorenz-sky-ranch', name: 'Trinity River', riverId: 'trinity-river-california',
    damRelease: true, state: 'California', region: 'Trinity County / Douglas City to Junction City',
    putIn: landing('Lorenz Gulch river access', 40.664172, -122.967111,
      'Use the signed public river access on the east bank. Inspect the gravel approach and carry from legal parking.'),
    takeOut: landing('Sky Ranch river access', 40.722978, -123.049938,
      'Scout the gravel landing on river right before launch. Use the public access road and avoid adjacent private property.'),
    miles: 9.6, summary: 'A day run through the bends below Douglas City to Sky Ranch, ending before the Junction City bridge.',
    station: '11525854', stationName: 'Trinity River at Douglas City, CA',
    limits: [300, 450, 750, 1200], thresholdSource: flows('255'),
    conditions: 'The Douglas City station measures the mainstem just upstream of this run. Review releases and local runoff before relying on the reading.',
    safety: [
      'Expect Class I–II current. Wear a helmet and be ready to change lines early or stop above a blocked bend.',
      'Check for fallen trees, overhanging brush and shallow gravel bars. Give fishing boats space in narrow channels.',
      'Allow for limited road exits and cold immersion. Check current channel work and smoke before starting the shuttle.',
    ],
    season: trinitySeason, time: 'Allow 4–6 hours including stops.',
    shuttle: 'Confirm the approach to Sky Ranch from the Junction City end first. Leave a vehicle there and return toward Douglas City for Lorenz Gulch.',
    permits: trinityPermits, camping: 'Use a day shuttle. The seasonal BLM campground at Junction City is a separate drive beyond the finish.',
    campingClassification: 'nearby_basecamp', access: trinityAccess,
    evidence: 'The measured channel runs between two public access sites inside the Douglas City to Junction City guide reach. TRRP panoramas 312 and 588 locate the sites. Neither highway bridge is a launch.',
    sources: [...trinity, guide('ca', '255'), source('BLM · Junction City Campground', 'https://www.blm.gov/visit/junction-city-campground')],
  }),
  scoredDayTrip({
    id: 'sandy-river-dabney-lewis-clark', name: 'Sandy River', riverId: 'sandy-river-oregon',
    state: 'Oregon', region: 'Troutdale / lower Sandy', damRelease: false, recreational: true,
    putIn: landing('Dabney State Recreation Area boat ramp', 45.516155, -122.357424,
      'Use the park ramp on river right above Stark Street Bridge. Start here downstream of the Oxbow hazard area.'),
    takeOut: landing('Lewis and Clark State Recreation Site boat ramp', 45.540357, -122.379595,
      'Find the river-right ramp below the historic highway bridge. Check the landing from the park before launching and watch for swimmers.'),
    miles: 3.3, summary: 'A short Class I paddle through Troutdale from Dabney to the Lewis and Clark ramp, past wooded banks and the historic highway bridge.',
    station: '14142500', stationName: 'Sandy River below Bull Run River near Bull Run, OR',
    limits: [1200, 1500, 2100, 3000], thresholdSource: flows('247'),
    conditions: 'Dreamflows references the Sandy below Bull Run for this section. Check the trend and the ramp at Dabney because rain and tributaries can change the lower river quickly.',
    safety: [
      'Class I current still requires active steering and the ability to land on either bank. Dress for cold water even on hot days.',
      'Avoid bridge piers, submerged logs and trees on outside bends. Give swimmers and anglers room at Glenn Otto Park.',
      'Do not extend this trip upstream to Oxbow. The sheriff identified a shifted channel and dangerous strainers between Oxbow and Dabney.',
    ],
    season: 'Look for stable summer water. Avoid rain pulses and cold snowmelt. Check for crowded beaches, low bars and new wood before leaving the ramp.',
    time: 'Allow 1–2 hours plus the shuttle.',
    shuttle: 'Stage at Lewis and Clark on the east bank, then follow the Historic Columbia River Highway to Dabney. Check parking availability at both parks early.',
    permits: oregonPermits, camping: 'Both stops are day-use recreation sites. No overnight stop is included.',
    campingClassification: 'none', access: marineBoard,
    evidence: 'Marine Board ramps 349 and 350 bound about 3.3 mapped river miles. The guide rounds this trip to three miles. The Oxbow section is excluded.',
    sources: [
      accessReport, paddlecraft, guide('or', '247'),
      source('Oregon State Parks · Dabney', 'https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=110'),
      source('Oregon State Parks · Lewis and Clark', 'https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=116'),
      source('Multnomah County Sheriff · upstream hazard area', 'https://www.mcso.us/public-information/multnomah-county-sheriffs-office-river-patrol-unit-and-partner-agencies-address'),
    ],
  }),
  scoredDayTrip({
    id: 'molalla-river-meadowbrook-wagon-wheel', name: 'Molalla River', riverId: 'molalla-river-oregon',
    state: 'Oregon', region: 'Clackamas County / Molalla', damRelease: false, recreational: true,
    putIn: landing('Meadowbrook Bridge boat access', 45.161842, -122.535276,
      'Carry down the gravel approach on river left just below Highway 211. Use the designated fishing access and leave the launch clear.'),
    takeOut: landing('Wagon Wheel boat access', 45.199964, -122.580155,
      'Look for the gravel landing on river left before Highway 213. Walk from the county lot to the water before the shuttle to identify the exit.'),
    miles: 4.6, summary: 'A Class I+ trip on the Molalla from the Meadowbrook access to the gravel landing at Wagon Wheel. Watch the current around wooded bends and gravel islands.',
    station: '14200000', stationName: 'Molalla River near Canby, OR',
    limits: [1000, 1200, 1550, 2000], thresholdSource: flows('646'),
    conditions: 'The guide uses the downstream Canby gauge for the section ending at Highway 213. A rise may reach Meadowbrook before the gauge. Check both banks and avoid a rising river.',
    safety: [
      'Class I+ riffles call for controlled turns, ferrying and the ability to stop above a blocked channel.',
      'Scout gravel splits for strainers and shallow bars. Avoid brush on the outside of bends and give anglers room.',
      'Check the river-left exit at Wagon Wheel before setting out. Do not rely on a road shoulder or private bank for retrieval.',
    ],
    seasonMonths: [3, 4, 5, 6], season: 'Look for steady spring flows after rain subsides. Winter surges bring cold water and debris. Summer flows can be too shallow.',
    time: 'Allow 2–3 hours including stops.', shuttle: 'Leave the return vehicle at Wagon Wheel off Highway 213, then drive through Molalla to the Meadowbrook access on Highway 211.',
    permits: 'Check ODFW parking rules at Meadowbrook, county fees at Wagon Wheel and Oregon Waterway Access Permit requirements.',
    camping: 'Plan a day shuttle. Neither landing is an overnight stop.', campingClassification: 'none',
    access: marineBoard,
    evidence: 'Marine Board sites 904 and 906 are inside the Feyrer to Highway 213 run. The 4.6-mile channel measurement starts below the seasonal Feyrer launch.',
    sources: [accessReport, paddlecraft, guide('or', '646'), source('Clackamas County parks and restrictions', 'https://www.clackamas.us/parks')],
  }),
  scoredDayTrip({
    ...tuolumne, id: 'tuolumne-river-ceres-neece', region: 'Ceres / Modesto',
    putIn: landing('Ceres River Bluff Regional Park kayak launch', 37.616118, -120.927817,
      'Use the river launch on the lower terrace beyond the lagoon. Plan a walk down from the public lot unless you have arranged vehicle access with Ceres.'),
    takeOut: neece, miles: 5,
    summary: 'Follow the Class I Tuolumne west from the lower terrace in Ceres past Legion Park to the concrete landing in Modesto.',
    limits: [200, 400, 800, 1500],
    safety: [
      'Class I current requires active steering. Look ahead for wood in bends, fishing lines and bridge pilings.',
      'Avoid eddies with floating debris near the Dry Creek junction. After local storms check for rising water and posted water-quality warnings.',
      'Identify the right-bank ramp from shore first. Avoid boat traffic and do not block the concrete apron while loading.',
    ],
    time: 'Allow 2–3 hours plus the park carry.',
    shuttle: 'Leave the return vehicle at Neece Drive. Drive to River Bluff Regional Park on Hatch Road in Ceres and follow the lower terrace signs on foot.',
    evidence: 'Modesto lists five miles between River Bluff and Neece. The mapped channel measures 5.0 miles on the lower portion of the Fox Grove to Riverdale guide section.',
    sources: [
      guide('ca', '081'), source('City of Ceres · River Bluff Regional Park', 'https://ceres.gov/250/River-Bluff-Regional-Park'),
      source('Ceres Courier · lower terrace kayak ramp and vehicle gate', 'https://www.cerescourier.com/news/local/ceres-river-bluff-parks-lower-terrace-to-open-friday/'),
      source('GuidedFloats · Ceres launch location', 'https://guidedfloats.com/water/ca/tuolumne-river/map/'),
    ],
  }),
  scoredDayTrip({
    ...tuolumne, id: 'tuolumne-river-neece-riverdale', region: 'Modesto / Riverdale Park',
    putIn: neece,
    takeOut: landing('Riverdale Park carry-out', 37.612872, -121.040084,
      'Find the narrow path on river left leading to the park off Parkdale Drive. Walk it from the parking area first. There is no vehicle ramp.'),
    miles: 3, summary: 'A short Class I paddle from the concrete ramp in Modesto to a walk-out landing at Riverdale Park. Use a boat you can carry up the path.',
    limits: [200, 400, 800, 1500],
    safety: [
      'Class I moving water requires control in bends and a reliable shore landing. Allow time for the carry at Riverdale.',
      'Watch for trailing branches, shallow gravel and reeds obscuring the landing. Stay off private banks.',
      'Scout the bank before unloading. Skip the trip if vegetation or a steep muddy edge prevents a secure exit.',
    ],
    time: 'Allow 1–2 hours plus the carry and shuttle.',
    shuttle: 'Stage at Riverdale Park off Parkdale Drive near Carpenter and Hatch roads. Return to the signed Neece Drive ramp for the launch.',
    evidence: 'Modesto lists three river miles to the walk-in Riverdale landing. The mapped channel measures about 2.9 miles within the Fox Grove to Riverdale guide section.',
    sources: [guide('ca', '081'), source('Stanislaus County · Riverdale carry path', 'https://www.stancountyparks.com/community-parks?pgid=lqo7crup-531eb157-07df-49df-a01b-744f86d00f15')],
  }),
  scoredDayTrip({
    id: 'wenatchee-river-lake-wenatchee-plain', name: 'Wenatchee River', riverId: 'wenatchee-river-washington',
    state: 'Washington', region: 'Lake Wenatchee / Plain', damRelease: false,
    putIn: landing('Lake Wenatchee State Park south boat ramp', 47.807758, -120.726094,
      'Use the South Park launch at the lake outlet. Check the park notice for possible construction affecting the launch parking area from July 2027.'),
    takeOut: landing('Plain river access stairs', 47.766662, -120.66385,
      'Scout the steep concrete stairs on river right immediately below the Chumstick Highway bridge. Follow the carry path to the River Road lot beside the substation.'),
    miles: 8, summary: 'Leave Lake Wenatchee at the south ramp and follow wooded bends to Plain. Rock gardens above town make this a whitewater trip.',
    station: '12457000', stationName: 'Wenatchee River at Plain, WA',
    limits: [1200, 1500, 2000, 5000],
    thresholdSource: source('Wenatchee Outdoors · upper river levels at Plain', 'https://wenatcheeoutdoors.org/2016/05/13/wenatchee-river-upper/'),
    calibration: 'The local guide reports scraping below 1,200 cfs and favors 1,500–2,000 cfs. PaddleToday limits the upper end because American Whitewater reports submerged steps above 5,000 cfs.',
    conditions: 'Plain measures the river at the finish. Check the stairs from shore before leaving a vehicle. Skip the trip if the approach or the bottom steps are obscured.',
    safety: [
      'Class II rock gardens above Plain require practiced ferries, eddy turns, a helmet and cold-water rescue skills.',
      'Scout for logs and shallow boulders. Wind at the lake outlet and cold snowmelt can slow or overwhelm a group.',
      'The stairs have no dependable eddy. Identify the landing before launching, set up early and allow room between boats. Use craft you can carry up the steps.',
    ],
    season: 'Look for stable summer and early autumn flows after snowmelt. Avoid strong wind, high spring water and icy stairs. Check park alerts before the drive.',
    time: 'Allow 3–5 hours with stops.', shuttle: 'Stage beside the Plain substation on River Road. Return via Chumstick Highway, Highway 207 and Cedar Brae Road to South Park.',
    permits: 'Check Discover Pass and launch rules at Lake Wenatchee. Use the designated public parking beside the substation in Plain.',
    camping: 'Lake Wenatchee State Park offers camping at the start. Check seasonal availability and parking restrictions separately.',
    campingClassification: 'endpoint_campground',
    access: source('American Whitewater · upper Wenatchee access and rapids', 'https://www.americanwhitewater.org/content/River/view/river-detail/2265/main'),
    evidence: 'Wenatchee Outdoors lists eight miles to Plain. The trip ends at the improved PUD stairs just downstream of the bridge, before the run toward Tumwater.',
    sources: [
      source('Chelan PUD · Plain trail and parking', 'https://www.chelanpud.org/parks-and-recreation/our-parks/wenatchee-river-access-in-plain'),
      source('Washington State Parks · Lake Wenatchee notices', 'https://parks.wa.gov/find-parks/state-parks/lake-wenatchee-state-park'),
    ],
  }),
  scoredDayTrip({
    id: 'wenatchee-river-cashmere-monitor', name: 'Wenatchee River', riverId: 'wenatchee-river-washington',
    state: 'Washington', region: 'Cashmere / Monitor', damRelease: false,
    putIn: landing('Cashmere Riverside Park boat ramp', 47.52516, -120.466767,
      'Carry from the river-right park ramp across exposed gravel to the main current. Scout the bridge and waves downstream before launching.'),
    takeOut: landing('Monitor Fishing Access', 47.487317, -120.414636,
      'Leave the river on the right at the gravel ramp immediately upstream of Monitor Bridge. Identify this landing before the shuttle.'),
    miles: 4.1, summary: 'A short lower Wenatchee whitewater run from Cashmere to the fishing access above Monitor Bridge. Expect bridge waves, boulders and a channel split.',
    station: '12462500', stationName: 'Wenatchee River at Monitor, WA',
    limits: [1500, 1800, 2300, 5000],
    thresholdSource: { label: 'American Whitewater · lower Wenatchee at Monitor', provider: 'american_whitewater', url: 'https://www.americanwhitewater.org/content/River/view/river-detail/11452/main' },
    calibration: 'American Whitewater lists 1,500–6,000 cfs at Monitor. PaddleToday caps the range at 5,000 cfs and brackets the local guide’s easier level near 2,000 cfs.',
    conditions: 'Use the Monitor gauge at the end of the trip. Inspect the waves at Cashmere and check for new wood before trusting a stable reading.',
    safety: [
      'Prepare for Class II and possible II+ features. Wear a helmet and bring whitewater rescue skills. The current can carry boats quickly toward a bridge pier.',
      'Scout the boulders at Hillside and watch for wood in split channels. Avoid committing to a blind channel at the old metal bridge.',
      'Plan a right-bank exit before Monitor Bridge. This trip ends above County Park Rapids and the lower river habitat structures.',
    ],
    season: 'Choose steady summer flows after peak runoff. Expect cold water, sharp eddy lines at higher flows and exposed rocks as levels fall.',
    time: 'Allow 1½–3 hours including scouting.', shuttle: 'Stage at Monitor Fishing Access before the bridge. Return west on US 2 to Riverside Park in Cashmere.',
    permits: 'Check city launch rules in Cashmere and posted parking or pass requirements at Monitor. Keep trailer approaches open.',
    camping: 'Day shuttle only. The county campground is downstream of this take-out and is outside the trip.',
    campingClassification: 'none',
    access: source('Wenatchee Outdoors · lower river hazards and levels', 'https://wenatcheeoutdoors.org/2016/05/12/wenatchee-river-cashmere-to-confluence/'),
    evidence: 'American Whitewater places Monitor Fishing Access at mile 4.12 of the lower Wenatchee. The launch follows the Riverside Park ramp to the gravel bar.',
    sources: [source('City of Cashmere · river access', 'https://www.cityofcashmere.org/visitors/other-area-activities/river-rafting-kayaking')],
  }),
];
