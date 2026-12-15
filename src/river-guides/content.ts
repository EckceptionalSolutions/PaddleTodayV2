import type { RiverGroup } from '../lib/rivers';

type CountedText = string | ((count: number) => string);

export interface RiverGuide {
  includeSingleRoute?: boolean;
  showNavigationNotice?: boolean;
  featuredTrips?: { slug: string; label: string; distance: string }[];
  title?: string;
  description?: CountedText;
  introduction?: CountedText;
  waterLevels?: string;
  routeOptions?: CountedText;
  whereToPaddle?: string;
  checkingLevels?: string;
  choosingTrips?: string;
  choosingScoredTrips?: string;
}

export interface GuidePanelProps {
  group: RiverGroup;
  guide: RiverGuide;
}

export function guideText(value: CountedText | undefined, routeCount: number) {
  return typeof value === 'function' ? value(routeCount) : value;
}

// Preserve the catalog order of the picker. The landing sequence uses editorial order.
export function featuredGroup(group: RiverGroup, guide: RiverGuide): RiverGroup {
  if (!guide.featuredTrips) return group;
  const slugs = new Set(guide.featuredTrips.map(trip => trip.slug));
  const routes = group.routes.filter(route => slugs.has(route.slug));
  if (!routes.length || routes.length !== guide.featuredTrips.length || routes.length !== slugs.size) {
    throw new Error('Missing or duplicate featured trips for ' + group.riverId);
  }
  return { ...group, routes, routeCount: routes.length };
}

