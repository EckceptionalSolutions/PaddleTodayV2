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
const oregon = [
  marineBoard, accessReport,
  source('Oregon paddlecraft permits and equipment', 'https://www.oregon.gov/osmb/Pages/Propulsion-Landing-Pages/Go-Paddling.aspx'),
];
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
  const calibrated = thresholdSource.url.includes('dreamflows.com')
    ? 'PaddleToday narrows the published good range for scoring. The guide does not specify an optimum.'
    : 'The club lists 1,000 cfs as optimal. The narrow scoring band brackets that reference.';
  const range = `USGS ${station}: ${tooLow}–${tooHigh} cfs guide range. ${calibrated}`;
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
      seasonMonths: [5, 6, 7, 8, 9, 10], seasonNotes: t.season,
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
];
