import { EMBED_REFERRAL_CAMPAIGN, EMBED_REFERRAL_TTL_MS } from '../../src/lib/embed-referrals';

type Placement = { partner: string; slug: string };
type Event = {
  offsetMs: number;
  name: 'Route card referral' | 'Toggle favorite';
  data: Partial<Record<'embed_campaign' | 'embed_partner' | 'embed_route' | 'embed_entry' | 'route' | 'label', string>>;
};
type Session = { audience: 'external' | 'controlled' | 'team' | 'bot' | 'unknown'; events: readonly Event[] };
type Batch = { population: 'controlled' | 'external'; complete: boolean; sessions: Iterable<Session> };

/**
 * Run inside the measurement boundary on disjoint, ordered groups. The caller
 * supplies only the two projected events, including unapproved arrivals so that
 * they cancel earlier attribution. Never derive session groups from tag values.
 */
export function referralSessionCounts(placements: readonly Placement[], batch: Batch | null) {
  const missing = { external: null, controlled: null };
  if (batch?.complete !== true || !['controlled', 'external'].includes(batch.population) || placements.length === 0) return missing;
  const approved = new Set<string>();
  for (const { partner, slug } of placements) {
    if (typeof partner !== 'string' || typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(partner) || ['unattributed', 'route-card'].includes(partner)
      || slug.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return missing;
    approved.add(partner + '/' + slug);
  }
  const totals = { referredSessions: 0, sessionsWithNewSave: 0 };
  for (const { audience, events } of batch.sessions) {
    if (audience === 'team' || audience === 'bot') continue;
    if (audience !== batch.population) return missing;
    let last = -1, arrival: Event | undefined;
    let referred = false, saved = false;
    for (const event of events) {
      const { name, data, offsetMs } = event;
      if (!Number.isSafeInteger(offsetMs) || offsetMs < 0 || offsetMs < last) return missing;
      last = offsetMs;
      if (name === 'Route card referral') {
        arrival = undefined;
        if (!data.embed_partner || !data.embed_route || data.embed_campaign !== EMBED_REFERRAL_CAMPAIGN ||
          !(data.embed_entry === 'brand' || (data.embed_entry === 'route' && data.route === data.embed_route)) ||
          !approved.has(data.embed_partner + '/' + data.embed_route)) continue;
        arrival = event;
        referred = true;
      } else if (name === 'Toggle favorite' && data.label === 'save' && arrival
        && offsetMs - arrival.offsetMs < EMBED_REFERRAL_TTL_MS
        && data.embed_campaign === EMBED_REFERRAL_CAMPAIGN
        && data.embed_partner === arrival.data.embed_partner && data.embed_entry === arrival.data.embed_entry
        && data.embed_route === arrival.data.embed_route && data.route === arrival.data.embed_route) {
        saved = true;
      }
    }
    if (referred) totals.referredSessions++;
    if (saved) totals.sessionsWithNewSave++;
  }
  return batch.population === 'external' ? { external: totals, controlled: null } : { external: null, controlled: totals };
}
