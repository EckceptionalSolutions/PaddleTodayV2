import type { River } from '../../lib/types';
import { suwanneeLeg, type RouteHazard } from '@paddletoday/api-contract';

const trailGuide = { label: 'Suwannee River Wilderness Trail boating and canoeing guidance', url: 'https://www.mysuwanneeriver.com/64/Boating-Canoeing', provider: 'local' as const };
const depDataBook = { label: 'Florida DEP Suwannee River Wilderness Trail data book', url: 'https://floridadep.gov/sites/default/files/Suwannee%20River%20Wilderness%20Trail%20overview%20and%20data%20book_0.pdf', provider: 'local' as const };
const paddleGuide = { label: 'Florida Paddling Trails Stephen Foster to Spirit of the Suwannee', url: 'https://static1.squarespace.com/static/5eb75b731e54267d65bab94d/t/6136306e34f08f2f257d407a/1630941296039/S27SR%2B-%2BStephen%2BFoster%2BFolk%2BCulture%2BCenter%2BState%2BPark%2Bto%2BSpirit%2Bof%2Bthe%2BSuwannee%2BMusic%2BPark%2BPaddle.pdf', provider: 'local' as const };
const statePark = { label: 'Stephen Foster Folk Culture Center State Park canoe launch', url: 'https://www.floridastateparks.org/parks-and-trails/stephen-foster-folk-culture-center-state-park', provider: 'local' as const };
const stateTrailPage = { label: 'Florida State Parks Suwannee River Wilderness Trail access and notices', url: 'https://www.floridastateparks.org/parks-and-trails/suwannee-river-wilderness-trail', provider: 'local' as const };
const stateTrailCamps = { label: 'Florida State Parks Suwannee River Wilderness Trail river-camp distances', url: 'https://www.floridastateparks.org/parks-and-trails/suwannee-river-wilderness-trail/river-camps', provider: 'local' as const };
const suwanneeStatePark = { label: 'Florida State Parks Suwannee River State Park access and campground notices', url: 'https://www.floridastateparks.org/parks-and-trails/suwannee-river-state-park', provider: 'local' as const };
const gauge = { id: 'usgs-02315500', provider: 'usgs' as const, siteId: '02315500', metric: 'gage_height_ft' as const, unit: 'ft' as const, kind: 'direct' as const, siteName: 'Suwannee River at White Springs, FL', detailUrl: 'https://waterdata.usgs.gov/monitoring-location/USGS-02315500/' };
const hazards: RouteHazard[] = ['low_water', 'strainers', 'fast_rise', 'cold_water', 'private_banks'];
const holtonCreek = { name: 'Holton Creek River Camp landing', latitude: 30.430167, longitude: -83.036167 };
// The State Parks GPS locates the camp inland. DEP lists the river-left landing.
const peacockSlough = { name: 'Peacock Slough River Camp landing', latitude: 30.1025, longitude: -83.138 };
const peacockApproach = 'Scout river left early for the camp stairs. The State Parks GPS marks the camp inland. Check landing conditions before committing.';
const adamsTract = { name: 'Adams Tract River Camp landing', latitude: 30.035, longitude: -83.019 };
const routeDistanceEvidence: Record<string, { sourceUrl: string; note: string }> = {
  'suwannee-river-woods-ferry-spirit': { sourceUrl: stateTrailCamps.url, note: 'Florida State Parks publishes this 10.8-mile river-camp leg; the DEP data book separately lists access-point mileposts.' },
  'suwannee-river-stephen-foster-spirit': { sourceUrl: paddleGuide.url, note: 'Florida Paddling Trails publishes this approximately 20.2-mile advanced day trip.' },
  'suwannee-river-suwannee-state-park-dowling-park': { sourceUrl: stateTrailCamps.url, note: 'Florida State Parks publishes this 14.7-mile river-camp leg.' },
  'suwannee-river-dowling-lafayette-blue': { sourceUrl: stateTrailCamps.url, note: 'Florida State Parks publishes this 9.7-mile river-camp leg.' },
  'suwannee-river-dowling-peacock-slough': { sourceUrl: stateTrailCamps.url, note: 'Florida State Parks publishes this 18-mile river-camp leg.' },
  'suwannee-river-lafayette-blue-peacock-slough': { sourceUrl: stateTrailCamps.url, note: 'Florida State Parks publishes this 8.3-mile river-camp leg.' },
  'suwannee-river-peacock-slough-adams-tract': { sourceUrl: stateTrailCamps.url, note: 'Florida State Parks publishes this 9.7-mile river-camp leg.' },
};
const currentAccessNotice = 'Florida State Parks currently reports Holton Creek River Camp closed after Hurricane Helene damage and the Suwannee River State Park campground closed to reservations and walk-ins. Verify current landing and overnight access before departure.';

const common = {
  name: 'Suwannee River', riverId: 'suwannee-river-florida', state: 'Florida', region: 'North Florida / Suwannee Basin', routeType: 'recreational' as const, scoreEligibility: 'scored' as const, gaugeSource: gauge,
  profile: { thresholdModel: 'two-sided' as const, tooLow: 50, idealMin: 51, idealMax: 58, tooHigh: 64, thresholdSource: trailGuide, thresholdSourceStrength: 'official' as const, rainfallSensitivity: 'high' as const, windSensitivity: 0.1, seasonMonths: [1,2,3,4,5,6,7,8,9,10,11,12], seasonNotes: 'White Springs stage responds to rainfall and basin rises. Check direct USGS 02315500 stage, trend, weather, flood notices and access conditions immediately before launch.', difficulty: 'moderate' as const, difficultyNotes: 'The upper Suwannee is a long, moving-water wilderness trail with current, strainers, remote banks and limited bailout options. The selected reaches end at named camps or managed parks.', confidenceNotes: 'The Suwannee River Water Management District publishes the White Springs stage bands used for upper-trail trip planning, while Florida DEP publishes the endpoint chain and mileposts. USGS 02315500 provides direct stage telemetry; the published bands are planning thresholds, not a safety guarantee.' },
  safetyProfile: { riskLevel: 'caution' as const, reviewStatus: 'reviewed' as const, hazards, safetyNotes: ['Wear a Coast Guard-approved PFD and carry communication, offline navigation, water and a shuttle plan.', 'Below 50 ft the river may be too low and require portaging; 59–63 ft brings faster current and caution; 64 ft or higher is not recommended for paddling.', 'Scout strainers, debris, steep banks and current changes from a safe position. Do not use private banks as bailout or camping sites.', 'Cold water, thunderstorms, fast rises and remote stretches require conservative turnaround decisions.'] },
  sourceLinks: [trailGuide, depDataBook, paddleGuide, statePark, stateTrailPage, stateTrailCamps, suwanneeStatePark, { label: 'USGS White Springs stage gauge', url: gauge.detailUrl, provider: 'usgs' as const }],
};

