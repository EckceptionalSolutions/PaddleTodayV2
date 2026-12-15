# Cold-water scoring review · December 11, 2026

PaddleToday can now use an additional 25 USGS temperature stations on 42 specific itineraries. This triples coverage from 21 to 63 of the 1,393 routes in the archived public board. The biggest effect in the winter replay was which trips the app suggested. Under otherwise favorable conditions, the same change can also lower the displayed rating.

## Matched replay

I used the December 10 board captured at 9:45 a.m. Central and all 1,393 route details from the same generation. The comparison used the same flow, water and weather inputs and observation clock on both sides. Both versions use the revised winter policy. The baseline is the release candidate at `d004dc26f`. The replay reproduced every published rating. This is a single historical snapshot and does not measure current coverage, sensor calibration or actual outcomes.

| Measure | Before | After |
| --- | ---: | ---: |
| Fresh reviewed readings | 21 (1.5%) | 63 (4.5%) |
| Reviewed share of 205 fresh readings | 10.2% | 30.7% |
| Distinct reviewed stations reporting | 16 | 41 |
| Reviewed water at or below 40°F | 9 | 21 |
| Eligible for default suggestions | 478 | 458 |
| Eligible with cold-water trips enabled | 482 | 479 |
| Strong / Good / Fair / No-go | 0 / 16 / 514 / 863 | 0 / 16 / 514 / 863 |

No numeric score changed on this board. All 42 new matches already scored at or below the 74-point ceiling. Thirty-two gained a warning where there had been none. Ten already had a freezing-air or incomplete-coverage warning. Those warnings remain in the explanation. The web and mobile eligibility checks agreed on every route. The counts precede travel, grouping and personal filters.

Three eligible routes dropped out even with cold-water trips enabled. All three had reviewed readings at or below PaddleToday's 40°F severe-exposure threshold.

| Route | Water | Score |
| --- | ---: | ---: |
| Blackfoot River · Johnsrud to Weigh Station | 36.86°F | 59 |
| Fox River · Landing Road to Riverside, Berlin | 36.68°F | 56 |
| Cattaraugus Creek · Gowanda to Sunset Bay | 38.12°F | 61 |

## Warm-air sensitivity

I ran 630 synthetic cases over all 63 reviewed routes with 72°F air, a complete hourly forecast, light wind, no rain and steady reference flow. Two-sided profiles use the midpoint of the ideal range. Minimum-only profiles use 110% of the ideal minimum or the lower threshold when no ideal minimum is given. The temperature inputs in this exercise are synthetic.

| Water values tested | Number of ratings lowered versus the release candidate at each temperature |
| --- | ---: |
| 39, 40, 40.01°F | 0 |
| 45, 50, 59.99, 60, 64.99°F | 32 |
| 65, 70°F | 0 |

