# Upper water limits for scored routes

[Route decisions and sources](upper-limits-2026-12-21.csv) · [Original research log](threshold-sources-2026-12-21.csv)

The review started at `ae257c8e4`. Three Ponca routes appear in both the 13 Buffalo National River trips and the 50 American Whitewater leads. Of 60 distinct trips, 13 use park warnings, 11 use community runnable limits and 36 remain open for research. This review adds 24 limits to the original 990 profiles with both bounds. [An independent Texas change](https://github.com/EckceptionalSolutions/PaddleTodayV2/pull/424) added one more while the review was underway. Against updated main at `010d37ab2`, the 1,416 public scores now include 1,015 profiles with both bounds. Profiles without an upper value fell from 425 to 401.

## Buffalo National River

The [National Park Service](https://www.nps.gov/buff/planyourvisit/paddling.htm) identifies **greater than** these values as unsafe. Equality does not by itself trigger Skip. Use discharge in cfs at each station. The [park mileage chart](https://www.nps.gov/buff/planyourvisit/river-accesses-mileage.htm) identifies the accesses in order.

| Primary gauge | Trips | Skip above |
| --- | ---: | ---: |
| [Ponca 07055660](https://waterdata.usgs.gov/monitoring-location/USGS-07055660/) | 3 | 1,600 cfs |
| [Pruitt at Highway 7, 07055680](https://waterdata.usgs.gov/monitoring-location/USGS-07055680/) | 8 | 2,000 cfs |
| [St. Joe at Highway 65, 07056000](https://water.usgs.gov/nwc/NWC/sw/man/S07056000.html) | 2 | 8,000 cfs |

Ponca to Hasty also checks Ponca at launch. The Pruitt reading cannot rule out high flow at Ponca. The score uses the existing cached Ponca series and withholds the call if that additional evidence is missing or stale, preserving any existing stop. No route reaches Dillard’s Ferry. Earlier local warnings still matter, especially for inexperienced groups at Tyler Bend.

## American Whitewater review

For the 50 candidates, the station ID and metric matched the primary USGS correlation on each linked reach page. The community ceiling comes from `correlationDetails.data.endHighRunnable` in the embedded reach data. The CSV records the gauge, units, candidate, original reach link and decision. Compare the reach description and mapped geometry with both public endpoints before reusing a number. A matching station alone is insufficient.

The selected limits apply to the named whitewater trips or directly contained segments with comparable difficulty. The [City of Yorkville](https://www.yorkville.il.us/Facilities/Facility/Details/Marge-Cline-Whitewater-Course-37) identifies the Marge Cline course at Bicentennial Riverfront Park. The [BLM Pumphouse description](https://www.blm.gov/visit/pumphouse-recreation-area) confirms Class III water in the Upper Colorado corridor. The [Brule guide](https://wisconsintrailguide.com/2024/paddle/pdf/guide-brule2.pdf) describes the independent low-water floor and character at higher flows. Existing lower limits were left intact.

A community upper endpoint is a conservative Paddle Today stop. It gives no assurance of safe passage below it and has no legal force. More restrictive local warnings, closures, skill requirements and trip checks still apply. The CSV leaves the applied high blank where reach boundaries, conditions, skill level or conflicting evidence prevent a confident transfer.

## Scoring checks

The new limits retain the floor-based model with its 74-point cap and manual verification. No ideal band was inferred. Above the selected limit, a current comparable reading triggers Skip, caps the score at 49 and withholds outlooks. The condition-zone key includes the rule to exclude obsolete scores.

Run `npm run test:api` for scoring tests and the sensitivity sweep. The refresh added 48 scenarios checking equality and the next increment. Separate tests exercise the low floor, upper boundary, source and units, stale snapshots, the gauge graphic, and both stations on the through trip.
