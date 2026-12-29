# Minnesota River water trail from Morton to Buessman Bridge

On a43584b65 the Highway 4 to Harkin Store GPX returned HTTP 200, but its
615 points included former bends outside the mapped paddling trail. The
same fallback to USGS named river lines affected the adjoining trips.
Their endpoints were close to the accesses, so endpoint checks passed.

| Trip | Previous GPX miles | DNR line miles | Published planning miles |
| --- | ---: | ---: | ---: |
| Morton to Highway 4 | 27.67 | 26.42 | 26.3 |
| Highway 4 to Harkin Store | 14.61 | 11.36 | 11.3 |
| Harkin Store to Buessman Bridge | 9.73 | 8.97 | 9.0 |

## Reproduce the review

1. Query the [Minnesota DNR State Water Trails layer](https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_dnr/trans_water_trails_minnesota/FeatureServer/0)
   with the WGS84 envelope -95.01,44.31,-94.45,44.55 and return the
   Minnesota River paths in WGS84. The two contiguous features on the
   review date had object IDs 48 and 44.
2. Project the lines and existing access coordinates into WGS84 / UTM zone 15N
   (EPSG 32615). Join coincident line ends and trim
   each trip downstream between the projections of its two terminal
   accesses. Keep the intervening DNR vertices and round WGS84 coordinates
   to seven decimal places. No straight connectors to parking or inferred
   land carries were added. Access markers are up to 61 m from the line.
3. Compare the entire line with [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer)
   and [DNR Map 4](https://files.dnr.state.mn.us/maps/canoe_routes/minnesota4.pdf).
   The older exports included bypassed bends near Franklin, downstream of
   Highway 4 and before Buessman Bridge. The next trip to Riverside tracked
   the state trail within about 23 m at the old vertices and was left alone.
4. Verify the default GPX and all twelve ordered pairs, including the ten
   from Morton through Franklin, Mack Lake, Kettner and Highway 4. Serve new
   export URLs and refresh old links. Preserve the existing trail distances
   and facility IDs. DNR river-mile references and computed line lengths
   can differ.

These are generalized planning lines. Map 4 flags a potentially impassable
logjam near river mile 184 on the Morton trip. It does not document a fixed
portage there. Retain the warning, check for obstructions before departure
and do not infer access to private shores from the track.