function makeRoute(spec: { id: string; reach: string; putIn: River['putIn']; takeOut: River['takeOut']; miles: number; summary: string; time: string; note: string; difficulty?: 'moderate' | 'hard'; watch?: string[] }): River {
  const profile = { ...common.profile, difficulty: spec.difficulty ?? common.profile.difficulty, difficultyNotes: spec.difficulty === 'hard' ? 'The full Stephen Foster-to-Spirit reach is a long advanced wilderness day with remote banks, sustained distance and limited bailout options; use a reliable shuttle and conservative turnaround plan.' : common.profile.difficultyNotes };
  const distanceEvidence = routeDistanceEvidence[spec.id] ?? { sourceUrl: depDataBook.url, note: 'Florida DEP’s data book publishes the Suwannee access sequence and river-mile markers for this reach.' };
  return { ...common, profile, id: spec.id, slug: spec.id, reach: spec.reach, putIn: spec.putIn, takeOut: spec.takeOut, latitude: spec.putIn!.latitude!, longitude: spec.putIn!.longitude!, summary: spec.summary, statusText: `Use direct USGS 02315500 stage and verify trend, weather, access, shuttle and river hazards before launch. ${currentAccessNotice}`, accessPoints: [{ ...spec.putIn!, id: `${spec.id}-put-in`, mileFromStart: 0, segmentKind: 'transition', note: spec.note }, { ...spec.takeOut!, id: `${spec.id}-take-out`, mileFromStart: spec.miles, segmentKind: 'transition', note: 'Confirm public water entry, parking, river-camp rules and current access notices before staging.' }], logistics: { distanceLabel: `About ${spec.miles} river miles`, estimatedPaddleTime: spec.time, shuttle: 'Stage the downstream vehicle at the named public access, then drive to the upstream launch. Confirm road and gate conditions before unloading.', permits: 'Confirm state-park, river-camp, private-facility and parking rules before departure; carry out all waste.', camping: 'No overnight camping is included in the day route. Use separately permitted river camps or a nearby booked campground.', campingClassification: 'nearby_basecamp', summary: spec.summary, accessCaveats: ['Use only the named public access or designated river-camp landing.', 'Do not treat private banks, docks or camps as public access.', currentAccessNotice, 'The route boundary ends at the named take-out; downstream mileage requires a separate access and hazard review.'], watchFor: spec.watch ?? ['Strainers, steep banks and changing current', 'Fast rises after rain and thunderstorms', 'Remote shoreline and limited bailout options'] }, evidenceNotes: [{ label: 'Named reach and access', value: `${spec.reach}; ${spec.miles} miles`, note: distanceEvidence.note, sourceUrl: distanceEvidence.sourceUrl }, { label: 'Scoring band', value: '51–58 ft ideal; below 50 ft too low; 59–63 ft swift/caution; 64+ ft not recommended', note: 'The Suwannee River Water Management District publishes White Springs stage cues for upper Suwannee paddling. Treat them as planning thresholds and verify the live trend.', sourceUrl: trailGuide.url }, { label: 'Gauge', value: 'USGS 02315500 White Springs stage', note: 'Direct gage-height telemetry for the upper Suwannee corridor; recheck current observation and trend before launch.', sourceUrl: gauge.detailUrl }] };
}

function makeExpeditionRoute(spec: { id: string; reach: string; putIn: River['putIn']; takeOut: River['takeOut']; miles: number; summary: string; time: string; note: string; watch?: string[] }): River {
  const expedition = makeRoute({ ...spec, difficulty: 'hard' });
  expedition.profile = {
    ...expedition.profile!,
    difficulty: 'hard',
    difficultyNotes: 'A multi-day Suwannee Wilderness Trail itinerary with remote shoreline, sustained distance, strainers and limited road access. Use a reliable shuttle, reserved river camps and a conservative turnaround plan.',
    confidenceNotes: 'Florida DEP publishes the named river-camp sequence and mileposts for this access-bounded itinerary. Direct USGS 02315500 White Springs stage supplies the established 50 ft low floor, 51–58 ft preferred band and 64 ft stop cue; verify current conditions locally.',
  };
  expedition.logistics = {
    ...expedition.logistics!,
    distanceLabel: `About ${spec.miles} river miles; multi-day staged itinerary`,
    estimatedPaddleTime: spec.time,
    camping: 'Use only currently open designated Suwannee River Wilderness Trail river camps or separately confirmed legal overnight facilities; confirm reservations, hunting-season notices, road access and river-only landing conditions before departure. Holton Creek River Camp and the Suwannee River State Park campground have current closure notices, so do not rely on either as an overnight stop. Never camp on private banks or unmarked shoreline.',
    campingClassification: 'overnight_capable',
    summary: spec.summary,
    watchFor: spec.watch ?? ['USGS 02315500 stage and rain-driven rises', 'Long remote shoreline, strainers and steep banks', 'River-camp reservations, hunting notices and daylight margin'],
  };
  expedition.safetyProfile = {
    ...expedition.safetyProfile!,
    safetyNotes: ['Wear a Coast Guard-approved PFD and carry communication, offline navigation, water, spare gear and a group rescue plan.', 'Treat 50 ft as the low-water guard, 51–58 ft as the preferred planning band, 59–63 ft as swift/caution and 64 ft or higher as a no-go cue; verify the live trend before launch.', 'Use only named state-park, county and designated river-camp landings. Reserve camps before departure and do not rely on private banks or unmarked shoreline for bailout.', currentAccessNotice, 'Plan around strainers, steep banks, thunderstorms, hunting notices and limited road access; keep enough daylight for every camp or take-out.'],
  };
  expedition.evidenceNotes = [
    ...(expedition.evidenceNotes ?? []),
    { label: 'Expedition camping', value: 'Open designated Suwannee River Wilderness Trail river camps only', note: `Florida DEP and State Parks identify the named river-camp chain. ${currentAccessNotice}`, sourceUrl: stateTrailPage.url },
  ];
  return expedition;
}

const waysideLaunch = { name: 'Suwannee River Wayside Park boat ramp (US 41)', latitude: 30.3258, longitude: -82.7388 };
const woodsFerryLanding = { name: 'Woods Ferry River Camp landing', latitude: 30.3539, longitude: -82.8554 };
const stephenFosterLaunch = { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 };
const outpostOvernight = { label: 'Suwannee River Outpost overnight trips and shuttles', url: 'https://www.suwanneeoutpost.com/overnight-trips', provider: 'local' as const };
const waysideId = 'suwannee-river-wayside-woods-ferry';
const waysideSummary = 'Start in White Springs at the US 41 bridge and paddle past Stephen Foster State Park to the river-left landing at Woods Ferry River Camp. After a reserved overnight stay, the next leg runs 10.8 miles to Spirit of the Suwannee Music Park.';
const waysideToWoodsFerry: River = {
  ...common,
  id: waysideId,
  slug: waysideId,
  reach: 'Suwannee River Wayside Park to Woods Ferry River Camp',
  putIn: waysideLaunch,
  takeOut: woodsFerryLanding,
  latitude: waysideLaunch.latitude,
  longitude: waysideLaunch.longitude,
  summary: waysideSummary,
  statusText: 'Check the White Springs gauge, river trend and forecast before launch. Florida DEP warns that levels above 62 ft can be dangerous and parks or camps may close. Confirm camp access and reservations with Florida State Parks.',
  accessPoints: [
    { ...waysideLaunch, id: `${waysideId}-put-in`, mileFromStart: 0, segmentKind: 'transition', note: 'Launch at the public ramp on the northeast side of the US 41 bridge. Arrange overnight parking and transport in advance.' },
    { ...stephenFosterLaunch, id: `${waysideId}-stephen-foster`, mileFromStart: 2.7, segmentKind: 'transition', note: 'The state park canoe launch is 2.7 miles downstream from Wayside. Starting here shortens the first day.' },
    { ...woodsFerryLanding, id: `${waysideId}-take-out`, mileFromStart: 13, segmentKind: 'transition', note: 'Land on river left at the designated camp landing. The nearby Woods Ferry Tract boat ramp is a separate facility.' },
  ],
  logistics: {
    summary: waysideSummary,
    distanceLabel: 'About 12–13 river miles',
    estimatedPaddleTime: 'Allow a full paddling day with time for stops and unloading at camp.',
    shuttle: 'For the White Springs to Outpost overnight, arrange the shuttle from the Outpost to Wayside before launching. Woods Ferry River Camp has no guest vehicle access. Arrange pickup at your final downstream landing.',
    camping: 'Reserve a campsite or sleeping platform at Woods Ferry River Camp before departure.',
    campingClassification: 'endpoint_campground',
    permits: 'Confirm your Woods Ferry reservation and the access arrangements for your final landing.',
    accessCaveats: ['The DEP trail guide discourages overnight parking at Wayside.', 'Water level affects the climb from the river to the camp.'],
    watchFor: ['Strainers and changing current', 'Steep banks at low water', 'Fast rises after rain'],
  },
  sourceLinks: [depDataBook, stateTrailCamps, stateTrailPage, outpostOvernight, trailGuide, { label: 'USGS White Springs gauge', url: gauge.detailUrl, provider: 'usgs' }],
  evidenceNotes: [
    { label: 'Access and mileage', value: 'About 12–13 river miles', note: 'DEP lists Wayside at river mile 171, Stephen Foster at 168.3 and the camp at 158. Florida State Parks places the camp at mile 159.3. The access-point mileages here follow the DEP data book.', sourceUrl: depDataBook.url },
    { label: 'Overnight itinerary', value: 'White Springs to Outpost', note: 'The Outpost identifies Wayside as the launch and Woods Ferry as the reserved camp option on its 22.5-mile overnight trip.', sourceUrl: outpostOvernight.url },
    { label: 'Scoring band', value: '51–58 ft preferred at White Springs', note: 'The district describes portaging below 50 ft, swift current at 59–63 ft and recommends against paddling at 64 ft or above.', sourceUrl: trailGuide.url },
  ],
};

