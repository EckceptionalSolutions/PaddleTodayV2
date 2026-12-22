// Some official water trails cross lake chains where the shortest connected
// NHD path is not the published paddling route. These authoritative access
// points keep the network trace on the documented corridor.
export const officialNetworkWaypoints: Record<string, Array<{ latitude: number; longitude: number }>> = {
  // NHD main-channel vertices checked against imagery. Avoid dry side
  // channels above the Applegate and across the island at the confluence.
  'rogue-river-schroeder-whitehorse': [
    { latitude: 42.431796, longitude: -123.432949 },
    { latitude: 42.429653, longitude: -123.449952 },
  ],
  'rice-creek-peltier-to-long-lake': [
    { latitude: 45.1637486, longitude: -93.1154357 }, // Aqua Lane, after the northern lake chain.
  ],
  'crystal-river-marble-redstone': [
    { latitude: 39.0997096, longitude: -107.261717 }, // Bogan Flats Campground / mid-reach anchor.
  ],
  'black-creek-old-highway-49-fairley': [
    { latitude: 30.99424, longitude: -89.05088 }, // Janice Landing public Forest Service access.
    { latitude: 30.96858, longitude: -89.00513 }, // Cypress Creek Landing public Forest Service access.
  ],
};
