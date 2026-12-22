# Upper water review, 22 December 2026

[Route decisions and sources](upper-water-2026-12-22.csv) cover the 401 of 1,416 scored public routes without a primary upper value after #425. The same 401 slugs and 191 primary gauge IDs were present on main through #430. The denominator excludes planning routes. Counts describe code coverage, independent of today's telemetry and deployment status.

| Decision | Routes | What is enforced |
| --- | ---: | --- |
| Guide or state paddling guidance, primary units | 20 | 18 discharge and 2 stage limits |
| Minnesota DNR, separate stage | 1 | Houston, 7 ft |
| National Park Service, separate stage | 28 | Current River and Jacks Fork park closure levels |
| NOAA flood stage only | 130 | 27 primary stage limits and 103 independent stage checks |
| Already protected | 8 | Existing Village Creek check at Kountze |
| Deferred | 214 | No new rule |

There are 179 new stops. Primary values rise from 1,015 to 1,062, leaving 354 without a primary high. Of those, 140 now have independent stage checks. Across the catalog, 1,202 have a primary high or an independent upper check. A flood stop alone leaves the paddling limit unresolved. Of this cohort, 344 still need guidance beyond flooding or lack an upper check altogether.

## How to read the audit

The primary and separate stop columns are the implemented comparisons. The NOAA candidate column is research context and can be higher than a paddling or closure limit. The review records rejected leads even when an independent flood stop was possible. Station identifiers are text, including leading zeroes. Readable and screened are counts of distinct linked pages per route, with overlaps across routes. The last column also includes earlier leads.

The review screened route evidence, threshold links and supplemental references for numerical warnings, units, skill, reach and gauge. Of 927 distinct linked references, 748 returned more than 350 characters of extracted text. Every route had at least one readable reference. This was a text screen plus targeted source review. Some pages were inaccessible, short, image-only or unavailable for a fresh check. No absence of a published limit is inferred from a failed lookup. All 36 [previously deferred American Whitewater candidates](upper-limits-2026-12-21.csv) stay deferred. Nineteen have independent flood stops. A broad runnable range cannot override a lower hazard warning or substitute for a different trip.

## Paddling and closure decisions

- The [Ozark park table](https://home.nps.gov/ozar/planyourvisit/levels.htm) links each gauge to a closure level. Use 4 ft at Akers and Highway 17, 5.4 ft at Alley Spring, 6.4 ft at Eminence and 5 ft at Van Buren. The [compendium](https://www.nps.gov/ozar/learn/management/ozar-superintendent-s-compendium.htm) also lists access-specific controls. Eminence comes from the park table. Check the park directly for actual closures, Cedar Grove bridge conditions, Pulltite and other uninstrumented points. Longer Jacks Fork trips include Highway 17 when launching there and Alley Spring when continuing to Eminence.
- [Minnesota DNR ratings](https://maps.dnr.state.mn.us/pat/river_levels/lib/river_level_sites.json) and [definitions](https://files.dnr.state.mn.us/destinations/water_trails/river_level_definitions.pdf) support stops at entry to very high water at Pine City (229), Pilot Mound (201), St. Croix Falls (236) and Houston (197). Verify current restrictions and conditions below that category.
- The CSV identifies individual guide links. Use strict greater-than for published maxima on Clear Creek, South Llano and San Antonio at Goliad. Preserve warnings below those outer limits. The South Llano figure is river-wide. Housatonic extreme caution, the Bastrop El Camino warning, Idaho Landslide Rapid skill change and Wisconsin guide estimates are conservative app decisions. They do not declare legal closures. No extension of the Great Barrington warning to a different gauge.
- One low changed. The [Janesville trip report](https://www.wisconsinrivertrips.com/segments/rock-river/janesville) records an expert-level 2,350 cfs outing. At Afton use the author's estimated 1,200 cfs floor and skip above 1,800 cfs for the moderate route. Strong current, rising water and local restrictions remain reasons to stop earlier.
- Neither an ideal range nor an automatic recommendation follows from any new high. Retain minimum-only scoring, the 74 cap and independent weather, access, rapid-rise and skill checks. The sensitivity sweep holds separate stages below their stops to isolate the primary curve. Tests exercise every new limit, each contributing station, missing histories and recent crests.

## Flood-stage screen

1. Match the primary USGS ID to the [NOAA gauge report](https://water.noaa.gov/resources/downloads/reports/nwps_all_gauges_report.csv) and NWPS station metadata. Of 191 keys, 163 matched the network and 147 had positive flood stages. Require the active station, observed HG stage in feet and identical minor flood stage in both records. The station page is linked for each accepted NOAA stop.
2. Compare NWPS observed stage with [USGS continuous observations](https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous) at identical timestamps in the 21 December 22:00 to 22 December 13:40 UTC request window. Require one usable USGS 00065 series, recent three-hour history with gaps no larger than an hour, and at least four matches with 95% agreement within 0.011 ft. The CSV gives matched/paired counts. 133 station keys passed. This check detects obvious sensor, reference and unit mismatches. It cannot guarantee continuing datum equivalence.
3. For flood-only use, require a reviewed same-river primary station within approximately five straight-line miles of either access. This is a conservative screening choice, not a hydrologic rule. Defer uncertain branches, missing concurrent discharge series and distant matches. More specific paddling and park guidance takes priority. Never convert discharge to stage or transplant a downstream warning.
4. A secondary stage check requires independent USGS history and an aligned, current primary flow. A measured stop at any required station takes priority over missing evidence elsewhere. After high water require three hours below the threshold. The app withholds clearance on missing or stale histories and rejects pre-change cached results. A primary stage threshold uses the normal live gauge checks. Flood stage is an emergency backstop. Dangerous paddling, loss of access and local closures can occur far earlier.