const parkUrl = 'https://www.floridastateparks.org/parks-and-trails/';
const blueSprings = { label: 'Lafayette Blue Springs south boat ramp and park notices', url: parkUrl + 'lafayette-blue-springs-state-park/experiences-amenities', provider: 'local' as const };
const outpostHours = { label: 'Outpost hours and seasonal operations', url: 'https://www.suwanneeoutpost.com/hours', provider: 'local' as const };
const districtBands = {
  label: 'White Springs stage bands',
  value: 'Below 50 ft and at or above 64 ft',
  note: 'The water district describes shallow stretches below 50 ft and very fast current from 64 ft. Follow the stricter trip advice to skip above 62 ft. Local flooding can close access sooner.',
  sourceUrl: trailGuide.url,
};
const forestCamps = { label: 'Twin Rivers primitive camps, reservations and river approaches', provider: 'local' as const, url: 'https://floridastateforests.reserveamerica.com/camping/twin-rivers-primitive-campsites/r/campgroundDetails.do?contractCode=FLFS&parkId=1120134' };
const forestRules = { label: 'Twin Rivers permits and hunting closures', provider: 'local' as const, url: 'https://myfwc.com/recreation/cooperative/twin-rivers/' };
const forestAccess = { label: 'Florida Forest Service · Ellaville Tract', provider: 'local' as const, url: 'https://www.fdacs.gov/Forest-Wildfire/Our-Forests/State-Forests/Twin-Rivers-State-Forest/Recreation-at-Twin-Rivers-State-Forest' };
const forestOption = 'For groups continuing past the park, Ellaville Bluff is about 21.5 miles from the Music Park, beyond the confluence. Confirm paddle-in access, a Forest Service permit and a reservation. No camping during hunts. Skip this long stage without ample daylight and an earlier exit plan.';
const musicParkRules = { label: 'Music Park entry, parking and event rules', provider: 'local' as const, url: 'https://www.musicliveshere.com/rules-policies/' };
const stageAdvice = 'Check raw White Springs stage. Expect shallow sections at or below 52 ft and faster water above 58 ft. Skip above 62 ft. Local flooding can close access earlier.';
const campAccess = 'River camps have no guest vehicle access. Arrive by water and arrange transport at a separate road landing.';
const landingNotes: Record<string, string> = {
  woods: 'Use the Woods Ferry camp landing, separate from the tract boat ramp.',
  spirit: 'Confirm Music Park entry, fees and shuttle time with the Outpost.',
  park: 'Check park hours and ramp status. The campground is closed.',
  dowling: 'Look for the designated Dowling Park camp landing on river right.',
  blue: 'Use the south entrance boat ramp. Verify ramp access separately from swimming closures.',
  peacock: peacockApproach,
  adams: 'Land on river right. Arrange onward travel from camp. The Outpost itinerary continues to Branford.',
};

function corridorRoute(route: River, mileage: string): River {
  const leg = suwanneeLeg(route.slug)!;
  const logistics = route.logistics!;
  const conflict = leg.overnightConflict;
  const peacock = leg.start === 'peacock' || leg.end === 'peacock';
  const throughPark = conflict && leg.end !== 'park';
  const local = leg.stations.map(s => s.name).join(', ');
  const scope = local
    ? 'White Springs is an upstream reference. Local high-water checks at ' + local + ' can restrict this trip. Check tributary rises and forecasts separately.'
    : 'White Springs is an upper-river reference. Recheck local current and forecasts before departure.';
  const endpoint = (point: River['putIn'], camp: boolean) => camp ? { ...point!, noVehicleAccess: true as const } : point;
  const start = endpoint(route.putIn, leg.fromCamp);
  const end = endpoint(route.takeOut, leg.toCamp);
  const camping = conflict
    ? leg.warning + ' Do not rely on an unnamed primitive site, a sandbar or Holton Creek Wildlife Management Area. ' +
      (throughPark ? forestOption : 'Ellaville Bluff is beyond this take-out. Skip this overnight without a confirmed legal stop before the park.')
    : 'Reserve each river camp in advance and check hunting notices. Use only open designated sites. The Suwannee River State Park campground is closed.';
  const shuttle = leg.start === 'wayside' ? logistics.shuttle
    : (leg.fromCamp || leg.toCamp ? campAccess + ' ' : '') +
      'Confirm the exact shuttle endpoints, parking and gate hours before launch. A stop on a longer trip does not guarantee pickup.';
  return {
    ...route, putIn: start, takeOut: end,
    statusText: leg.warning + ' ' + stageAdvice,
    accessPoints: route.accessPoints!.map((point, i, all) => {
      const key = i === 0 ? leg.start : i === all.length - 1 ? leg.end : '';
      if (!landingNotes[key]) return point;
      const camp = i === 0 ? leg.fromCamp : leg.toCamp;
      return { ...point, ...(camp ? {noVehicleAccess: true as const} : {}), note: landingNotes[key] + (camp ? ' ' + campAccess : '') };
    }),
    profile: { ...route.profile, confidenceNotes: scope, seasonNotes: 'Check stage and daylight year-round. Confirm winter shuttle hours, cold-water protection and storm closures.',
      difficultyNotes: 'Moving water, strainers, steep landings and remote banks limit exits. Allow extra time for loaded boats and low water.' },
    safetyProfile: { ...common.safetyProfile, safetyNotes: [
      common.safetyProfile.safetyNotes[0], stageAdvice, scope, ...common.safetyProfile.safetyNotes.slice(2),
      ...(conflict ? [camping, 'Do not count on Gibson Park as an emergency road exit. Check county closure notices.'] : []),
    ] },
    logistics: { ...logistics, shuttle, camping,
      distanceLabel: conflict || (route.accessPoints?.at(-1)?.mileFromStart ?? 0) > 20
        ? logistics.distanceLabel + ' · multi-day staged itinerary' : logistics.distanceLabel,
      campingClassification: conflict ? 'unknown' : leg.toCamp || leg.fromCamp ? 'endpoint_campground' : 'overnight_capable',
      accessCaveats: [campAccess, ...(leg.start === 'wayside' ? logistics.accessCaveats! : []),
        'Confirm managed ramp access and overnight parking. Do not use private shorelines.',
        'Use the map and GPX for planning only. Verify actual bends, landings and obstructions.'] },
    sourceLinks: [...route.sourceLinks.filter(s => ![paddleGuide.url, statePark.url, outpostOvernight.url, suwanneeStatePark.url].includes(s.url)),
      outpostOvernight, outpostHours, suwanneeStatePark,
      ...(throughPark ? [forestCamps, forestRules, forestAccess] : []),
      ...(leg.start === 'blue' || leg.end === 'blue' || (leg.stations.length > 1 && leg.stations.some(s => s.nws === 'lurf1')) ? [blueSprings] : []),
      ...(conflict ? [
        {label: 'Holton Creek WMA restrictions', provider: 'local' as const, url: 'https://myfwc.com/recreation/cooperative/holton-creek/'},
        {label: 'Hamilton County park notices', provider: 'local' as const, url: 'https://hamiltoncountyfl.com/parks-recreation/'},
      ] : []),
      ...leg.stations.map(s => ({label: 'NWS ' + s.name + ' flood stages', provider: 'local' as const, url: 'https://water.noaa.gov/gauges/' + s.nws})),
    ],
    evidenceNotes: [
      {label: 'Access and mileage', value: logistics.distanceLabel!, note: mileage, sourceUrl: depDataBook.url},
      ...(peacock ? [{label: 'Peacock Slough landing', value: 'River left at the camp stairs', note: peacockApproach, sourceUrl: depDataBook.url}] : []),
      ...(throughPark ? [{label: 'Downstream camping option', value: 'Ellaville Bluff Primitive Group Camp', note: forestOption, sourceUrl: forestCamps.url}] : []),
      {label: 'Overnight access', value: leg.warning, note: campAccess, sourceUrl: stateTrailPage.url},
      districtBands,
      {label: 'Stage limits', value: stageAdvice, note: scope, sourceUrl: depDataBook.url},
      {label: 'Shuttle', value: conflict ? 'Overnight stop unresolved' : 'Part of a longer itinerary', note: shuttle!, sourceUrl: outpostOvernight.url},
    ],
  };
}

