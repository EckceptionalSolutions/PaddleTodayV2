# Six temperature matches from a mainstem review

The December 12, 2026 17:16:04 UTC capture contained 1,393 scored routes. Of 201 fresh readings, 80 had reviewed stations before this change and 86 after it. The earlier count of 122 unreviewed readings included 121 fresh and one stale (Muskegon). This pass leaves 115 fresh and one stale reading unreviewed. Another 1,191 routes lacked temperature readings. These counts apply to one frozen generation.

## What changed on the same inputs

The review used the winter-enabled scorer on both sides. Before changing the list, we modeled six matches in memory. A full rerun reproduced every proposed row. No Today score, Today rating, flow source, threshold, expiry rule or production setting changed. The resulting distribution was 13 Good, 533 Fair and 847 No-go. Future inputs can produce different scores.

| Measure | Before | After |
| --- | ---: | ---: |
| Fresh readings at reviewed stations | 80 | 86 |
| Default suggestion candidates | 65 | 63 |
| Candidates with cold-water trips enabled | 92 | 93 |
| Available Weekend outlooks | 420 | 417 |

The counts precede ranking, grouping and travel filters. Both Russell Creek trips remained live Watch calls and left default suggestions. The Skagit trip became eligible only with cold-water trips enabled. Its fresh reading replaced a precaution based on an earlier freeze. An explicit recent ice signal still blocks the trip. These three Saturday readings expire before the end of Sunday. The scorer withholds a single Weekend call when the days disagree. The West Fork Trinity trip gained a cold-water warning. Eagle and Lower Salmon remained No-go.

## Evidence for each addition

A route can have a broken local map trace even when the full river network connects its access points. We retrieved 100 km in each direction from the [USGS Network Linked Data Index](https://api.water.usgs.gov/docs/nldi/navigation/). NLDI indexes catchments. The check combines the two ordered mainstem paths, removes their common starting line once, and verifies that the launch, station and landing project onto one connected path in downstream order. It rejects a station projected onto a different flowline, an access offset over 160 m, a station offset over 75 m, or a station within 200 m along the river of either end. These are review screens. Nothing automatically authorizes another route.

We matched each reviewed direct USGS site to its primary instantaneous water-temperature series (00010, degrees Celsius) and the exact provisional observation used by the app. The [machine-readable record](temperature-network-2026-12-12.json) pins the site, series, time, value, coordinates, flowlines and rounded distances. Offsets are approximate. A station measures one location and cannot certify the whole trip.

| Trip | Station | Water °F | Offset from line | From launch | To landing |
| --- | --- | ---: | ---: | ---: | ---: |
| Milltown to Russell Creek Road | [03307000](https://waterdata.usgs.gov/monitoring-location/USGS-03307000/) | 44.78 | 13 m | 215 m | 20,737 m |
| Hatcher to Russell Creek Road | [03307000](https://waterdata.usgs.gov/monitoring-location/USGS-03307000/) | 44.78 | 13 m | 12,655 m | 20,737 m |
| Goodell Creek to Howard Miller | [12181000](https://waterdata.usgs.gov/nwis/uv?legacy=1&site_no=12181000) | 44.60 | 46 m | 21,937 m | 17,279 m |
| Edwards to Eagle | [394220106431500](https://waterdata.usgs.gov/monitoring-location/USGS-394220106431500/) | 32.00 | 23 m | 13,302 m | 11,176 m |
| River Legacy to Trammell Crow | [08049500](https://waterdata.usgs.gov/monitoring-location/USGS-08049500/) | 61.52 | 39 m | 20,260 m | 18,548 m |
| Lucile to Hammer Creek | [13317000](https://waterdata.usgs.gov/monitoring-location/USGS-13317000/) | 37.58 | 37 m | 35,244 m | 1,284 m |

- [Kentucky's Russell Creek guide](https://fw.ky.gov/Fish/Pages/Russell_Creek.aspx) places Milltown between Hatcher and Russell Creek Road. The [older USGS description](https://pubs.usgs.gov/wdr/WDR-KY-00-1/pdf/wdrky00_1.pdf#page=266) describes a different location. The present station feature, the continuous observation and the mainstem projection place the instrument downstream of the Milltown landing. The short trip ending there stays unreviewed.
- The Marblemount station lies upstream of the Cascade confluence within the longer Skagit trip. The [USGS Eagle River inventory](https://pubs.usgs.gov/ds/502/pdf/DS502.pdf#page=13) identifies the Wolcott reach below Milk Creek. The two current observations match these sites.
- The [West Fork trail map](https://clevermuttportal.com/_tnc_media/05c06_riverlegacytotrammellcrow.pdf#page=1) shows Belt Line between the parks. The [USGS description](https://pubs.usgs.gov/wsp/1562/report.pdf#page=96) places the station there. On the Lower Salmon, [USGS](https://water.usgs.gov/nwc/NWC/sw/man/S13317000.html) and the [BLM guide](https://www.blm.gov/sites/default/files/docs/2022-08/Media_Center_Public_Room_BLM_ID_Lower_Salmon_River_Boater_Guide_2022.pdf#page=49) place the site upstream of White Bird Creek and the Hammer Creek landing.

## Holds and alternatives

Eight of the 121 fresh holds passed the spatial screen. Of the other 113 trips, 58 had the station upstream of the launch, 26 downstream of the landing, 12 had an access offset, 12 a sensor offset and five a different anchor flowline. The Little Pee Dee gauge projected about 46.5 river km downstream of Huggins. The stale Muskegon reading was screened separately and the gauge projected just upstream of the launch.

Two passing trips remain on hold. At 16:15 UTC the [Green River tailwater station](https://waterdata.usgs.gov/monitoring-location/USGS-03306000/) measured 13.4°C while [Greensburg](https://waterdata.usgs.gov/monitoring-location/USGS-03306500/) measured 10.2°C. A single reading near the landing does not resolve the full tailwater. For [Loyalhanna](https://waterdata.usgs.gov/monitoring-location/USGS-03047000/) the [historic downstream bridge description](https://pubs.usgs.gov/wdr/1981/pa-81-3/report.pdf#page=94) differs from today's location metadata. Verify the current sampling point relative to the outlet before using it.

Sixty-five bounded [USGS series inventory](https://api.waterdata.usgs.gov/ogcapi/v1/collections/time-series-metadata) searches considered other primary temperature sites in boxes around each group's access points, padded by 0.055 degrees. Of 37 distinct alternative sites reporting on the capture date, nine projected onto seven trips across the Chattahoochee, Colorado and Green rivers. Some have competing measurements. Keep them outside the direct-station list until exact reach, seasonal behavior and separate temperature-only ingestion are verified. This search cannot rule out other stations or providers.

## Reproduction

Use a clean folder for public downloads. Omit `--download` to rerun offline against saved files. A revised observation or changed flowline warrants investigation. Do not update the record automatically. No live scoring or sending is required.

```powershell
node --import tsx scripts/check-water-network.mjs .local/network-review --download
node --import tsx scripts/check-water-network.mjs .local/network-review
node node_modules/vitest/vitest.mjs run scripts/lib/temperature-path.test.ts src/lib/scoring.test.ts src/lib/alert-integrity.test.ts
```

With a saved board and same-generation details, run `node --import tsx scripts/research/audit-winter-conditions.ts BOARD.json DETAILS_FOLDER REPORT.json PRIOR_CHECKOUT`. The report separates raw freshness from review status. Compare equal inputs only. These checks cannot demonstrate device delivery or live planner behavior.
