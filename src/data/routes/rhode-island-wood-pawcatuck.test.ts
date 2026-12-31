import { describe, expect, it } from 'vitest';
import { rhodeIslandWoodPawcatuckRoutes } from './rhode-island-wood-pawcatuck';
import { rivers } from '../rivers';
import { auditRouteSafety } from '../../lib/route-safety-audit';

describe('Rhode Island Wood-Pawcatuck starter routes', () => {
  it('keeps the direct-gauge inventory and excludes the four unverified carries from scoring', () => {
    expect(rhodeIslandWoodPawcatuckRoutes).toHaveLength(22);
    const studies = rhodeIslandWoodPawcatuckRoutes.filter(route => route.gaugeSource.siteId === '01118500');
    const blackstone = rhodeIslandWoodPawcatuckRoutes.filter(route => route.gaugeSource.siteId === '01112500');
    expect(studies).toHaveLength(4);
    expect(blackstone).toHaveLength(18);
    for (const route of studies) {
      expect(route.scoreEligibility).toBe('planning');
      expect(rivers.some(r => r.id === route.id)).toBe(false);
      expect(route.safetyProfile?.reviewStatus).toBe('needs_review');
      expect(route.safetyProfile?.safetyNotes[0]).toContain('Dam');
    }
    expect(blackstone.every(route => route.scoreEligibility === 'scored')).toBe(true);
    expect(blackstone.every(route => rivers.some(candidate => candidate.id === route.id))).toBe(true);
    expect(auditRouteSafety(blackstone)).toEqual([]);
  });
});
