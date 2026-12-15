# Winter rating coverage and impact

**49 of 1,393 scored reaches (3.5%) moved from Fair to No-go** in a replay of PaddleToday’s December 10, 2026 board, captured at 9:45 a.m. Central. Freezing trip-window air led 37 of these changes. Cold water at a reviewed station led 12. The replay reproduced the published rating on all 1,393 reaches before applying the winter rules. This is a single national morning snapshot.

| Rating | Published | Winter replay |
|---|---:|---:|
| Strong | 0 | 0 |
| Good | 16 | 16 |
| Fair | 514 | 465 |
| No-go | 863 | 912 |

For example, the Rio Grande trip from County Line to Embudo went from 54 (Fair) to 49 (No-go). Water at the Embudo gauge measured 34.16°F. Its daytime air forecast bottomed out at 37°F. The Lamoille trip from Cadyville to Waterman Brook went from 58 to 49 because at least one paddle-window hour was 32°F. Both are historical examples from the replay. [Route-by-route results](winter-conditions-2026-12-10.json)

## What the board could establish

| Input | Coverage |
|---|---:|
| Scored routes with same-generation detail | 1,393 / 1,393 |
| Fresh water readings before station review | 205 / 1,393 (14.7%) |
| Stale water readings | 3 / 1,393 |
| Missing water readings | 1,185 / 1,393 |
| Fresh readings matched to reviewed temperature stations | 21 reaches at 16 stations |
| Complete 10 a.m. to 4 p.m. local air coverage through take-out | 1,294 / 1,393 (92.9%) |
| Partial air coverage | 99 / 1,393 |

All 208 readings came from routes served by USGS. Of the 1,268 USGS routes, 1,060 lacked water temperature. All 125 Minnesota DNR routes lacked water temperature. The audit checked coordinates and named access points for the reviewed stations. The remaining 187 readings include three stale readings and require further station review. [Reviewed station matches](winter-temperature-stations.md)

Applying the temperature ceilings at every configured direct flow station would have moved **124** routes from Fair to No-go. That scenario holds each published score fixed and measures the proposed ceiling. The 49-route result uses the implemented scorer and reviewed matches. The gap shows the value of reviewing more stations.

The old snapshots stored eight forecast hours per route and generally lacked historical station freezes and gauge ice flags. The audit records those inputs as unavailable. Zero recorded flags cannot establish ice-free conditions. The updated provider paths preserve additional hourly coverage and ice evidence. The first reviewed notice list is empty. Neither replay nor data ingestion can verify a channel is clear.

## Routes that changed

All 49 changed from Fair to No-go. The air values are forecast minima during the route-local daytime window. Water values are station measurements. The live route links may now show a newer observation.

