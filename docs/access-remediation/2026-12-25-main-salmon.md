# Main Salmon from Corn Creek to Vinegar Creek and Carey Creek

Reviewed 2026-12-25 after checking the published planning page and map. The former named fallback had 44 disconnected pieces. The map chose one short reach near Mackay Bar, starting about 40 miles from Corn Creek in a straight line. The four-point overview measured 2.87 miles. No access pair qualified for a GPX.

## Access and continuity

- The [Forest Service permit page](https://www.recreation.gov/permits/234622) describes the free-flowing wilderness reach. The [Whitewater Guidebook](https://www.whitewaterguidebook.com/idaho/main-salmon-river/) places Corn Creek at mile 0, Vinegar Creek at 79 and Carey Creek at 82. Vinegar Creek Rapid is between the two take-outs. [American Whitewater](https://www.americanwhitewater.org/content/River/view/river-detail/612/main) also identifies both ramps.
- Confirmed the existing coordinates against [Corn Creek](https://www.riverbrain.com/accesses/354), [Vinegar Creek](https://www.riverbrain.com/accesses/379) and [Carey Creek](https://www.riverbrain.com/accesses/380). Preserve the published access IDs. The route page defaults to Vinegar Creek. The full corridor extends through Carey Creek.
- The reach guides describe a continuous float. No mandatory portage was identified for this reach. Retain the planning-only classification and whitewater warnings. This is a desktop review. Actual channels, obstructions, rapid lines and scouting or carrying decisions depend on conditions.

## Geometry check

1. Query [USGS NHD flowlines](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6) for Salmon River in the WGS84 envelope (-115.975, 45.30, -114.65, 45.62). Merge the 244 features in flow direction and clip the resulting simple line to the ramp projections at Corn Creek and Carey Creek. The route file lists the 224 contributing permanent identifiers in order.
2. Keep shore waypoints separate. All three ramp anchors project within 192 feet of the line, in the same order as the guide. The mapped centerline measures about 77.65 miles to Vinegar Creek and 80.39 miles to Carey Creek using local scales of 78,250 and 111,150 metres per degree of longitude and latitude. The planner uses the guide’s approximate river miles.
3. Compare the 1,607-point trace and 621-point overview against the union of [NHD river areas](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/9) with ftype 460. Both lines stay within mapped water. Check that the Vinegar Creek export stops before the additional leg and that the onward export starts at the same point.

If a landing or transfer is disputed, hold the geometry and GPX for review. Keep the obsolete fragment out of the maps.
