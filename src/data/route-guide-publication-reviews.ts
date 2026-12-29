import type { PaddlePlanningGuide } from './priority-paddle-guides';
import { sacoSources } from './routes/saco-source-review';
import { cahabaHubGuide } from './cahaba-planning-guides';

/** Search-guide decisions are independent of public trip records and flow-score eligibility. */
export interface RouteGuidePublicationReview {
  riverId: string;
  mode: 'access-planning' | 'reach-guides';
  reviewedOn: string;
  rationale: string;
  retainedGuides: readonly string[];
  hubOptions: readonly string[];
  underReview?: readonly { slug: string; title: string; explanation: string; source: { label: string; url: string } }[];
  guide: PaddlePlanningGuide;
}

const maineAccess = {
  label: 'Maine DACF public launch inventory',
  url: 'https://www.maine.gov/dacf/parks/water_activities/boating/public_boat_launches/boat_sites.shtml',
};
const lowerSnoqualmie = {
  label: 'The Mountaineers lower Snoqualmie guide',
  url: 'https://www.mountaineers.org/activities/routes-places/snoqualmie-river-plum-landing-to-fall-city',
};
const contoocookGuide = {
  label: 'Forest Society nine-mile paddle guide',
  url: 'https://www.forestsociety.org/document/contoocook-river-paddleedited2023pdf.pdf',
};

