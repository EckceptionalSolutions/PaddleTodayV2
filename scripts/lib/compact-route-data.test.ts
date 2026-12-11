import { describe, expect, it } from 'vitest';
import { compactStateRouteModule } from './compact-route-data';

function render(routes: object[]) {
  return compactStateRouteModule(`export const routes = ${JSON.stringify(routes, null, 2)};\n`);
}

describe('state route module generation', () => {
  it('emits fresh copies of repeated references and preserves irregular seasons', () => {
    const source = { label: 'Park guide', url: '/park' };
    const gauge = { id: 'usgs-123', kind: 'direct', metric: 'discharge_cfs' };
    const routes = [[3, 4, 5], [4, 6, 8], [10, 11, 12]].map(seasonMonths => ({
      profile: { seasonMonths, thresholdSource: source }, sourceLinks: [source], gaugeSource: gauge,
    }));
    const module = render(routes);
    expect(module.match(/\.\.\.routeSources\[/g)).toHaveLength(6);
    expect(module.match(/\.\.\.routeGauges\[/g)).toHaveLength(3);
    expect(module).toContain('monthsInRange(3, 5)');
    expect(module).toContain('monthsInRange(10, 12)');
    expect(module).toContain(JSON.stringify(routes[1].profile.seasonMonths, null, 2).replaceAll('\n', '\n      '));
  });

  it('keeps conflicting source labels and gauge descriptions local', () => {
    const row = (url: string) => ({
      sourceLinks: [{ label: 'Park guide', url }],
      gaugeSource: { id: 'usgs-123', kind: 'direct', metric: 'discharge_cfs', detailUrl: url },
    });
    const rows = [row('/upper'), row('/upper'), row('/upper'), row('/lower')];
    expect(render(rows)).toBe(`export const routes = ${JSON.stringify(rows, null, 2)};\n`);
  });
});
