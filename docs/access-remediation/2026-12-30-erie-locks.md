# Erie Canal and Mohawk River track review, December 30, 2026

A successful Fultonville to Amsterdam download crossed two dams. The track followed the mapped flow of the river and missed the lock entrances. The [Canalway water trail guide](https://eriecanalway.org/application/files/9816/6611/7503/5_WTGuide2E_Erie_LittleFalls-to-Albany_p172-213.pdf#page=17) distinguishes the lock approaches from the movable dams.

## Scope and method

On revision 79c1572e3, enumerate the 31 public routes with IDs starting with `erie-canal-` or `mohawk-river-`. Use `availableGpxSegments` and `gpxSegment` to reproduce the 320 offered pairs. The 70 points downloaded from the published Fultonville link matched the local trace. Use the delivered lines, including all segments between points, for the intersection test.

Project the lines and [USGS NHD Line](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/2) and [Area](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/9) features to UTM 18N. Intersect each track with dam/weir features (FTYPE 343) without buffering. Measure the shortest distance from the track to the nearer mapped gate (FTYPE 369) at each [state lock location](https://data.ny.gov/en/Recreation/Canal-System-Locks/ta83-js48). See the [USGS feature definitions](https://www.usgs.gov/ngp-standards-and-specifications/national-hydrography-dataset-nhd-data-dictionary-feature-domains). A hydrography line alone cannot establish a navigable passage.

| Trip | Dam identifiers | Closest gate, meters | Pairs intersecting a dam / available |
| --- | --- | ---: | ---: |
| Lyons to Seneca County Line | E26 F08690F1-29AE-45FF-A18E-3F8EB2ABF667 | 31 | 3 / 6 |
| St. Johnsville to Canajoharie | E15 53545807, E14 53545819 | 45, 117 | 21 / 28 |
| Canajoharie to Fultonville | E13 53545815 | 69 | 9 / 14 |
| Fultonville to Amsterdam | E12 167262239, E11 53539361 | 47, 79 | 12 / 14 |
| Amsterdam to Rotterdam Junction | E10 53539411 | 65 | 9 / 14 |
| Rotterdam Junction to Freeman’s Bridge | E8 145529121 | 64 | 10 / 21 |
| Freeman’s Bridge to Lock 7 Park | E7 145529119 | 101 | 1 / 1 |

The E7 track continues about 1.7 km beyond the intersection and doubles back. Clipping it upstream leaves a gap of over 250 m to the landing. At [E26](https://eriecanalway.org/application/files/3415/5535/4052/3_WTGuide_Erie_RochestertoSyracuse_p80-127.pdf#page=36), the old line misses both gates and provides no verified carry.

Two further trips had only straight lines between landmarks. Lock E7 to Waterford used five points with a longest step of 5.83 km. Four of ten selections intersect feature 53539489 near Crescent. The [Waterford Flight](https://eriecanalway.org/application/files/9816/6611/7503/5_WTGuide2E_Erie_LittleFalls-to-Albany_p172-213.pdf#page=40) used six points for 15 selections. The line between E6 and E3 passes about 190 m from the E5 reference and 292 m from E4.

## Publication

Withhold all nine outlines and the 123 selections that use them. Of these, 65 cross the seven routes’ dam features above. The remaining selections depend on the same unverified approaches or straight lines. Keep the guides, cautions and access information. Replace the public assets with empty review records. Reject old links and cached lines, including earlier GPX URL versions.

A mapped barrier requires interpretation. At Middleport, the two short lines at 43.21886, -78.44830 coincide with [Guard Gate 16](https://www.waterwayguide.com/bridge/3-1397/guard-gate-16-middleport). Leave that track unchanged. The screen does not certify passage on the 22 other trips.

To restore a trip, verify the whole channel between the actual public landings against [Canal Corporation navigation information](https://www.canals.ny.gov/Navigation-Information) and current local sources. Check both sides of each lock, any required legal exit, carry and re-entry, and every offered access pair. A facility point cannot supply the missing path.
