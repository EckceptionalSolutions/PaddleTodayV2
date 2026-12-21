# Scored route threshold sources, December 21, 2026

[Route research log](threshold-sources-2026-12-21.csv) · [First five corrections](https://github.com/EckceptionalSolutions/PaddleTodayV2/pull/420)

## Coverage

The original public list came from `listScoredRivers()` at `6013878a0`. The follow-up uses `e079b9bb6` with these citation edits. The counts cover `tooLow` and `tooHigh` in the scoring profiles. Separate stage checks, ideal bands, forecast warnings and planning-only routes are outside those fields.

| Measure | Original | Follow-up |
| --- | ---: | ---: |
| Public scored routes | 1,417 | 1,416 |
| Low values found in linked text with compatible units | 1,284 | 1,328 |
| High values found in linked text with compatible units | 815 | 859 |
| Both values found among 990 routes with both configured | 772 | 818 |
| No upper value in profile | 427 | 426 |
| At least one configured value needs review | 228 | 180 |

A match means a number appeared in the route’s linked level guidance, threshold label or relevant source title. The screen normalized thousands separators, decimal values and ranges. It excluded the known unit conflicts. A number can describe an observation, flood level or estimate. Only selected claims received manual checks against the original publications. The totals measure documentation and do not certify that an external publisher recommends any route at a given flow.

A matching value found only on a different route with the same primary URL, station, unit and threshold side is marked **Other route**. Both that category and **Review** count as gaps. There are 88 low and 131 high gaps, with 39 routes in both groups. No high set is counted separately. The earlier PR corrected three Coosa gauge selections and the Turners Falls scoring model. It moved West Branch DuPage to planning because the reported trip began at the take-out.

## Research scope and limits

After the five corrections, 223 routes had configured evidence gaps and 426 had no upper value. Nine appeared in both groups, leaving 640 distinct routes. The CSV records the original reference, additional URLs attempted, review result and source leads. The automated pass tried 653 distinct public URLs. It extracted at least 500 characters from 538. A readable page can still be incomplete or outdated. Additional targeted searches and station checks are recorded separately in the findings. Unresolved rows indicate that this review did not confirm an applicable source.

American Whitewater gauge data supplied both bounds on the same station and unit for 79 routes, including 50 without a configured high value. The CSV records the range as a lead. Check the actual section, grade, gauge, applicability to a recreational group and any stricter local rules before use. MOHERP estimates have a separate classification. Do not treat a measured trip, a normal seasonal range, a release schedule or a flood stage as a recommended paddling window.

## Findings to prioritize

- **Buffalo River, 13 routes.** [National Park Service paddling guidance](https://www.nps.gov/buff/planyourvisit/paddling.htm) identifies unsafe flows above 1,600 cfs at Ponca, 2,000 cfs at Pruitt and 8,000 cfs at Grinder’s Ferry. [USGS locates the St. Joe station on Highway 65](https://water.usgs.gov/nwc/NWC/sw/man/S07056000.html). The profiles remain minimum-only. Seven already had a linked warning and six now have a direct citation. The warnings do not automatically stop a high-water score. Check every applicable station on longer itineraries.
- **Housatonic River.** The [Berkshire guide](https://hvatoday.org/wp-content/uploads/2023/09/PaddleGuideBerkshire_2023UPDATES.pdf) warns at 1,000 cfs at Great Barrington. Three routes use that station. Keep the warning separate from Ashley Falls and Lenoxdale.
- **Minnesota.** The [DNR station ratings](https://maps.dnr.state.mn.us/pat/river_levels/lib/river_level_sites.json) confirm nine profiles against the station, variable and low and very high bands. Pine City’s very high category begins at 6.3 ft. Snake River scoring still checks the 2.3 ft floor only.
- **Suwannee.** The [district’s White Springs guidance](https://www.mysuwanneeriver.com/64/Boating-Canoeing) supports the 50 and 64 ft reference bands. Retain the stricter above-62 ft trip advice and local flood controls.
- **Quaboag.** [USACE West Brimfield](https://reservoircontrol.usace.army.mil/nae_ords/cwmsweb/cwms_realtime.projectpage?gagecode=WBF) identifies warning and flood flows of 1,250 and 1,840 cfs. The separate low-water source does not cover flooding.
- **Village Creek.** [Independent Kountze stage checks](../operations/village-creek.md) cover eight routes with no upper discharge value. Do not convert the stage guard to cfs.

The citation follow-up changes notes and source links on 67 routes. All gauge selections and scoring profiles are unchanged from the first correction PR. The additional Village Creek work merged independently in [#421](https://github.com/EckceptionalSolutions/PaddleTodayV2/pull/421).
