import type { WinterNotice } from '@paddletoday/api-contract';

// Reviewed endpoint matches. Distances in the audit are approximate.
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
};

// Add only dated, sourced obstructions. Remove or end a closure when reopened.
export const winterNotices: readonly WinterNotice[] = [];

