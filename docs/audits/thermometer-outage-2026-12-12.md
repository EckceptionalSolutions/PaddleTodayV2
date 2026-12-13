# When a reviewed thermometer stops reporting

A complete USGS page can contain current flow but no current water temperature. Missing temperature must not improve a recommendation on a reach normally served by a reviewed thermometer. Keep the flow, its observation time and independent hazards visible. Do not estimate water temperature from air, flow or an unreviewed station.

## Pilot rule

Only apply this check with winter policy enabled. Require the exact reviewed direct primary source, apart from [Waverly](https://waterdata.usgs.gov/monitoring-location/USGS-05458300/) where the temperature series was discontinued. Preserve that source's discharge, historical matches and any valid measurements. Add a geographic match to the review list only after verifying its current reporting status. Recheck any prolonged equipment outage or seasonal stoppage.

Use the existing validation and inclusive 24-hour age limit at generation time. Current representative water from a separate read of the reviewed station can restore the check. Neither a fallback flow gauge nor a warmer air forecast can replace the missing measurement. Assess the future trip window separately. A reading that will age out tomorrow does not by itself indicate an outage now.

When the usual measurement is unavailable, mark the evidence, explain the gap, withhold positive calls and forecasts, and exclude suggestions and affirmative alerts in both preference states. Preserve independent Skip, No-go and closure evidence. A current measured cold-water Watch can still appear in the header. The underlying score can change when the measured temperature adjustment is absent. Use the public call and readiness for decisions. Do not apply a fabricated cold penalty to hold the old numeric score.

## Verification and release

Run the scoring, alert integrity, API contract winter and planner catalog tests. Validate a complete gauge page with and without temperature, an independent reading on recovery, and a malformed page as in [the preceding coverage audit](water-observations-2026-12-12.md). Check fallback and stale evidence, both preferences, the trip message, the website and installed app. The optional waterUnavailable field carries the gap into updated trip clients. Older builds may omit that warning when recomputing trips locally.

On the December 12 17:16 UTC inputs, removing all reviewed readings had admitted 19 extra default suggestions. The new rule withheld all 19. This was a simulated loss. The tradeoff is conservative exclusion during genuine outages even if water had previously been warm. Review coverage by site before enabling. Keep positive alerts off until separately approved. If valid stations are suppressed, preserve the last confirmed evidence within its normal expiry, pause affected suggestions and revert this change while verifying the source. Do not extend old temperature timestamps.
