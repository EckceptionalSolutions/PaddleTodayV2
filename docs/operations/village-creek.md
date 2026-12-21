# Village Creek high-water checks

Reviewed December 21, 2026. The eight [Texas trail](https://tpwd.texas.gov/boating/paddling-trails/pineywoods/village-creek/) trips from FM 418 through Village Creek State Park use [USGS 08041500 at Kountze](https://waterdata.usgs.gov/monitoring-location/USGS-08041500/). The [National Park Service](https://www.nps.gov/thingstodo/paddle-village-creek.htm) identifies swift-current hazards starting at 10 feet. PaddleToday uses that threshold for Skip. It is a conservative trip decision, not an official closure. [NOAA KOUT2](https://api.water.noaa.gov/nwps/v1/gauges/KOUT2) identifies action stage at 12 ft and flood stages at 17, 21 and 23 ft.

## Decision

- Keep the 200 cfs low-water model. Apply the independent USGS 00065 gage height in feet, with its own timestamp. Do not infer height from discharge. The same site request supplies both series.
- At 10 ft and above, cap the score at 49, suppress forecast calls and retain any stricter withholding. Require three hours of observations below 10 ft to lift a high-water stop. Require gaps of at most one hour, an unambiguous sensor, observations less than three hours old and stage and discharge no more than an hour apart. Missing evidence cannot clear the restriction.
- The recovery interval is a product precaution. The upstream gauge cannot establish downstream travel time, clear debris, or confirm landings are open. Check local conditions, closures and access before departing.

## Verification

For the controlled comparison, pair [USGS continuous data](https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?monitoring_location_id=USGS-08041500&parameter_code=00065&limit=1&f=json) for 00060 and 00065, statistic 00011, by UTC timestamp from 2025-08-27 00:00 through 2026-12-21 00:00 inclusive. The sample includes provisional readings. For each evaluation, use the actual previous three hours of readings and 24-hour change with 75 F air, 70 F water, light winds and dry weather. Compare against 6013878a0.

Of 46,162 paired timestamps, 1,529 reached 10 ft, including 408 at or above 17 ft and a peak of 22.50 ft. Each of the eight routes changed from Watch to Skip at all 1,529 timestamps. Another 36 timestamps per route remained Skip during recovery. These are simulated decisions on shared measurements, not counts of independent floods or historical public recommendations.

Regression checks cover the boundary, recovery, evidence failures, serialized decisions, embedded score and the unchanged low-water curve. Verify all eight live API details, summaries and embeds after the worker refresh. For regressions withhold affected calls while repairing the evidence path. Do not resume minimum-only scoring during high water.
