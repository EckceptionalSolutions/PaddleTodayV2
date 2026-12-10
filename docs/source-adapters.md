# Source Adapter Components

PaddleToday now separates live readings from threshold/range evidence. That matters for Wisconsin because American Whitewater can provide runnable ranges while USGS still provides the live gauge value.

## Adapter Responsibilities

1. **Live gauge adapter**
   - Fetches the current reading and recent samples when the source supports them.
   - Owns freshness expectations and source labels.
   - Current providers: `usgs`, `mn_dnr`.

2. **Threshold source adapter**
   - Identifies where the runnable range came from.
   - Drives summary badges and future source-specific confidence rules.
   - Current providers include `mn_dnr`, `american_whitewater`, `miles_paddled`, `wisconsin_river_trips`, `wisconsin_trail_guide`, `nps`, `local`, and `manual`.

3. **Gauge display adapter**
   - Tells the detail page whether to render a recent-sample chart or a current-reading panel.
   - Supplies provider labels, primary/secondary metric labels, hydrograph support, and interpretation labels.
   - Lives in the API payload at `river.gaugeSource.display`.

4. **Route/access evidence**
   - Still lives in route data through `evidenceNotes`, `sourceLinks`, and trip logistics.
   - This is intentionally separate from gauge scoring so an official route source can be paired with community or AW threshold evidence.

## Wisconsin Pattern

For Wisconsin routes sourced from American Whitewater:

- `gaugeSource.provider`: usually `usgs`
- `gaugeSource.siteId`: the USGS station ID from AW
- `profile.thresholdSource.provider`: `american_whitewater`
- `profile.thresholdSourceStrength`: usually `community` unless the range is agency-published or independently corroborated
- `sourceLinks`: include AW reach/gauge page plus USGS monitoring location and any DNR/county/NPS route/access source

This lets the app show live USGS trend charts while labeling the runnable range as American Whitewater evidence.

Wisconsin River Trips follows the same split when it is the best route-specific range source: USGS remains the live reading source, while `thresholdSource.provider` should be `wisconsin_river_trips`.

Wisconsin Trail Guide follows the same split when its segment PDFs provide the cleanest route-specific minimums or range ladders: USGS remains the live reading source, while `thresholdSource.provider` should be `wisconsin_trail_guide`.

## USGS camera, gauge context, and scoring readers

River cameras use the official USGS NIMS imagery catalog through `/api/rivers/:slug/cameras.json`.
The backend caches the shared catalog for 15 minutes and matches exact USGS gauge IDs; it never infers a camera's coverage of the paddling reach.
Images older than two hours are labeled as older images. During an upstream outage, cached frames retain their original capture times; without a cached catalog, the camera panel stays hidden.
An optional server-side `USGS_API_KEY` increases the upstream request allowance. Camera images do not affect scoring.

Route pages and the mobile More section also load `/api/rivers/:slug/gauge-context.json` near the gauge details.
This uses the modern USGS OGC v1 continuous/latest-daily APIs and Statistics v0 API for observation qualifiers, one-/three-hour gauge changes, water temperature and its 24-hour change, turbidity (parameter 63680), and seasonal flow context where available.
Changes require the same sensor series and a nearby baseline (within 20 minutes for short windows, one hour for temperature's 24-hour window); ice-affected comparisons are withheld.
Seasonal context compares a completed daily mean with approved historical daily-mean quartiles for the same calendar day and series, requiring at least ten historical daily values. It is separate from paddling suitability.
Each measurement retains its observation date; older observations and cached updates are labeled. Shared per-gauge results cache for five minutes, with a bounded 30-minute outage fallback; historical statistics cache for one day.
The supplementary endpoint does not change score generation. The scoring reader in `src/lib/usgs.ts` also uses OGC v1 `continuous`, independently of the detail panel. It keeps the seven-day observation window and 56-point chart, uses the freshest sensor series for each metric (with a stable tie break), and skips non-measurements such as the old `-999999` sentinel. It attributes a 24-hour change only when there is a same-series observation at or up to one hour before the comparison time. The scoring weights and thresholds are unchanged.

**USGS scoring rollout:** Configure `USGS_SNAPSHOT_API_KEY` in GitHub for the Azure scheduled worker and manual snapshot workflow, `USGS_HISTORY_API_KEY` for the independent hourly history capture, and `USGS_API_KEY` in the API App Service for detail context and live fallback. Use dedicated keys or verify the combined hourly allowance. Existing deployments and secrets are not changed by this code until deployed. The scoring reader batches up to three nearby concurrent site loads, shares a five-minute per-site cache, and uses bounded OGC pagination. Before promoting, run a full worker capture against nonproduction snapshot storage with a real key; compare live gauge coverage, `api.waterdata.usgs.gov` request/retry/429 counts, and wall time against the job interval, and check the API serves the verified snapshot revision. A successful single-gauge anonymous request does not establish full-catalog capacity. Never put keys in URLs or commit their values. See [USGS API key and quota guidance](https://api.waterdata.usgs.gov/docs/ogcapi/keys/).