// The browser needs redirects, but a reach with only standalone guides has none.
// Keep those editorial records out of the client import used by Home and Weekend.
type StandaloneReview = RouteGuidePublicationReview & { hubOptions: readonly []; underReview?: never };
const standaloneReviews: readonly RouteGuidePublicationReview[] = [
  {
    riverId: 'green-river-kentucky', mode: 'reach-guides', reviewedOn: '2026-12-29',
    rationale: 'Greensburg to Glenview covers the next reach beyond the tailwater trips. Each of the three paddles below Morgantown has a separate documented shuttle and no local score. Keep the longer overlapping combinations consolidated.',
    retainedGuides: [
      'green-river-tailwater-roachville-ford',
      'green-river-tailwater-greensburg-city-ramp',
      'green-river-greensburg-city-ramp-glenview-road',
      'green-river-lynn-camp-creek-rio-carrydown',
      'green-river-rio-carrydown-hh-wilson-park',
      'green-river-hh-wilson-stovall',
      'green-river-dennison-green-river-ferry',
      'green-river-green-river-ferry-houchins',
      'green-river-houchins-ferry-brownsville-city-park',
      'green-river-brownsville-lock-dam-5',
      'green-river-honakers-ferry-woodbury',
      'green-river-morgantown-cromwell',
      'green-river-cromwell-highview-hill',
      'green-river-highview-hill-reeds-ferry',
    ],
    hubOptions: [],
    guide: {
      title: 'Setting up a Green River shuttle',
      introduction: 'Choose the landing first and drive there before unloading boats at the launch. Check the bank, the road approach and whether you can recognize the exit from the river.',
      decisions: [{
        heading: 'Walk the carry at Glenview Ford',
        text: 'The city ramp in Greensburg has concrete and a paved lot. At the other end, look for a road running down to the left bank. Stay on that road while carrying boats past the private land.',
        source: { label: 'Kentucky Fish and Wildlife at Glenview Road', url: 'https://app.fw.ky.gov/fisheries/AccessSiteDetail.aspx?asid=1080' },
        route: { label: 'Greensburg to Glenview Ford', slug: 'green-river-greensburg-city-ramp-glenview-road' },
      }, {
        heading: 'Look across from Bear Creek for the restored ramp',
        text: 'For the trip from Brownsville, take KY 1749 off KY 185 and turn left onto the gravel road. Leave room for trailers at the landing. Plan to cover the whole reach because steep rock makes the intermediate carry at Alexander Creek difficult.',
        source: { label: 'Kentucky Fish and Wildlife ramp reopening', url: 'https://fw.ky.gov/News/Pages/Kentucky-Fish-and-Wildlife-reopens-boat-ramp-on-Green-River-in-Warren-County.aspx' },
        route: { label: 'Brownsville to Lock and Dam 5', slug: 'green-river-brownsville-lock-dam-5' },
      }, {
        heading: 'Choose the Woodbury side of the Barren',
        text: 'Take Lock 4 Road to Butler County North Park Ramp #1. From the ramp, look back toward the Green to see where you will turn into the Barren. The ramp across the water uses a different road. Leave the downstream lock site out of this shuttle.',
        source: { label: 'Kentucky Fish and Wildlife directions to Ramp #1', url: 'https://app.fw.ky.gov/fisheries/AccessSiteDetail.aspx?asid=81' },
        route: { label: 'Honakers Ferry to Woodbury', slug: 'green-river-honakers-ferry-woodbury' },
      }, {
        heading: 'Allow extra time to find the old ferry road',
        text: 'Old River Road is the launch at Morgantown. At the far end, trees hide the narrow approach on river right. Walk down KY 403 to identify the opening before you paddle and allow for nearly ten miles on the water.',
        source: { label: 'Cave Country Trails from Old River Road to Cromwell', url: 'https://cavecountrytrails.com/trails/old-river-road-cromwell/' },
        route: { label: 'Morgantown to Cromwell Old Ferry', slug: 'green-river-morgantown-cromwell' },
      }, {
        heading: 'Keep the short shuttle on the Ohio County side',
        text: 'Both ramps are on river right. Take Barnes Road to Highview Hill and find the ramp at the upstream end of the parking area before returning to Cromwell. The three-mile paddle gives you little time to spot the exit.',
        source: { label: 'Cave Country Trails from Cromwell to Highview Hill', url: 'https://cavecountrytrails.com/trails/cromwell-highview-hill-ramp/' },
        route: { label: 'Cromwell Old Ferry to Highview Hill', slug: 'green-river-cromwell-highview-hill' },
      }, {
        heading: 'Plan for the ferry at the end of the Highview Hill trip',
        text: 'Arrange pickup on the Logansport side of KY 269. Check with the ferry operator before launching. If the landing is busy, stay upstream and wait for permission to approach.',
        source: { label: 'Kentucky ferry contacts', url: 'https://transportation.ky.gov/MultimodalFreight/Pages/FERRYBOATS.aspx' },
        route: { label: 'Highview Hill to Reed’s Ferry', slug: 'green-river-highview-hill-reeds-ferry' },
      }],
    },
  },
  {
    riverId: 'south-fork-eel-river-california', mode: 'reach-guides', reviewedOn: '2026-12-22',
    rationale: 'The two canoe trips share Williams Grove. The longer combined itinerary would repeat both shuttles.',
    retainedGuides: ['south-fork-eel-river-lansdale-williams', 'south-fork-eel-river-williams-leatherwood'], hubOptions: [],
    guide: {
      title: 'Choose a South Fork Eel trip at Williams Grove',
      introduction: 'Williams Grove can be the finish of a shorter float or the start of a longer one. Check the Miranda gauge and ask about fresh wood before carrying boats to the water.',
      decisions: [{
        heading: 'Finish in the redwoods for a shorter day',
        text: 'Stage at the Williams Grove day lot and walk to the beach to identify the right bank from the river. Start at Lansdale Bar for just over five miles of bends.',
        source: { label: 'California State Parks boating guidance', url: 'https://www.parks.ca.gov/?page_id=28279' },
        route: { label: 'Lansdale Bar to Williams Grove', slug: 'south-fork-eel-river-lansdale-williams' },
      }, {
        heading: 'Allow more time for the pools toward Weott',
        text: 'Walk the gravel at Leatherwood before launching at Williams Grove. A headwind in the open pools can stretch this eight-mile canoe trip well into the afternoon.',
        source: { label: 'North Coast Journal canoe itinerary', url: 'https://www.northcoastjournal.com/life-outdoors/forest-from-the-water-10085161/' },
        route: { label: 'Williams Grove to Leatherwood Bar', slug: 'south-fork-eel-river-williams-leatherwood' },
      }],
    },
  },
  {
    riverId: 'east-fork-lewis-river-washington', mode: 'reach-guides', reviewedOn: '2026-12-22',
    rationale: 'The short tidal reach starts at La Center, downstream of the Lewisville riffles and Daybreak launch.',
    retainedGuides: ['east-fork-lewis-river-la-center-paradise-point'], hubOptions: [],
    guide: {
      title: 'Check the shore at Paradise Point before paddling from La Center',
      introduction: 'The Heisson gauge measures the East Fork upstream. The depth at the two shore launches also depends on the tide and backwater from downstream.',
      decisions: [{
        heading: 'Choose a landing window with firm footing',
        text: 'Walk the state park beach first. Look for mud and check how far the water may recede before you arrive. Leave time to paddle against the current from Timmen’s Landing.',
        source: { label: 'Estuary Partnership launch notes', url: 'https://www.estuarypartnership.org/locations/launch-point/paradise-point-state-park' },
        route: { label: 'La Center to Paradise Point', slug: 'east-fork-lewis-river-la-center-paradise-point' },
      }],
    },
  },
  {
    riverId: 'rogue-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-22',
    rationale: 'Four ramp pairs offer different shuttles through town, past the Applegate, around Finley Bend and through Brushy Chutes.',
    retainedGuides: ['rogue-river-riverside-schroeder', 'rogue-river-schroeder-whitehorse',
      'rogue-river-whitehorse-griffin', 'rogue-river-griffin-robertson'], hubOptions: [],
    guide: {
      title: 'Choose a Rogue River day float near Grants Pass',
      introduction: 'Find the take-out before you put in. Several trips finish on the opposite bank, and the road crossings are farther apart than the boat ramps.',
      decisions: [{
        heading: 'Keep the shuttle in town',
        text: 'Use the city ramp at Riverside Park for a three-mile trip. Check the riffle at the Schroeder landing and watch for wakes through town.',
        source: { label: 'Grants Pass Riverside Park', url: 'https://grantspassoregon.gov/1732/Riverside-Park' },
        route: { label: 'Riverside to Schroeder', slug: 'rogue-river-riverside-schroeder' },
      }, {
        heading: 'Check the Applegate before leaving Schroeder',
        text: 'The Applegate joins from the left below the Grants Pass gauge. Look for debris and extra current at Whitehorse when you leave the pickup vehicle there.',
        source: { label: 'Rogue float guide, Grants Pass', url: 'https://oregonriverrunners.org/pdf/Rogue-River-Float-Guide.pdf#page=20' },
        route: { label: 'Schroeder to Whitehorse', slug: 'rogue-river-schroeder-whitehorse' },
      }, {
        heading: 'Inspect the first riffle from Whitehorse',
        text: 'Start here for the bends toward Matson Park. Check the riffle before unloading and identify Griffin on the left across from Ferry Park.',
        source: { label: 'Rogue float guide, Whitehorse Riffle', url: 'https://oregonriverrunners.org/pdf/Rogue-River-Float-Guide.pdf#page=21' },
        route: { label: 'Whitehorse to Griffin', slug: 'rogue-river-whitehorse-griffin' },
      }, {
        heading: 'Finish above Robertson Bridge',
        text: 'From Griffin, leave time to look for wood at the island at Brushy Chutes. Pick out the right-bank ramp above the bridge before launching.',
        source: { label: 'Rogue float guide, Brushy Chutes', url: 'https://oregonriverrunners.org/pdf/Rogue-River-Float-Guide.pdf#page=21' },
        route: { label: 'Griffin to Robertson Bridge', slug: 'rogue-river-griffin-robertson' },
      }],
    },
  },
  {
    riverId: 'umpqua-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-22',
    rationale: 'The creek launch and Osprey exit bound a full day within the longer River Forks guide reach. The shoreline advisory applies even at favorable flow.',
    retainedGuides: ['umpqua-river-umpqua-landing-osprey'], hubOptions: [],
    guide: {
      title: 'Prepare for a full day on the Umpqua to Osprey',
      introduction: 'Scout the ramp off Tyee Road, then check the creek mouth at Umpqua Landing. Allow six to nine hours on the water and extra time to scout riffles.',
      decisions: [{
        heading: 'Check the permanent health advisory before packing',
        text: 'Avoid bedrock pools along the banks, keep pets away from the water and bring drinking water. Skip the trip if you see a bloom.',
        source: { label: 'Oregon Health Authority algae advisories', url: 'https://www.oregon.gov/oha/ph/healthyenvironments/recreation/harmfulalgaeblooms/pages/blue-greenalgaeadvisories.aspx' },
        route: { label: 'Umpqua Landing to Osprey', slug: 'umpqua-river-umpqua-landing-osprey' },
      }],
    },
  },
  {
    riverId: 'north-santiam-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-21',
    rationale: 'Hess Road divides a short Stayton trip from a longer leg with a gated exit. The club itinerary combines both legs.',
    retainedGuides: ['north-santiam-river-stayton-buell-miller', 'north-santiam-river-buell-miller-greens'], hubOptions: [],
    guide: {
      title: 'Choose a North Santiam float at Hess Road',
      introduction: 'Buell Miller, Hess Road and Railroad Trestle refer to the same landing. Choose which side of it to paddle before you set the shuttle.',
      decisions: [{
        heading: 'Finish at Hess Road for the shorter trip',
        text: 'Start below Stayton Bridge for about five miles of riffles and bends. Walk the wooded landing first so you can spot it from upstream.',
        source: { label: 'North Santiam River Shuttles trip descriptions', url: 'https://northsantiamrivershuttles.com/river-trips/' },
        route: { label: 'Stayton Bridge to Buell Miller', slug: 'north-santiam-river-stayton-buell-miller' },
      }, {
        heading: 'Check the Greens Bridge gate for the longer float',
        text: 'Start at Buell Miller for nearly eight miles. Check the latest gate and key notice for Greens Bridge before leaving a vehicle there.',
        source: { label: 'Oregon boating access report', url: 'https://www.oregon.gov/osmb/boater-info/pages/opportunities-and-access.aspx' },
        route: { label: 'Buell Miller to Greens Bridge', slug: 'north-santiam-river-buell-miller-greens' },
      }],
    },
  },
  {
    riverId: 'alsea-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-21',
    rationale: 'The county park gives the upper part of the 32-mile Mill Creek guide a distinct day shuttle and campground exit.',
    retainedGuides: ['alsea-river-mill-creek-salmonberry'], hubOptions: [],
    guide: {
      title: 'Plan the Alsea shuttle from Salmonberry Park',
      introduction: 'The short upper trip follows the highway past Campbell. The flow gauge sits much farther downstream near Tidewater.',
      decisions: [{
        heading: 'Locate the landing above the park bridge',
        text: 'Walk from day parking to the left bank. Check the gate hours and leave enough daylight to scout wood on the way down from Mill Creek.',
        source: { label: 'Benton County Salmonberry Campground', url: 'https://nape.bentoncountyor.gov/directory/salmonberry-campground/' },
        route: { label: 'Mill Creek to Salmonberry Park', slug: 'alsea-river-mill-creek-salmonberry' },
      }],
    },
  },
  {
    riverId: 'john-day-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-21',
    rationale: 'A day permit, two named rapids and a limited easement at Twickenham distinguish this trip from the longer Clarno itinerary.',
    retainedGuides: ['john-day-river-service-creek-twickenham'], hubOptions: [],
    guide: {
      title: 'Prepare for a John Day permit check at Service Creek',
      introduction: 'A single day in the canyon still requires advance paperwork, waste equipment and a plan for Russo Rapid.',
      decisions: [{
        heading: 'Register at the launch and carry your permit',
        text: 'Print the day permit and leave the registration portion at Service Creek. Carry the rest along with an approved toilet system. Use the Twickenham easement for landing and parking only.',
        source: { label: 'Recreation.gov John Day day permits', url: 'https://www.recreation.gov/permits/621745' },
        route: { label: 'Service Creek to Twickenham', slug: 'john-day-river-service-creek-twickenham' },
      }],
    },
  },
  {
    riverId: 'sacramento-river-california', mode: 'reach-guides', reviewedOn: '2026-12-21',
    rationale: 'The Jellys Ferry canoe trip ends above China Rapids and leaves the upstream Cottonwood Creek rapid outside the trip.',
    retainedGuides: ['sacramento-river-jellys-ferry-bend-bridge'], hubOptions: [],
    guide: {
      title: 'Plan a Sacramento River float through the Bend area',
      introduction: 'Allow for a primitive carry at Jellys Ferry. The big outside bends and cold current call for a crew with moving-water skills.',
      decisions: [{
        heading: 'Scout the ramp just below Bend Bridge',
        text: 'Identify the landing on the east bank before shuttling. Leave room for trailers and return for your car the same day. The county prohibits overnight parking.',
        source: { label: 'Tehama County Bend Bridge Park', url: 'https://www.tehama.gov/government/departments/parks/bend-bridge-park-boat-ramp/' },
        route: { label: 'Jellys Ferry to Bend Bridge', slug: 'sacramento-river-jellys-ferry-bend-bridge' },
      }],
    },
  },
  {
    riverId: 'middle-fork-snoqualmie-river-washington', mode: 'reach-guides', reviewedOn: '2026-12-21',
    rationale: 'The Club Stretch uses a separate fork, gauge and whitewater skill level from the lower Snoqualmie trips.',
    retainedGuides: ['middle-fork-snoqualmie-river-tanner-three-forks'], hubOptions: [],
    guide: {
      title: 'Use the public ends of the Middle Fork Club Stretch',
      introduction: 'This short North Bend whitewater trip uses old bridge approaches at both ends. Blue Hole has private banks.',
      decisions: [{
        heading: 'Walk the old road at Three Forks first',
        text: 'Find the carry trail above the 428th Avenue bridge. Then use the marked parking on Tanner Road and keep the boat carry inside the public right-of-way.',
        source: { label: 'American Whitewater Club Stretch access', url: 'https://www.americanwhitewater.org/content/River/view/river-detail/2221/main' },
        route: { label: 'Tanner Road to Three Forks', slug: 'middle-fork-snoqualmie-river-tanner-three-forks' },
      }],
    },
  },
  {
    riverId: 'luckiamute-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The hand launch west of Buena Vista Road ends the woodland shuttle before the confluence. The longer club mileage covers additional water.',
    retainedGuides: ['luckiamute-river-helmick-paddle-access'], hubOptions: [],
    guide: {
      title: 'Find the Luckiamute exit before launching',
      introduction: 'Walk from the small turnaround to the river and look upstream. The carry path can be hard to spot among the trees.',
      decisions: [{
        heading: 'Use the paddle access west of Buena Vista Road',
        text: 'Set the shuttle at the hand launch. The North Trailhead and the Willamette boater camp are separate destinations.',
        source: { label: 'Oregon Marine Board launch inventory', url: 'https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0' },
        route: { label: 'Sarah Helmick to Luckiamute Paddle Access', slug: 'luckiamute-river-helmick-paddle-access' },
      }],
    },
  },
  {
    riverId: 'chetco-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'One guide covers the permitted South Fork to Loeb trip. Different published grades support keeping this in whitewater discovery.',
    retainedGuides: ['chetco-river-south-fork-loeb'], hubOptions: [],
    guide: {
      title: 'Plan two gravel carries on the Chetco',
      introduction: 'Inspect the Loeb bar first, then pick up a float permit on the road upstream. Plan for Class II features along the way.',
      decisions: [{
        heading: 'Check both drop-offs',
        text: 'The Marine Board reports steep drops onto the gravel at South Fork and Loeb. Park above them and confirm that your crew can carry safely.',
        source: { label: 'Oregon boating access report', url: 'https://www.oregon.gov/osmb/boater-info/pages/opportunities-and-access.aspx' },
        route: { label: 'South Fork to Loeb', slug: 'chetco-river-south-fork-loeb' },
      }],
    },
  },
  {
    riverId: 'mad-river-california', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The public trail at Carlson Park supports a short trip below the upstream diversion facilities with a county ramp exit.',
    retainedGuides: ['mad-river-carlson-mad-river-beach'], hubOptions: [],
    guide: {
      title: 'Carry from Carlson Park to the lower Mad',
      introduction: 'Plan for a walk across gravel at the start and a coastal wind check before the shuttle.',
      decisions: [{
        heading: 'Stop at the riverside ramp',
        text: 'Leave a vehicle at the county boat ramp on Mad River Road. The ocean beach lot is farther along the road and the trip ends well before the river mouth.',
        source: { label: 'Humboldt County boat ramp', url: 'https://www.flyacv.com/Facilities/Facility/Details/Mad-River-8' },
        route: { label: 'Carlson Park to Mad River Beach ramp', slug: 'mad-river-carlson-mad-river-beach' },
      }],
    },
  },
  {
    riverId: 'merced-river-california', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'This pair follows the park’s recreational itinerary with its own morning stage requirement and designated exit before the harder downstream reach.',
    retainedGuides: ['merced-river-stoneman-sentinel'], hubOptions: [],
    guide: {
      title: 'Check the morning stage for Yosemite Valley',
      introduction: 'Stoneman Bridge and Sentinel Beach are the designated ends of this float. Plan to hand carry your boat at both ends.',
      decisions: [{
        heading: 'Confirm the 8 a.m. Pohono reading',
        text: 'The park requires a stage below 7 feet at 8 a.m. Pacific. Check that reading and current closures each day. The live flow score uses discharge and cannot establish permission to launch.',
        source: { label: 'National Park Service boating rules', url: 'https://www.nps.gov/yose/planyourvisit/water.htm' },
        route: { label: 'Stoneman Bridge to Sentinel Beach', slug: 'merced-river-stoneman-sentinel' },
      }],
    },
  },
  {
    riverId: 'methow-river-washington', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'Two public gravel ramps define the run. The Gold Creek bridge feature sets the skill requirement for the entire trip.',
    retainedGuides: ['methow-river-carlton-mcfarland'], hubOptions: [],
    guide: {
      title: 'Scout Gold Creek on the Methow',
      introduction: 'The first miles below Carlton are gentler than the bridge rapid ahead. Confirm a scouting plan before launching.',
      decisions: [{
        heading: 'Plan for a possible Class III- rapid',
        text: 'Look for the Gold Creek highway bridge near milepost 16.7. Stop upstream on river left to evaluate the hole, waves and pier before the crew commits.',
        source: { label: 'Wenatchee Outdoors middle Methow guide', url: 'https://wenatcheeoutdoors.org/2016/05/11/methow-river-middle/' },
        route: { label: 'Carlton to McFarland Creek', slug: 'methow-river-carlton-mcfarland' },
      }],
    },
  },
  {
    riverId: 'sandy-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The downstream park shuttle has its own documented Class I range and avoids the Oxbow channel change. One guide covers the launch choice and exit at Troutdale.',
    retainedGuides: ['sandy-river-dabney-lewis-clark'], hubOptions: [],
    guide: {
      title: 'Start the lower Sandy trip at Dabney',
      introduction: 'Dabney and Lewis and Clark give paddlers two state park ramps for a short trip past Troutdale. Inspect the downstream ramp before heading to Dabney.',
      decisions: [{
        heading: 'Keep the launch below the storm damage',
        text: 'Start at Dabney. The sheriff documented a shifted channel and fallen trees on the upstream run from Oxbow. Check for fresh debris before entering the water.',
        source: { label: 'Multnomah County river patrol advisory', url: 'https://www.mcso.us/public-information/multnomah-county-sheriffs-office-river-patrol-issues-safety-advisory-sandy-river' },
        route: { label: 'Dabney to Lewis and Clark', slug: 'sandy-river-dabney-lewis-clark' },
      }],
    },
  },
  {
    riverId: 'molalla-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The public Meadowbrook access removes the seasonal Feyrer launch from this shuttle. Both sites are mapped by the state and fall within the same rated reach ending at Highway 213.',
    retainedGuides: ['molalla-river-meadowbrook-wagon-wheel'], hubOptions: [],
    guide: {
      title: 'Plan the Meadowbrook shuttle',
      introduction: 'The Meadowbrook and Wagon Wheel landings frame 4.6 miles of gravel bars and riffles between Highway 211 and Highway 213.',
      decisions: [{
        heading: 'Walk the exit at Wagon Wheel',
        text: 'Follow the path to the river from the county lot. Identify the gravel landing upstream of Highway 213 before driving to the Meadowbrook launch.',
        source: { label: 'Oregon Marine Board boating access inventory', url: 'https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0' },
        route: { label: 'Meadowbrook to Wagon Wheel', slug: 'molalla-river-meadowbrook-wagon-wheel' },
      }],
    },
  },
  {
    riverId: 'tuolumne-river-california', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'Modesto lists two different shuttles on opposite sides of Neece Drive. The longer trip starts with a lower terrace carry in Ceres. The short trip requires a walk-out at Riverdale. They share a ramp and a gauge but no river mileage.',
    retainedGuides: ['tuolumne-river-ceres-neece', 'tuolumne-river-neece-riverdale'], hubOptions: [],
    guide: {
      title: 'Choose where to carry your boat near Modesto',
      introduction: 'Both Class I trips use the concrete ramp at Neece Drive. Choose between carrying down to the river before a five-mile paddle and carrying up a park path after three miles.',
      decisions: [
        {
          heading: 'Finish at the concrete ramp',
          text: 'From Ceres, allow time to walk the boat down to the river beyond the lagoon. Driving through the lower terrace gate requires separate arrangements.',
          source: { label: 'Ceres Courier lower terrace access', url: 'https://www.cerescourier.com/news/local/ceres-river-bluff-parks-lower-terrace-to-open-friday/' },
          route: { label: 'Ceres River Bluff to Neece Drive', slug: 'tuolumne-river-ceres-neece' },
        },
        {
          heading: 'Launch at Neece Drive for the shorter trip',
          text: 'Use a boat you can carry at Riverdale. Walk the exit from Parkdale Drive first and check that you can recognize the river-left path from the water.',
          source: { label: 'Modesto boat launches and distances', url: 'https://modestogov.com/2970/Neece-Drive-Boat-Launch' },
          route: { label: 'Neece Drive to Riverdale Park', slug: 'tuolumne-river-neece-riverdale' },
        },
      ],
    },
  },
  {
    riverId: 'wenatchee-river-washington', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The upper and lower trips are separated by several reaches including Tumwater Canyon. Each uses a different gauge, bridge approach and shore landing. Both need whitewater skills.',
    retainedGuides: ['wenatchee-river-lake-wenatchee-plain', 'wenatchee-river-cashmere-monitor'], hubOptions: [],
    guide: {
      title: 'Choose between Plain and Monitor',
      introduction: 'These are separate whitewater trips. The upper trip runs from the lake to Plain. Farther downstream the shorter trip starts at Cashmere and ends at Monitor. Do not connect them through Tumwater Canyon.',
      decisions: [
        {
          heading: 'Check the stairs at Plain',
          text: 'Use the Plain gauge for the lake trip. Inspect the river-right stairs just past the bridge. Skip the trip if the approach is hidden or the steps are under water.',
          source: { label: 'American Whitewater upper Wenatchee guide', url: 'https://www.americanwhitewater.org/content/River/view/river-detail/2265/main' },
          route: { label: 'Lake Wenatchee to Plain', slug: 'wenatchee-river-lake-wenatchee-plain' },
        },
        {
          heading: 'Scout the waves at Cashmere',
          text: 'Check the Monitor reading, then scout the Cashmere bridge and the waves below it. Agree on a right-bank landing before Monitor Bridge.',
          source: { label: 'American Whitewater lower Wenatchee guide', url: 'https://www.americanwhitewater.org/content/River/view/river-detail/11452/main' },
          route: { label: 'Cashmere to Monitor', slug: 'wenatchee-river-cashmere-monitor' },
        },
      ],
    },
  },
  {
    riverId: 'clackamas-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The water trail identifies this particular park shuttle. It has a distinct Estacada range and an early exit before Carver Bridge. One guide covers this choice.',
    retainedGuides: ['clackamas-river-barton-carver'], hubOptions: [],
    guide: {
      title: 'Plan the Barton to Carver shuttle',
      introduction: 'These two county parks bracket 5.3 miles on the lower Clackamas. Identify the take-out before driving upstream to Barton.',
      decisions: [{
        heading: 'Find the ramp before the bridge',
        text: 'Walk down to the Carver ramp and look upstream toward Clear Creek. On the water, move left early enough to land before Carver Bridge.',
        source: { label: 'Clackamas Water Trail itinerary', url: 'https://clackamaswatertrail.org/itinerary-inspirations/lower-river-itineraries/itinerary-barton-park-to-carver-park/' },
        route: { label: 'Barton Park to Carver Park', slug: 'clackamas-river-barton-carver' },
      }],
    },
  },
  {
    riverId: 'skykomish-river-washington', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The short Sultan tributary approach, a specific lower Skykomish flow range at Gold Bar and the downstream Monroe ramp define a single shuttle and route guide.',
    retainedGuides: ['skykomish-river-sultan-lewis-street'], hubOptions: [],
    guide: {
      title: 'Plan the lower Skykomish shuttle',
      introduction: 'The launch in Sultan starts on a tributary. Check the bridge openings and the confluence before committing to the trip to Monroe.',
      decisions: [{
        heading: 'Locate the Monroe exit from shore',
        text: 'Stage the return vehicle at Lewis Street. Look for the concrete ramp on river right below the highway bridge and check vehicle pass requirements.',
        source: { label: 'WDFW Lewis Street access', url: 'https://wdfw.wa.gov/places-to-go/water-access-sites/lewis-street-616' },
        route: { label: 'Sportsman Park to Lewis Street', slug: 'skykomish-river-sultan-lewis-street' },
      }],
    },
  },
  {
    riverId: 'mckenzie-river-oregon', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'Hayden is the boundary between two club-documented runs. They require different skills, reference gauges and shuttle plans. Comparing the two helps paddlers choose which side of the bridge to paddle.',
    retainedGuides: ['mckenzie-river-hendricks-hayden', 'mckenzie-river-hayden-armitage'], hubOptions: [],
    guide: {
      title: 'Choose a side of Hayden Bridge',
      introduction: 'At Hayden Bridge the Class II trip ends and a Class I float begins. Check the gauge for your section before planning the shuttle.',
      decisions: [
        {
          heading: 'Finish at Hayden for the Class II run',
          text: 'Check Walterville for the 9.4 miles from Hendricks. Scout the landing below Hayden Bridge first and plan how to reach river left around the pilings.',
          source: { label: 'Willamette Kayak and Canoe Club upstream guide', url: 'https://levels.wkcc.org/description.php?h=I' },
          route: { label: 'Hendricks Bridge to Hayden Bridge', slug: 'mckenzie-river-hendricks-hayden' },
        },
        {
          heading: 'Start at Hayden for the Class I float',
          text: 'Check Coburg for the 7.7 miles to Armitage. Mark the park landing near Coburg Road and allow time to inspect side channels for fallen trees.',
          source: { label: 'Willamette Kayak and Canoe Club downstream guide', url: 'https://levels.wkcc.org/description.php?h=H' },
          route: { label: 'Hayden Bridge to Armitage Park', slug: 'mckenzie-river-hayden-armitage' },
        },
      ],
    },
  },
  {
    riverId: 'trinity-river-california', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The public landings define two nonoverlapping trips on opposite sides of Douglas City. They require separate shuttles, release checks and flow ranges. The comparison explains the gap between trips.',
    retainedGuides: ['trinity-river-lewiston-indian-creek', 'trinity-river-lorenz-sky-ranch'], hubOptions: [],
    guide: {
      title: 'Choose an upper Trinity day trip',
      introduction: 'The longer trip ends at Indian Creek above Douglas City. The shorter trip begins below town at Lorenz Gulch. The intervening channel is outside both trips.',
      decisions: [
        {
          heading: 'Allow a full day from Lewiston',
          text: 'Check Lewiston releases and leave daylight for 14.5 miles of cold water. Find the Indian Creek gravel exit from Highway 299 before heading to Old Bridge.',
          source: { label: 'BLM Trinity river access map', url: 'https://www.blm.gov/sites/blm.gov/files/docs/2021-07/Trinity_Wild_And_Scenic_River_Map.pdf' },
          route: { label: 'Old Bridge to Indian Creek', slug: 'trinity-river-lewiston-indian-creek' },
        },
        {
          heading: 'Use the Douglas City reading for Lorenz Gulch',
          text: 'Follow the Douglas City to Junction City range for this 9.6-mile trip. Stage at Sky Ranch and identify the river-right landing upstream of Junction City.',
          source: { label: 'Dreamflows Trinity sections at Douglas City', url: 'https://www.dreamflows.com/triggerLevels.php#Site255' },
          route: { label: 'Lorenz Gulch to Sky Ranch', slug: 'trinity-river-lorenz-sky-ranch' },
        },
      ],
    },
  },
] satisfies readonly StandaloneReview[];

