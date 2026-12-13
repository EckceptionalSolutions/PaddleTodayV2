import type { WinterNotice } from '@paddletoday/api-contract';

// Reviewed endpoint and in-reach matches. Distances in the audit are approximate.
export const reviewedWaterStations: Readonly<Record<string, string>> = {
  'esopus-creek-mount-marion-saugerties': 'usgs-01364500',
  'west-branch-delaware-river-hale-eddy-balls-eddy': 'usgs-01426500',
  'gunpowder-falls-prettyboy-falls-road': 'usgs-01581920',
  'ichetucknee-river-dampiers-south-takeout': 'usgs-02322700',
  'ichetucknee-river-north-launch-south-takeout': 'usgs-02322700',
  'terrapin-creek-cr8-ellisville': 'usgs-02400100',
  'sipsey-fork-county-route-60-highway-33': 'usgs-02450250',
  'wv-elk-webster-springs-clifton-ford': 'usgs-03194700',
  'popple-river-fr-2398-morgan-lake': 'usgs-04063700',
  'popple-river-morgan-lake-highway-101': 'usgs-04063700',
  'north-branch-au-sable-lovells-kelloggs': 'usgs-04135800',
  'salmon-river-altmar-pineville': 'usgs-04250200',
  'turkey-river-elkader-garber': 'usgs-05412500',
  'turkey-river-garber-millville': 'usgs-05412500',
  'turkey-river-motor-mill-garber': 'usgs-05412500',
  'kansas-river-ogden-wamego': 'usgs-06887500',
  'illinois-river-watts-chewey': 'usgs-07195500',
  'san-antonio-river-river-crossing-helton': 'usgs-08181800',
  'rio-grande-county-line-embudo-gauge': 'usgs-08279500',
  'willamette-river-alton-baker-harrisburg': 'usgs-14166000',
  'willamette-river-marshall-island-harrisburg': 'usgs-14166000',

  // In-reach stations reviewed in docs/audits/cold-water-2026-12-11.md.
  'appomattox-river-radcliffe-patton-park': 'usgs-02041650',
  'broad-river-neal-shoals-sandy': 'usgs-02156500',
  'etowah-river-highway136-kelly-bridge': 'usgs-02389150',
  'french-creek-cambridge-springs-conneautee': 'usgs-03021890',
  'south-fork-tenmile-creek-beagle-club-clarksville': 'usgs-03073000',
  'youghiogheny-river-dawson-port-vue': 'usgs-03083500',
  'wv-greenbrier-fort-spring-alderson': 'usgs-03183500',
  'wv-elk-blue-creek-charleston': 'usgs-03197950',
  'floyds-fork-creekside-broad-run-valley': 'usgs-03298000',
  'floyds-fork-creekside-cane-run': 'usgs-03298000',
  'floyds-fork-creekside-cliffside': 'usgs-03298000',
  'floyds-fork-creekside-fisherville': 'usgs-03298000',
  'floyds-fork-creekside-seaton-valley': 'usgs-03298000',
  'floyds-fork-north-beckley-broad-run-valley': 'usgs-03298000',
  'floyds-fork-north-beckley-cane-run': 'usgs-03298000',
  'floyds-fork-north-beckley-cliffside': 'usgs-03298000',
  'floyds-fork-north-beckley-fisherville': 'usgs-03298000',
  'floyds-fork-north-beckley-seaton-valley': 'usgs-03298000',
  'tuckasegee-river-dillsboro-barkers-creek': 'usgs-03510577',
  'fox-river-landing-road-riverside-berlin': 'usgs-04073500',
  'portage-river-north-fisher-three-rivers': 'usgs-04097345',
  'clinton-river-downtown-utica-budd': 'usgs-04161820',
  'cattaraugus-creek-gowanda-sunset-bay': 'usgs-04213500',
  'rice-creek-peltier-to-long-lake': 'usgs-05288580',
  'eau-galle-river-foote-avenue-770th-avenue': 'usgs-05370000',
  'iroquois-river-lairds-landing-newton-fairgrounds': 'usgs-05524500',
  'west-fork-trinity-river-panther-island-handley-ederville': 'usgs-08048000',
  'rio-grande-gravel-pit-rio-grande-village': 'usgs-08375300',
  'colorado-river-corn-lake-redlands': 'usgs-09106485',
  'san-juan-river-among-waters-lions-park': 'usgs-09365000',
  'san-juan-river-among-waters-westland-park': 'usgs-09365000',
  'san-juan-river-vereda-lions-park': 'usgs-09365000',
  'san-juan-river-vereda-westland-park': 'usgs-09365000',
  'truckee-river-usa-parkway-wadsworth': 'usgs-10351600',
  'russian-river-healdsburg-guerneville': 'usgs-11467000',
  'russian-river-mirabel-guerneville': 'usgs-11467000',
  'russian-river-steelhead-guerneville': 'usgs-11467000',
  'russian-river-wohler-guerneville': 'usgs-11467000',
  'skagit-river-copper-howard-miller': 'usgs-12181000',
  'skagit-river-copper-marblemount': 'usgs-12181000',
  'skagit-river-goodell-marblemount': 'usgs-12181000',
  'blackfoot-river-johnsrud-weigh-station': 'usgs-12340000',

  // Individually reviewed banks, access points and trace segments. See docs/audits/cold-water-2026-12-12.md.
  'delaware-river-callicoon-narrowsburg': 'usgs-01427510',
  'delaware-river-port-jervis-milford': 'usgs-01434000',
  'susquehanna-river-pfbc-danville-wrays': 'usgs-01540500',
  'susquehanna-river-pfbc-danville-shikellamy-west': 'usgs-01540500',
  'rappahannock-river-motts-run-old-mill': 'usgs-01668000',
  'wv-cheat-holly-meadows-st-george': 'usgs-03069500',
  'wv-new-thurmond-cunard': 'usgs-03185400',
  'elkhorn-creek-vpa-3-aw-access': 'usgs-03289500',
  'barren-river-tailwater-martinsville': 'usgs-03313000',
  'west-fork-white-river-henderson-ford-paragon': 'usgs-03354000',
  'kalamazoo-river-new-richmond-hacklander': 'usgs-04108660',
  'badger-mill-creek-old-county-pb-highway-69': 'usgs-05435943-stage',
  'cedar-river-cedar-bend-three-rivers': 'usgs-05458300',
  'cedar-river-three-rivers-kohlmann': 'usgs-05458300',
  'lower-mountain-fork-reregulation-dam-us70': 'usgs-07339000',
  'ouachita-river-remmel-whitewater-park': 'usgs-07359002',
  'green-river-flaming-gorge-dam-little-hole': 'usgs-09234500',
  'animas-river-cedar-hill-boyd-park': 'usgs-09364500',
  'russian-river-forestville-guerneville': 'usgs-11467000',

  // Station-centered USGS mainstem review in docs/audits/temperature-network-2026-12-12.md.
  'russell-creek-milltown-russell-creek-road': 'usgs-03307000',
  'russell-creek-hatcher-todd-ford-russell-creek-road': 'usgs-03307000',
  'skagit-river-goodell-howard-miller': 'usgs-12181000',
  'eagle-river-lower-edwards-eagle': 'usgs-394220106431500',
  'west-fork-trinity-river-river-legacy-trammell-crow': 'usgs-08049500',
  'lower-salmon-lucile-hammer-creek': 'usgs-13317000',
};

// Still geographically reviewed, but USGS ended temperature reporting at
// Waverly. Keep discharge and any valid historical water observations.
// See docs/audits/water-observations-2026-12-12.md.
export const discontinuedThermometers: ReadonlySet<string> = new Set(['usgs-05458300']);

// A geographic match alone cannot confirm instrument quality. USGS warns
// about temperature calibration and QA at Berlin. Retain warnings and flow.
// https://waterdata.usgs.gov/usa/nwis/uv?site_no=04073500
export const unverifiedThermometers: ReadonlySet<string> = new Set(['usgs-04073500']);

// Add only dated, sourced obstructions. Remove or end a closure when reopened.
export const winterNotices: readonly WinterNotice[] = [];
