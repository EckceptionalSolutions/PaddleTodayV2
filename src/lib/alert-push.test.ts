import { verifyRiverAlertActionToken } from './alert-links';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendRiverAlertPush } from './alert-push';
import type { RiverThresholdAlert } from './alerts';
import type { RiverDetailSnapshot } from './river-snapshots';

beforeEach(() => { vi.stubEnv('ALERT_PUSH_START_UTC', '2020-01-01T00:00:00Z'); });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('sendRiverAlertPush', () => {
  it('blocks a direct provider call with no activation', async () => {
    vi.stubEnv('ALERT_PUSH_START_UTC', undefined);
    const post = vi.fn();
    vi.stubGlobal('fetch', post);
    await expect(sendRiverAlertPush({ alert: buildAlert(), snapshot: buildSnapshot() })).rejects.toThrow('held');
    expect(post).not.toHaveBeenCalled();
  });

  it('returns an acceptance ticket and includes a delivery key for correlation', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ data: { status: 'ok', id: 'ticket_123' } })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendRiverAlertPush({ alert: buildAlert(), snapshot: buildSnapshot() });

    expect(result).toMatchObject({
      provider: 'expo',
      id: 'ticket_123',
      deliveryStatus: 'accepted',
    });
    const request = fetchMock.mock.calls[0]?.[1];
    const payload = JSON.parse(String(request?.body));
    expect(payload.data.deliveryKey).toBe(result.deliveryKey);
    expect(payload.data.alertId).toBe('alert_123');
    expect(payload.data.threshold).toBe('good');
    expect(verifyRiverAlertActionToken(buildAlert(), payload.data.managementToken)).toBe(true);
    expect(verifyRiverAlertActionToken({ ...buildAlert(), registration: 'renewed' }, payload.data.managementToken)).toBe(false);
    expect(payload.data.url).not.toContain(payload.data.managementToken);
  });

  it.each([
    [60_000, undefined, 60_000],
    [3 * 3_600_000, undefined, 2 * 3_600_000],
    [60_000, 30_000, 30_000],
  ] as const)('bounds retention by evidence %i and maximum age %s', async (remaining, maxSnapshotAgeMs, limit) => {
    const snapshot = buildSnapshot();
    const now = new Date(snapshot.generatedAt);
    snapshot.result.winterValidUntil = new Date(+now + remaining).toISOString();
    const post = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ data: [{ status: 'ok', id: 'ticket' }] }));
    vi.stubGlobal('fetch', post);
    await sendRiverAlertPush({ alert: buildAlert(), snapshot, now, maxSnapshotAgeMs });
    expect(JSON.parse(String(post.mock.calls[0][1].body)).expiration).toBe(Math.floor((+now + limit) / 1000));
  });

  it('refuses a push with no remaining whole-second provider lifetime', async () => {
    const snapshot = buildSnapshot();
    const now = new Date('2026-06-12T16:00:00.000Z');
    snapshot.generatedAt = now.toISOString();
    snapshot.result.winterValidUntil = new Date(+now + 999).toISOString();
    const post = vi.fn(async () => Response.json({ data: { status: 'ok', id: 'ticket' } }));
    vi.stubGlobal('fetch', post);
    await expect(sendRiverAlertPush({ alert: buildAlert(), snapshot, now })).rejects.toThrow('expired');
    expect(post).not.toHaveBeenCalled();
  });

  it('rejects an ambiguous success response without a receipt id', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: { status: 'ok' } })));

    await expect(
      sendRiverAlertPush({ alert: buildAlert(), snapshot: buildSnapshot() })
    ).rejects.toThrow('missing acceptance ticket id');
  });
});

function buildAlert() {
  return {
    id: 'alert_123',
    expoPushToken: 'ExponentPushToken[test-token]',
    email: '', isActive: true, deliveryMethod: 'push', createdAt: '2026-01-01T00:00:00Z',
    threshold: 'good',
    riverSlug: 'rice-creek-peltier-to-long-lake',
  } as RiverThresholdAlert;
}

function buildSnapshot() {
  return {
    generatedAt: new Date().toISOString(),
    result: {
      readiness: { status: 'ready' },
      liveData: { overall: 'live' },
      confidence: { label: 'High' },
      score: 75,
      rating: 'Good',
      gaugeBandLabel: 'Good flow',
      river: { name: 'Rice Creek' },
    },
  } as RiverDetailSnapshot;
}
