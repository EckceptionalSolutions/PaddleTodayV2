# Cold-water station review · December 12, 2026

**19 additional trips at 17 USGS stations** now use reviewed water evidence. On the December 10 board, both Delaware trips dropped out of suggestions even with cold-water trips enabled. The readings were 37.58°F at Callicoon and 39.38°F at Port Jervis. The scores stayed Fair at 68 and 57. No numerical rating threshold changed.

## What changed on the same inputs

The baseline is the [December 11 review](cold-water-2026-12-11.md) at `61c88de09`. I screened all 142 fresh but unreviewed route readings at 75 stations, including all 54 routes previously eligible for default suggestions with a sub-60°F reading. I modeled the proposed matches as independent reviewed readings before modifying the allowlist. The finished code reproduced the proposal across all 1,393 archived routes and all 190 new controlled cases. The web and mobile suggestion checks agreed.

| On the December 10, 9:45 a.m. Central snapshot | Before | After |
| --- | ---: | ---: |
| Fresh, reviewed routes out of 205 fresh readings | 63 (30.7%) | 82 (40.0%) |
| Share of 1,393 published routes | 4.5% | 5.9% |
| Distinct stations in use for winter temperature review | 41 | 57 |
| Default suggestions before trip filters and grouping | 458 | 451 |
| Suggestions with cold-water trips enabled | 479 | 477 |
| Strong / Good / Fair / No-go | 0 / 16 / 514 / 863 | 0 / 16 / 514 / 863 |

The Russian River station already served other trips, so the 17 stations added 16 distinct sites. All 19 readings were below 60°F and all 19 trips were already below the 74-point ceiling. Eighteen gained a new warning. Forestville to Guerneville also retained its incomplete-air warning. Along with the Delaware trips, default suggestions excluded both Cedar trips at Three Rivers Park, Kalamazoo at New Richmond, Green River below Flaming Gorge and Cheat River at Holly Meadows.

With 72°F air and steady reference flow, 14 additional routes fell from Good or Strong to Fair at 50°F water. The same 14 changed at 45, 59.99, 60 and 64.99°F. None changed at 39, 40, 40.01, 65 or 70°F. These are synthetic comparisons. The pre-existing below-45°F precaution already limited scores in the first three cases. All 82 reviewed trips are covered by the ten-temperature regression test.

## Why the new matches qualify

The previous review used the nearest path vertex for its initial screen. This pass projects both access points and the station onto the actual segments of the river line. It keeps only the connected path between the access points. The coordinates for a gauge on one bank need not sit on the mapped centerline. There is no blanket extension of the distance limit. Every addition requires the exact trip, primary site and reviewed series. No flow calibration or live configuration changed.

