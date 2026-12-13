import { describe, expect, it } from 'vitest';
import { needsFlowRefresh } from './offline-flow-review';

describe('downloads made before a launch gauge or upper boundary changed', () => {
  const slug = 'chattahoochee-river-jones-bridge-chattahoochee-river-park';
  const zone = 'chattahoochee-river::usgs:02335000:discharge_cfs:two-sided:800:3000:500:4000:medium::::3,4,5:recommended-max-v1';

  it('does not use a recent timestamp or a matching gauge alone as evidence', () => {
    expect(needsFlowRefresh(slug, undefined)).toBe(true);
    expect(needsFlowRefresh(slug, zone.split(':recommended-max')[0])).toBe(true);
    expect(needsFlowRefresh(slug, zone.replace('02335000', '02334653'))).toBe(true);
    expect(needsFlowRefresh(slug, zone)).toBe(false);
  });

  it('leaves unrelated historical packets available', () => {
    expect(needsFlowRefresh('chattahoochee-river-columbus-whitewater-park', undefined)).toBe(false);
    expect(needsFlowRefresh('another-river', undefined)).toBe(false);
  });
});
