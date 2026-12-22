# Alternative paddling guidance, December 22, 2026

The [278 trip decisions](alternate-paddling-limits-2026-12-22.csv) cover the 171 unresolved and 107 flood-only trips from the [previous review](paddling-limits-2026-12-22.csv). All 278 retained their gauge assignments and profiles at e938bb8c2. No lower limit, primary gauge, preferred range or existing flood protection changed.

| Earlier decision | New automatic stop | Manual check | Existing stop corroborated | No new guidance |
| --- | ---: | ---: | ---: | ---: |
| Unresolved | 13 | 4 | 0 | 154 |
| Flood only | 5 | 0 | 1 | 101 |
| Total | 18 | 4 | 1 | 255 |

Two new limits use the primary measurement. Thirteen compare a second station’s discharge, and three use stage in addition to discharge. Four manual checks require trend and local confirmation. One existing flood threshold has explicit canoe guidance at the same level. Thus 255 still lack defensible paddling-specific guidance, and another five gained no new automatic limit.

## Research method

Searched by access and river across 151 gauge groups, with follow-up searches for 33 groups. Screened local operators, state and club guides, incident narratives and the text of NOAA flood impacts. Of 625 links selected for automated text extraction including the Crawfordsville follow-up, 501 were additional to the two previous source lists and 401 of those yielded more than 350 characters. Indexed snippets and incomplete or inaccessible documents limited the search. The CSV separates candidate links from adopted citations. A missing threshold records a gap in the evidence reviewed here.

Require an identifiable trip or hazard on the itinerary, a named measurement and a defensible reason to stop. An operator’s restriction or a guide’s experienced-only band can justify a conservative planning stop for an easier trip. This does not establish a safe range or a legal closure. Do not transfer a number to another gauge, convert units by analogy or infer a maximum from an individual trip, a modeled range or a seasonal peak.

## Decisions

- **Housatonic, 12 trips.** The [Berkshire guide](https://hvatoday.org/wp-content/uploads/2023/09/PaddleGuideBerkshire_2023UPDATES.pdf) names Great Barrington as a regional reference and urges extreme caution from 1,000 cfs. [Fred Garner](https://www.paddleways.com/us/massachusetts/route/housatonic-river-section-a-r609747) and [Brookside](https://www.paddleways.com/us/massachusetts/route/brookside-road-access-r609059) also reference this gauge. Adopt the guide’s inclusive boundary using USGS 01197500. Retain the local Lenoxdale or Ashley Falls reading. Check the separate East Branch caution at Coltsville, wood and dams before launching.
- **San Juan, three trips.** The [New Mexico State Park Division guide, printed page 62](https://static1.squarespace.com/static/5c5b8ca4b10f252423edffa4/t/60a599dda7a01358d9eb4450/1621465582718/New%2BMexico%2BWhitewater.pdf#page=66) flags particular danger above 2,000 cfs on the Navajo Dam to Blanco leg. [Reclamation places Archuleta inside that reach](https://www.usbr.gov/uc/wcao/envprog/pdfs/NavReop-ba.pdf). This historical 1983 guidance warrants a conservative stop at the in-reach gauge, with separate release and diversion checks. For the through trip to Farmington, require Archuleta discharge in addition to Farmington discharge and stage. Do not apply the rule to starts at Blanco or below.
- **Sugar Creek, one trip.** [Friends of Sugar Creek](https://friendsofsugarcreek.org/news-%26-info) links directly to USGS 03339500. Stop this easy trip at 5 ft, where the experienced-only band begins. The older rental reference is on another scale. No correction to NOAA readings was assumed.
- **Milwaukee, one trip.** [Route M-11](https://treasuresofoz.org/catalog/item/13-canoeing-kayaking-routes/42-route-m-11-milwaukee-river-grafton-to-mequon) warns about the opening section from Lime Kiln above 7.5 ft at Cedarburg. The separate Waubedonia trip keeps its 11 ft flood-only rule.
- **James, two trips.** [James River Outfitters](https://jamesriveroutfitters.com/james-river-water-levels-explained/) distinguishes experienced-only water from 7 ft and no rentals above 8 ft at Galena. Adopt 7 ft for the easy Kerr to Cox trip near Galena. Farther upstream, [NOAA at Boaz](https://water.noaa.gov/gauges/JAMM7) warns of canoe danger at the existing 10 ft flood stop. No change in the Boaz boundary.
- **Meramec, four trips.** [NOAA at Sullivan](https://water.noaa.gov/gauges/SLLM7) describes a rental restriction when the river is rising above 6 ft. Sampling gaps reached 195 minutes. Keep this a manual trend check. A six-foot rule for Huzzah Creek is unrelated.

## Verification

Compared the previous and revised scoring code with identical inputs. Tested just below, at and just above each new automatic limit with other measurements clear. Of 54 synthetic cases, 32 went from Verify to Skip and 22 stayed Verify. In a separate replay using USGS readings through 15:30 UTC on December 22, 16 stayed Verify and two stayed Skip. The replay held weather, temperature and trend constant and disabled winter policy to isolate the water rules. These are modeled outcomes.

All 23 changed static pages contained the adopted links and any earlier flood sources. The other 1,401 scored records matched the baseline. The sensitivity suite covered 33,644 scenarios with no invariant failures. Independent checks have separate tests for stale or absent readings, equal values, mixed stops and cached results.
