import { expect, it } from 'vitest';
import { referralSessionCounts } from './referral-sessions';
import { EMBED_REFERRAL_TTL_MS } from '../../src/lib/embed-referrals';

const placements = [{ partner: 'club', slug: 'river' }, { partner: 'camp', slug: 'creek' }];
const tags = { embed_campaign: 'route-embed', embed_partner: 'club', embed_route: 'river', route: 'river', embed_entry: 'route' };
const arrival = { name: 'Route card referral', data: tags, offsetMs: 0 } as const;
const save = { name: 'Toggle favorite', data: { ...tags, label: 'save' }, offsetMs: 0 } as const;
const session = { audience: 'controlled', events: [arrival, save] } as const;
const batch = { complete: true, population: 'controlled', sessions: [session] } as const;
const missing = { external: null, controlled: null };
const one = { referredSessions: 1, sessionsWithNewSave: 1 };
const run = (...events: { name: typeof save.name | typeof arrival.name; data: Record<string, string>; offsetMs: number }[]) => referralSessionCounts(placements, {
  ...batch, sessions: [{ ...session, events }],
}).controlled;

it('deduplicates reloads and repeated saves without collapsing different sessions', () => {
  const repeat = { ...session, events: [arrival, save, arrival, { ...save, data: { ...save.data, label: 'unsave' } }, save] };
  expect(referralSessionCounts(placements, { ...batch, sessions: [repeat, session] })).toEqual({
    external: null, controlled: { referredSessions: 2, sessionsWithNewSave: 2 },
  });
});

it.each([
  { label: 'unsave' }, { label: 'restore' }, { route: 'control' }, { route: '' }, { embed_partner: 'camp' },
  { embed_route: 'creek' }, { embed_campaign: 'route-embed-preview' }, { embed_entry: 'brand' },
])('does not credit mismatched save %j', changes => {
  expect(run(arrival, { ...save, data: { ...save.data, ...changes } })).toEqual({ ...one, sessionsWithNewSave: 0 });
});

it.each([
  { embed_partner: 'unattributed' }, { embed_partner: 'camp' }, { embed_route: 'creek' },
  { embed_entry: 'other' }, { route: 'creek' }, { embed_campaign: 'preview' },
])('rejects invalid placements and cancels earlier attribution %j', changes => {
  const other = { ...arrival, data: { ...tags, ...changes } };
  expect(run(other, save)).toEqual({ referredSessions: 0, sessionsWithNewSave: 0 });
  expect(run(arrival, other, save)).toEqual({ ...one, sessionsWithNewSave: 0 });
});

it('supports a brand landing, a changed partner and only one conversion per session', () => {
  const second = { ...tags, embed_partner: 'camp', embed_route: 'creek', embed_entry: 'brand' };
  const brand = { ...arrival, data: { ...second, route: '' } };
  const next = { ...save, data: { ...second, route: 'creek', label: 'save' } };
  expect(run(brand, next)).toEqual(one);
  expect(run(arrival, brand, save)).toEqual({ ...one, sessionsWithNewSave: 0 });
  expect(run(arrival, save, brand, next)).toEqual(one);
});

it('bounds the window and never credits a prior save', () => {
  expect(run(save, arrival)?.sessionsWithNewSave).toBe(0);
  expect(run(arrival, { ...save, offsetMs: EMBED_REFERRAL_TTL_MS - 1 })).toEqual(one);
  expect(run(arrival, { ...save, offsetMs: EMBED_REFERRAL_TTL_MS })?.sessionsWithNewSave).toBe(0);
  expect(run({ ...arrival, offsetMs: 2 }, save)).toBeNull();
  expect(run({ ...arrival, offsetMs: NaN })).toBeNull();
});

it('keeps missing, synthetic and observed results separate, excluding staff and bots', () => {
  expect(referralSessionCounts(placements, null)).toEqual(missing);
  expect(referralSessionCounts(placements, { ...batch, complete: false })).toEqual(missing);
  expect(referralSessionCounts([], batch)).toEqual(missing);
  expect(referralSessionCounts([{ partner: 'unattributed', slug: 'river' }], batch)).toEqual(missing);
  expect(referralSessionCounts(placements, { ...batch, population: 'external' })).toEqual(missing);
  expect(referralSessionCounts(placements, { ...batch, sessions: [{ ...session, audience: 'unknown' }] })).toEqual(missing);
  expect(referralSessionCounts(placements, { ...batch, population: 'external', sessions: [] })).toEqual({
    external: { referredSessions: 0, sessionsWithNewSave: 0 }, controlled: null,
  });
  expect(referralSessionCounts(placements, { ...batch, population: 'external', sessions: [
    { ...session, audience: 'team' }, { ...session, audience: 'bot' }, { ...session, audience: 'external' },
  ] })).toEqual({ external: one, controlled: null });
});
