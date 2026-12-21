// NWS stage thresholds are NAVD88 elevations. The USGS feed is parameter 00065
// at the station's own zero. Convert only for a comparison at that same station.
// Checked 2026-12-20 against the NWS vertical datum tables and SRWMD levels.
export const suwanneeStages = {
  ellaville: { siteId: '02319500', name: 'Ellaville', nws: 'ellf1', offset: 26.50, action: 49, stop: 50 },
  dowling: { siteId: '02319800', name: 'Dowling Park', nws: 'douf1', offset: -0.68, action: 43, stop: 47 },
  luraville: { siteId: '02320000', name: 'Luraville', nws: 'lurf1', offset: -0.67, action: 34, stop: 35 },
  branford: { siteId: '02320500', name: 'Branford', nws: 'bfdf1', offset: 4.06, action: 22, stop: 25 },
};

type Station = keyof typeof suwanneeStages;
type Leg = [start: string, end: string, ...stations: Station[]];
// Deliberately opt in individual itinerary pairs, including the four composites
// that share the Outpost-to-state-park overnight conflict.
const legs: Record<string, Leg> = {
  'white-springs-outpost': ['wayside', 'spirit'],
  'wayside-woods-ferry': ['wayside', 'woods'],
  'woods-ferry-spirit': ['woods', 'spirit'],
  'spirit-suwannee-state-park': ['spirit', 'park', 'ellaville'],
  'suwannee-state-park-dowling-park': ['park', 'dowling', 'ellaville', 'dowling'],
  'dowling-lafayette-blue': ['dowling', 'blue', 'dowling', 'luraville'],
  'lafayette-blue-peacock-slough': ['blue', 'peacock', 'luraville'],
  'peacock-slough-adams-tract': ['peacock', 'adams', 'luraville', 'branford'],
  'spirit-dowling-park': ['spirit', 'dowling', 'ellaville', 'dowling'],
  'spirit-lafayette-blue': ['spirit', 'blue', 'ellaville', 'dowling', 'luraville'],
  'spirit-adams-tract': ['spirit', 'adams', 'ellaville', 'dowling', 'luraville', 'branford'],
  'state-park-lafayette-blue': ['park', 'blue', 'ellaville', 'dowling', 'luraville'],
  'state-park-adams-tract': ['park', 'adams', 'ellaville', 'dowling', 'luraville', 'branford'],
  'dowling-peacock-slough': ['dowling', 'peacock', 'dowling', 'luraville'],
  'dowling-adams-tract': ['dowling', 'adams', 'dowling', 'luraville', 'branford'],
};

const camp = (key: string) => ['woods', 'dowling', 'peacock', 'adams'].includes(key);
export function suwanneeLeg(slug?: string) {
  const prefix = 'suwannee-river-';
  if (!slug?.startsWith(prefix)) return;
  const key = slug.slice(prefix.length);
  if (!Object.hasOwn(legs, key)) return;
  const [start, end, ...stations] = legs[key];
  return { start, end, fromCamp: camp(start), toCamp: camp(end),
    overnightConflict: start === 'spirit',
    stations: stations.map(station => suwanneeStages[station]),
    warning: key === 'white-springs-outpost'
      ? 'Reserve Woods Ferry separately. No guest vehicle access at camp. Check the river and weather again before day two.'
      : start === 'spirit'
      ? 'Holton Creek River Camp and the Suwannee River State Park campground are closed. Confirm a legal overnight plan.' + (camp(end) ? ' No guest vehicle access at camp.' : '')
      : 'River camps have no guest vehicle access. Confirm camp space and a separate road shuttle before launch.',
  };
}

export interface StageSample {
  siteId: string;
  value: number;
  observedAt: string;
}