const musicParkLanding = { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 };
const overnightId = 'suwannee-river-white-springs-outpost';
const overnightSummary = 'Meet at Suwannee River Outpost inside Spirit of the Suwannee Music Park for the shuttle to White Springs. Paddle from the Wayside Park ramp to Woods Ferry River Camp on day one. Return by river to the Outpost on day two.';
const overnightWarning = suwanneeLeg(overnightId)!.warning;
const woodsCamp = { label: 'Florida State Parks · Woods Ferry reservations, access and mileage', url: parkUrl + 'woods-ferry-river-camp', provider: 'local' as const };
const shuttleRates = { label: 'Outpost shuttle service and meeting arrangements', url: 'https://www.suwanneeoutpost.com/rentals-and-shuttles', provider: 'local' as const };
const overnight: River = {
  ...common,
  id: overnightId,
  slug: overnightId,
  reach: 'White Springs to Suwannee River Outpost via Woods Ferry',
  aliases: ['White Springs to Outpost', 'Wayside Park to Spirit of the Suwannee Music Park'],
  summary: overnightSummary,
  statusText: overnightWarning + ' ' + stageAdvice,
  latitude: waysideLaunch.latitude,
  longitude: waysideLaunch.longitude,
  putIn: waysideLaunch,
  takeOut: musicParkLanding,
  profile: {
    ...common.profile,
    difficulty: 'hard',
    difficultyNotes: 'Two full paddling days with loaded boats, a steep camp approach and limited road exits. Leave daylight for unloading and setting up camp.',
    seasonNotes: 'The Outpost operates year-round as conditions allow. Confirm shorter winter hours, shuttle times and park entry before travel.',
    confidenceNotes: 'White Springs measures the launch area. The daily score cannot confirm camp availability or conditions for the return day.',
  },
  accessPoints: [
    { ...waysideLaunch, id: overnightId + '-put-in', mileFromStart: 0, segmentKind: 'transition',
      note: 'Use the public ramp on the northeast side of the US 41 bridge. The Stephen Foster launch is 2.7 miles downstream.' },
    { ...woodsFerryLanding, id: overnightId + '-woods-ferry', mileFromStart: 11.7, segmentKind: 'transition', noVehicleAccess: true,
      note: 'Overnight stop on river left. Look for the boardwalk up the bluff. No guest vehicle access. The tract boat ramp is separate.' },
    { ...musicParkLanding, id: overnightId + '-take-out', mileFromStart: 22.5, segmentKind: 'transition',
      note: 'Land on river left inside the Music Park. Confirm the Outpost return point and check-in procedure before the shuttle.' },
  ],
  logistics: {
    summary: overnightSummary,
    distanceLabel: '22.5 river miles · overnight',
    estimatedPaddleTime: 'Two paddling days with one night at Woods Ferry',
    shuttle: 'Meet at the Outpost first at 2461 95th Drive, Live Oak. Use designated Outpost parking, included for the whole trip. Confirm gate access and shuttle timing before travel. The drive upriver takes about 25–30 minutes. Paddle back to the Music Park.',
    camping: 'Reserve a screened platform or tent space at Woods Ferry before departure. Confirm availability separately from boat rental. No guest vehicle access.',
    campingClassification: 'on_route_campsite',
    permits: 'Check in at the Music Park office or gate. Allow for admission, a possible vehicle pass and separate park and Outpost waivers. Check event restrictions before booking.',
    accessCaveats: [
      'Plan for about 12–13 miles on day one and 10–11 on day two. Scout the left-bank camp early. Published camp mileposts differ.',
      'Do not rely on overnight parking at Wayside or a road pickup at camp. Confirm an exit plan before launching.',
      'The GPX is a planning aid. River bends, landings and obstacles can change.',
    ],
    watchFor: ['Fast rises and flooded banks after rain', 'Strainers and exposed limestone at low water', 'Steep boardwalks and limited daylight at camp'],
  },
  safetyProfile: { ...common.safetyProfile, safetyNotes: [
    common.safetyProfile.safetyNotes[0], overnightWarning, stageAdvice,
    'Check the stage trend, thunderstorms and closures before each leg. Carry cold-water protection and a communication plan for remote stretches.',
    'Scout strainers and steep landings early. Never assume a private bank or sandbar is available for a stop.',
  ] },
  sourceLinks: [outpostOvernight, woodsCamp, depDataBook, stateTrailPage, shuttleRates, musicParkRules, outpostHours, trailGuide,
    { label: 'Outpost meeting point and driving directions', url: 'https://www.suwanneeoutpost.com/directions', provider: 'local' },
    { label: 'Outpost reservations, waivers and changing conditions', url: 'https://www.suwanneeoutpost.com/faq', provider: 'local' },
    { label: 'USGS 02315500 · White Springs stage', url: gauge.detailUrl, provider: 'usgs' }],
  evidenceNotes: [
    { label: 'Itinerary', value: 'White Springs to Outpost · 22.5 miles', note: 'The Outpost lists the Wayside shuttle, Woods Ferry overnight option and return to the Outpost.', sourceUrl: outpostOvernight.url },
    { label: 'Vehicle and park entry', value: 'Outpost parking included', note: 'The Outpost includes parking for the full trip. Park admission and event requirements are separate. Return by daylight.', sourceUrl: shuttleRates.url },
    { label: 'Camp split', value: 'About 11.7 and 10.8 miles', note: 'Use the State Parks camp mile of 159.3 and its 10.8-mile second day. The camp has no road shuttle.', sourceUrl: woodsCamp.url },
    { label: 'Landing coordinates', value: 'DEP river miles 171, 158 and 148.5', note: 'DEP places the same camp at mile 158, giving 13 and 9.5 miles. Both sets total 22.5 miles. Use the landing and signs to locate camp.', sourceUrl: depDataBook.url },
    districtBands,
    { label: 'Daily stage check', value: stageAdvice, note: 'DEP warns of danger and possible closures above 62 ft. Check the gauge again before leaving camp.', sourceUrl: depDataBook.url },
  ],
};

const gibsonNotice = 'Gibson Park access is uncertain. The county posts a closure, while the state lists the boat ramp open. Confirm the ramp and parking with Hamilton County before travel. Skip this route if unconfirmed.';

