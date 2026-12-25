# Shepherdstown to Dargan Bend GPX review, 2026-12-25

The old six-point file downloaded successfully. Its 5.83-mile track crossed land, missed the Antietam Creek confluence and stopped in the river about 160 m from the ramp. Replace saved copies.

The [reach guide](https://southmountainadventures.com/kayak-trips/potomac-river/) describes two consecutive floats of about 3.5 and 4.5 miles. The [National Park Service](https://www.nps.gov/places/dargan-bend-boat-ramp.htm) identifies the take-out on the Maryland side. The [Canal Trust](https://www.canaltrust.org/pyv/dargan-bend-boat-ramp/) locates the ramp at 39.3638716, -77.7408079. No mandatory carry was identified within this reach. Stop before the downstream Dam 3 and Needles section. This is a planning line without field verification.

## Reproducing the review

1. Query [NHD flowlines](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6) in WGS84 for Potomac River within the envelope (-77.82, 39.35, -77.71, 39.45). Join the directed flowlines and clip between the nearest points to the Princess Street launch and the old river station (39.364598, -77.742416). The route file records the 20 contributing permanent identifiers in order.
2. Connect the launch and the Maryland ramp to the clipped line. Compare the track and simplified overview with the union of [NHD river areas](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/9) (ftype 460). With local metre scales of 86,100 per degree longitude and 111,050 per degree latitude, the 134-point track measures about 8.08 miles. Both it and the 21-point overview stay within one metre of mapped water throughout. Shorelines and navigable channels vary.
3. Check the default GPX and both old and current access links. Verify the bends in order and the final ramp coordinate. If the trace is disputed, hold the route geometry and GPX pending review. Do not reinstate the shortcut.
