import { expect, it } from 'vitest';
import fixture from '../../../../tests/mobile-web/fixtures/route-detail.json';
import { routeCampingLabel } from './route-camping';

it('distinguishes unlisted, unknown and restricted camping without expanding a local rule', () => {
  const logistics = { ...fixture.result.river.logistics, campingClassification: 'none' as const };
  expect(routeCampingLabel(logistics)).toBe('None listed');
  expect(routeCampingLabel()).toBe('Check locally');
  expect(routeCampingLabel({ ...logistics, campingClassification: 'unknown' })).toBe('Check locally');
  const camping = 'Overnight camping is prohibited at the launch.';
  expect(routeCampingLabel({ ...logistics, camping })).toBe('Check restrictions');
  expect(routeCampingLabel({ ...logistics, camping, campingClassification: 'nearby_basecamp' })).toBe('Check nearby sites');
});
