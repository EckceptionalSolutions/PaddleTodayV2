import { describe, expect, it } from 'vitest';
import { compactWinterWarning, exploreWarning } from './caution';

describe('Explore cautions', () => {
  it('distinguishes possible ice from a report and retains the low and unknown water temperature', () => {
    const text = 'Possible ice. Check the channel and both access points before launch. Freezing air during the trip. Forecast low 31°F. Current water temperature unknown.';
    expect(compactWinterWarning(text)).toBe('Possible ice · Freezing air · Low 31°F · Water temp unknown');
    expect(compactWinterWarning(text.replace('Possible ice.', 'Ice reported at the gauge.'))).toContain('Ice reported at gauge');
  });

  it('preserves closures, stale evidence, unrecognized hazards and data notices', () => {
    const reason = 'Official closure at East Landing. Ice blocks the channel. Last measured 32°F on 2026-12-20.';
    const warning = exploreWarning({ winter: { reason }, liveData: { overall: 'degraded', summary: 'Check source' } });
    expect(warning).toBe('Check source · ' + reason);
  });

  it('keeps an unavailable call explanation even when the live feed is current', () => {
    const route = { liveData: { overall: 'live' as const, summary: 'Live' } };
    expect(exploreWarning(route, 'Verify source coverage.')).toBe('Verify source coverage.');
    expect(exploreWarning({ liveData: { overall: 'degraded', summary: 'Check source' } }, 'Check source')).toBe('Check source');
  });

  it('retains severe cold, measured temperature and immersion protection', () => {
    const text = 'Severe cold-water exposure · 31.5°F. A capsize can cause cold shock. Wear immersion protection appropriate for the water.';
    expect(compactWinterWarning(text)).toBe('Severe cold · Water 31.5°F · Cold shock risk. Wear immersion protection.');
  });
});
