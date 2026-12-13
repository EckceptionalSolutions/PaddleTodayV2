# Temperature coverage and incomplete USGS responses

## Decision

Keep the reviewed station map, eligibility thresholds and 24-hour rule unchanged. Reject any observation page whose declared count differs from its actual feature count before filtering. A truncated page can preserve a good flow while dropping a cold reading. The check applies to all three parameters, all sites in the batch and every page. A missing count cannot prove truncation and remains compatible. Count null features before filtering them.

## Coverage

The December 12 board at 17:16 UTC had 1,393 matched routes. 86 had a fresh reviewed thermometer, 115 had a fresh unreviewed measurement, one unreviewed value was stale and 1,191 had none. This is one generation. Default eligibility was 63 and opt-in eligibility was 93. There were 417 Weekend summaries and seven routes passed the Good alert eligibility check. These numbers describe a local replay.

The 88 geographic matches used 61 USGS stations. From November 14 at 02:00 UTC to December 13 at 02:00 UTC the [continuous records](https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous?f=html) yielded 175,966 distinct station, series and time combinations after removing 235 overlapping samples. There were 173,180 numeric measurements at 60 sites, all provisional. No competing active temperature series were found. Do not infer active reporting from [series metadata](https://api.waterdata.usgs.gov/ogcapi/v1/collections/time-series-metadata?f=html).

[Waverly](https://waterdata.usgs.gov/monitoring-location/USGS-05458300/) announced a September 27 discontinuation. The [archive](https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?f=json&monitoring_location_id=USGS-05458300&parameter_code=00010&time=2026-11-09T18%3A00%3A00Z%2F2026-11-09T19%3A00%3A00Z) contains approved numeric temperatures marked DISCONTINUED through November 9 at 18:30 UTC. The next 15-minute record was empty. All 2,785 recent records were null. Keep the flow gauge, but count neither Cedar River route as having a fresh water temperature. No other instantaneous series was found within 42.45–43.10 N, 92.90–92.10 W. The [Water Quality Portal](https://www.waterqualitydata.us/) returned 177 temperature samples in a smaller box around the routes, none after October 2024.

## Sensitivity and limitations

At minutes 07 and 37 UTC for 22 days after a seven-day warmup, 61,195 of 64,416 station checks had a numeric measurement no older than 24 hours with observation and modification times before the check. 177 were stale and 3,044 lacked a qualifying point in the seven-day lookback. Modification times can include subsequent edits. They cannot prove availability at the time of the original job.

The screened value was at least 60°F when the latest retrospective value was below 60°F on 20 checks. A 90-minute limit would lose 496 station checks and retain all 20 disagreements. The reverse occurred on 20 checks. At [Skagit](https://waterdata.usgs.gov/monitoring-location/USGS-12181000/) a provisional 7°C to 16.4°C to 7°C sequence on December 12 crossed the boundary. The warm value and following two observations were updated together. Forcing just that warm value onto the frozen board added four default candidates. There is no evidence it was used alone.

## Regression and recovery

Run `node node_modules/vitest/vitest.mjs run src/lib/usgs.test.ts`. Replay the original seven-day parameters 00065, 00060 and 00010 at sites 12181000, 08048000, 05458300, 03298000, 09365000 and 03073000. Retain the board weather and gauge, varying only temperature evidence and withholding the gauge if the request fails with no compatible fallback. The 22 test routes have no alternate flow source. Check the original page, a partial page retaining the old count, recovery on retry and a complete page without temperature. Removing temperature while keeping the original count incorrectly admitted 11 default suggestions before the fix. The malformed input was simulated. Complete missing-temperature responses are still accepted.

A malformed page can now cause a retry and withhold all sites in its batch. Watch decode failures, quota use and coverage before widening a pilot. If a valid page fails, preserve the last verified generation under its original expiry, revert the decoder change and investigate the provider response before resuming positive suggestions or alerts.
