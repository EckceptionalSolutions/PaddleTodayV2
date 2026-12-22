import { describe, expect, it } from 'vitest';
import { floridaIchetuckneeRoutes } from './florida-ichetucknee';
import { rivers } from '../rivers';
import { auditRouteSafety } from '../../lib/route-safety-audit';

describe('Florida Ichetucknee scored starter', () => {
  it('registers the documented three-mile spring-run itinerary', () => {
    expect(floridaIchetuckneeRoutes).toHaveLength(3);
    expect(floridaIchetuckneeRoutes.every(route => route.scoreEligibility === 'scored')).toBe(true);
    expect(floridaIchetuckneeRoutes.every(route => route.gaugeSource.siteId === '02322700' && route.gaugeSource.metric === 'discharge_cfs' && route.gaugeSource.kind === 'direct')).toBe(true);
    expect(floridaIchetuckneeRoutes.every(route => rivers.some(candidate => candidate.slug === route.slug))).toBe(true);
    expect(auditRouteSafety(floridaIchetuckneeRoutes)).toEqual([]);
  });

  it('distinguishes the rental return from private shuttle access', () => {
    const [full, , last] = floridaIchetuckneeRoutes;
    expect(full.logistics?.shuttle).toMatch(/South Entrance.*North launch.*Last Takeout.*tram/);
    const caveats = full.logistics?.accessCaveats?.join(' ');
    expect(caveats).toMatch(/1:30 p.m.*4 p.m.*100 boats/);
    expect(caveats).toMatch(/own boat.*Dampier.*staff confirm.*ticket/);
    expect(last.logistics?.shuttle).toContain('returns to Dampier');
  });

  it('keeps historical score inputs separate from the updated long-term flow rule', () => {
    for (const river of floridaIchetuckneeRoutes) {
      expect(river.profile).toMatchObject({ tooLow: 246, idealMin: 343 });
      expect(river.profile.thresholdSource?.label).toContain('Historical');
      expect(river.profile.confidenceNotes).toContain('Neither the historical values');
      const current = river.evidenceNotes.find(note => note.label === 'Water management');
      expect(current?.value).toContain('346 cfs long-term median');
      expect(current?.sourceUrl).toContain('floridadep.gov/');
      expect(river.sourceLinks.some(link => link.url === current?.sourceUrl)).toBe(true);
    }
  });
});
