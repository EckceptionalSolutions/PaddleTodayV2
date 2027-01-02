import { describe, expect, it, vi } from 'vitest';
import { decodeSharedTripPlan } from '@paddletoday/api-contract';
import { tripSnapshotMessage } from './trip-snapshot';

const plan = { routeSlug: 'cannon-river-welch', routeName: 'Cannon River', putInName: 'Riverside Park',
  putInId: 'first', takeOutName: 'Welch Mill (conditional)', takeOutId: 'last', launchLocal: '2027-01-02 10:00', timeZone: 'America/Chicago' };
const base = 'https://paddletoday.com/share/trip/';

describe('anonymous trip snapshots', () => {
  it.each([200, 503])('sends self-contained text if the recipient page is unavailable (%i)', async status => {
    const probe = vi.fn(async () => new Response('<h1>Trip planning is paused</h1>', { status }));
    const message = await tripSnapshotMessage(plan, base + '#private', probe);
    expect(probe).toHaveBeenCalledWith(base, expect.objectContaining({ credentials: 'omit' }));
    for (const value of [plan.routeName, plan.putInName, plan.takeOutName, plan.launchLocal, plan.timeZone]) expect(message).toContain(value);
    expect(message).not.toContain('https:');
  });
  it('still opens the text handoff offline', async () => {
    expect(await tripSnapshotMessage(plan, base, async () => { throw new Error('offline'); })).toContain(plan.takeOutName);
  });
  it('round trips the public fields only when the read-only card is present', async () => {
    const message = await tripSnapshotMessage(plan, base, async () => new Response('<article class="shared-trip-card" data-shared-trip hidden>'));
    const url = new URL(message.slice(message.indexOf('https:')));
    expect(url.pathname).toBe('/share/trip/');
    expect(decodeSharedTripPlan(new URLSearchParams(url.hash.slice(1)).get('plan'))).toEqual({ ...plan, version: 1 });
  });
});