function checkGibsonAccess(route: River): River {
  const isGibson = (point: River['putIn']) => point?.name === 'Gibson County Park river landing';
  if (!isGibson(route.putIn) && !isGibson(route.takeOut)) return route;
  const county = { label: 'Hamilton County park notices', provider: 'local' as const, url: 'https://hamiltoncountyfl.com/parks-recreation/' };
  return {
    ...route,
    embedAccessNotice: { message: gibsonNotice, source: county },
    statusText: gibsonNotice + ' ' + route.statusText,
    accessPoints: route.accessPoints?.map(point => isGibson(point) ? { ...point, note: gibsonNotice } : point),
    logistics: { ...route.logistics!, accessCaveats: [gibsonNotice, ...route.logistics!.accessCaveats!] },
    sourceLinks: [...route.sourceLinks,
      county,
      { label: 'FWC Hutch Gibson Park ramp inventory', provider: 'local', url: 'https://gis.myfwc.com/mapping/rest/services/Open_Data/FWC_Florida_Boat_Ramp_Inventory/MapServer/4/query?where=RampID%3D%27HM10001DU%27&outFields=*&returnGeometry=false&f=pjson' },
    ],
    evidenceNotes: [{ label: 'Gibson Park', value: 'Verify before using this landing', note: gibsonNotice, sourceUrl: county.url }, ...route.evidenceNotes!],
  };
}