- **Delaware River.** USGS places the [Callicoon gauge](https://waterdata.usgs.gov/nwis/uv?legacy=1&site_no=01427510) on the Pennsylvania bank below the bridge and the [Port Jervis gauge](https://waterdata.usgs.gov/nwis/uv?legacy=1&site_no=01434000) below the US 6/209 crossing and above the Neversink confluence. Both positions are within the trips cataloged in New York. The table records the station state separately.
- **Other bank stations.** USGS station descriptions place the [Danville station](https://pubs.usgs.gov/wdr/2001/susq-01-2/pdfs/01540500.pdf#page=1) on the Susquehanna by Route 54, the [Fredericksburg station](https://pubs.usgs.gov/wdr/WDR-VA-02-1/pdf/section_4.pdf#page=150) downstream of Motts Run, and the [Centerton station](https://pubs.usgs.gov/wdr/1990/in-90-1/report.pdf#page=166) at Blue Bluff Road. These descriptions corroborate the bank location on the mapped trip. Historical descriptions do not establish today's readings.
- **Access matches.** The [Waverly station](https://waterdata.usgs.gov/nwis/uv?legacy=1&site_no=05458300) is 24 m from the landing shared by the two Cedar trips. [Mountain Fork](https://pubs.usgs.gov/wdr/1994/ok-94-2/report.pdf#page=196) is at the US 70 landing. New Richmond Bridge Park, Holly Meadows, [Thurmond](https://pubs.usgs.gov/wdr/WDR-WV-02-1/pdf/wdrwv021.pdf#page=178) and [Elkhorn Acres](https://pubs.usgs.gov/wdr/WDR-KY-00-1/pdf/wdrky00_1.pdf#page=182) are within 150 m of their respective stations on the same watercourse.
- **Dam releases.** USGS records place the instruments downstream of [Barren River Dam](https://pubs.usgs.gov/wdr/WDR-KY-94-1/pdf/wdr_ky-94-1_e.pdf#page=34), [Remmel Dam](https://wdr.water.usgs.gov/wy2007/pdfs/07359002.2007.pdf#page=1) and [Flaming Gorge Dam](https://pubs.usgs.gov/wdr/WDR-WY-03/pdf/ucrb.pdf#page=39). Each match applies only to the corresponding tailwater trip.
- **Interior matches.** The Animas trace joins adjacent reviewed access pairs. The Russian River at Hacienda Bridge falls within the Forestville trip after projecting the launch onto the line. [Badger Mill Creek at Verona](https://waterdata.usgs.gov/nwis/uv?legacy=1&site_no=05435943) is inside the trip before it joins the Sugar River. Its local series ID ends in `-stage`. This suffix is accepted only for a listed stage series in feet with a matching numeric USGS site ID. It grants no authority to a different gauge.

## What remains uncertain

The other **123** fresh readings remain unverified. The review held 70 for offsets exceeding one kilometer, 18 for insufficient local confirmation, 21 for disconnected or ambiguous geometry, 6 for access-only traces, 5 for poorly aligned access points and 3 for unresolved barrier or sensor placement. Specifically, the Topeka station is above the weir, the Coal River launch is below Upper Falls, and Loyalhanna needs confirmation of the current sampling point relative to the outlet. An additional 1,185 routes had no temperature and three had stale data. No air-based estimates were substituted.

Among the 47 remaining default-eligible trips with an unverified sub-60°F station, three had a station at or below 40°F. The [Sugar River station near Verona](https://waterdata.usgs.gov/nwis/uv?legacy=1&site_no=05435950) is approximately 9.8 and 17.3 km from the two selected paths. The [Pigeon River station at 120th Avenue](https://waterdata.usgs.gov/monitoring-location/USGS-04108862/) is about 5.6 km from the Hemlock Crossing trip. All three readings were 39.74°F at the station. Seek on-trip observations before describing these as trip temperatures. A station sample cannot establish conditions along an entire trip.

## Verification and source register

Run the following commands from the checkout with the original board, same-generation details, USGS monitoring-location JSON files named by site number and the prior checkout with its dependencies. The station check covers the 42 December 11 geometry matches and the 19 below. The scoring tests also check the original 21 endpoint matches.

```powershell
node --import tsx scripts/check-water-stations.mjs STATION_DIRECTORY
node --import tsx scripts/research/audit-winter-conditions.ts BOARD.json DETAIL_DIRECTORY REPLAY.json PRIOR_CHECKOUT
npm test
```

Station links point to USGS metadata. All distances are approximate meters. The offset measures separation from the nearest point on the clipped channel line. The last two columns measure distance along the line to that point. A zero marks an endpoint projection.

| Itinerary | USGS | Station name | Station state | Offset | From launch | To landing |
| --- | --- | --- | --- | ---: | ---: | ---: |
| delaware-river-callicoon-narrowsburg | [01427510](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-01427510?f=json) | DELAWARE RIVER AT CALLICOON NY | Pennsylvania | 104 | 572 | 20890 |
| delaware-river-port-jervis-milford | [01434000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-01434000?f=json) | DELAWARE RIVER AT PORT JERVIS NY | Pennsylvania | 122 | 964 | 13712 |
| susquehanna-river-pfbc-danville-wrays | [01540500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-01540500?f=json) | Susquehanna River at Danville, PA | Pennsylvania | 143 | 2958 | 4493 |
| susquehanna-river-pfbc-danville-shikellamy-west | [01540500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-01540500?f=json) | Susquehanna River at Danville, PA | Pennsylvania | 143 | 2958 | 18709 |
| rappahannock-river-motts-run-old-mill | [01668000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-01668000?f=json) | RAPPAHANNOCK RIVER NEAR FREDERICKSBURG, VA | Virginia | 121 | 1074 | 7836 |
| wv-cheat-holly-meadows-st-george | [03069500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03069500?f=json) | CHEAT RIVER NEAR PARSONS, WV | West Virginia | 10 | 27 | 12793 |
| wv-new-thurmond-cunard | [03185400](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03185400?f=json) | NEW RIVER AT THURMOND, WV | West Virginia | 37 | 29 | 11495 |
| elkhorn-creek-vpa-3-aw-access | [03289500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03289500?f=json) | ELKHORN CREEK NEAR FRANKFORT, KY | Kentucky | 28 | 4132 | 106 |
| barren-river-tailwater-martinsville | [03313000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03313000?f=json) | BARREN RIVER NEAR FINNEY, KY | Kentucky | 93 | 0 | 27461 |
| west-fork-white-river-henderson-ford-paragon | [03354000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-03354000?f=json) | WHITE RIVER NEAR CENTERTON, IN | Indiana | 100 | 6216 | 12229 |
| kalamazoo-river-new-richmond-hacklander | [04108660](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-04108660?f=json) | KALAMAZOO RIVER AT NEW RICHMOND, MI | Michigan | 96 | 0 | 8242 |
| badger-mill-creek-old-county-pb-highway-69 | [05435943](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-05435943?f=json) | BADGER MILL CREEK AT VERONA, WI | Wisconsin | 10 | 3185 | 6004 |
| cedar-river-cedar-bend-three-rivers | [05458300](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-05458300?f=json) | Cedar River at Waverly, IA | Iowa | 61 | 5460 | 37 |
| cedar-river-three-rivers-kohlmann | [05458300](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-05458300?f=json) | Cedar River at Waverly, IA | Iowa | 71 | 0 | 2300 |
| lower-mountain-fork-reregulation-dam-us70 | [07339000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-07339000?f=json) | Mountain Fork near Eagletown, OK | Oklahoma | 136 | 4837 | 0 |
| ouachita-river-remmel-whitewater-park | [07359002](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-07359002?f=json) | Ouachita River at Remmel Dam above Jones Mill, AR | Arkansas | 51 | 0 | 8683 |
| green-river-flaming-gorge-dam-little-hole | [09234500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-09234500?f=json) | GREEN RIVER NEAR GREENDALE, UT | Utah | 45 | 51 | 11182 |
| animas-river-cedar-hill-boyd-park | [09364500](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-09364500?f=json) | ANIMAS RIVER AT FARMINGTON, NM | New Mexico | 16 | 43085 | 431 |
| russian-river-forestville-guerneville | [11467000](https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items/USGS-11467000?f=json) | RUSSIAN R A HACIENDA BRIDGE NR GUERNEVILLE CA | California | 35 | 431 | 10033 |