// Optional copy for individual hubs. The page owns shared defaults and publication rules.
export const guides: Partial<Record<string, RiverGuide>> = {
  'american-river-california': {
    title: 'Lower American River, California | Route Options & Access',
    description: 'Compare Lower American River trips from Sailor Bar and Upper Sunrise through Harrington, Watt, and Howe. Check Fair Oaks flows, park access, and river hazards.',
    whereToPaddle: 'These ten trip options are launch and take-out pairs along one Lower American River reach: Sailor Bar/Illinois, Upper Sunrise, Harrington, Watt Avenue, and Howe Avenue. Choose any pair in the selector; the overview groups representative trips by distance.',
    checkingLevels: 'Use USGS 11446500 at Fair Oaks and review the trend and current releases. The 1,400–3,100 cfs comfortable band and 5,000 cfs maximum reference are community-derived planning cues, not official safe-water limits.',
  },
  'androscoggin-river': {
    title: 'Androscoggin River, Maine | Paddle Sections & Access',
    description: 'Plan Androscoggin River trips in Maine by the Mahoosucs and Greenway–Riverlands sections. Check the Rumford falls portage, public access, and tidal conditions with the watershed council.',
    waterLevels: 'USGS 01054500 measures water at Rumford. It does not establish suitable water levels for every Androscoggin trip. These Maine trips have no daily score; check local conditions, dam portages and tides for the section you choose.',
    routeOptions: count => `Compare all ${count} access-pair choices on this hub. Choose a section, then open its trip page for exact endpoints, access, distance, and hazard notes.`,
  },
  'animas-river-new-mexico': {
    title: 'Animas River, New Mexico | Paddling Sections & Access',
    description: 'Plan Animas River trips from Cedar Hill through Aztec and Farmington. Compare source-documented sections, public landings, diversion hazards, and route-specific USGS gauges across ten trip choices.',
    whereToPaddle: 'Farmington publishes the Riverside Park–Penny Lane, Penny Lane–Animas Park, and Animas Park–Boyd Park landing distances. Aztec maps Cedar Hill, public access points, diversion hazards, and the route to Farmington. The trip selector keeps all ten endpoint choices, including longer combinations and intermediate take-outs.',
    checkingLevels: 'Check the station and flow notes for the selected trip. Cedar Hill–Aztec Riverside uses USGS 09364010 below Aztec; downstream choices use direct stations near Penny Lane or Farmington depending on the endpoints. Farmington says the Animas is too low for rafting below 600 cfs, which is a rafting planning cue rather than a safety limit for every craft or reach. Check the live reading, trend, weather, sediment, and access notices.',
    routeOptions: count => `Compare all ${count} Animas trip choices here. Open any trip’s page for its endpoints, mileage, bailout access, gauge references, and hazards.`,
  },
  'barren-river': {
    title: 'Barren River, Kentucky | Paddle Sections & Water Levels',
    description: 'Compare 10 Lower Barren River trips. Tailwater-to-Martinsville choices use the Finney stage gauge; Bowling Green routes use a separate flow gauge. Check KDFWR mileage and access notes, including the camper-only Beech Bend ramps.',
    whereToPaddle: 'KDFWR lists access-to-access mileages for the Lower Barren. Five current choices match individual listed segments; five composite trips remain selectable with their own endpoints and route details. Match the trip to the Finney stage gauge or Bowling Green flow gauge shown on its card.',
    routeOptions: count => `Compare all ${count} Lower Barren River choices here. Each trip page provides its mileage, access, gauge, and hazard details. Finney stage and Bowling Green discharge apply to different route sections.`,
  },
  'bayou-deview': {
    title: 'Bayou DeView Water Trail, Arkansas | Sections & Access',
    description: 'Plan the 15.2-mile Bayou DeView Water Trail by access point. Check the live Brinkley gauge, Dagmar Road access, seasonal closures, and the AGFC map for this floodplain channel.',
    whereToPaddle: 'The AGFC water trail runs 15.2 miles south from Benson Creek Access to Bank of Brinkley Access. Start with that full route or one of the named shorter sections; the trip selector keeps five other trip options available with their own access and distance details.',
    checkingLevels: 'Use the live USGS 07077730 gauge near Brinkley. AGFC says the trail needs a stage around 14 ft or higher, warns that high water is dangerous, and separately says the Dagmar Road gate closes at 17 ft. The gate closure is an access restriction, not an upper safe-water limit; check the roads and seasonal Apple Lake closure before launch.',
  },
  'bayou-teche-river-louisiana': {
    title: 'Bayou Teche National Paddle Trail, Louisiana | Sections & Access',
    description: 'Plan the Bayou Teche National Paddle Trail by town-to-town dock sections. Compare official mile markers, current public access notes, the St. Martinville portage, and planning-only water-level context.',
    whereToPaddle: 'Start with the named public dock-to-dock sections below. The TECHE Project marks the mile-52.6 St. Martinville obstruction as a portage or advance lock-through; trips beyond that boundary need separate access planning. Longer trip options remain in the picker, and no route has a live score.',
    introduction: 'Choose a town-to-town dock section on Louisiana’s Bayou Teche National Paddle Trail. Start with the named legs below, then compare longer itineraries in the picker. The upper and downstream trail sections have different portage and access needs.',
  },
  'black-creek-mississippi': {
    whereToPaddle: 'This hub focuses on six documented adjacent Black Creek reaches, each with its own distance, access, and route notes. Use the landing sequence to plan a longer outing from consecutive sections.',
    introduction: 'Choose among six documented Black Creek reaches from Churchwell Road through Fairley Bridge. Their distances and access notes are specific to each section; plan longer outings by linking consecutive landings and check current water and Forest Service conditions.',
    routeOptions: 'Compare six documented Black Creek trips here. Each covers one adjacent reach with published distance and access details; follow the landing sequence to plan a longer itinerary.',
    featuredTrips: [
      { slug: 'black-creek-churchwell-big-creek', label: 'Churchwell Road to Big Creek', distance: 'about 6 mi' },
      { slug: 'black-creek-big-creek-old-highway-49', label: 'Big Creek to Old Highway 49', distance: 'about 5 mi' },
      { slug: 'black-creek-old-highway-49-moodys', label: 'Old Highway 49 to Moody’s Landing', distance: 'about 7.2 mi' },
      { slug: 'black-creek-moodys-janice', label: 'Moody’s Landing to Janice', distance: 'about 10.5 mi' },
      { slug: 'black-creek-janice-cypress', label: 'Janice to Cypress Creek', distance: 'about 6 mi' },
      { slug: 'black-creek-cypress-fairley', label: 'Cypress Creek to Fairley Bridge', distance: 'about 5.7 mi' },
    ],
  },
  'blackfoot-river-montana': {
    title: 'Blackfoot River, Montana | Paddling Sections & Access',
    description: 'Choose among five named Blackfoot River runs, from Class II–III whitewater to the mellow Johnsrud-to-Weigh Station float. Compare all 36 endpoint options, access rules, water-level information, and current closures.',
    routeOptions: count => `Compare all ${count} trip options here and open any trip’s details. Route-specific flow scores are limited to five source-documented runs; the other choices show the Bonner gauge as context only.`,
  },
  'blackstone-river-rhode-island': {
    title: 'Blackstone River, Rhode Island | Paddle Routes & Dam Portages',
    description: 'Compare Blackstone River trips from Rivers Edge and Manville through Sycamore and Albion to Kelly House and Pratt. Review dam portages, public launches, and access notes for your exact reach.',
    introduction: 'Follow the Blackstone access chain from Rivers Edge and Manville through Sycamore and Albion toward Kelly House and Pratt. Albion and Pratt require careful portage planning; confirm the access notes and exact endpoints for the selected reach.',
  },
  'broad-river': {
    title: 'Broad River, South Carolina | Paddling Sections & Access',
    description: 'Compare eight Paddle SC trips on South Carolina’s Broad River, from Ninety-Nine Islands to Strother Landing and the separate Peak–Harbison reach. Check trip-specific gauges, dam portages, and public access.',
    whereToPaddle: 'Paddle SC names eight South Carolina trips represented in this guide, including the 7.8-mile Ninety-Nine Islands–Daltons section, the Lockhart–Strother sequence, and the separate 16.6-mile Peak–Harbison trip. The picker also keeps longer trip options available so paddlers can choose a different start or finish.',
    checkingLevels: 'Check the gauge and source attached to the exact trip. Ninety-Nine Islands–Daltons uses a stage reading in feet at USGS 02153551; Peak–Harbison and the lower sections use discharge readings at their own gauges. These locations and units do not form one river-wide threshold, and a gauge reading does not clear dam portages or access conditions.',
    introduction: 'Start with the eight South Carolina trips named by Paddle SC, then use the picker to compare alternate launch and take-out pairs. These routes cross different gauge areas and include the Ninety-Nine Islands, Lockhart, and Neal Shoals dam boundaries; check the source and access notes for your exact trip.',
  },
  'buffalo-river': {
    title: 'Buffalo National River, Arkansas | Sections & Access',
    description: 'Plan Buffalo National River routes by district. Ponca and Pruitt gauges cover Upper District trips; St. Joe covers Tyler Bend–Grinder’s Ferry.',
    routeOptions: 'Compare all 12 Buffalo National River endpoint choices. Ponca–Steel Creek and Pruitt–Hasty keep guides to NPS-named Upper District floats; Tyler Bend–Grinder’s Ferry covers the separate Middle District. The other nine combinations remain selectable with their own endpoints, mileage, water-level information, and hazards.',
  },
  'cedar-river': {
    description: 'Follow the connected Cedar River from the Austin, Minnesota area into Iowa. Compare 26 sections across North Iowa, the Cedar Valley, and downstream; check the selected reach for its own gauge, dam, portage, and access details.',
    introduction: 'Follow the connected Cedar River from the Austin area in Minnesota into Iowa. The route choices span different gauges, dams, portages, and public-access systems, so use the details for your exact section.',
  },
  'cedar-river-adirondacks': {
    title: 'Cedar River in the Adirondacks, New York | Paddle Routes & Access',
    description: 'Compare two Adirondack Cedar River outings: an 8.5-mile Cedar River Flow out-and-back above Wakely Dam and the advanced 18-mile Pelon Road to Outer Gooley wilderness route. Check seasonal access, portages, gauge limits, and egress for the exact trip.',
    introduction: 'Compare two different Adirondack trips: the Cedar River Flow out-and-back above Wakely Dam and the advanced Pelon Road to Outer Gooley wilderness reach. Their access, water-level information, portages, and egress needs differ, so review the selected trip details before planning.',
  },
  'chattahoochee-river': {
    title: 'Chattahoochee River, Georgia | NPS Floats & Flow Gauges',
    description: 'Plan 11 Chattahoochee River route guides across the recreation area, upper river, and Columbus. Start with eight focused sections; Powers Island–Paces Mill and two whitewater runs have separate guides.',
    whereToPaddle: 'The NPS float guide publishes seven float times. Start with eight focused recreation-area sections below; Powers Island–Paces Mill and the Upper Chattahoochee and Columbus whitewater runs have separate guides.',
    checkingLevels: 'Use the gauge assigned to the exact put-in in the NPS River Flow Rate table; its five USGS stations cover different launch zones. NPS recommends canoes and kayaks stay below 4,000 cfs and says no water-based activities are recommended above 8,000 cfs. Buford and Morgan Falls releases, storms, and rapid changes can override a static reading, so check the current trend and release schedule too.',
    introduction: 'Choose a documented Chattahoochee section, then verify the USGS gauge assigned to your put-in. Buford and Morgan Falls Dam releases can change flow quickly, and the NPS limits vary by craft.',
    routeOptions: count => `Compare all ${count} curated Chattahoochee route guides here. Eight focused recreation-area sections cover the NPS access chain; Powers Island–Paces Mill and the Upper Chattahoochee and Columbus whitewater runs remain separate because they describe different paddling contexts. Other trip options now lead to this section guide.`,
  },
  'crooked-creek': {
    title: 'Crooked Creek, Arkansas | Water Trail Sections & Access',
    description: 'Compare six Crooked Creek Water Trail trips from Lower Pyatt through Snow and Mark Oliver to Kelley’s Slab. Check AGFC mileage, the Kelly Crossing gauge, and camping details.',
  },
  'crow-wing-river': {
    title: 'Crow Wing River, Minnesota | Paddling Sections & Day Trips',
    description: 'Plan Crow Wing River trips by access section, from the Huntersville forest and Nimrod to Wadena County parks and Lake Placid. Compare all 12 trip options, the two Minnesota DNR map sections, and the separate Nimrod and Sylvan Dam gauges.',
    whereToPaddle: 'Minnesota DNR separates the river into a Map 1 reach to Nimrod and a Map 2 reach downstream. Start with the DNR-recommended Huntersville North–Mary Brown or Little White Dog–Cottingham day trip, or choose the named rapids, county-park, and Lake Placid sections. The hub keeps all 12 endpoint options, including five overlapping combinations.',
    checkingLevels: 'Use the gauge shown on the selected trip. Minnesota DNR’s interpreted Nimrod gauge provides context for the Huntersville-to-Cottingham corridor; the Old Wadena–Green Oak and Green Oak–Lake Placid trips use the separate Sylvan Dam station. The stations are in different parts of the river, so do not apply one reading or threshold to every section. Check the live trend and local conditions.',
  },
  'current-river': {
    title: 'Current River, Missouri | Upper & Lower Float Sections',
    description: 'Compare 16 Current River trips in Ozark National Scenic Riverways, from Cedar Grove and Akers to Van Buren and Gooseneck. Review upper and lower sections, two gauge stations, NPS float estimates, and access details.',
    whereToPaddle: 'Choose the upper Current from Cedar Grove through Akers, Pulltite, and Round Spring, or the separate lower Current from Waymeyer through Van Buren, Big Spring, Cataract, and Gooseneck. All 16 endpoint choices remain in the trip picker; begin with a documented section, then compare longer combinations by time, shuttle, and access.',
    checkingLevels: 'Use the gauge on the selected trip: USGS 07064533 above Akers for upper Current options and USGS 07067000 at Van Buren for lower Current options. The card floors (230 or 300 cfs upper; 700 cfs lower) are conservative community planning cues, not NPS safety limits. Check the park’s current river levels and closure notices; NPS closure stages use gauge height in feet and are a separate check.',
    waterLevels: 'The Current River guide separates the Upper Current between Cedar Grove and Round Spring from the Lower Current around Waymeyer, Van Buren, Big Spring, Cataract, and Gooseneck. USGS 07064533 above Akers and USGS 07067000 at Van Buren describe different reaches; select the gauge shown on the exact trip card.',
    routeOptions: count => `Compare all ${count} Current River endpoint choices here. The picker keeps the two NPS-described sections separate and preserves every trip with its own endpoints, gauge, distance, shuttle, camping, and safety details.`,
  },
  'eleven-point-river': {
    title: 'Eleven Point River, Missouri | Float Sections & Access',
    description: 'Compare 19 Eleven Point River floats by reach, from the upper river to The Narrows. Review Forest Service access, trout reaches, trip distances, and USGS water-level information.',
    whereToPaddle: 'Choose among 19 public trip options from Thomasville and Cane Bluff through Greer, Turner Mill, Whitten, Riverton, and Highway 142 / The Narrows. The upper river before Greer Spring, the spring-fed Blue Ribbon Trout Area, and the downstream White Ribbon reach have different character; select a launch and finish within the reach you intend to paddle.',
    checkingLevels: 'Paddle Today shows USGS 07071500 near Bardley as conservative same-river context and uses a minimum-only low-water cue; there is no endorsed ideal range or high-flow cutoff for every section. The gauge is downstream of Greer Spring, so it does not describe the smaller upper river by itself. Check the live trend, recent rain, and the selected access and hazard notes before launch.',
    waterLevels: 'Use USGS 07071500 near Bardley only as conservative same-river context. The station is downstream of Greer Spring, so the smaller Thomasville–Cane Bluff section can be shallow even when the lower gauge looks usable. Current route cards show a minimum-only planning cue, not an ideal range or high-water clearance; check rainfall, the live trend, and conditions at the actual put-in.',
    routeOptions: count => `Compare all ${count} public endpoint choices here, from the upper reaches through Turner Mill, Whitten, Riverton, and The Narrows. Each trip page provides its access pairs, mileage, and safety notes; choose trips within the river section and water-level information you plan to use.`,
  },
  'farmington-river-connecticut': {
    title: 'Farmington River, Connecticut | Upper West Branch Paddle Routes',
    description: 'Compare three upper Farmington River trips from Riverton to People’s State Forest and the Route 181/318 bridge. Check Riverton flow, access, and why Lake McDonough is separate.',
    whereToPaddle: 'Choose among the upper West Branch reaches between the Route 20 Riverton access, People’s State Forest, and the Route 181/318 bridge. Lake McDonough is a separate reservoir launch, not a river take-out.',
    checkingLevels: 'Use USGS 01186000 at Riverton for these upper West Branch trips. Riverton’s 250 cfs minimum and 360–980 cfs optimum for downriver canoeing are community planning cues for this corridor, not safety guarantees or guidance for the lower Farmington. Check the live trend, release notices, weather, and access before launch.',
    introduction: 'Choose the Riverton–People’s Forest reach, the People’s Forest–Route 181/318 reach, or the combined run. The selector keeps all three choices together so you can compare endpoints and shuttle needs on one guide.',
    routeOptions: 'Three trip options cover the two adjoining access legs and their combined run. Retired Lake McDonough combinations now lead to the separate reservoir access explanation below.',
  },
  'floyds-fork': {
    title: 'Floyds Fork, Kentucky | Paddling Sections & Access',
    description: 'Plan Floyds Fork by access section. Compare KDFWR-listed legs, Parklands routes, and longer trips with Fisherville gauge and landing guidance.',
    introduction: 'Follow the six KDFWR-listed access legs from North Beckley to Cliffside, or choose the separately published full-corridor trip. The picker keeps every endpoint combination available with its own mileage, access, gauge, and hazard notes.',
    routeOptions: count => `Compare all ${count} Floyds Fork choices here. Thirteen detailed guides cover 11 routes published by KDFWR or The Parklands plus two longer options; the other eight combinations remain selectable with their own route details.`,
  },
  'goose-creek': {
    title: 'Goose Creek, Kentucky | Paddling Sections, Gauge & Access',
    description: 'Compare five Goose Creek trips in Clay County, Kentucky. See KDFWR mileages, Manchester gauge recommendations, roadside access notes, and the Dump Hollow ford warning.',
    whereToPaddle: 'The five trips follow one lower-Manchester access chain from Jacks/Bowling Branch through Tobacco Road and Dump Hollow to Laurel Branch. KDFWR rates 175–514 cfs or 7.4–8.5 feet as “Good,” but explicitly presents these as recommendations, not safety limits. Dump Hollow is a ford-side access where high water can make crossing or turning around difficult or dangerous.',
    checkingLevels: 'Use USGS 03281100 at Manchester with KDFWR’s local recommendations: 175–514 cfs or 7.4–8.5 feet is rated “Good.” KDFWR says those ratings are recommendations, not safety limits. Compare the live reading, stage, recent rain, and trend; this small creek can change quickly, and high water makes the Dump Hollow ford less forgiving.',
    introduction: 'Choose among five trips along one lower-Manchester access chain: Jacks/Bowling Branch, Tobacco Road, Dump Hollow, and Laurel Branch. All use the Manchester water-level information. KDFWR’s 175–514 cfs and 7.4–8.5 ft “Good” bands are recommendations, not safety limits; Dump Hollow is a ford-side access that can be difficult or dangerous at high water.',
  },
  'green-river-kentucky': {
    title: 'Green River, Kentucky | Paddling Sections & Access',
    description: 'Plan Kentucky’s Green River by its Upper Green, Hart County, and Mammoth Cave stretches. Compare official trips, public access, and the distinct flow and stage guidance for each zone.',
    whereToPaddle: 'Choose among eight named Green River trips across the Upper Green, Hart County, and Mammoth Cave. Each zone has different access and condition guidance, and the hub keeps those documented trips distinct.',
    checkingLevels: 'Use the source for your exact zone and do not compare the numbers directly: the Upper Green guide uses Green River Lake dam release in cfs, KDFWR lists a separate Greensburg stage gauge in feet and a Munfordville discharge gauge in cfs, and NPS gives Mammoth Cave stage ranges and a park closure threshold. Multi-zone combinations are planning-only because one reading cannot represent all of those conditions.',
    routeOptions: 'Compare eight documented Green River trips across the Upper Green, Hart County, and Mammoth Cave. Each trip keeps its own endpoints, mileage, access, hazards, and local flow guidance.',
  },
  'housatonic-river-massachusetts': {
    title: 'Housatonic River, Massachusetts | Berkshire Sections & Access',
    description: 'Plan Berkshire Housatonic trips by reach, from the upper river and Glendale Dam portage to Great Barrington and Sheffield. Compare 15 trip options, public access, route-specific USGS gauges, and safety notes.',
    whereToPaddle: 'The Berkshire guide covers distinct upper, Stockbridge, and Great Barrington–Sheffield reaches. Compare the named public-access sections, then use the trip picker for six longer trip options that remain available with their own mileage, gauge, dam, and access notes.',
    checkingLevels: 'Use the gauge attached to the selected trip: Lenoxdale for the upper chain, Great Barrington near Division Street for the Stockbridge and Great Barrington starts, and Ashley Falls for the downstream Sheffield reaches. HVA’s broad 150 cfs minimum is a low-water planning cue, not a safe-flow guarantee; dams, intervening tributaries, water quality, and local conditions still matter.',
    choosingScoredTrips: 'Choose a reach by its own access and difficulty. The upper technical section starts with the mandatory Woods Pond Dam portage; the two Glendale reaches are separated by a separate land portage; the lower picker options have different launch grades, parking, and shuttle lengths. Use the trip details before selecting a route.',
    introduction: 'Plan the Berkshire Housatonic by reach: the upper mainstem and Woods Pond portage, separate trips above and below Glendale Dam, and the Great Barrington–Sheffield access chain. Gauge context, skill, and launch access change by section, so compare the selected trip’s details before planning a shuttle.',
    routeOptions: count => `Compare all ${count} Berkshire Housatonic trip choices here. Open any trip’s page for its access, mileage, gauge, portage, and safety details.`,
  },
  'jacks-fork-river': {
    title: 'Jacks Fork River, Missouri | Float Sections, Gauges & Access',
    description: 'Plan Jacks Fork trips from Buck Hollow through Rymers, Bay Creek, and Alley Spring to Eminence. Compare 15 route options, three USGS gauges, access details, and National Park Service float guidance.',
    whereToPaddle: 'Choose among 15 trip options from Buck Hollow and Blue Spring through Rymers, Bay Creek, Alley Spring, and Eminence. The upper river can become too shallow to navigate during dry periods; the popular Alley Spring–Eminence float is a separate lower reach. Check the section guide and use the gauge attached to the exact trip.',
    checkingLevels: 'Use the station shown on the selected trip: USGS 07065200 near Mountain View for upper reaches, USGS 07065495 at Alley Spring for trips in the middle corridor, and USGS 07066000 at Eminence for the lower finish. NPS warns that parts of the upper river are navigable only at certain times because of low water. The 100 or 200 cfs card floors are conservative community-sourced planning cues, not NPS safe-flow rules; no ideal range or high-flow cutoff is claimed.',
    waterLevels: 'Jacks Fork options follow one main access corridor, but the upper section is seasonal and trip guidance uses three different stations. The trip cards group every endpoint choice here; use the direct documented adjacent floats to anchor a plan, and select the route that matches your launch, take-out, time, and gauge.',
    routeOptions: count => `Compare all ${count} Jacks Fork endpoint choices here. The NPS adjacent float sections provide useful anchors, while longer combinations remain available with their own mileage, shuttle, camping, and hazard notes. Use the gauge assigned to the specific trip: Mountain View upstream, Alley Spring in the middle, or Eminence for the lower finish.`,
  },
  'kennebec-river': {
    title: 'Kennebec River, Maine | Paddle Sections & Gauge Guidance',
    description: 'Compare 15 Kennebec River trips across upper, central, and tide-influenced lower sections. Check North Sidney proxy data upstream, the Gardiner gauge downstream, and route-specific access, release, wind, and tide notes.',
    introduction: 'Compare central-river trips from Waterville and Sidney toward Augusta, or tidal trips toward Bath and Phippsburg. Upper-river access pairs are being checked for downstream direction and dam portages before they are offered as trips. North Sidney measures a different part of the river from these central trips; the Gardiner station and tide or wind checks are more relevant downstream. These planning trips have no live paddle score.',
  },
  'kinniconick-creek': {
    title: 'Kinniconick Creek, Kentucky | Paddle Sections, Mileage & Gauge',
    description: 'Compare six Kinniconick Creek trips in Lewis County, Kentucky. See KDFWR access mileage, Tygarts Creek proxy gauge recommendations, route distances, and carry-down access notes.',
    whereToPaddle: 'KDFWR maps a connected access chain from Leatherwood Branch through McDowells Creek and Mill Pond Creek to Garrison. Compare the three focused sections first; three additional trip options remain selectable on the hub with their own distance and shuttle details.',
    checkingLevels: 'KDFWR says no current stream gage is available on Kinniconick Creek and uses USGS 03217000 on Tygarts Creek near Greenup as a proxy because it closely mimics Kinniconick levels. Its 2.5–3.5 ft and 50–130 cfs “Good” bands are recommendations, not safety limits. If stage and discharge disagree, treat conditions as marginal and check local water, recent rain, and trend.',
    introduction: 'Choose a section along Kinniconick Creek from Leatherwood Branch to Garrison. The Tygarts Creek gauge is only a proxy for local conditions; KDFWR’s “Good” bands are planning recommendations. Expect a semi-shallow stream with rock bars and woody debris, and use the named public access sites because much of the surrounding land is private.',
  },
  'lamoille-river-vermont': {
    description: 'Plan a Lamoille River Paddlers’ Trail trip by reach. Compare the named day trips, mandatory falls and dam portages, Johnson water-level information, and route-specific access notes.',
    whereToPaddle: 'The Lamoille Paddlers’ Trail names separate day reaches from the upper valley through Johnson and Jeffersonville to Arrowhead Lake. This guide focuses on five documented day trips; use the trail map to plan other trip options, portages, and local hazards.',
    introduction: 'Choose from five named Lamoille Paddlers’ Trail day trips, then check the selected reach’s portages, water type, and access. The trail spans quiet water, rock gardens, falls, and Arrowhead Lake; a Johnson gauge reading does not describe every route hazard.',
    featuredTrips: [
      { slug: 'lamoille-river-upper-access-morrisville-oxbow', label: 'Upper Lamoille Access to Morrisville Oxbow Park', distance: '8 mi' },
      { slug: 'lamoille-river-cadyville-waterman-brook', label: 'Cadyville Falls to Waterman Brook', distance: '5 mi' },
      { slug: 'lamoille-river-dog-head-dorothy-smith', label: 'Johnson area to Dorothy Smith Access', distance: 'about 12 mi' },
      { slug: 'lamoille-river-dorothy-smith-fairfax-falls', label: 'Dorothy Smith Access to Fairfax Falls', distance: '13 mi' },
      { slug: 'lamoille-river-fairfax-arrowhead', label: 'Fairfax Falls to Arrowhead Mountain Lake', distance: '8 mi' },
    ],
  },
  'leaf-river-mississippi': {
    title: 'Leaf River Blueway, Mississippi | Upper & Middle Paddle Sections',
    description: 'Compare the Upper Leaf Blueway from Eastabuchie to Chain Park and the Middle Blueway to Sims Road. Review Highway 588 and 590 launches, trip distance, water-level information, and public access.',
    introduction: 'Start with the designated Upper Leaf Blueway from Eastabuchie to Chain Park and the Middle Blueway from Chain Park to Sims Road. Highway 588 and 590 launch options and longer trip options remain in the trip picker; check exact route access, distance, and water-level information before planning.',
  },
  'levisa-fork': {
    title: 'Levisa Fork, Kentucky | Paddling Sections & Gauge Guidance',
    description: 'Compare nine Levisa Fork trips around Pikeville and Prestonsburg. Keep KDFWR’s separate gauge recommendations tied to the right reach and check access for the exact endpoint pair.',
    whereToPaddle: 'Choose among nine launch and take-out pairs in two areas: the Pikeville Hatfield-McCoy River Trail around Jubilee, Island Creek, Cedar Creek, and Thompson Road, or the lower Prestonsburg-to-Paintsville access chain. The selector keeps the exact start and finish for each trip.',
    checkingLevels: 'KDFWR publishes separate recommendations for Pikeville and Prestonsburg. Use USGS 03209500 near Pikeville for the upper trail’s 800–1,400 cfs / 7.4–8.5 ft band, and USGS 03209800 at Prestonsburg for the downstream 800–1,500 cfs / 3.5–5.0 ft band. These are local recommendations, not interchangeable safety limits; check the station attached to the selected trip.',
  },
  'little-fork-river': {
    title: 'Little Fork River, Minnesota | Water Trail Trips & Gauge Guidance',
    description: 'Compare ten Little Fork River trips across Minnesota DNR Water Trail Maps 1 and 2. Start with the two recommended day sections, then choose the exact launch and take-out with the gauge and access notes for that reach.',
    whereToPaddle: 'Choose among ten trips across two Minnesota DNR map sections. Map 1 includes the recommended Veterans Park–Highway 73 day trip and options near Samuelson and Silverdale. Map 2 includes the recommended Dentaybow–Fiedler full-day run, the Fiedler–Devereaux–Lofgren access chain, and the lower outlet to Kuttes Landing.',
    checkingLevels: 'Minnesota DNR says Little Fork flow usually peaks in late April and falls through summer; a reading of 3 feet or lower at the river-mile-21.6 USGS gauge means most rapids are too shallow for easy passage. The trip cards use reach-specific Minnesota DNR gauge stations, so check the station shown for the exact route and watch for rapid changes.',
    introduction: 'Choose one of the two DNR map sections, then select the exact launch and take-out. The ten trips include the official 15.2-mile Veterans Park–Highway 73 day trip, the 13.1-mile Dentaybow–Fiedler full-day trip, and shorter or longer access combinations with reach-specific water-level information.',
    routeOptions: count => `Compare all ${count} Little Fork trip choices here. Open any trip’s page for its endpoints, distance, access details, and gauge assignment.`,
  },
  'loup-river': {
    title: 'Loup River Water Trail, Nebraska | Sections & Access',
    description: 'Plan the Loup River Water Trail from George Syas to Columbus, with a separate outlet to the Platte at ADM. Compare named sections, access, and water-level information.',
    whereToPaddle: 'Start with the documented 8-mile George D. Syas WMA–Monroe section or the 16-mile Monroe–Columbus section. The selector also includes the 4.5-mile Columbus-to-ADM outlet and the Monroe-to-ADM composite. Longer trips starting at Syas remain off the list until their full route geometry is verified.',
    checkingLevels: 'USGS 06793000 near Genoa provides live Loup River context. Nebraska Game and Parks’ 350 cfs field test supports a minimum-only cue for the upper Syas–Monroe section; it is not a threshold for the whole trail. ADM options continue onto the Platte and are planning-only.',
  },
  'merrimack-river-new-hampshire': {
    title: 'Merrimack River, New Hampshire | Paddle Trips & Flow Guides',
    description: count => `Compare ${count} Merrimack River trips above and below Garvins Falls Dam, including trips near Franklin, Concord, Bow and Hooksett. Five Franklin–Concord routes have published flow guidance; lower-valley trips need separate gauge and access checks.`,
    whereToPaddle: 'Choose from five documented Franklin–Concord routes, the short Sewalls Falls–Everett Arena trip, or separate planning trips above and below Garvins Falls Dam. Do not connect the routes across the dam.',
    checkingLevels: 'The 400 cfs runnable floor and 1,500–2,000 cfs preferred range belong to the documented Franklin–Concord run and its USGS 01081500 gauge near Franklin Junction. Lower-valley trips are planning-only; that upstream station is context and does not provide a verified route-specific threshold for each downstream reach.',
    choosingTrips: 'Pick the reach first. Use the five documented Franklin–Concord options for the published upper-river flow guidance, or compare lower-valley trips by endpoint, distance, current, and dam boundaries. Allenstown’s Pelissier Boat Launch requires a resident permit sticker, so visitors should choose another take-out.',
    introduction: 'Choose the documented Franklin–Concord trips for published flow guidance, or compare separate planning trips on either side of Garvins Falls Dam. The Franklin gauge and flow range do not apply to every downstream option, and the Allenstown Ferry Street launch requires a resident permit.',
    routeOptions: count => `Compare all ${count} Merrimack endpoint choices here. Five published Franklin–Concord trips and the short Sewalls Falls–Everett Arena option have dedicated pages. Check the access and hazard notes for each separate planning trip. The Franklin flow range applies only to the documented upper run.`,
  },
  'millers-river-massachusetts': {
    description: 'Compare the flatwater Athol–Orange Blue Trail, the South Main Street Dam portage, and the Lower Millers whitewater. The Erving gauge applies to the lower reach, not every trip option.',
    whereToPaddle: 'Start with the six-mile Cass Meadow-to-Orange flatwater Blue Trail, the Lower Millers whitewater from Erving toward Millers Falls, or a longer trip that uses the marked South Main Street Dam portage. These are separate sections with different conditions and access checks.',
    checkingLevels: 'USGS 01166500 at Erving provides direct flow context for the Lower Millers run. The Athol–Orange Blue Trail is flatwater held by the Orange dam, so the downstream Erving gauge does not describe that reach. Trips that cross the dam are planning-only; verify both sections and the portage separately.',
  },
  'mississippi-river': {
    showNavigationNotice: true,
  },
  'mulberry-fork-alabama': {
    title: 'Mulberry Fork, Alabama | Paddle Sections & Access',
    description: 'Compare three Upper Mulberry Fork options from Blountville Road through County Road 10 to Garden City River Park. Review the commonly used CR 10 trip, upstream access checks, and the direct Garden City gauge.',
  },
  'north-fork-maquoketa-river': {
    title: 'North Fork Maquoketa River, Iowa | Paddle Sections & Access',
    description: 'Compare six North Fork Maquoketa trips from Cascade to Caven. Review the Cascade dam portage, remote middle reach, and access details for each section.',
  },
  'ouachita-river': {
    title: 'Ouachita River, Arkansas | Dragover & Remmel Paddle Routes',
    description: 'Compare two Ouachita River trips in Arkansas: the 2.9-mile Class I–II Dragover Day Use reach near Mount Ida and the 5.9-mile Remmel Dam–Rockport run. Check the correct gauge, release schedule, access, and take-out for your trip.',
    waterLevels: 'These trips use different stations: USGS 07356000 near Mount Ida for Dragover Day Use and USGS 07359002 at Remmel Dam for the downstream run. Check the Remmel recreation release schedule with Entergy before planning; neither gauge reading is an all-clear.',
    routeOptions: 'Choose between the 2.9-mile west-to-east Dragover Day Use reach and the 5.9-mile Remmel Dam–Rockport Whitewater Park run. They are separate outings with different access and flow checks; each route card keeps its own endpoints, gauge, and hazards.',
  },
  'pascagoula-river-mississippi': {
    title: 'Pascagoula River Blueway, Mississippi | Sections & Access',
    description: 'Compare Pascagoula Blueway sections from Merrill through Wilkerson Ferry, plus Highway 63 to River Park. Review water-level information, public ramp details, and wind, tide, and water-quality notes for your exact reach.',
    introduction: 'Start with a short access section in the George County Pascagoula blueway, then compare longer options that share intermediate ramps. The Highway 63 to River Park reach is farther downstream in Jackson County; check the exact launch, take-out, water-level information, and wind or tide notes for your trip.',
  },
  'penobscot-river': {
    title: 'Penobscot River, Maine | Sections, Gauges & Access',
    description: 'Compare Penobscot River sections from Winn to the tidal estuary. Review dam portages and the landing for each section. Check West Enfield or Bangor water-level information and public access for your exact trip.',
    introduction: 'North-central sections use West Enfield water-level information. The Bangor Valley and lower river use the Bangor gauge. Check tide, wind and marine traffic on the tidal section. Check the exact access and take-out notes.',
    routeOptions: count => `Compare all ${count} Penobscot trip choices here. The hub keeps each endpoint pair and its access, gauge, shuttle, camping, and hazard notes together. Start with the trail section guide below: the West Enfield Dam portage, Bangor Valley rapids, and tidal lower river need different plans.`,
  },
  'russian-river-california': {
    title: 'Russian River, California | Paddling Sections & Access',
    description: 'Compare Russian River trips from Asti and Healdsburg through Forestville and Guerneville. Check the right flow gauge for each stretch, seasonal access, and current dam notices.',
    whereToPaddle: 'Start with the named Asti–Alexander and Alexander Valley–Healdsburg upper runs, the Healdsburg–Wohler or Mirabel middle reach, or a lower beach-to-beach trip. The hub keeps every endpoint combination available so you can choose a shorter exit or a longer day.',
    checkingLevels: 'Use the guide for your exact stretch. California Creeks ties its 300–1,500 cfs guidance for Healdsburg-to-near-Forestville and Alexander-to-Healdsburg runs to the Healdsburg gauge. Dreamflows separately lists 500–2,500 cfs triggers for Healdsburg-to-Guerneville at Hacienda Bridge. These are community flow indicators, not safe limits; the Asti reach has separate seasonal guidance.',
    routeOptions: count => `Compare all ${count} trip options here. Every trip page provides its mileage, access, shuttle, and hazard notes. The upper, middle, and lower reaches use different guide and gauge references.`,
  },
  'salt-river-arizona': {
    title: 'Lower Salt River, Arizona | Paddling Sections & Access',
    description: 'Compare Lower Salt River trips from Water Users to Granite Reef. Review four distinct river sections, longer trip options, the Stewart Mountain Dam gauge, and current Tonto access notices.',
    waterLevels: 'USGS 09502000 below Stewart Mountain Dam is direct telemetry for this Lower Salt reach. HikeArizona gives 500 cfs as a community minimum and 1,000 cfs as desired, but does not publish an upper cutoff; check live trend, current advisories, and local conditions.',
    routeOptions: count => `Compare all ${count} Lower Salt endpoint choices from Water Users through Blue Point, Goldfield, and Phon D. Sutton to Granite Reef. Choose an adjacent section or longer combination, then open its trip page for endpoints, mileage, access notes, and shuttle details.`,
  },
  'saluda-river': {
    includeSingleRoute: true,
    title: 'Lower Saluda River, South Carolina | Paddle Access & Flow Context',
    description: 'Plan the 3.5-mile upper Lower Saluda reach from either Saluda Shoals Park or Hope Ferry to Gardendale. Compare the two public launch choices, carry-in take-out, below-dam water-level information and downstream rapid boundary.',
    whereToPaddle: 'This guide covers one 3.5-mile upper reach. Choose Saluda Shoals Park or Hope Ferry Landing as the put-in; both lead to the carry-in take-out at Gardendale. The nearby launch ramps are alternatives, not a separate short trip.',
    checkingLevels: 'USGS 02168504 measures the river below Lake Murray Dam. SCDNR says daily flows may range from 400 to 20,000 cfs and warns that releases can change conditions rapidly; that broad range is not a route-specific paddling target. Check the live trend and release notices, and treat the gauge as context rather than an all-clear.',
    choosingTrips: 'The single trip covers the same 3.5-mile reach from either public upstream ramp to Gardendale, a carry-in access. Major rapids begin downstream of I-26, but SCDNR does not list the bridge as a public river landing; do not use it as an assumed take-out.',
    waterLevels: 'USGS 02168504 is below Lake Murray Dam and provides direct flow telemetry for this upper reach. SCDNR publishes a broad daily range of 400–20,000 cfs and warns of rapid release changes; no route-specific scoring band is inferred from that range.',
    routeOptions: 'One trip card represents the 3.5-mile reach from two alternative public launch ramps to the Gardendale carry-in take-out. The short cross-bank pair and I-26 trip options are not listed as trips because they add little route value or rely on an undocumented take-out.',
  },
  'san-juan-river-new-mexico': {
    title: 'San Juan River, New Mexico | Navajo Dam to Farmington Paddle Access',
    description: 'Plan San Juan River trips from Navajo Dam to Farmington. Compare five documented access sections and six longer trip options, with separate upper and lower USGS gauges, release notices, and diversion hazards.',
    whereToPaddle: 'Start with the five named access sections from Navajo Dam through Blanco and Vereda del Rio to Farmington and Kirtland. The trip picker keeps six longer trip options available with their own route notes. The upper tailwater, lower diversion corridor, and city access chain need different gauge and access checks.',
    checkingLevels: 'Use the gauge attached to the exact trip: USGS 09355500 near Archuleta for the upper reaches and USGS 09365000 at Farmington for the lower corridor. Southwest Paddler’s 300 cfs minimum and 500 cfs target are community planning cues, not safety limits. Reclamation’s 500–1,000 cfs base-flow target is a weekly habitat objective downstream toward Lake Powell, not paddling guidance. Check current gauge trends, Navajo Dam notices, weather, and local hazards.',
    choosingScoredTrips: 'Choose one access section at a time when starting out. The upper Navajo Dam tailwater differs from the lower river’s diversion and fence hazards, and the Farmington city segments have posted public access rules. The longer trips remain in the picker with intermediate access notes; check the exact route and gauge before setting a shuttle.',
    introduction: 'Follow the San Juan from Navajo Dam through Blanco and Vereda del Rio to Farmington and Kirtland. Begin with a named section, then compare longer choices with intermediate access, separate gauges, release changes, and diversion hazards.',
    routeOptions: count => `Compare all ${count} San Juan trip choices here. Open any trip’s page for its endpoints, mileage, intermediate access, gauge references, and hazards.`,
  },
  'sauk-river': {
    title: 'Sauk River, Minnesota | State Water Trail Sections & Access',
    description: count => `Compare ${count} Sauk River routes across two Minnesota DNR water-trail maps. Review recommended trips, access, lower-river rapids, and St. Martin water-level information for nearby reaches.`,
    introduction: count => `Start with the DNR-recommended day trips or the documented Frogtown extension, then compare all ${count} access pairs. The upper chain-of-lakes, the St. Martin gauge area, and the lower rapids have different conditions and planning needs.`,
    routeOptions: count => `Compare all ${count} Sauk River endpoint choices here. Seven focused guides cover the DNR-recommended trips, its Frogtown extension, and useful St. Martin and lower-river access pairs; the other 14 combinations stay selectable with their own mileage, access, and hazard details.`,
  },
  'south-llano-river': {
    title: 'South Llano River, Texas | Paddle Sections & Access',
    description: 'Compare five South Llano trips near Junction, Texas: the Cupgrass extension, the full 6.3-mile TPWD paddling trail, and shorter access sections. Confirm Cupgrass lease status before planning a launch there.',
    whereToPaddle: 'The South Llano choices connect TPWD’s Cupgrass lease access with the state-park-to-Junction paddling trail. The state-park trail has two official shorter sections; Cupgrass routes depend on current lease access, which paddlers should confirm with TPWD before setting a shuttle.',
    introduction: 'Compare the documented South Llano sections by mileage and endpoints. The 6.3-mile state-park-to-Junction trip has a required bridge portage; Cupgrass access availability needs confirmation because TPWD’s published lease dates conflict with its current program listing.',
  },
  'spokane-river-washington': {
    title: 'Spokane River, Washington | Paddling Sections, Gauges & Access',
    description: 'Plan the Spokane River by its distinct upper reaches, lower whitewater and Nine Mile flatwater pool. Compare six focused Water Trail sections and 20 alternate endpoint choices, with local access, water-level information and safety notes.',
    whereToPaddle: 'Start with the Water Trail’s six distinct sections: Harvard–Barker (2 miles, Class I), Barker–Mirabeau (4.5 miles, Class II), Mirabeau–Plante’s Ferry (1 mile, mostly flatwater), Plante’s Ferry–Boulder Beach (4.5 miles, mostly flatwater), TJ Meenach–Plese Flats (expert Class III–IV), and Plese Flats–Nine Mile Dam (5 miles, flatwater). Twenty other endpoint choices remain available as trip cards.',
    checkingLevels: 'Use USGS 12419000 near Post Falls for the short Harvard–Barker section; it is upstream context for the rest of the upper river and does not confirm local water near Barker and Sullivan. USGS 12422500 at Spokane provides lower-river context. The TJ Meenach–Plese expert run, upper combinations beyond Barker, and the Nine Mile pool are planning-only because their conditions cannot be represented safely by one live score.',
    choosingTrips: 'Choose by the hardest water on the route. The Water Trail describes Barker–Mirabeau as Class II for more experienced paddlers and TJ Meenach–Plese as expert-only Class III–IV. Plese Flats–Nine Mile Dam is a separate flatwater option. The City prohibits boating between the Division and Monroe Street bridges; do not extend a trip upstream into that corridor.',
    waterLevels: 'Use the station named for the chosen section. USGS 12419000 near Post Falls gives direct flow telemetry for Harvard–Barker, while the Spokane reading is lower-river context. Neither gauge verifies the dry-prone Barker–Sullivan channel or the Nine Mile pool above its dam; inspect those places locally.',
    routeOptions: count => `Compare all ${count} Spokane River options here and open any trip’s page for its access and hazard notes. Upper Post Falls telemetry, the lower Spokane gauge, and the Nine Mile pool describe different conditions.`,
  },
  'st-louis-river': {
    title: 'St. Louis River, Minnesota | Water Trail Sections & Gauges',
    description: 'Compare nine St. Louis River trips across Minnesota DNR Water Trail Maps 1 and 2. Start with the recommended Forbes–Zim or Paupores–Brookston sections, then choose exact endpoints with the correct gauge and access notes.',
    whereToPaddle: 'Choose among nine trips across the first two Minnesota DNR map sections. Start with the recommended 12.9-mile Forbes–Zim trip on Map 1 or the 7.9-mile Paupores–Brookston trip on Map 2; the selector keeps shorter access legs and longer combinations with their exact gauge and access details.',
    checkingLevels: 'Use the station and direct-or-proxy label shown on the selected trip. Upper Map 1 choices use the Forbes water-level information (3.7–7.6 ft medium; below 3 ft scrapable; above 8 ft very high); Map 2 choices use Floodwood (28–37 ft medium; below 24.4 ft scrapable; above 42 ft very high). These interpreted stage bands belong to different stations and are not interchangeable or river-wide thresholds. Verify local depth and conditions at the launch.',
    introduction: 'Choose from the first two DNR map sections, then select the exact launch and take-out. Start with the recommended Forbes–Zim or Paupores–Brookston day trip; use the selected card for its gauge, access, and hazard notes. The separate Highway 2–Lake Superior map describes a different downstream whitewater area.',
    routeOptions: count => `Compare all ${count} public St. Louis River choices here. Every trip page provides its endpoints, distance, access notes, and route-specific Forbes or Floodwood water-level information.`,
  },
  'susquehanna-river': {
    title: 'Susquehanna River, New York & Pennsylvania | Paddling Sections & Access',
    description: 'Plan Susquehanna River trips across New York’s upper main stem and Pennsylvania’s North Branch. Compare 33 current endpoint options, including 20 public North Branch trips across separate gauge areas.',
    whereToPaddle: 'This guide covers the Susquehanna’s upper main stem in New York and its North Branch in Pennsylvania. Start with a focused North Branch section below, or use the trip picker to compare all 33 endpoint options; gauge and access conditions vary by reach.',
    checkingLevels: 'Use the gauge named on the selected route. Pennsylvania North Branch maps reference Towanda, Meshoppen, Wilkes-Barre, Bloomsburg, and Danville; New York trips use separate local water-level information. These readings describe different reaches, not one river-wide threshold. Check the live trend, weather, access, and current notices.',
    choosingTrips: 'Choose the river reach first: upper main-stem options in New York or North Branch sections in Pennsylvania. The picker keeps alternate launch and take-out pairs available, and each trip retains its own mileage, access, gauge, and hazard details.',
    introduction: 'This guide covers the upper main stem in New York and the North Branch in Pennsylvania. Start with a documented North Branch section below, then compare endpoint choices; gauge and conditions must match the exact reach.',
    routeOptions: count => `The guide groups 13 upper main-stem options in New York and 20 public North Branch options in Pennsylvania. Twelve focused North Branch section and day-trip pages appear above; all ${count} endpoint choices remain in the picker with their own access and water-level information.`,
  },
  'suwannee-river-florida': {
    title: 'Suwannee River Wilderness Trail, Florida | Paddling Sections & Access',
    description: 'Plan the Suwannee River Wilderness Trail by documented section. Compare official paddling distances, river-camp access, White Springs gauge guidance, and current campground notices.',
    whereToPaddle: 'Start with the named day sections in the Suwannee River Wilderness Trail below, then compare longer trip options in the trip picker. Check each access point and overnight stop separately; Holton Creek River Camp and the Suwannee River State Park campground have current closure notices.',
    introduction: 'Choose a named Suwannee River Wilderness Trail section, then check its access and overnight plan. Start with the day trips described in the trail guide below; longer trip options stay available in the trip picker.',
  },
  'tradewater-river': {
    title: 'Tradewater River, Kentucky | Sections, Water Levels & Access',
    description: 'Compare nine lower Tradewater trips from Bellville to Granger. KDFWR lists four consecutive access sections with mileages from 6.7 to 10.6 miles; check the Providence gauge and trip-specific access notes.',
    whereToPaddle: 'KDFWR lists four consecutive public-access sections from Bellville to Granger. Start with a named section or compare the longer trips in the selector; each option keeps its own distance, access, and gauge assignment.',
    checkingLevels: 'KDFWR rates 10–15 ft and 5–50 cfs as good at USGS 03384100 near Providence for this lower corridor. Its separate Olney ranges apply farther upstream. The river can rise quickly after rain; open the trip details to check whether the Providence gauge measures your section or a different part of the river.',
    routeOptions: count => `Compare all ${count} lower Tradewater choices here, including consecutive KDFWR access sections and longer combinations. Every trip page provides its distance, access, and trip-specific water-level information.`,
  },
  'truckee-river-nevada': {
    title: 'Truckee River, Nevada | Paddling Sections, Gauges & Access',
    description: 'Compare 24 Truckee River trips from Floriston through Reno and Sparks to Wadsworth. Choose among six documented sections, review whitewater and dam portages, and use the gauge attached to your exact reach.',
    whereToPaddle: 'The Nevada Truckee guide follows one access chain but separates three very different paddling zones: the technical Floriston–Verdi reach, Reno–Sparks and its whitewater parks, and the lower river toward Wadsworth. All 24 endpoint choices remain selectable with route-specific details.',
    checkingLevels: 'Use the gauge and flow notes attached to your selected route. USGS stations at Farad, Reno, Vista, and below Derby Dam cover different parts of the river. Truckee flow is regulated and varies by season; one station does not represent every reach or clear a dam portage, whitewater feature, or access restriction.',
    choosingScoredTrips: 'Start with one of the six documented sections below. The Floriston reach is technical whitewater; Reno–Sparks routes include urban access and whitewater-park features; the lower Truckee includes a required Derby Dam portage and a tribal permit for the Wadsworth take-out. The other 18 trip options remain available in the picker with their own route notes.',
    introduction: 'Choose a documented reach first, then compare nearby launch and take-out pairs. The upper Floriston–Verdi gorge, Reno–Sparks whitewater corridor, and lower river each have different difficulty, water-level information, and access requirements.',
    routeOptions: count => `Compare all ${count} Truckee River choices here. Six source-documented pages cover the upper Floriston run, three Reno–Sparks sections, and two lower-river reaches. The other 18 trip options remain selectable with their own distance, access, gauge, and hazard details.`,
  },
  'upper-cumberland-river': {
    title: 'Upper Cumberland River, Kentucky | Sections & Water Levels',
    description: 'Compare 10 Upper Cumberland River trips by access point. KDFWR lists the Varilla–4 Mile, 4 Mile–Artemus, and Artemus–Barbourville segments; use the Williamsburg gauge and the flow guidance for your exact reach.',
    whereToPaddle: 'KDFWR lists the Varilla–4 Mile, 4 Mile–Artemus, and Artemus–Barbourville legs as consecutive public-access segments. Start with a named leg or choose one of the longer combinations in the trip selector; the Williamsburg-to-Redbird and Cumberland Falls approaches remain separate.',
    checkingLevels: 'USGS 03404000 at Williamsburg is the reference for these routes. KDFWR publishes 3.0–3.8 ft (300–700 cfs) for the Upper Cumberland access chain; its separate Cumberland gorge guidance calls 500–1,100 cfs best and up to 2,000 cfs challenging for skilled paddlers. Use the band and hazards on the selected trip because the gorge routes have a different character.',
    routeOptions: count => `Compare all ${count} Upper Cumberland choices here and open any trip’s page for its access plan. Check Williamsburg-to-Redbird and the downstream Cumberland Falls approaches separately because the gorge has different flow guidance and hazards.`,
  },
  'verde-river-arizona': {
    title: 'Verde River, Arizona | Paddling Sections & Access',
    description: 'Compare Verde River trips across Clarkdale, the Verde River Greenway, and the remote Wild and Scenic reach. Check section-specific flow guidance, gauges, access, and hazards.',
    whereToPaddle: 'Start with one of four distinct sections: the 3-mile Lower TAPCO–Tuzigoot trip in Clarkdale, Tuzigoot–Highway 89A, White Bridge–Beasley Flat, or the remote Beasley Flat–Childs whitewater run. The picker keeps 28 other public trip options available. Seven options around Sheep Crossing remain withheld until the landing and difficult carry are verified.',
    checkingLevels: 'Use the guidance for the exact reach. Clarkdale discourages boating at 300 cfs and above and blocks launch areas at 1,000 cfs and above on Lower TAPCO–Tuzigoot. The only scored trip is the community-sourced 9-mile White Bridge–Beasley Flat range of 150–1,000 cfs at the Camp Verde gauge; it is not a safety limit. RiverBrain’s Beasley Flat–Childs figures are planning references for that expert-only run. Other trip options have no route-specific numeric band.',
  },
  'village-creek': {
    title: 'Village Creek Paddling Trail, Texas | Sections & Access',
    description: 'Compare eight Village Creek trips from five public access points. Review trail sections, overnight planning, Kountze water-level information, and distances to confirm against the trail map.',
    whereToPaddle: 'The Village Creek Paddling Trail has five public access points from FM 418 to Village Creek State Park. Start with one of the four consecutive trail sections or compare longer options that combine adjacent sections. Choose by exact launch, take-out, time commitment, and shuttle; the full trail is an overnight-scale trip.',
    checkingLevels: 'Use USGS 08041500 near Kountze with the local guidance from Big Thicket National Preserve: below about 3 feet, expect exposed sandbars and logs; at 10 feet or higher, swift current can be hazardous. Village Creek is free-flowing and responds to rain, so check the gauge trend and flood notices before launch; these are planning cues, not an all-clear.',
  },
  'wabash-river': {
    title: 'Wabash River near Bluffton, Indiana | Paddle Trips & Access',
    description: 'Compare four Wabash River trips near Bluffton, from Linn Grove Park and Vera Cruz to White Bridge, Kehoe Park, and Hale Street. Check public access, distance, the Bluffton gauge, and local stage guidance.',
    whereToPaddle: 'Choose among four trips on the same Wells County access chain: Linn Grove to White Bridge, Vera Cruz to Kehoe Park, Vera Cruz to Hale Street, or Linn Grove to Hale Street. These share river miles and public access points, but differ in launch, take-out, total distance, and shuttle plan.',
    checkingLevels: 'Wells County Trails calls 1.5–3 feet the ideal kayaking height, warns that low water may require dragging, and says to stay off the river during Action or Flood Stage. Check USGS 03323000 at Bluffton and the local flood-stage status before setting out; a gauge reading alone is not a safety guarantee.',
  },
  'willamette-river-oregon': {
    description: 'Compare five curated Willamette Water Trail trips from Eugene through Corvallis, with route distances, access, hazards, and published water-level guidance where available.',
    whereToPaddle: 'The Water Trail documents five distinct trips: Alton Baker to Harrisburg, Marshall Island to Harrisburg, Harrisburg to Peoria, Peoria to Crystal Lake, and Michael’s Landing to Hyak. Each has its own distance, access, and hazard notes; other trip options are no longer listed as separate trips.',
    checkingLevels: 'The Willamette Kayak and Canoe Club’s 2,000 cfs low, 6,000 cfs optimal, and 20,000 cfs high references apply to the Alton Baker–Harrisburg reach and its selected Marshall Island–Harrisburg subreach. The other three selected trips are planning-only; their Harrisburg or Corvallis USGS readings are context, not a live recommendation.',
    routeOptions: 'Compare five documented Willamette trips here. Each option keeps its own endpoints, mileage, access, and hazard notes. Alton Baker–Harrisburg and Marshall Island–Harrisburg have published water-level guidance; the other three trips are planning-only.',
  },
  'willimantic-river-connecticut': {
    description: 'Plan the Willimantic River Water Trail by stretch: upper quickwater, Eagleville Lake, or the lower river after the dam portage. Compare public access, mileage, and USGS stage cues.',
    whereToPaddle: `This guide highlights five selected trips across the Willimantic Water Trail's three distinct stretches. Choose a trip below to compare its distance, access, gauge cue, and hazards.`,
    introduction: 'Compare five selected Willimantic trips across three distinct stretches: upper quickwater, the Eagleville impoundment, and the river below the dam. Each stretch has different access, gauge cues, and hazards.',
    routeOptions: 'Compare five selected trips across the three official water-trail stretches. The linked water-trail map shows additional public access points; check current access and conditions when planning your endpoints.',
  },
  'winooski-river-vermont': {
    title: 'Winooski River, Vermont | Paddling Sections & Access',
    description: 'Plan Winooski River trips by reach: Marshfield–Montpelier quickwater, the 6.4-mile Middlesex–Waterbury run, and the Bolton–Richmond corridor. Check the right gauge, dam portages, rapids, parking, and public access for your exact trip.',
    whereToPaddle: 'The guides cover Marshfield–Montpelier quickwater, Middlesex–Waterbury Class I(II), and Bolton–Jonesville below Bolton Dam. The picker keeps alternate launch and take-out pairs for shorter or longer trips, with their own access and shuttle details.',
    choosingTrips: 'Choose a reach before comparing endpoints. Marshfield–Montpelier has multiple dams and quickwater, Middlesex–Waterbury includes Hugo and Junk Yard rapids, and the lower Bolton–Richmond guide has a rapid below Bolton Dam. Match the gauge and access notes to your selected trip.',
    introduction: 'Choose by reach: the 24-mile Marshfield–Montpelier quickwater, the shorter Middlesex–Waterbury Class I(II) section, or the lower Bolton–Richmond trip. These areas have different difficulty, water-level information, and dam or rapid hazards.',
  },
  'woonasquatucket-river-rhode-island': {
    title: 'Woonasquatucket River, Rhode Island | Paddling Zones & Access',
    description: 'Plan the upper Woonasquatucket paddle and two shorter Esmond choices. Check dam carries, current launch terms and why Whipple, lower-river and through-gap plans remain under access review.',
    whereToPaddle: 'Use the named Georgiaville-to-Greystone paddle or a shorter Esmond planning option. Whipple and lower-river plans need corrected access evidence; the intervening pond corridor also remains unverified. This guide does not establish a continuous trip to Providence.',
    introduction: 'Plan the upper Georgiaville–Greystone paddle or a shorter Esmond option. Check town launch terms, the actual dam-side landing and every carry. Other endpoint plans remain under access review; no continuous trip to Providence is established here.',
  },
  'yellow-breeches-creek': {
    title: 'Yellow Breeches Creek, Pennsylvania | Paddling Trips & Access',
    description: 'Compare 10 Yellow Breeches Creek trips from Simpson Park through McCormick Park, Lower Allen, and Liberty Forge to Yellow Breeches Park. Review route mileage, the Camp Hill gauge, bridge access, camping rules, and the county’s B6 take-out advisory.',
    waterLevels: 'Use USGS 01571500 at Camp Hill as same-creek context. Cumberland County recommends 1.4–2.0 ft for boating and lists 6 ft as action stage and 7 ft as flood stage; the gauge does not guarantee conditions at each access point.',
    routeOptions: count => `Compare all ${count} Yellow Breeches endpoint choices from Simpson Park through McCormick Park, Lower Allen, and Liberty Forge to B6. Open any trip’s details for its access and shuttle plan; the adjacent Simpson–McCormick leg offers a short option.`,
  },
};