| State | Route | Previous score | Winter score | Deciding evidence |
|---|---|---:|---:|---|
| Alabama | [Terrapin Creek · Stewart Bridge / County Road 8 to Ellisville outfitter take-out](https://paddletoday.com/rivers/terrapin-creek-cr8-ellisville/) | 50 | 49 | Water 53.8°F |
| Colorado | [Gunnison River · Almont to North Bridge](https://paddletoday.com/rivers/gunnison-river-almont-north-bridge/) | 53 | 49 | Air 21.0°F |
| Idaho | [Bear River · Grace Powerhouse to ID-36 / Oneida Narrows](https://paddletoday.com/rivers/bear-river-oneida-narrows/) | 65 | 49 | Air 30.0°F |
| Iowa | [Turkey River · Elkader Whitewater Park to Garber Access](https://paddletoday.com/rivers/turkey-river-elkader-garber/) | 54 | 49 | Water 39.0°F |
| Iowa | [Turkey River · Garber Access to Millville Access](https://paddletoday.com/rivers/turkey-river-garber-millville/) | 62 | 49 | Water 39.0°F |
| Iowa | [Turkey River · Motor Mill Access to Garber Access](https://paddletoday.com/rivers/turkey-river-motor-mill-garber/) | 54 | 49 | Water 39.0°F |
| Kansas | [Kansas River · Ogden to Wamego](https://paddletoday.com/rivers/kansas-river-ogden-wamego/) | 62 | 49 | Water 44.6°F |
| Michigan | [Muskegon River · Crawford Park (M-66) to Evart Riverside Park](https://paddletoday.com/rivers/muskegon-river-crawford-park-evart/) | 58 | 49 | Air 29.0°F |
| Minnesota | [Big Fork River · Ben Linn Landing to Ivan Crawford Landing](https://paddletoday.com/rivers/big-fork-river-ben-linn-ivan-crawford/) | 70 | 49 | Air 29.0°F |
| Minnesota | [Big Fork River · Big Falls West to Kueffners Landing](https://paddletoday.com/rivers/big-fork-river-big-falls-west-kueffners/) | 70 | 49 | Air 29.0°F |
| Minnesota | [Big Fork River · Gowdy Landing to Reedy Flats](https://paddletoday.com/rivers/big-fork-river-gowdy-reedy-flats/) | 70 | 49 | Air 28.0°F |
| Minnesota | [Big Fork River · Highway 6 South to Johnson Landing](https://paddletoday.com/rivers/big-fork-river-highway-6-south-johnson/) | 70 | 49 | Air 28.0°F |
| Minnesota | [Big Fork River · Highway 6 South to Highway 6 North](https://paddletoday.com/rivers/big-fork-river-highway-6-south-north/) | 70 | 49 | Air 28.0°F |
| Minnesota | [Mississippi River · Aitkin Campground to Highway 6](https://paddletoday.com/rivers/mississippi-river-aitkin-highway-6/) | 66 | 49 | Air 30.0°F |
| Minnesota | [Mississippi River · Lake Itasca to Coffee Pot Landing](https://paddletoday.com/rivers/mississippi-river-itasca-coffee-pot-landing/) | 61 | 49 | Air 24.0°F |
| Minnesota | [Mississippi River · Kimball to Aitkin County Campground](https://paddletoday.com/rivers/mississippi-river-kimball-aitkin-campground/) | 66 | 49 | Air 30.0°F |
| Minnesota | [Mississippi River · Lum Park to Kiwanis Park](https://paddletoday.com/rivers/mississippi-river-lum-park-kiwanis/) | 65 | 49 | Air 30.0°F |
| Minnesota | [Mississippi River · Pike Creek Landing to Royalton Sportsman's Club](https://paddletoday.com/rivers/mississippi-river-pike-creek-royalton/) | 66 | 49 | Air 32.0°F |
| Minnesota | [Mississippi River · Trommald to Lum Park](https://paddletoday.com/rivers/mississippi-river-trommald-lum-park/) | 65 | 49 | Air 31.0°F |
| Minnesota | [Pine River · Pine River #1 to Cross Lake](https://paddletoday.com/rivers/pine-river-pine-river-1-cross-lake/) | 70 | 49 | Air 29.0°F |
| Minnesota | [Pine River · Rock Dam to Harvey Drake](https://paddletoday.com/rivers/pine-river-rock-dam-harvey-drake/) | 70 | 49 | Air 31.0°F |
| Minnesota | [Red Lake River · Sportsman's Park to Huot Park](https://paddletoday.com/rivers/red-lake-river-sportsmans-huot/) | 66 | 49 | Air 22.0°F |
| Minnesota | [Red Lake River · St. Hilaire City Park to Sportsman's Park](https://paddletoday.com/rivers/red-lake-river-st-hilaire-sportsmans/) | 66 | 49 | Air 23.0°F |
| Minnesota | [Red River of the North · Kidder Recreation Area to Brushvale Bridge Recreation Area](https://paddletoday.com/rivers/red-river-kidder-brushvale/) | 61 | 49 | Air 29.0°F |
| Minnesota | [St. Louis River · County Road 95 to Forbes](https://paddletoday.com/rivers/st-louis-river-county-road-95-forbes/) | 53 | 49 | Air 29.0°F |
| Minnesota | [St. Louis River · County Road 95 to Zim](https://paddletoday.com/rivers/st-louis-river-county-road-95-zim/) | 53 | 49 | Air 29.0°F |
| Minnesota | [St. Louis River · Forbes to Toivola](https://paddletoday.com/rivers/st-louis-river-forbes-toivola/) | 53 | 49 | Air 28.0°F |
| Minnesota | [St. Louis River · Forbes to Zim](https://paddletoday.com/rivers/st-louis-river-forbes-zim/) | 53 | 49 | Air 28.0°F |
| Minnesota | [Vermilion River · Vermilion Dam to County Road 24](https://paddletoday.com/rivers/vermilion-river-dam-county-road-24/) | 55 | 49 | Air 27.0°F |
| New Mexico | [Rio Grande · County Line BLM Site to Embudo gauging-station public access](https://paddletoday.com/rivers/rio-grande-county-line-embudo-gauge/) | 54 | 49 | Water 34.2°F |
| New Mexico | [Rio Grande · Lone Juniper Site to County Line River Access (Racecourse)](https://paddletoday.com/rivers/rio-grande-lone-juniper-county-line/) | 70 | 49 | Air 32.0°F |
| New Mexico | [Rio Grande · Lone Juniper Site to Quartzite River Access](https://paddletoday.com/rivers/rio-grande-lone-juniper-quartzite/) | 70 | 49 | Air 32.0°F |
| New York | [Esopus Creek · Mount Marion / Glasco Turnpike access area to Saugerties Village Beach / lower Esopus](https://paddletoday.com/rivers/esopus-creek-mount-marion-saugerties/) | 61 | 49 | Water 41.0°F |
| New York | [Salmon River · Altmar County Route 52 / Lower Fly launch to Pineville County Route 48 drift-boat launch](https://paddletoday.com/rivers/salmon-river-altmar-pineville/) | 72 | 49 | Water 39.9°F |
| New York | [West Branch Delaware River · Hale Eddy, New York to Balls Eddy, Pennsylvania access](https://paddletoday.com/rivers/west-branch-delaware-river-hale-eddy-balls-eddy/) | 70 | 49 | Water 39.2°F |
| Oregon | [Willamette River · Alton Baker Park, Eugene to Harrisburg Park](https://paddletoday.com/rivers/willamette-river-alton-baker-harrisburg/) | 53 | 49 | Water 47.5°F |
| Oregon | [Willamette River · Marshall Island Landing to Harrisburg Park](https://paddletoday.com/rivers/willamette-river-marshall-island-harrisburg/) | 53 | 49 | Water 47.5°F |
| Vermont | [Lamoille River · Cadyville Falls access below the falls to Arrowhead Mountain Lake public boat ramp](https://paddletoday.com/rivers/lamoille-river-cadyville-arrowhead/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Cadyville Falls access below the falls to Dog Head Falls access below the falls](https://paddletoday.com/rivers/lamoille-river-cadyville-dog-head/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Cadyville Falls access below the falls to Dorothy Smith Access](https://paddletoday.com/rivers/lamoille-river-cadyville-dorothy-smith/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Cadyville Falls access below the falls to Fairfax Falls below-dam access](https://paddletoday.com/rivers/lamoille-river-cadyville-fairfax/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Cadyville Falls to Waterman Brook](https://paddletoday.com/rivers/lamoille-river-cadyville-waterman-brook/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Morrisville Oxbow Riverfront Park to Arrowhead Mountain Lake public boat ramp](https://paddletoday.com/rivers/lamoille-river-oxbow-arrowhead/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Morrisville Oxbow Riverfront Park to Cadyville Falls access below the falls](https://paddletoday.com/rivers/lamoille-river-oxbow-cadyville/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Morrisville Oxbow Riverfront Park to Dog Head Falls access below the falls](https://paddletoday.com/rivers/lamoille-river-oxbow-dog-head/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Morrisville Oxbow Riverfront Park to Dorothy Smith Access](https://paddletoday.com/rivers/lamoille-river-oxbow-dorothy-smith/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Morrisville Oxbow Riverfront Park to Fairfax Falls below-dam access](https://paddletoday.com/rivers/lamoille-river-oxbow-fairfax/) | 58 | 49 | Air 32.0°F |
| Vermont | [Lamoille River · Morrisville Oxbow Riverfront Park to Waterman Brook confluence access](https://paddletoday.com/rivers/lamoille-river-oxbow-waterman/) | 58 | 49 | Air 32.0°F |
| West Virginia | [Elk River · Webster Springs Park to CR 7 / Clifton Ford bridge](https://paddletoday.com/rivers/wv-elk-webster-springs-clifton-ford/) | 60 | 49 | Water 44.2°F |

## Repeat the comparison

1. Save the body from the public board endpoint. For every slug in its `rivers` array, save the corresponding route detail as `DETAILS/<slug>.json`. Use the original JSON bodies so timestamps retain their offsets. The public paths are `/api/rivers/summary.json` and `/api/rivers/<slug>.json`.
2. From the repo root run `npx tsx scripts/research/audit-winter-conditions.ts BOARD.json DETAILS REPORT.json`. The script compares both scorers at the board generation time, lists exclusions for missing or mismatched snapshots, and writes the full route table. The alternative direct-station scenario is reported separately.
3. To pilot, set `WINTER_CONDITIONS_ROUTES` to comma-separated route slugs in the snapshot worker and the serving API. The default leaves winter scoring off. A local replay can use `*` to exercise the entire scored catalog. The website and app read server ratings. The temperature-station allowlist still applies. [Rules and rollout plan](../winter-conditions-plan.md)
4. Start with a reviewed cold-water route, a warm Ichetucknee trip, and a Minnesota route without a water reading. Rebuild the snapshot and verify the generation on summary, detail, mobile, and weekend responses. Monitor new Fair/No-go transitions and missing inputs over a freeze and thaw before expanding. To end a pilot, remove its slugs from both configurations and regenerate the board. For a source outage, retain exclusions and show saved conditions until fresh observations return.
