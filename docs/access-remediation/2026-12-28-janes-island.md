# Janes Island water trails, December 28, 2026

A production check of the Black Trail returned HTTP 200 and a seven-point polygon. Its western leg crossed the beach into Tangier Sound. The other six exports used the same type of coarse placeholder. Remove these coordinates from both the route definitions and the geometry generator.

## Evidence

Use the [Maryland DNR trail guide and map](https://dnr.maryland.gov/publiclands/Documents/Janes-Island-Water-Trail-Map.pdf) for trail identity, channel sequence, direction, trail junctions and the designated soft launch. The launch at 38.00993, -75.84822 agrees with the guide. All seven trips return there. The guide shows no required carry on these itineraries. The Yellow Trail dock is a turnaround, with no beach walk included.

Compare the mapped corridors with the [USGS NHD flowlines](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6), [water areas](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/9), [waterbodies](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/12) and [aerial imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer). The federal network omits some marsh channels. Trace the visible bends and check the full paths, including the marina breakwater opening, channel forks, Rock Hole outlet, outer beaches and return canal. NHD identifiers in the route assets identify nearby flowlines used for comparison. The open-water portions are approximate.

| Trail | DNR miles | Mapped miles | Route check |
| --- | ---: | ---: | --- |
| Short | 1.25 | 1.6 | First marked creek north of Ward Creek, then retrace |
| Yellow | 2.5 | 2.8 | Ward Creek to the Flatcap Basin island dock, then retrace |
| Blue | 2.5 | 3.1 | Interior channel to West Creek and Little Annemessex, return north |
| Black | 3.5 | 4.7 | Pass Blue, follow Back Creek to Little Annemessex, return north |
| Red | 4 | 5.1 | Northern marsh junctions to Acre Creek and Big Annemessex, return south |
| Green | 6.25 | 6.5 | Turn toward Rock Hole, round the north shore and return past Acre Creek |
| Brown | 12.5 | 12.8 | Full circuit north via the canal, west along Big Annemessex, south on Tangier Sound, then back via Little Annemessex |

Distances include the return to the marina. Measure the mapped line in UTM zone 18N and retain the park estimates separately. The route pages warn paddlers to replace earlier GPX files and verify signs and tide with the park. This is a desktop review. It cannot confirm water depth, the current position of signs, a safe crossing or whether a channel is open today. In particular, check shallow West Creek and the shifting entrance near Rock Hole.

## Regression checks

- Require one launch and one return per route. Punctuation differences once created a second copy of the return, including a spurious return-to-return choice. Preserve the former full-trip URL as an alias.
- Compare the current link, legacy link and default GPX with the full-resolution map. Check a distinct channel point on each trip, closure, distance, and both out-and-back reversals.
- Reject unreviewed geometries and stale offline outlines. Low-zoom discovery maps are simplified. Review the full-resolution route asset when updating a track.