export const floridaSuwanneeRoutes: River[] = [
  overnight,
  corridorRoute(waysideToWoodsFerry, "DEP mileposts 171 and 158 imply 13 miles. State Parks places camp at 159.3, about 11.7 miles from the ramp."),
  makeRoute({ id: 'suwannee-river-stephen-foster-woods-ferry', reach: 'Stephen Foster Folk Culture Center State Park to Woods Ferry River Camp', putIn: stephenFosterLaunch, takeOut: woodsFerryLanding, miles: 10.3, summary: 'A source-mapped upper Suwannee reach from the managed Stephen Foster launch to Woods Ferry River Camp.', time: 'Allow 5–7 hours with current, stops and shuttle timing', note: 'Stephen Foster is a state-park launch with road access. Woods Ferry is a designated Suwannee River Wilderness Trail river camp; confirm the landing and road access before staging.' }),
  corridorRoute(makeRoute({ id: 'suwannee-river-woods-ferry-spirit', reach: 'Woods Ferry River Camp to Spirit of the Suwannee Music Park', putIn: woodsFerryLanding, takeOut: musicParkLanding, miles: 10.8, summary: "Continue from the Woods Ferry camp landing to the managed landing at Spirit of the Suwannee Music Park on river left. Confirm check-in and take-out arrangements with the Outpost.", time: "Allow 5–7 hours of paddling plus unloading and transport.", note: '' }),
    "State Parks lists 10.8 miles. DEP mileposts 158 and 148.5 imply 9.5 miles. Treat the camp as a landmark and scout the landing."),
  makeRoute({ id: 'suwannee-river-stephen-foster-spirit', reach: 'Stephen Foster Folk Culture Center State Park to Spirit of the Suwannee Music Park', putIn: { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 }, takeOut: { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 }, miles: 20.2, summary: 'The published Stephen Foster-to-Spirit of the Suwannee Wilderness Trail day, combining the two access-bounded reaches for an advanced long paddle.', time: 'Allow a full 8–12 hour day only with an early start, reliable shuttle and daylight margin', note: 'Florida Paddling Trails publishes this approximately 20-mile advanced itinerary. Woods Ferry is an intermediate river-camp bail-out, but do not rely on it without confirming landing and road logistics.', difficulty: 'hard', watch: ['Long distance and remote shoreline', 'Strainers, steep banks and fast rises', 'Limited daylight and bailout options'] }),
  makeRoute({ id: 'suwannee-river-gibson-suwannee-state-park', reach: 'Gibson County Park to Suwannee River State Park', putIn: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, takeOut: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, miles: 7.7, summary: 'A mid-Suwannee Wilderness Trail day reach from the Gibson County Park landing to Suwannee River State Park.', time: 'Allow 4–6 hours with current, stops and shuttle timing', note: 'The Florida DEP data book places Gibson County Park at river mile 135.4 and Suwannee River State Park at mile 127.7, both on the river’s public access chain. Confirm current county-park landing, state-park hours, parking and shuttle logistics before launch.', watch: ['Steep limestone banks and strainers', 'High water after rain and thunderstorms', 'State-park landing, hours and parking'] }),
  corridorRoute(makeRoute({ id: 'suwannee-river-suwannee-state-park-dowling-park', reach: 'Suwannee River State Park to Dowling Park River Camp', putIn: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, takeOut: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, miles: 14.7, summary: "Leave the state park ramp above the Withlacoochee confluence. Look for the Dowling Park camp on river right around the bend, across from Advent Christian Village.", time: "Allow 7–10 hours of paddling plus time to reach camp before dark.", note: '', difficulty: 'hard' }),
    "State Parks lists 14.7 miles, consistent with DEP mileposts 127.7 to 113."),
  corridorRoute(makeRoute({ id: 'suwannee-river-dowling-lafayette-blue', reach: 'Dowling Park River Camp to Lafayette Blue Springs State Park', putIn: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, takeOut: { name: 'Lafayette Blue Springs State Park boat access', latitude: 30.1271, longitude: -83.2254 }, miles: 9.7, summary: "Continue from the river-right camp at Dowling Park to the Lafayette Blue Springs south entrance boat ramp. Verify the river-right approach before leaving camp.", time: "Allow 5–8 hours of paddling plus time for retrieval.", note: '' }),
    "State Parks lists 9.7 miles. DEP mileposts 113 to 103 imply 10 miles."),
  corridorRoute(makeRoute({ id: 'suwannee-river-lafayette-blue-peacock-slough', reach: 'Lafayette Blue Springs State Park to Peacock Slough River Camp', putIn: { name: 'Lafayette Blue Springs State Park boat access (water-entry edge)', latitude: 30.1271, longitude: -83.2254 }, takeOut: peacockSlough, miles: 8.3, summary: "Launch at the south entrance boat ramp at Lafayette Blue Springs. Look for the Peacock Slough camp landing on river left. The nearby springs park is a separate destination.", time: "Allow 4–6 hours of paddling plus time to secure boats at camp.", note: '' }),
    "State Parks lists 8.3 miles. DEP mileposts 103 to 95.8 imply 7.2 miles. Allow for the longer estimate."),
  makeRoute({ id: 'suwannee-river-gibson-dowling-park', reach: 'Gibson County Park to Dowling Park River Camp', putIn: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, takeOut: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, miles: 22.4, summary: 'A longer Suwannee Wilderness Trail itinerary linking Gibson County Park with the managed Dowling Park river camp.', time: 'Allow 10–14 hours or plan a permitted overnight split at a river camp', note: 'The DEP data book places Gibson at river mile 135.4 and Dowling Park at river mile 113.0. Use the named public landing and reserve the river camp if splitting the long reach.', difficulty: 'hard', watch: ['Long distance and remote shoreline', 'Strainers, steep banks and fast rises', 'Dowling Park river-only landing and reservations'] }),
  corridorRoute(makeRoute({ id: 'suwannee-river-state-park-lafayette-blue', reach: 'Suwannee River State Park to Lafayette Blue Springs State Park', putIn: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, takeOut: { name: 'Lafayette Blue Springs State Park boat access', latitude: 30.1271, longitude: -83.2254 }, miles: 24.7, summary: "Start at the state park ramp and pass the Withlacoochee confluence. Split the trip at Dowling Park camp if reserved. Exit at the Lafayette Blue Springs south entrance ramp.", time: "About 12–16 hours of paddling. Plan a confirmed overnight split.", note: '', difficulty: 'hard' }),
    "DEP mileposts 127.7 to 103 give 24.7 miles. State Parks legs total 24.4 miles. Allow about 25 miles."),
  makeRoute({ id: 'suwannee-river-gibson-lafayette-blue', reach: 'Gibson County Park to Lafayette Blue Springs State Park', putIn: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, takeOut: { name: 'Lafayette Blue Springs State Park boat access', latitude: 30.1271, longitude: -83.2254 }, miles: 32.9, summary: 'The complete mid-Suwannee Wilderness Trail itinerary from Gibson County Park through the state park and Dowling Park to Lafayette Blue Springs.', time: 'Plan a multi-day expedition with reserved river camps, a reliable shuttle and daylight margin', note: 'The DEP milepost chain supports this 32.9-mile itinerary through the documented Gibson, Suwannee River State Park, Dowling Park and Lafayette Blue access sequence. Do not attempt without a multi-day plan and confirmed camp logistics.', difficulty: 'hard', watch: ['Multi-day distance and remote shoreline', 'Strainers, steep banks and fast rises', 'River-camp reservations, storms and limited bailout'] }),
  makeRoute({ id: 'suwannee-river-spirit-holton-creek', reach: 'Spirit of the Suwannee Music Park to Holton Creek River Camp', putIn: { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 }, takeOut: holtonCreek, miles: 7.6, summary: 'A source-documented Suwannee River Wilderness Trail reach from the Spirit of the Suwannee hub to Holton Creek River Camp.', time: 'Allow 4–6 hours with current, stops and shuttle timing', note: 'Florida State Parks identifies Holton Creek as 7.6 river miles from Spirit of the Suwannee and a designated river camp. Confirm the private-park launch, camp reservation and river-only landing before departure.', watch: ['Strainers, steep banks and changing current', 'Private-park hours and river-camp reservation', 'Fast rises after rain and thunderstorms'] }),
  makeRoute({ id: 'suwannee-river-holton-suwannee-state-park', reach: 'Holton Creek River Camp to Suwannee River State Park', putIn: holtonCreek, takeOut: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, miles: 13.2, summary: 'A managed Suwannee river-camp reach from Holton Creek to the Suwannee River State Park boat ramp.', time: 'Allow 6–9 hours with current, stops and shuttle timing', note: 'Florida State Parks identifies Holton Creek to Suwannee River State Park as a common 13.2-mile choice. Confirm the river-camp landing, state-park hours, parking and take-out before launch.', difficulty: 'hard', watch: ['Long distance and remote shoreline', 'Strainers, steep banks and fast rises', 'State-park hours and river-camp landing'] }),
  makeRoute({ id: 'suwannee-river-holton-dowling-park', reach: 'Holton Creek River Camp to Dowling Park River Camp', putIn: holtonCreek, takeOut: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, miles: 27.9, summary: 'A long Suwannee Wilderness Trail itinerary from Holton Creek through Suwannee River State Park to Dowling Park River Camp.', time: 'Plan a full day or permitted overnight split with a reliable shuttle', note: 'Florida State Parks documents the 27.9-mile Holton-to-Dowling choice and identifies the intermediate Suwannee River State Park access. Reserve a legal river camp if splitting the distance.', difficulty: 'hard', watch: ['Long distance and remote shoreline', 'Strainers, steep banks and fast rises', 'Intermediate park access and river-camp reservations'] }),
  corridorRoute(makeRoute({ id: 'suwannee-river-dowling-peacock-slough', reach: 'Dowling Park River Camp to Peacock Slough River Camp', putIn: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, takeOut: peacockSlough, miles: 18, summary: "Leave Dowling Park camp and pass Lafayette Blue Springs on river right before reaching Peacock Slough on river left. Check the weather and daylight for this long stage.", time: "Allow 8–12 hours of paddling or arrange an overnight split at Lafayette Blue Springs.", note: '', difficulty: 'hard' }),
    "State Parks lists 18 miles. DEP mileposts 113 to 95.8 imply 17.2 miles."),
  corridorRoute(makeRoute({ id: 'suwannee-river-peacock-slough-adams-tract', reach: 'Peacock Slough River Camp to Adams Tract River Camp', putIn: peacockSlough, takeOut: adamsTract, miles: 9.7, summary: "Paddle from the river-left Peacock Slough landing toward Adams Tract. Arrange a later road pickup if ending the day at camp. Branford is a separate leg.", time: "Allow 5–8 hours of paddling plus time for landing and camp setup.", note: '' }),
    "State Parks lists 9.7 miles. DEP mileposts 95.8 to 85.2 imply 10.6 miles. Plan for the longer distance."),
  corridorRoute(makeRoute({ id: 'suwannee-river-spirit-suwannee-state-park', reach: 'Spirit of the Suwannee Music Park to Suwannee River State Park', putIn: { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 }, takeOut: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, miles: 20.8, summary: "Leave the Outpost and exit on river left at the park ramp before the Withlacoochee confluence. The advertised overnight stop at Holton Creek is closed.", time: "About 8–12 hours of paddling. Confirm a legal overnight stop and adequate daylight before committing.", note: '', difficulty: 'hard' }),
    "DEP mileposts 148.5 to 127.7 give 20.8 miles. The Outpost quotes 20.5 miles."),
  corridorRoute(makeRoute({ id: 'suwannee-river-spirit-dowling-park', reach: 'Spirit of the Suwannee Music Park to Dowling Park River Camp', putIn: { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 }, takeOut: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, miles: 35.5, summary: "Follow the river past Holton Creek and the state park to Dowling Park camp. Confirm the first overnight stop before committing to the remote stretch past the Withlacoochee.", time: "Plan multiple days with a confirmed overnight itinerary.", note: '', difficulty: 'hard' }),
    "DEP mileposts 148.5 to 113 give 35.5 miles. The park ramp is about 20.8 miles from the start."),
  corridorRoute(makeRoute({ id: 'suwannee-river-spirit-lafayette-blue', reach: 'Spirit of the Suwannee Music Park to Lafayette Blue Springs State Park', putIn: { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 }, takeOut: { name: 'Lafayette Blue Springs State Park boat access', latitude: 30.1271, longitude: -83.2254 }, miles: 46.0, summary: "Pass the state park ramp and the Withlacoochee confluence, then Dowling Park on the way to the Lafayette Blue Springs boat ramp. Resolve the overnight gap before launch.", time: "Plan multiple days with a confirmed overnight itinerary.", note: '', difficulty: 'hard' }),
    "About 46 miles. DEP mileposts 148.5 to 103 give 45.5 miles."),
  makeExpeditionRoute({ id: 'suwannee-river-state-park-peacock-slough', reach: 'Suwannee River State Park to Peacock Slough River Camp', putIn: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, takeOut: peacockSlough, miles: 32.7, summary: 'A long Suwannee Wilderness Trail itinerary from the state park through Dowling Park to Peacock Slough River Camp.', time: 'Plan a multi-day itinerary or a full expert day with reserved camp and daylight margin', note: 'Dowling Park is the documented intermediate river-camp access; reserve the camp and confirm the state-park ramp and Peacock Slough river-only landing before launch.' }),
  corridorRoute(makeRoute({ id: 'suwannee-river-state-park-adams-tract', reach: 'Suwannee River State Park to Adams Tract River Camp', putIn: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, takeOut: adamsTract, miles: 42.4, summary: "From the state park ramp, plan stops around Dowling Park, Lafayette Blue Springs and Peacock Slough. Confirm a separate onward route from Adams Tract to a road landing.", time: "Plan multiple days and confirm each overnight stop.", note: '', difficulty: 'hard' }),
    "State Parks legs total 42.4 miles. DEP mileposts 127.7 to 85.2 give 42.5 miles."),
  corridorRoute(makeRoute({ id: 'suwannee-river-dowling-adams-tract', reach: 'Dowling Park River Camp to Adams Tract River Camp', putIn: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, takeOut: adamsTract, miles: 27.7, summary: "Continue from Dowling Park through Lafayette Blue Springs and Peacock Slough to Adams Tract. Verify overnight space and plan a separate river exit with road access.", time: "Plan multiple days with an overnight split and time for a downstream exit.", note: '', difficulty: 'hard' }),
    "State Parks legs total 27.7 miles. DEP mileposts 113 to 85.2 imply 27.8 miles."),
  makeExpeditionRoute({ id: 'suwannee-river-holton-lafayette-blue', reach: 'Holton Creek River Camp to Lafayette Blue Springs State Park', putIn: holtonCreek, takeOut: { name: 'Lafayette Blue Springs State Park boat access', latitude: 30.1271, longitude: -83.2254 }, miles: 38.4, summary: 'A multi-day Suwannee itinerary from Holton Creek through the state park and Dowling Park to Lafayette Blue Springs.', time: 'Plan a multi-day expedition with reserved camps and daylight margin', note: 'Use Suwannee River State Park and Dowling Park as documented intermediate exits; reserve camps and confirm Lafayette Blue access before departure.' }),
  makeExpeditionRoute({ id: 'suwannee-river-holton-peacock-slough', reach: 'Holton Creek River Camp to Peacock Slough River Camp', putIn: holtonCreek, takeOut: peacockSlough, miles: 45.9, summary: 'A long Suwannee Wilderness Trail itinerary from Holton Creek through the state park and Dowling Park to Peacock Slough.', time: 'Plan a multi-day expedition with reserved river camps, reliable shuttle and daylight margin', note: 'Use Suwannee River State Park and Dowling Park as documented intermediate camps or bailouts; confirm river-only landings and reservations before launch.' }),
  makeExpeditionRoute({ id: 'suwannee-river-spirit-peacock-slough', reach: 'Spirit of the Suwannee Music Park to Peacock Slough River Camp', putIn: { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 }, takeOut: peacockSlough, miles: 53.5, summary: 'A multi-day Suwannee Wilderness Trail itinerary from Spirit through Holton Creek, the state park and Dowling Park to Peacock Slough.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and substantial daylight margin', note: 'Use Holton Creek, Suwannee River State Park and Dowling Park as documented intermediate river camps; confirm river-only landings, reservations and hunting notices before departure.' }),
  makeExpeditionRoute({ id: 'suwannee-river-holton-adams-tract', reach: 'Holton Creek River Camp to Adams Tract River Camp', putIn: holtonCreek, takeOut: adamsTract, miles: 55.6, summary: 'The complete lower Suwannee river-camp itinerary from Holton Creek through the state park, Dowling Park and Peacock Slough to Adams Tract.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and substantial daylight margin', note: 'Use Suwannee River State Park, Dowling Park and Peacock Slough as documented intermediate river camps; confirm reservations, hunting notices and current landings before committing.' }),
  makeExpeditionRoute({ id: 'suwannee-river-stephen-foster-holton', reach: 'Stephen Foster Folk Culture Center State Park to Holton Creek River Camp', putIn: { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 }, takeOut: holtonCreek, miles: 27.4, summary: 'A staged Suwannee Wilderness Trail itinerary from Stephen Foster through Woods Ferry and Spirit of the Suwannee to Holton Creek River Camp.', time: 'Plan a full day or reserved overnight split with reliable shuttle and daylight margin', note: 'Use Woods Ferry and Spirit of the Suwannee as documented intermediate access or bailout points; reserve Holton Creek before departure and confirm each river-only landing.' }),
  makeExpeditionRoute({ id: 'suwannee-river-stephen-foster-suwannee-state-park', reach: 'Stephen Foster Folk Culture Center State Park to Suwannee River State Park', putIn: { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 }, takeOut: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, miles: 40.6, summary: 'A multi-day upper Suwannee itinerary from Stephen Foster through Woods Ferry, Spirit and Holton Creek to the Suwannee River State Park ramp.', time: 'Plan a multi-day expedition with reserved river camps and daylight margin', note: 'Use Woods Ferry, Spirit and Holton Creek as documented intermediate camps or bailouts; confirm reservations, state-park hours and every river-only landing before launch.' }),
  makeExpeditionRoute({ id: 'suwannee-river-stephen-foster-dowling-park', reach: 'Stephen Foster Folk Culture Center State Park to Dowling Park River Camp', putIn: { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 }, takeOut: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, miles: 55.3, summary: 'A long Suwannee Wilderness Trail itinerary from Stephen Foster through the state park and river-camp chain to Dowling Park.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and substantial daylight margin', note: 'Use Woods Ferry, Spirit, Holton Creek and Suwannee River State Park as documented intermediate camps or bailouts; reserve Dowling Park and verify river-only landings before departure.' }),
  makeExpeditionRoute({ id: 'suwannee-river-stephen-foster-lafayette-blue', reach: 'Stephen Foster Folk Culture Center State Park to Lafayette Blue Springs State Park', putIn: { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 }, takeOut: { name: 'Lafayette Blue Springs State Park boat access', latitude: 30.1271, longitude: -83.2254 }, miles: 65.8, summary: 'The complete staged Suwannee Wilderness Trail itinerary from Stephen Foster through the documented river camps to Lafayette Blue Springs.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and substantial daylight margin', note: 'Use Woods Ferry, Spirit, Holton Creek, Suwannee River State Park and Dowling Park as documented intermediate camps or bailouts; confirm reservations, hunting notices and Lafayette Blue access before committing.' }),
  makeExpeditionRoute({ id: 'suwannee-river-woods-ferry-holton', reach: 'Woods Ferry River Camp to Holton Creek River Camp', putIn: { name: 'Woods Ferry River Camp landing', latitude: 30.3539, longitude: -82.8554 }, takeOut: holtonCreek, miles: 17.1, summary: 'A Suwannee Wilderness Trail camp-to-camp itinerary from Woods Ferry through Spirit of the Suwannee to Holton Creek.', time: 'Allow 8–12 hours or split at Spirit with a reserved river camp', note: 'Spirit of the Suwannee is the documented intermediate access and bailout. Confirm both river-camp reservations, river-only landings and shuttle road conditions before departure.' }),
  makeExpeditionRoute({ id: 'suwannee-river-woods-ferry-suwannee-state-park', reach: 'Woods Ferry River Camp to Suwannee River State Park', putIn: { name: 'Woods Ferry River Camp landing', latitude: 30.3539, longitude: -82.8554 }, takeOut: { name: 'Suwannee River State Park boat ramp', latitude: 30.3877, longitude: -83.1689 }, miles: 30.3, summary: 'A long Suwannee itinerary from Woods Ferry through Spirit and Holton Creek to the Suwannee River State Park ramp.', time: 'Plan a full day or reserved overnight split with daylight margin', note: 'Use Spirit and Holton Creek as documented intermediate river-camp bailouts; confirm Woods Ferry reservations, state-park hours and every landing before launch.' }),
  makeExpeditionRoute({ id: 'suwannee-river-woods-ferry-dowling-park', reach: 'Woods Ferry River Camp to Dowling Park River Camp', putIn: { name: 'Woods Ferry River Camp landing', latitude: 30.3539, longitude: -82.8554 }, takeOut: { name: 'Dowling Park River Camp landing', latitude: 30.2463, longitude: -83.2461 }, miles: 45.0, summary: 'A staged Suwannee Wilderness Trail itinerary from Woods Ferry through Spirit, Holton Creek and the state park to Dowling Park.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and daylight margin', note: 'Use Spirit, Holton Creek and Suwannee River State Park as documented intermediate camps or bailouts; reserve Dowling Park and confirm river-only landings before departure.' }),
  makeExpeditionRoute({ id: 'suwannee-river-woods-ferry-lafayette-blue', reach: 'Woods Ferry River Camp to Lafayette Blue Springs State Park', putIn: { name: 'Woods Ferry River Camp landing', latitude: 30.3539, longitude: -82.8554 }, takeOut: { name: 'Lafayette Blue Springs State Park boat access', latitude: 30.1271, longitude: -83.2254 }, miles: 55.5, summary: 'A multi-day Suwannee Wilderness Trail itinerary from Woods Ferry through the state park and designated river camps to Lafayette Blue.', time: 'Plan a multi-day expedition with reserved camps and substantial daylight margin', note: 'Use Spirit, Holton Creek, Suwannee River State Park and Dowling Park as documented intermediate camps or bailouts; confirm reservations, hunting notices and Lafayette Blue access before committing.' }),
  makeRoute({ id: 'suwannee-river-gibson-holton', reach: 'Gibson County Park to Holton Creek River Camp', putIn: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, takeOut: holtonCreek, miles: 11.0, summary: 'A mid-Suwannee access-chain day reach from Gibson County Park through the Spirit corridor to Holton Creek River Camp.', time: 'Allow 6–9 hours with current, stops and shuttle timing', note: 'The DEP access chain places Gibson, Spirit and Holton Creek on the same public corridor. Use Spirit as an intermediate bailout, confirm the river-camp landing and do not rely on private shoreline.' }),
  makeExpeditionRoute({ id: 'suwannee-river-gibson-peacock-slough', reach: 'Gibson County Park to Peacock Slough River Camp', putIn: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, takeOut: peacockSlough, miles: 40.4, summary: 'A staged Suwannee Wilderness Trail itinerary from Gibson through the state park and Dowling Park to Peacock Slough River Camp.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and daylight margin', note: 'Confirm all stops separately. Do not rely on Holton Creek River Camp or the Suwannee River State Park campground. Verify Gibson access directly with the county.' }),
  makeExpeditionRoute({ id: 'suwannee-river-spirit-gibson', reach: 'Spirit of the Suwannee Music Park to Gibson County Park', putIn: { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 }, takeOut: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, miles: 13.1, summary: 'A Suwannee Wilderness Trail reach from the Spirit of the Suwannee hub through Holton Creek to Gibson County Park.', time: 'Allow 7–10 hours with current, camp and shuttle checks', note: 'Confirm all stops separately. Do not rely on Holton Creek River Camp or the Suwannee River State Park campground. Verify Gibson access directly with the county.' }),
  makeExpeditionRoute({ id: 'suwannee-river-woods-ferry-gibson', reach: 'Woods Ferry River Camp to Gibson County Park', putIn: { name: 'Woods Ferry River Camp landing', latitude: 30.3539, longitude: -82.8554 }, takeOut: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, miles: 22.6, summary: 'A staged Suwannee Wilderness Trail itinerary from Woods Ferry through Spirit and Holton Creek to Gibson County Park.', time: 'Plan 10–14 hours or a permitted camp split with daylight margin', note: 'Confirm all stops separately. Do not rely on Holton Creek River Camp or the Suwannee River State Park campground. Verify Gibson access directly with the county.' }),
  makeExpeditionRoute({ id: 'suwannee-river-stephen-foster-gibson', reach: 'Stephen Foster Folk Culture Center State Park to Gibson County Park', putIn: { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 }, takeOut: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, miles: 32.9, summary: 'A staged upper Suwannee itinerary from Stephen Foster through Woods Ferry, Spirit and Holton Creek to Gibson County Park.', time: 'Plan a full day or reserved overnight split with reliable shuttle and daylight margin', note: 'Confirm all stops separately. Do not rely on Holton Creek River Camp or the Suwannee River State Park campground. Verify Gibson access directly with the county.' }),
  makeExpeditionRoute({ id: 'suwannee-river-gibson-adams-tract', reach: 'Gibson County Park to Adams Tract River Camp', putIn: { name: 'Gibson County Park river landing', latitude: 30.4376, longitude: -83.0934 }, takeOut: adamsTract, miles: 50.1, summary: 'A multi-day Suwannee Wilderness Trail itinerary from Gibson through the state park, Dowling Park and Peacock Slough to Adams Tract River Camp.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and substantial daylight margin', note: 'Confirm all stops separately. Do not rely on Holton Creek River Camp or the Suwannee River State Park campground. Verify Gibson access directly with the county.' }),
  corridorRoute(makeRoute({ id: 'suwannee-river-spirit-adams-tract', reach: 'Spirit of the Suwannee Music Park to Adams Tract River Camp', putIn: { name: 'Spirit of the Suwannee Music Park launch/take-out', latitude: 30.406, longitude: -82.9491 }, takeOut: adamsTract, miles: 63.3, summary: "Paddle from the Music Park past the state park, Dowling Park, Lafayette Blue Springs and Peacock Slough. Adams Tract is a camp stop on the longer trip to Branford.", time: "Plan a multi-day expedition with confirmed overnight stops and a separate final take-out.", note: '', difficulty: 'hard' }),
    "DEP mileposts 148.5 to 85.2 give 63.3 miles. The Outpost trip continues about 9.3 miles farther to Branford."),
  makeExpeditionRoute({ id: 'suwannee-river-woods-ferry-peacock-slough', reach: 'Woods Ferry River Camp to Peacock Slough River Camp', putIn: { name: 'Woods Ferry River Camp landing', latitude: 30.3539, longitude: -82.8554 }, takeOut: peacockSlough, miles: 63.0, summary: 'A staged Suwannee Wilderness Trail itinerary from Woods Ferry through Spirit, Holton Creek, the state park and Dowling Park to Peacock Slough.', time: 'Plan a multi-day expedition with reserved camps and substantial daylight margin', note: 'Use Spirit, Holton Creek, Suwannee River State Park and Dowling Park as documented intermediate camps or bailouts; reserve Peacock Slough and confirm all river-only landings before launch.' }),
  makeExpeditionRoute({ id: 'suwannee-river-woods-ferry-adams-tract', reach: 'Woods Ferry River Camp to Adams Tract River Camp', putIn: { name: 'Woods Ferry River Camp landing', latitude: 30.3539, longitude: -82.8554 }, takeOut: adamsTract, miles: 72.7, summary: 'A complete staged Suwannee Wilderness Trail itinerary from Woods Ferry through Spirit, Holton Creek, the state park, Dowling Park and Peacock Slough to Adams Tract.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and substantial daylight margin', note: 'Use Spirit, Holton Creek, Suwannee River State Park, Dowling Park and Peacock Slough as documented intermediate camps; reserve Adams Tract and verify every river-only landing before committing.' }),
  makeExpeditionRoute({ id: 'suwannee-river-stephen-foster-peacock-slough', reach: 'Stephen Foster Folk Culture Center State Park to Peacock Slough River Camp', putIn: { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 }, takeOut: peacockSlough, miles: 73.3, summary: 'A complete staged upper Suwannee itinerary from Stephen Foster through Woods Ferry, Spirit, Holton Creek, the state park and Dowling Park to Peacock Slough.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and substantial daylight margin', note: 'Use Woods Ferry, Spirit, Holton Creek, Suwannee River State Park and Dowling Park as documented intermediate camps; reserve Peacock Slough and confirm all river-only landings before launch.' }),
  makeExpeditionRoute({ id: 'suwannee-river-stephen-foster-adams-tract', reach: 'Stephen Foster Folk Culture Center State Park to Adams Tract River Camp', putIn: { name: 'Stephen Foster Folk Culture Center State Park canoe launch', latitude: 30.3271, longitude: -82.7695 }, takeOut: adamsTract, miles: 83.0, summary: 'The complete staged Suwannee Wilderness Trail itinerary from Stephen Foster through the documented river-camp chain to Adams Tract.', time: 'Plan a multi-day expedition with reserved camps, reliable shuttle and substantial daylight margin', note: 'Use Woods Ferry, Spirit, Holton Creek, Suwannee River State Park, Dowling Park and Peacock Slough as documented intermediate camps; reserve Adams Tract and verify current access, weather and hunting notices before committing.' }),
].map(checkGibsonAccess);
