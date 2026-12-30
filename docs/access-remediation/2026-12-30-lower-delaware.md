# Lower Delaware tracks, 30 December 2026

A successful GPX download for Firemen's Eddy to Washington Crossing went upstream first and returned by a different waterway. The old line measured 7.5 miles for a trip between river miles 146.8 and 141.8. Discard old files for the four trips below.

## Replaced

| Trip | Old track outside mapped river by more than 30 m | New channel | Largest USGS step | Distance from first and last track points to access references |
| --- | ---: | ---: | ---: | ---: |
| Bull's Island to Lambertville | 4.24 km | 6.89 mi | 734 m | 76 m and 154 m |
| Firemen's Eddy to Washington Crossing | 9.44 km | 5.17 mi | 259 m | 100 m and 112 m |

The [NPS table](https://www.nps.gov/lode/planyourvisit/motorboating.htm) places these accesses at miles 155.2, 148.6, 146.8 and 141.8. Keep the published river-mile estimates. The [NJDEP map](https://dep.nj.gov/wp-content/uploads/parksandforests/bullsisland-area.pdf) distinguishes the river launch below Lumberville wing dam from the canal launch. Finish at the New Jersey Lambertville ramp above the next wing dam. The second trip starts below that dam and ends before Scudders. No required mid-trip portage was identified on either replacement in the [water trail guide](https://www.nj.gov/drbc/library/documents/watertrailguide_2.pdf).

To reproduce, use the ordered permanent identifiers in each route file with [USGS NHD Flowline](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6). Select Delaware River by exact name and follow digitized downstream direction through identical end and start nodes. Project to UTM zone 18N and clip at the nearest points to the [NJDEP](https://nj.gov/dep/fgw/pdf/delacces.pdf) and NPS access references. Both rounded polylines, including every segment between vertices, are fully within [NHD Area](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/9) river polygons (FTYPE 460) without buffering. No straight cross-bank joins were added. The 154 m offset at Lambertville is across the mapped river to within about 1.4 m of the facility reference. The Bull's Island trip alone gets a 505 ft endpoint limit. These are generalized midriver lines. Verify bank approaches, carries, hazards and current access separately.

## Withheld

- Lambertville to Firemen's Eddy doubled back and measured 5.09 miles on a 1.8-mile trip. A centerline through the wing dam cannot verify a passage or carry. See the [local paddling club's description](https://www.lehighvalleycanoeclub.org/content.aspx?club_id=729461&module_id=567398&page_id=22).
- Firemen's Eddy to Trenton already lacked a working track. Remove its incomplete outline as well. The previous geometry reported a 6,769 ft endpoint gap. Scudders, the Falls at Trenton and the tidal landing still require verification.

The other five downloadable New Jersey Delaware routes were checked against the river polygons. None had segments more than 10 m outside the mapped river. This check alone does not verify passage.
