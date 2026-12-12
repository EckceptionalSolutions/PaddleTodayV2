import { expect, it } from 'vitest';
import { riverOutfitterReviews } from './river-outfitters';
import { getRiverBySlug } from '../lib/rivers';

const arrival = 'wisconsin-river-blue-river-boscobel';
const departure = 'wisconsin-river-boscobel-bridgeport';

it.each([arrival, departure])('describes the Boscobel pass on %s', slug => {
  const trip = getRiverBySlug(slug)!;
  const { permits, shuttle } = trip.logistics;
  expect(permits).toMatch(/Boscobel.*daily or seasonal launch pass/i);
  expect(permits).toMatch(/launch.*retriev/i);
  expect(permits).toMatch(/dashboard.*mirror/i);
  expect(permits).toMatch(/designated/i);
  expect(trip.sourceLinks.some(link => link.url.startsWith('https://boscobelwisconsin.com/') && link.url.endsWith('#page=14'))).toBe(true);
  if (slug === arrival) expect(shuttle).toMatch(/Port Andrew/);
  else expect(shuttle).toMatch(/Highway 18/);
});

it('limits private driver shuttles to the documented Boscobel corridor', () => {
  const review = riverOutfitterReviews['wisconsin-river'];
  if (!('outfitters' in review)) throw new Error('Missing lower Wisconsin service review');
  const operator = review.outfitters.find(entry => entry.url === 'https://canoe-camping.com/transport-service/')!;
  expect(operator.service).toMatch(/drivers only/i);
  expect(operator.service).toMatch(/own boats and gear/i);
  expect(operator.service).toMatch(/Saturday mornings in July and August/i);
  expect(operator.service).toMatch(/confirm/i);
  expect(operator.routes).toEqual([departure]);
});

it('keeps live Danbury conditions out of permanent trip notes', () => {
  const trip = getRiverBySlug('st-croix-river-riverside-thayers')!;
  expect(trip.logistics.summary).not.toMatch(/currently low|missing SC3/i);
  expect(trip.logistics.summary).toContain('Danbury');
});
