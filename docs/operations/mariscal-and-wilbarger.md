# Mariscal Canyon and Wilbarger flow checks

Reviewed December 21, 2026. The two changes apply to individual trips. Both require a local check and cap a favorable score at 74. A Skip is a Paddle Today planning decision. Check park and operator restrictions separately.

## Talley to Solis

[NPS identifies Johnson Ranch for Mariscal](https://www.nps.gov/bibe/planyourvisit/weather.htm). Read the [NOAA TELT2 observed series](https://api.water.noaa.gov/nwps/v1/gauges/TELT2/stageflow/observed) using valid time and convert secondary flow from kcfs to cfs. Keep primary stage in feet. Never substitute the forecast, generation time, or the downstream Rio Grande Village reading. Retire the old call if the station check is missing or three hours old.

[NPS day-trip guidance](https://www.nps.gov/rigr/planyourvisit/mariscal_cyn.htm) describes a day float above 300 cfs and open-boat caution above 1,000. The preferred planning band begins at 301 whole cfs. Skip the day plan below that band or above 2,000 cfs. [Park regulations](https://www.nps.gov/bibe/learn/management/riverregs.htm) recommend craft restrictions above 2,000, including upstream rises affecting the canyon. Confirm upstream conditions, boat and permit requirements and [primitive road access](https://www.nps.gov/bibe/planyourvisit/conditions.htm). An overnight trip requires separate planning.

## Utley Bridge to Fisherman's Park

[TPWD](https://tpwd.texas.gov/boating/paddling-trails/prairies-and-lakes/bastrop-wilbarger/) points to [Bastrop 08159200](https://waterdata.usgs.gov/monitoring-location/USGS-08159200/). The old US 183 table measured another location. [Southwest Paddler](http://southwestpaddler.com/docs/colorado5.html) lists Bastrop among three gauges for FM 969 to Smithville, including the Fisherman's Park exit. This legacy regional guide is only available via HTTP. Its 200 to 5,000 cfs envelope and 500 to 3,000 cfs preferred band are approximate. The guide does not establish a commercial operating range or account for releases and travel time. Check conditions on the full 14 miles.

[NOAA BRTT2](https://api.water.noaa.gov/nwps/v1/gauges/BRTT2) pairs this station with 14 ft action stage and the onset of low-bank overflow. Skip at 14 ft or above. Use the [same evidence and recovery checks as Village Creek](village-creek.md) on the local stage series. Neither a low stage nor a falling discharge clears access hazards.

## Verification and rollback

Replay provisional data in dry weather with 75 F air, light wind, and no water temperature. Use each observation's time, the preceding three hours and available 24-hour trend. These controlled checks do not reconstruct past public scores.

- From November 21 to December 21, 2,817 Johnson Ranch observations paired with Village by timestamp before 00:00 UTC on December 21. All were below the day-trip cue and returned Skip. Exercise higher values and source, age and unit failures in the test suite.
- From December 21, 2025 to December 21, 2026, 105,110 [Bastrop observations](https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items?monitoring_location_id=USGS-08159200&parameter_code=00065&limit=1&f=json) matched USGS 00060 and 00065 at the same time, statistic 00011. Replay all 1,828 above 5,000 cfs, including all 449 at or above 14 ft. All returned Skip. Another 8,607 hourly observations below both high-water limits produced no automatic Ready. The lowest paired discharge was 330 cfs, so the low-end tests use synthetic values.
- After deployment check detail, summary and embedded cards against the same publication. On regression withhold affected calls until the source or threshold is repaired. Avoid restoring the old gauge pairing or dropping the stage check.