const reviewsForRedirects: readonly RouteGuidePublicationReview[] = [
  {
    riverId: 'suwannee-river-florida', mode: 'reach-guides', reviewedOn: '2026-12-20',
    rationale: 'The Outpost identifies Wayside as the White Springs launch and Woods Ferry as the reserved overnight stop. Starting at Wayside adds 2.7 river miles upstream of the Stephen Foster launch and requires a different parking and shuttle plan. Day two starts at the same river-only landing. Preserve the existing publication choices for the other trail sections.',
    retainedGuides: [
      'suwannee-river-dowling-lafayette-blue',
      'suwannee-river-dowling-peacock-slough',
      'suwannee-river-gibson-suwannee-state-park',
      'suwannee-river-lafayette-blue-peacock-slough',
      'suwannee-river-peacock-slough-adams-tract',
      'suwannee-river-stephen-foster-spirit',
      'suwannee-river-stephen-foster-woods-ferry',
      'suwannee-river-suwannee-state-park-dowling-park',
      'suwannee-river-wayside-woods-ferry',
      'suwannee-river-white-springs-outpost',
      'suwannee-river-woods-ferry-spirit',
    ],
    hubOptions: [
      'suwannee-river-dowling-adams-tract',
      'suwannee-river-gibson-adams-tract',
      'suwannee-river-gibson-dowling-park',
      'suwannee-river-gibson-lafayette-blue',
      'suwannee-river-spirit-adams-tract',
      'suwannee-river-spirit-dowling-park',
      'suwannee-river-spirit-gibson',
      'suwannee-river-spirit-lafayette-blue',
      'suwannee-river-spirit-suwannee-state-park',
      'suwannee-river-stephen-foster-adams-tract',
      'suwannee-river-stephen-foster-dowling-park',
      'suwannee-river-stephen-foster-gibson',
      'suwannee-river-stephen-foster-lafayette-blue',
      'suwannee-river-stephen-foster-suwannee-state-park',
      'suwannee-river-state-park-adams-tract',
      'suwannee-river-state-park-lafayette-blue',
      'suwannee-river-woods-ferry-adams-tract',
      'suwannee-river-woods-ferry-dowling-park',
      'suwannee-river-woods-ferry-gibson',
      'suwannee-river-woods-ferry-lafayette-blue',
      'suwannee-river-woods-ferry-suwannee-state-park',
    ],
    guide: {
      title: 'Plan the White Springs overnight',
      introduction: 'The White Springs overnight starts at Wayside Park, passes the Stephen Foster launch and reaches Woods Ferry River Camp on river left. From camp, the second day continues to Spirit of the Suwannee Music Park.',
      decisions: [
        {
          heading: 'Plan both days as one trip',
          text: 'The full 22.5-mile trip follows the Outpost shuttle route. Check the live score before each leg and confirm camp space separately.',
          source: { label: 'White Springs to Outpost', url: 'https://www.suwanneeoutpost.com/overnight-trips' },
          route: { label: 'White Springs to Outpost via Woods Ferry', slug: 'suwannee-river-white-springs-outpost' },
        },
        {
          heading: 'Arrange the shuttle before launching at Wayside',
          text: 'For the Outpost itinerary, meet at the Outpost for the shuttle to the US 41 launch. Reserve Woods Ferry in advance if you plan to stay there. Arrive by river. Guests cannot drive to camp.',
          source: { label: 'Suwannee River Outpost overnight itinerary', url: 'https://www.suwanneeoutpost.com/overnight-trips' },
          route: { label: 'Wayside Park to Woods Ferry River Camp', slug: 'suwannee-river-wayside-woods-ferry' },
        },
        {
          heading: 'Continue from Woods Ferry to the Music Park',
          text: 'Allow a second paddling day for the 10.8 river miles from the camp landing to the Music Park. Confirm access and arrival arrangements at the Music Park before your trip.',
          source: { label: 'Florida State Parks river-camp distances', url: 'https://www.floridastateparks.org/parks-and-trails/suwannee-river-wilderness-trail/river-camps' },
          route: { label: 'Woods Ferry to Spirit of the Suwannee', slug: 'suwannee-river-woods-ferry-spirit' },
        },
      ],
    },
  },
  {
    riverId: 'cahaba-river-alabama', mode: 'reach-guides', reviewedOn: '2026-10-20',
    rationale: 'Retain the three existing guides for adjacent, documented trip choices: Moon River has its own carry and minimum-only guidance; Grants Mill–Old Overton has separate shallow shoals and a different take-out; Old Overton–280 crosses shoals and backwater with a critical upstream-of-dam finish. These are distinct decisions rather than repeated longer endpoint combinations. Preserve all trip identities, landings, hazard boundaries and the Highway 280 geometry/export hold. Only the published Moon River minimum supports scoring; the shared full-range model is removed. Existing publication and absent performance rows do not prove demand or Google recovery.',
    retainedGuides: ['cahaba-river-moon-grants-mill', 'cahaba-river-grants-mill-old-overton', 'cahaba-river-old-overton-highway-280'],
    hubOptions: [],
    guide: cahabaHubGuide,
  },
  {
    riverId: 'saco-river', mode: 'access-planning', reviewedOn: '2026-10-20',
    rationale: 'Retain the Council-named Swan’s Falls–Brownfield overnight trip and the separate Front Street–Marblehead tidal guide. Correct facility labels at the existing pins without moving or reversing any saved trip. The shorter Canal Bridge start shares the upper guide’s hazards, gauge and finish and remains a hub option. Five other records have actual direction/source-binding or unreviewed dam-transfer failures, not merely repetitive prose; preserve their identities with explicit review targets. No protected winner or comparison family changes. Absent performance rows do not establish zero demand, and fewer URLs do not prove Google recovery.',
    retainedGuides: ['saco-river-route-160-brownfield', 'saco-river-saco-biddeford'],
    hubOptions: ['saco-river-fryeburg-brownfield'],
    underReview: [
      { slug: 'saco-river-fryeburg-route-302-route-160', title: 'Former Route 302–Route 160 plan: crossing identities conflict', explanation: 'The stored Fryeburg pins represent the Canal Bridge and Swan’s Falls areas, not the named Route 302–Route 160 pair in the IFW article. The Council map places Swan’s Falls upstream of Canal Bridge. This old four-mile shuttle plan is unavailable while the intended crossings and direction are reviewed; the pins are preserved rather than silently reversed.', source: { label: 'Council upper-river sequence and mile markers', url: sacoSources.map } },
      ...['saco-river-brownfield-dayton', 'saco-river-fryeburg-dayton', 'saco-river-brownfield-saco'].map(slug => ({ slug, title: `${slug.includes('fryeburg') ? 'Fryeburg' : 'Brownfield'} to ${slug.endsWith('-saco') ? 'Saco' : 'Dayton'}: dam-transfer chain unverified`, explanation: 'This upper-to-lower combination crosses separate hydroelectric projects. The former distance and day/multi-day advice did not document the required take-outs, lawful carries or transfers, relaunches and separate paddle legs. It remains unavailable until that staged itinerary is verified. Bar Mills decommissioning proposals do not establish unobstructed passage.', source: { label: 'Dam operator — upper and lower project sequence', url: sacoSources.dams } })),
      { slug: 'saco-river-dayton-biddeford', title: 'Dayton to tidal Biddeford: dam passage unverified', explanation: 'The stored freshwater Dayton facility and the tidal Marblehead ramp lie in different river settings. A tidal-transition warning did not establish the intervening dam take-outs, transfers and relaunches. This plan is unavailable until a complete itinerary and the safe side of the Dayton launch are verified.', source: { label: 'Maine DMR — tidal ramp and head-of-tide boundary', url: sacoSources.tidalAccess } },
    ],
    guide: {
      title: 'Choose an upper Saco overnight trip or a separate tidal paddle',
      introduction: 'Three planning choices remain: the documented Swan’s Falls–Brownfield trip, its shorter Canal Bridge start, and the separate Front Street–Marblehead tidal plan. Read the two guides for different overnight, rapid and tide decisions. Five older crossing or dam-chain itineraries have review explanations below. None of these plans has a same-day paddle score.',
      decisions: [
        { heading: 'Swan’s Falls to Brownfield needs an overnight plan', text: 'The Council map reaches Brownfield near mile 18 and suggests about two paddling days. Arrange the below-dam launch, Walker’s Rips review, authorized camping and shuttle. USGS 01066000 at Cornish is downstream context, not local depth or a paddle score. The launch is in Fryeburg; confirm its exact entry before departure.', source: { label: 'Council named trip, duration and map', url: sacoSources.council }, route: { label: 'Read the Swan’s Falls–Brownfield guide', slug: 'saco-river-route-160-brownfield' } },
        { heading: 'Canal Bridge is a shorter start for the same finish', text: 'The map places Canal Bridge near marker 3 and Brownfield near 18, suggesting roughly fifteen remaining reference miles. This shorter trip needs its own shuttle. It still passes through Walker’s Rips, so check the rapids and obstructions before launch.', source: { label: 'Council upper-river reference map', url: sacoSources.map } },
        { heading: 'Keep Front Street–Marblehead in the tidal corridor', text: 'DMR places Front Street below the head-of-tide dam and identifies Meeting House Eddy / Marblehead as a separate downstream state launch. Check the low-water ramp approach, wind, current, wakes and landing window. The upstream Saco municipal ramp is a different facility.', source: { label: 'Maine DMR tidal access descriptions', url: sacoSources.tidalAccess }, route: { label: 'Read the Front Street–Marblehead guide', slug: 'saco-river-saco-biddeford' } },
        { heading: 'River discharge and tide predictions answer different questions', text: 'The Cornish gauge is downstream of these upper-river trips, so its reading may differ from water levels at your launch. Near-Biddeford river observations do not predict tide or current at the tidal ramps. Consult NOAA’s Biddeford tide predictions and local current advice; a predicted high or low water is not a promise of slack current.', source: { label: 'NOAA Biddeford tide predictions', url: sacoSources.tides } },
        { heading: 'Check managed parking and exact entries', text: 'The Council requires passes for vehicles left at Swan’s Falls, Canal Bridge and Brownfield Bridge. Confirm overnight parking and camping permission separately. Coordinates mark facility areas; inspect the lawful carry and water entry. The Swan’s Falls route line and GPX remain withheld because its legacy hydrography is disconnected.', source: { label: 'Council managed access and parking', url: sacoSources.access } },
        { heading: 'A long river line does not clear the dam chain', text: 'The operator identifies Hiram, Bonny Eagle, West Buxton, Bar Mills, Skelton and lower projects. Access listings and generic carry warnings cannot establish the long upper-to-lower itineraries. Those records remain under review with their original identities, rather than appearing as usable alternate plans.', source: { label: 'Brookfield project sequence and decommissioning FAQ', url: sacoSources.dams } },
      ],
    },
  },
  {
    riverId: 'delaware-river-new-jersey',
    mode: 'access-planning',
    reviewedOn: '2026-10-20',
    rationale: 'Retain four guides with distinct rapid, dam, exit or tidal-transition decisions. Five shorter or combined access choices repeat the same station and regional guidance and belong in the comparison hub. Preserve all nine supported choices, with individual hazards and access terms. Two unexplained upstream itineraries and one trip crossing an unreviewed wing-dam passage are held separately; consolidation must not make those usable plans. No historically protected recovery winner or comparison family is changed. The available performance audit does not establish demand for these individual pages; absence of rows is not proof of zero demand or a Google penalty.',
    retainedGuides: [
      'delaware-river-belvidere-phillipsburg',
      'delaware-river-bulls-island-lambertville',
      'delaware-river-lambertville-firemens-eddy',
      'delaware-river-firemens-eddy-trenton',
    ],
    hubOptions: [
      'delaware-river-frenchtown-kingwood',
      'delaware-river-kingwood-fairview',
      'delaware-river-fairview-byram',
      'delaware-river-kingwood-byram',
      'delaware-river-firemens-eddy-washington-crossing',
    ],
    underReview: [
      { slug: 'delaware-river-kittatinny-worthington', title: 'Kittatinny to Worthington: upstream itinerary unverified', explanation: 'NPS lists Worthington upstream of Kittatinny. This older trip orders the sites upstream without explaining an upstream paddling plan. It is unavailable while the intended direction, facilities and itinerary are reviewed. The old identity is preserved rather than silently changing the launch and finish.', source: { label: 'NPS Middle Delaware downstream access-mileage table', url: 'https://www.nps.gov/dewa/planyourvisit/boating-and-boating-safety.htm' } },
      { slug: 'delaware-river-worthington-poxono', title: 'Worthington to Poxono: upstream itinerary unverified', explanation: 'NPS places Poxono upstream of Worthington. Public launch listings do not establish the former upstream shuttle plan. This trip is unavailable until its intended itinerary and current facilities are verified; reversing the endpoints would be a different plan.', source: { label: 'NPS Middle Delaware downstream access-mileage table', url: 'https://www.nps.gov/dewa/planyourvisit/boating-and-boating-safety.htm' } },
      { slug: 'delaware-river-byram-bulls-island', title: 'Byram to Bull’s Island: wing-dam passage needs review', explanation: 'The NJDEP map places the Lumberville wing dam between Byram and the Bull’s Island river ramp. The former advice to avoid wing dams did not explain how to complete this short trip. It is unavailable until a supported passage or lawful carry is reviewed. The two launches are not interchangeable sides of the dam.', source: { label: 'NJDEP Bull’s Island area map', url: 'https://dep.nj.gov/wp-content/uploads/parksandforests/bullsisland-area.pdf' } },
    ],
    guide: {
      title: 'Choose a Lower Delaware trip by its hazards and finish',
      introduction: 'Compare nine New Jersey access plans below, including four guides with different rapid, dam or tidal-water commitments. Five shorter or combined choices stay here with their own launch, landing and shuttle details. All are planning only: station observations do not supply a same-day paddle score. Three older itineraries have specific review explanations instead of launchable plans.',
      decisions: [
        { heading: 'Choose the gauge for your section of river', text: 'NJDEP directs D&R park river users around Frenchtown, Stockton and Lambertville to Riegelsville. The six corresponding plans now use USGS 01457500 as proxy context. Belvidere remains the launch-area station for the Foul Rift trip; the two Firemen’s Eddy downstream choices retain Trenton context. None provides a calibrated recreational cutoff.', source: { label: 'NJDEP D&R park river-launch and stream-gauge guidance', url: 'https://dep.nj.gov/parksandforests/state-park/dr-canal-state-park/' } },
        { heading: 'Belvidere to Phillipsburg includes Foul Rift', text: 'Foul Rift is a Class II feature for experienced boaters, not a routine extension of a gentle access-to-access float. Review the rapid, equipment and rescue plan locally. NPS access markers suggest about 14–15 miles, replacing the unsupported seventeen-mile label. Belvidere telemetry is upstream launch context; finish at the NJ Phillipsburg ramp before the Lehigh confluence.', source: { label: 'National Wild and Scenic Rivers System — Foul Rift', url: 'https://www.fws.gov/rivers/river/delaware-lower' }, route: { label: 'Read the Belvidere–Phillipsburg guide', slug: 'delaware-river-belvidere-phillipsburg' } },
        { heading: 'Start below one wing dam and finish above the next', text: 'For Bull’s Island–Lambertville, the NJDEP map places the island river ramp below the Lumberville wing dam. Byram is above it. Use the correct river ramp and finish at Lambertville before the separate Lambertville wing dam; a start at Byram or finish at Firemen’s Eddy changes the hazard plan.', source: { label: 'NJDEP Bull’s Island ramp and wing-dam map', url: 'https://dep.nj.gov/wp-content/uploads/parksandforests/bullsisland-area.pdf' }, route: { label: 'Read the Bull’s Island–Lambertville guide', slug: 'delaware-river-bulls-island-lambertville' } },
        { heading: 'Lambertville to Firemen’s Eddy requires whitewater passage', text: 'Staying in Lambertville’s upstream pool cannot reach Firemen’s Eddy. The local paddling club describes complex whitewater below the wing-dam opening and calls for full whitewater equipment and local knowledge. Arrange a qualified local passage plan. This guide supplies neither a safe line nor a verified public portage; choose another trip if the group cannot negotiate the hazard.', source: { label: 'Lehigh Valley Kayak and Canoe Club — Lambertville', url: 'https://lehighvalleycanoeclub.org/content.aspx?club_id=729461&module_id=567398&page_id=22' }, route: { label: 'Read the Lambertville–Firemen’s Eddy guide', slug: 'delaware-river-lambertville-firemens-eddy' } },
        { heading: 'Washington Crossing and Trenton are different commitments', text: 'The shorter Firemen’s Eddy option finishes at the NJ Washington Crossing access. Continuing to Trenton adds Scudders, the Falls at Trenton and tidal water. The archived water-trail map identifies that transition; arrange current rapid scouting, tide planning and a usable municipal landing. A Trenton discharge reading is not a tide prediction.', source: { label: 'DRBC archived water-trail map — Scudders and Trenton', url: 'https://www.nj.gov/drbc/library/documents/watertrailguide_2.pdf' }, route: { label: 'Read the longer Firemen’s Eddy–Trenton guide', slug: 'delaware-river-firemens-eddy-trenton' } },
        { heading: 'Compare the Kingwood, Fairview and Byram choices together', text: 'Kingwood–Byram combines Kingwood–Fairview and Fairview–Byram. NPS markers give 1.4 plus 5.9, or 7.3 reference miles; the former 6.1-mile label did not reconcile. Fairview is a primitive non-motorized access, with a carry and parking check distinct from Kingwood’s ramp. These remain individual choices with their own shuttles, rather than three repeated guides.', source: { label: 'NPS Lower Delaware access names and river-mile markers', url: 'https://www.nps.gov/lode/planyourvisit/motorboating.htm' } },
        { heading: 'Use Lower Delaware access rules', text: 'These nine plans are outside Delaware Water Gap National Recreation Area. Its campsite arrangements and numeric gauge-height closure bands do not govern this corridor. Check the manager of each launch. NJDEP’s park guidance lists five river launches and a Memorial Day–Labor Day permit season, with Lambertville excepted; that is not a blanket permit rule for every listed access.', source: { label: 'NJDEP D&R park — Delaware River boating', url: 'https://dep.nj.gov/parksandforests/state-park/dr-canal-state-park/' } },
      ],
    },
  },
  {
    riverId: 'allagash-river',
    mode: 'access-planning',
    reviewedOn: '2026-10-20',
    rationale: 'Retain one source-supported upper access plan in the existing river hub, rather than duplicate that single plan in a separate guide. The complete manager brochure distinguishes nine river miles to the head of Umsaskis Lake from five additional lake miles to the road crossing. The inventory separately identifies the correct T11 R13 public carry-in. Three lower/upstream records have actual source-binding or direction failures and are held for research, not concealed as usable hub options. Their old paths open explicit review explanations. Allagash has no protected recovery-cohort page; absent Search Console rows are unobserved demand, not proof of zero demand. This review does not establish a complete waterway itinerary or a recreational flow cutoff.',
    retainedGuides: [],
    hubOptions: ['allagash-river-churchill-dam-umsaskis'],
    underReview: [
      { slug: 'allagash-river-t15r11-t13r12', title: 'T15 R11 to T13 R12: direction needs correction', explanation: 'This older eighteen-mile plan orders its endpoints upstream against the Allagash’s northward flow. Two access listings do not establish that trip. It is unavailable while the intended itinerary, direction and distance are reviewed.', source: { label: 'DACF northward-flow and planning guidance', url: 'https://www.maine.gov/dacf/parks/water_activities/aww-river-conditions.shtml' } },
      { slug: 'allagash-river-michaud-farm-allagash-falls', title: 'Michaud Farm to the Falls: landing and exit unverified', explanation: 'The stored finish is an upstream T15 R11 access point, not a verified landing at the Falls. The source’s three-mile river stage does not establish a vehicle take-out there. This plan is unavailable until its above-falls landing, exit or continuation and portage are verified.', source: { label: 'DACF complete waterway map and mileage chart', url: 'https://www.maine.gov/dacf/parksearch/PropertyGuides/PDF_GUIDE/aww-guide.pdf' } },
      { slug: 'allagash-river-allagash-falls-twin-brook', title: 'Falls to Twin Brook / Village: start and finish need review', explanation: 'The former below-falls start uses that same upstream access point. The mandatory Falls portage, Twin Brook and Allagash Village are separate places. This plan is unavailable until a safe post-portage entry, exact downstream finish and shuttle are verified.', source: { label: 'DACF access and portage rules, sections 2.10 and 2.15', url: 'https://www.maine.gov/dacf/parks/park_passes_fees_rules/aww_rules.shtml' } },
    ],
    guide: {
      title: 'Plan the upper Allagash with the correct lake finish',
      introduction: 'One upper Allagash access plan is available here. It links the nine-mile river section below Churchill Dam with about five lake miles to the Umsaskis road access. Arrange the rapids, carry, lake crossing and remote shuttle before departure. Three older plans remain under access review below; this page does not establish continuous passage through the full Waterway.',
      decisions: [
        { heading: 'The road finish is beyond the nine-mile river section', text: 'DACF’s brochure describes nine miles from Churchill Dam to the head of Umsaskis Lake, then five miles to the American Realty Road crossing. The approximately fourteen-mile plan combines those descriptions to reach the public carry-in. Carries and side exploration add distance; do not stop planning at the first sight of the lake.', source: { label: 'DACF complete map, trip description and mileage chart', url: 'https://www.maine.gov/dacf/parksearch/PropertyGuides/PDF_GUIDE/aww-guide.pdf' } },
        { heading: 'The village gauge is remote context', text: 'USGS 01011000 measures the Allagash near Allagash village, far downstream of this upper river-and-lake plan. It does not establish Churchill Dam releases, Chase Rapids passage, lake wind or landing access. This plan has no same-day score or calibrated recreational flow cutoff.', source: { label: 'USGS Allagash River near Allagash', url: 'https://waterdata.usgs.gov/monitoring-location/USGS-01011000/' } },
        { heading: 'Arrange the dam and Chase Rapids plan', text: 'Confirm the below-dam launch with the ranger and never paddle over the dam. The brochure describes paid portage around the most difficult part of Chase Rapids. Arrange current staffing and the exact carry or transport limits; it is not a promise that all rapids can be bypassed. The lake crossing then needs its own wind and daylight margin.', source: { label: 'DACF Waterway guide and Chase Rapids advice', url: 'https://www.maine.gov/dacf/parksearch/PropertyGuides/PDF_GUIDE/aww-guide.pdf' } },
        { heading: 'Use the T11 R13 lake access', text: 'The launch inventory lists Umsaskis Lake in T11 R13 at 46.61410,-69.39360 as a state carry-in. The former T13 R12 point is a different downstream access. Facility pins are not surveyed wet entries; verify the carry, landing, parking and private-road conditions before staging.', source: maineAccess },
        { heading: 'Check watercraft, camping and legal access', text: 'The Waterway rules distinguish designated motor-vehicle access from portage trails and campsites. They restrict watercraft type and dimensions; inflatable craft are prohibited on this section. Overnight parties must register and use authorized camping. Confirm current manager terms before travel.', source: { label: 'DACF Waterway rules, sections 2.1, 2.2, 2.8, 2.10 and 2.15', url: 'https://www.maine.gov/dacf/parks/park_passes_fees_rules/aww_rules.shtml' } },
      ],
    },
  },
  {
    riverId: 'bitterroot-river-montana',
    mode: 'access-planning',
    reviewedOn: '2026-10-20',
    rationale: 'FWP independently names Hannon Memorial–Wally Crawford as Section 4, with a nine-mile length and a specific outfitter restriction. Retain that guide. The other seven records primarily combine access listings and one Bell Crossing observation station; two are longer combinations of sibling plans. Preserve all eight choices and their individual restrictions in one planning hub rather than publish seven substantially repeated guides. Absence from the available Search Console export is unobserved demand, not proof of zero demand. Distances outside Section 4 remain explicitly unverified; consolidation does not validate continuity or cure an access failure.',
    retainedGuides: ['bitterroot-river-hannon-wally'],
    hubOptions: [
      'bitterroot-river-wally-anglers-roost',
      'bitterroot-river-anglers-roost-tucker-crossing',
      'bitterroot-river-tucker-crossing-bell-crossing',
      'bitterroot-river-bell-crossing-poker-joe',
      'bitterroot-river-poker-joe-chief-looking-glass',
      'bitterroot-river-bell-crossing-chief-looking-glass',
      'bitterroot-river-hannon-chief-looking-glass',
    ],
    guide: {
      title: 'Plan Bitterroot access, carries and section restrictions',
      introduction: 'Start with the source-defined Hannon–Wally section or compare the valley’s access plans below. The remaining distances and travel times are unverified estimates. Confirm the river between the sites, legal landings, wood and current closures before arranging a shuttle. All eight choices are planning only, with no same-day paddle score.',
      decisions: [
        {
          heading: 'Hannon to Wally is a named nine-mile section',
          text: 'FWP lists Hannon Memorial–Wally Crawford as Section 4, nine miles. Float outfitting is prohibited there on Mondays from June 1 through September 15. This restriction is not a ban on all recreational floating and does not extend across the lower-valley plans. Public recreational users do not need the restricted-river commercial permit; separate access and fishing rules still apply.',
          source: { label: 'FWP restricted-river permits and Section 4 calendar', url: 'https://fwp.mt.gov/buyandapply/specialuseriverpermits' },
          route: { label: 'Read the Hannon–Wally Section 4 guide', slug: 'bitterroot-river-hannon-wally' },
        },
        {
          heading: 'Read Bell Crossing telemetry as context',
          text: 'USGS 12350250 measures the Bitterroot at Bell Crossing near Victor. It does not establish the depth, wood, landing access or passage along every upper and lower choice. These plans have no calibrated recreational flow cutoff; check the observation time and trend alongside current local information.',
          source: { label: 'USGS Bitterroot at Bell Crossing', url: 'https://waterdata.usgs.gov/monitoring-location/USGS-12350250/' },
        },
        {
          heading: 'Confirm private access at Anglers’ Roost',
          text: 'FWP describes this privately owned site as available for public angling with check-in at the store. Its listing includes boating facilities, but that is not blanket permission for your launch or landing. Confirm the intended boat use with the owner before relying on either adjacent plan.',
          source: { label: 'FWP Anglers’ Roost access conditions', url: 'https://myfwp.mt.gov/fishMT/fas/39753889' },
        },
        {
          heading: 'Use Tucker West for the boat launch',
          text: 'Tucker Crossing includes substantial land on both sides of the river. FWP places the concrete boat launch at Tucker West. A facility pin or the larger east-side parcel does not identify the correct water entry; inspect the approach, channel and current notices before unloading.',
          source: { label: 'FWP Tucker Crossing west-side launch', url: 'https://myfwp.mt.gov/fishMT/fas/39754143' },
        },
        {
          heading: 'Do not assume Poker Joe is available',
          text: 'Poker Joe is walk-in only, with a quarter-mile carry. Its FWP page has a July 7 construction-closure notice with no year or reopening date. Confirm reopening with FWP before using it as a launch, finish or bailout. The notice does not establish a dated 2026 closure or a current opening.',
          source: { label: 'FWP Poker Joe access and undated closure notice', url: 'https://myfwp.mt.gov/fishMT/fas/39754187' },
        },
        {
          heading: 'Check stages before choosing a long combination',
          text: 'Bell–Chief combines two estimated segments. The 72-mile Hannon–Chief catalog label does not reconcile with the current component labels, which total 65 miles; neither total establishes a validated valley-wide trip. Resolve distances, legal exits, private permissions and overnight arrangements stage by stage. The FWP inventory establishes facilities, not these full itineraries.',
          source: { label: 'FWP Region 2 access inventory', url: 'https://myfwp.mt.gov/fishMT/region/2' },
        },
      ],
    },
  },
  {
    riverId: 'woonasquatucket-river-rhode-island',
    mode: 'access-planning',
    reviewedOn: '2026-10-20',
    rationale: 'Retain the named upper paddle and two source-supported Esmond alternatives as planning choices. Historical flow observations do not establish the copied 50-cfs cutoff. Nine inaccurate endpoint/access plans are held separately, preserving research; the existing sixteen cross-gap holds remain. Current source review supersedes the October 7 assumption that every lower endpoint pair had verified public landings.',
    retainedGuides: ['woonasquatucket-river-georgiaville-cricket'],
    hubOptions: ['woonasquatucket-river-georgiaville-esmond', 'woonasquatucket-river-esmond-cricket'],
    guide: {
      title: 'Plan the upper Woonasquatucket before choosing a launch',
      introduction: 'The named Georgiaville-to-Greystone paddle and two shorter Esmond choices remain available. Scout the carries and check current access and water-quality notices. Centerdale telemetry is context; these plans have no same-day score.',
      decisions: [
        {
          heading: 'The named upper trip includes dam carries',
          text: 'WRWC’s 2012 guide names an approximately 2.5-mile Georgiaville-to-Greystone trip. It requires carrying around the Georgiaville spillway and arranging passage at Esmond Dam before continuing to Cricket Park. Check town launch terms and inspect every carry before departure.',
          source: { label: 'WRWC upper-river guide, printed pages 12–15', url: 'https://wrwc.org/wp/wp-content/uploads/2020/05/completePaddlingGuide.pdf' },
          route: { label: 'Read the Georgiaville-to-Greystone planning guide', slug: 'woonasquatucket-river-georgiaville-cricket' },
        },
        {
          heading: 'Match the observation to its section',
          text: 'The upper guide reports rock contact near 75 cfs and faster current near 200 cfs at USGS 01114500 at Centerdale. Its separate 50-cfs observation concerns Manton-to-Atwells. These historical descriptions do not establish a calibrated cutoff for an upper trip or for tidal downtown water.',
          source: { label: 'WRWC flow observations, printed pages 12–13 and 16–17', url: 'https://wrwc.org/wp/wp-content/uploads/2020/05/completePaddlingGuide.pdf' },
        },
        {
          heading: 'Esmond is a portage-area choice',
          text: 'The guide permits a shorter start or finish at Esmond. The stored pin marks a park-portage area, not an exact dam-side water entry. Shorter distances and times are estimates; arrange a suitable entry, exit and public carry before using either option.',
          source: { label: 'Blueways Esmond Park Portage', url: 'https://exploreri.org/siteReport.php?siteID=344&src=criteria' },
        },
        {
          heading: 'Other launches need a corrected plan',
          text: 'Whipple, Manton, Riverside and downtown endpoint plans are under access review. Current WRWC trips use a new Kinsley Avenue launch; that does not validate our older endpoint combinations or establish a continuous upper-to-lower trip. Consult the operator for current local options.',
          source: { label: 'WRWC May 2026 downtown paddle update', url: 'https://wrwc.org/wrwc-launches-the-downtown-paddle-season/' },
        },
      ],
    },
  },
  {
    riverId: 'aroostook-river',
    mode: 'access-planning',
    reviewedOn: '2026-10-19',
    rationale: 'The launch inventory and one Washburn gauge support access research, but the repeated endpoint-pair descriptions do not establish nine independent reach guides.',
    retainedGuides: [],
    hubOptions: [
      'aroostook-river-ashland-washburn',
      'aroostook-river-caribou-presque-isle',
      'aroostook-river-fort-fairfield-caribou',
      'aroostook-river-masardis-ashland',
      'aroostook-river-masardis-washburn',
      'aroostook-river-oxbow-masardis',
      'aroostook-river-presque-isle-fort-fairfield',
      'aroostook-river-washburn-caribou',
      'aroostook-river-washburn-fort-fairfield',
    ],
    guide: {
      title: 'Research Aroostook access before choosing a trip',
      introduction: 'Use these access plans to compare named launches and prepare questions for a local trip check. They have no live paddle score or verified recreational flow range; the listed distances and times are planning estimates.',
      decisions: [
        {
          heading: 'Check the two launches and the water between them',
          text: 'The Maine inventory documents access sites. Before treating an endpoint pair as a float, confirm downstream direction, the intervening reach, obstructions, legal exits and the full shuttle. A launch listing alone does not confirm a continuous paddling itinerary.',
          source: maineAccess,
        },
        {
          heading: 'Use Washburn as an observation point',
          text: 'USGS 01017000 measures the Aroostook at Washburn. Compare its observation time and trend with local reports; a reading at Washburn does not establish passage, depth or access at Oxbow, Masardis, Caribou or Fort Fairfield.',
          source: { label: 'USGS Aroostook at Washburn', url: 'https://waterdata.usgs.gov/monitoring-location/USGS-01017000/' },
        },
        {
          heading: 'Keep the access plan with your trip',
          text: 'Select an access plan below to compare its map and expand its launch, shuttle, source and hazard notes. Save the selected plan after checking local access and the river corridor; a saved plan is not a new conditions report.',
          source: maineAccess,
        },
      ],
    },
  },
  {
    riverId: 'piscataquis-river',
    mode: 'access-planning',
    reviewedOn: '2026-10-19',
    rationale: 'Three access-pair records reuse launch-inventory guidance and a Penobscot proxy station. Keep the research choices together rather than present them as independent current-conditions guides.',
    retainedGuides: [],
    hubOptions: [
      'piscataquis-river-guilford-dover',
      'piscataquis-river-dover-medford',
      'piscataquis-river-medford-howland',
    ],
    guide: {
      title: 'Plan Piscataquis access with local river information',
      introduction: 'Compare Guilford, Dover-Foxcroft, Medford and Howland access plans here. The endpoint records help organize research; distances and times are estimates, and none of these plans has a live paddle score.',
      decisions: [
        {
          heading: 'Confirm the exact entry and exit',
          text: 'The launch inventory supplies named access anchors. Match the selected plan to the actual carry or ramp, parking rules and opening status. Confirm the intervening river, obstruction boundaries and legal exits before arranging a shuttle.',
          source: maineAccess,
        },
        {
          heading: 'Separate the Penobscot proxy from this river',
          text: 'The linked station is USGS 01034500 on the Penobscot at West Enfield. It is regional context, not a measurement of the selected Piscataquis reach, and no numeric paddle range is transferred from it. Seek current local river and access information.',
          source: { label: 'USGS Penobscot at West Enfield', url: 'https://waterdata.usgs.gov/monitoring-location/USGS-01034500/' },
        },
        {
          heading: 'Read the selected access plan',
          text: 'The picker retains each endpoint choice, map, shuttle and source notes. Review the complete plan rather than infer a recommended trip from an easy-looking distance or a nearby gauge reading.',
          source: maineAccess,
        },
      ],
    },
  },
  {
    riverId: 'snoqualmie-river-washington',
    mode: 'reach-guides',
    reviewedOn: '2026-10-19',
    rationale: 'Retain Plum–Fall City, Fall City–Neal and Fall City–Tolt as distinct documented choices; longer combinations and the alternate Neal start stay in the picker with their original flow and access details.',
    retainedGuides: [
      'snoqualmie-river-plum-fall-city',
      'snoqualmie-river-fall-city-neal',
      'snoqualmie-river-fall-city-tolt',
    ],
    hubOptions: [
      'snoqualmie-river-plum-neal',
      'snoqualmie-river-plum-tolt',
      'snoqualmie-river-neal-tolt',
    ],
    guide: {
      title: 'Choose a lower Snoqualmie reach before comparing conditions',
      introduction: 'Start with a focused reach guide, then compare extended endpoint choices in the picker. The lower-valley trips have different landing and shuttle commitments even when they share a condition model.',
      decisions: [
        {
          heading: 'Plum Landing to Fall City',
          text: 'Choose the established Plum-to-Fall City float when you want to finish at the community park. Check the park approach and landing before leaving the take-out vehicle; the named finish matters more than a general lower-river description.',
          source: { label: 'Fall City Community Park access', url: 'https://www.fallcityparks.org/fall-city-community-park.html' },
          route: { label: 'Read the Plum–Fall City guide', slug: 'snoqualmie-river-plum-fall-city' },
        },
        {
          heading: 'Fall City to Richter / Neal Road',
          text: 'The shorter downstream choice ends at the WDFW Richter site. Check that access site’s current notices and requirements separately from the community park; extending to Tolt changes the planned finish and shuttle.',
          source: { label: 'WDFW Richter access', url: 'https://wdfw.wa.gov/places-to-go/water-access-sites/richter-628' },
          route: { label: 'Read the Fall City–Neal guide', slug: 'snoqualmie-river-fall-city-neal' },
        },
        {
          heading: 'Continue toward Tolt with a full-day plan',
          text: 'The Mountaineers describes a lower-river itinerary toward the Tolt confluence. Confirm the exact Tolt-MacDonald landing and allow for a longer day. Its flow guidance names a different station from this site’s Carnation gauge; do not move numeric ranges between gauges.',
          source: lowerSnoqualmie,
          route: { label: 'Read the Fall City–Tolt guide', slug: 'snoqualmie-river-fall-city-tolt' },
        },
      ],
    },
  },
  {
    riverId: 'contoocook-river-new-hampshire',
    mode: 'reach-guides',
    reviewedOn: '2026-10-19',
    rationale: 'Preserve the source-named nine-mile outfitter-shuttle trip and the public River Road–Riverway Park alternative; keep the other starts and long combinations as selectable plans with private-take-out restrictions intact.',
    retainedGuides: [
      'contoocook-riverway-park-canoe-company',
      'contoocook-river-river-road-riverway-park',
    ],
    hubOptions: [
      'contoocook-river-federal-canoe-company',
      'contoocook-river-federal-riverway-park',
      'contoocook-river-federal-river-road',
      'contoocook-river-river-road-canoe-company',
    ],
    guide: {
      title: 'Choose a Contoocook finish and arrange access first',
      introduction: 'Keep the public-landing plan separate from the outfitter-shuttle trip. The longer endpoint combinations remain available below with their specific take-out terms.',
      decisions: [
        {
          heading: 'The documented nine-mile trip needs a reservation',
          text: 'The Forest Society describes Riverway Park to Contoocook River Canoe Company as a one-way, nine-mile trip with a reserved paid shuttle. Confirm current operator terms before committing; the company landing and parking are not unrestricted public staging.',
          source: contoocookGuide,
          route: { label: 'Read the nine-mile shuttle guide', slug: 'contoocook-riverway-park-canoe-company' },
        },
        {
          heading: 'Use the public Riverway Park finish for a different plan',
          text: 'The River Road-to-Riverway Park choice ends before the outfitter section. Check both public approaches and current obstruction information. It has a different shuttle and landing commitment from a trip ending at the Canoe Company.',
          source: { label: 'New Hampshire access directory', url: 'https://www.merrimackvalleypaddlers.com/access/public-access-2015.html' },
          route: { label: 'Read the River Road–Riverway Park guide', slug: 'contoocook-river-river-road-riverway-park' },
        },
        {
          heading: 'A longer start needs its own agreement',
          text: 'The published nine-mile shuttle does not establish service for a Henniker or River Road start. For a longer company-finish plan, confirm your launch, boat, parking and pickup directly with the operator. Keep Henniker gauge context separate from an inspection of downstream obstructions.',
          source: { label: 'Contoocook River Canoe Company', url: 'https://www.contoocookcanoe.com/' },
        },
      ],
    },
  },
];

export const routeGuidePublicationReviews: readonly RouteGuidePublicationReview[] =
  /* @__PURE__ */ standaloneReviews.concat(reviewsForRedirects);

export const routeGuideReviewByRiverId = /* @__PURE__ */ new Map(
  /* @__PURE__ */ routeGuidePublicationReviews.map(review => [review.riverId, review] as const),
);
export const routeGuideReviewBySlug = /* @__PURE__ */ new Map(
  /* @__PURE__ */ routeGuidePublicationReviews.flatMap(review =>
    [...review.retainedGuides, ...review.hubOptions].map(slug => [slug, review] as const),
  ),
);

export const reviewedHubOptionTargets = reviewsForRedirects.flatMap(review => review.hubOptions.map(slug =>
  [slug, `/rivers/by-river/${review.riverId}/#trip-${slug}`] as const,
));

export const reviewedResearchTargets = reviewsForRedirects.flatMap(review => (review.underReview ?? []).map(notice =>
  [notice.slug, `/rivers/by-river/${review.riverId}/#review-${notice.slug}`] as const,
));