At 50°F water, Rice Creek from Peltier to Long Lake changed from Strong (98) to Fair (74). Its actual December observation was 33.98°F and the score stayed No-go (34). The existing precaution below 45°F was already limiting current scores. These cutoffs are product choices. [National Weather Service guidance](https://www.weather.gov/safety/coldwater) explains why warm air cannot establish water temperature.

## Scoring decisions

- Keep [the existing temperature rules](../winter-conditions-plan.md). Compare the raw measurement before rounding. Keep stronger restrictions for closures, obstructions, wind or missing data.
- Choose the newest usable reviewed water measurement across the flow cache and independent temperature feed. Resolve a same-time conflict toward the colder value. Use the selected observation for points and winter evidence, preserving the original gauge payload. The winter assessment rechecks age through the end of the trip. A current measurement can become stale by take-out.
- Keep the existing precaution from a fresh unreviewed station and label its uncertainty. Dropping every such penalty in the pre-implementation simulation raised 115 scores, promoted ten No-go routes to Fair and one Fair route to Good, and restored seven default suggestions without new evidence. An unreviewed reading cannot establish representative water or clear a possible ice warning.

## Remaining uncertainty

There were 1,185 missing temperatures, three stale readings and 142 fresh readings still lacking a reviewed match. No route received an estimated water temperature from air, calendar month or a neighboring stream. Among the 142, 54 routes at 23 stations were still eligible for default suggestions with an unverified station reporting below 60°F. Five reported at or below 40°F. Review the two Sugar River reaches, Pigeon River from Hemlock Crossing, and the Delaware reaches starting at Callicoon and Port Jervis first. Verify station location relative to the actual launch, channel changes, dams and tributaries. The closest mapped path vertices for Callicoon and Port Jervis were 123 and 165 m away. The Pigeon and Sugar stations were 5.6 to 17.3 km away from the nearest selected path vertices. A reading at one point cannot establish temperature or ice clearance throughout a route.

The full local test run passed 2,425 tests, with two opt-in live planner tests skipped. The separate scoring regression suite passed 32,608 scenarios. The warm-air temperature sweep runs within the alert tests.

## Station review and reproduction

The original [endpoint matches](winter-temperature-stations.md) remain in place. For each addition below I compared the configured direct USGS stream station's ID, name, state and coordinates with the named watercourse and catalog trip. The offline geometry check connects shared vertices of the USGS NHD flowlines, locates both access points, and considers only the unique path between them. It rejects missing links, ambiguous networks and access offsets over 160 m. The station must fall within 75 m of a path vertex at least 200 m along the path from each end. These are screening tolerances for this review. There is no automatic runtime approval by distance or river name.

The table gives approximate distances in meters. Offset measures straight-line distance from the station to the nearest vertex on the selected path. The final columns follow the path from the launch to that vertex and onward to the landing. Station links open USGS monitoring-location metadata. Recheck matches when station or route geometry changes.

Use local copies of the board, detail files and USGS monitoring locations. The baseline checkout needs installed dependencies. Reproduce the comparison with the following commands.

```powershell
node --import tsx scripts/research/audit-winter-conditions.ts BOARD.json DETAIL_DIRECTORY REPLAY.json BASELINE_CHECKOUT
node --import tsx scripts/check-water-stations.mjs STATION_DIRECTORY
node node_modules/vitest/vitest.mjs run src/lib/alert-integrity.test.ts src/lib/scoring.test.ts
```

| Itinerary | USGS | Station name | Offset | From launch | To landing |
| --- | --- | --- | ---: | ---: | ---: |
| appomattox-river-radcliffe-patton-park | [02041650](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-02041650?f=json) | APPOMATTOX RIVER AT MATOACA, VA | 23 | 4899 | 5893 |
| broad-river-neal-shoals-sandy | [02156500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-02156500?f=json) | BROAD RIVER NEAR CARLISLE, SC | 41 | 9173 | 2920 |
| etowah-river-highway136-kelly-bridge | [02389150](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-02389150?f=json) | ETOWAH RIVER AT GA 9, NEAR DAWSONVILLE, GA | 12 | 14553 | 14757 |
| french-creek-cambridge-springs-conneautee | [03021890](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03021890?f=json) | French Creek at Cambridge Springs, PA | 34 | 2056 | 1551 |
| south-fork-tenmile-creek-beagle-club-clarksville | [03073000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03073000?f=json) | South Fork Tenmile Creek at Jefferson, PA | 53 | 1859 | 12393 |
| youghiogheny-river-dawson-port-vue | [03083500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03083500?f=json) | Youghiogheny River at Sutersville, PA | 48 | 38548 | 23792 |
| wv-greenbrier-fort-spring-alderson | [03183500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03183500?f=json) | GREENBRIER RIVER AT ALDERSON, WV | 69 | 10522 | 852 |
| wv-elk-blue-creek-charleston | [03197950](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03197950?f=json) | ELK RIVER AT CHARLESTON, WV | 17 | 21464 | 1331 |
| floyds-fork-creekside-broad-run-valley | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 5410 | 18724 |
| floyds-fork-creekside-cane-run | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 5410 | 8238 |
| floyds-fork-creekside-cliffside | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 5410 | 22245 |
| floyds-fork-creekside-fisherville | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 5410 | 1749 |
| floyds-fork-creekside-seaton-valley | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 5410 | 13300 |
| floyds-fork-north-beckley-broad-run-valley | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 8731 | 18724 |
| floyds-fork-north-beckley-cane-run | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 8731 | 8238 |
| floyds-fork-north-beckley-cliffside | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 8731 | 22245 |
| floyds-fork-north-beckley-fisherville | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 8731 | 1749 |
| floyds-fork-north-beckley-seaton-valley | [03298000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03298000?f=json) | FLOYDS FORK AT FISHERVILLE, KY | 40 | 8731 | 13300 |
| tuckasegee-river-dillsboro-barkers-creek | [03510577](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03510577?f=json) | TUCKASEGEE RIVER AT BARKER'S CREEK, NC | 46 | 7792 | 533 |
| fox-river-landing-road-riverside-berlin | [04073500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-04073500?f=json) | FOX RIVER AT BERLIN, WI | 20 | 4121 | 1404 |
| portage-river-north-fisher-three-rivers | [04097345](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-04097345?f=json) | PORTAGE RIVER AT FIFTH AVENUE AT THREE RIVERS, MI | 4 | 13901 | 890 |
| clinton-river-downtown-utica-budd | [04161820](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-04161820?f=json) | CLINTON RIVER AT STERLING HEIGHTS, MI | 33 | 2599 | 16106 |
| cattaraugus-creek-gowanda-sunset-bay | [04213500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-04213500?f=json) | CATTARAUGUS CREEK AT GOWANDA NY | 21 | 1215 | 27351 |
| rice-creek-peltier-to-long-lake | [05288580](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-05288580?f=json) | RICE CREEK BLW OLD HWY. 8 IN MOUNDS VIEW, MN | 12 | 20182 | 3701 |
| eau-galle-river-foote-avenue-770th-avenue | [05370000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-05370000?f=json) | EAU GALLE RIVER AT SPRING VALLEY, WI | 29 | 253 | 6641 |
| iroquois-river-lairds-landing-newton-fairgrounds | [05524500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-05524500?f=json) | IROQUOIS RIVER NEAR FORESMAN, IN | 44 | 19880 | 20824 |
| west-fork-trinity-river-panther-island-handley-ederville | [08048000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-08048000?f=json) | W Fk Trinity Rv at Ft Worth, TX | 45 | 653 | 22619 |
| rio-grande-gravel-pit-rio-grande-village | [08375300](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-08375300?f=json) | Rio Grande at Rio Grande Village, Big Bnd NP, TX | 60 | 5865 | 1524 |
| colorado-river-corn-lake-redlands | [09106485](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-09106485?f=json) | COLORADO R. ABV GUNNISON R. AT GRAND JUNCTION, CO | 60 | 7842 | 307 |
| san-juan-river-among-waters-lions-park | [09365000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-09365000?f=json) | SAN JUAN RIVER AT FARMINGTON, NM | 39 | 213 | 11587 |
| san-juan-river-among-waters-westland-park | [09365000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-09365000?f=json) | SAN JUAN RIVER AT FARMINGTON, NM | 39 | 213 | 3435 |
| san-juan-river-vereda-lions-park | [09365000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-09365000?f=json) | SAN JUAN RIVER AT FARMINGTON, NM | 39 | 27110 | 11560 |
| san-juan-river-vereda-westland-park | [09365000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-09365000?f=json) | SAN JUAN RIVER AT FARMINGTON, NM | 39 | 27110 | 3429 |
| truckee-river-usa-parkway-wadsworth | [10351600](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-10351600?f=json) | TRUCKEE RV BLW DERBY DAM NR WADSWORTH, NV | 70 | 6442 | 17197 |
| russian-river-healdsburg-guerneville | [11467000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-11467000?f=json) | RUSSIAN R A HACIENDA BRIDGE NR GUERNEVILLE CA | 66 | 19773 | 10432 |
| russian-river-mirabel-guerneville | [11467000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-11467000?f=json) | RUSSIAN R A HACIENDA BRIDGE NR GUERNEVILLE CA | 66 | 4897 | 10432 |
| russian-river-steelhead-guerneville | [11467000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-11467000?f=json) | RUSSIAN R A HACIENDA BRIDGE NR GUERNEVILLE CA | 66 | 2956 | 10432 |
| russian-river-wohler-guerneville | [11467000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-11467000?f=json) | RUSSIAN R A HACIENDA BRIDGE NR GUERNEVILLE CA | 66 | 5759 | 10432 |
| skagit-river-copper-howard-miller | [12181000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-12181000?f=json) | SKAGIT RIVER AT MARBLEMOUNT, WA | 46 | 8841 | 17372 |
| skagit-river-copper-marblemount | [12181000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-12181000?f=json) | SKAGIT RIVER AT MARBLEMOUNT, WA | 46 | 8669 | 780 |
| skagit-river-goodell-marblemount | [12181000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-12181000?f=json) | SKAGIT RIVER AT MARBLEMOUNT, WA | 46 | 22158 | 780 |
| blackfoot-river-johnsrud-weigh-station | [12340000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-12340000?f=json) | Blackfoot River near Bonner MT | 10 | 8494 | 8892 |
