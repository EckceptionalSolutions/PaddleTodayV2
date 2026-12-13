import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendAreaNotificationPush } from './area-notification-push';

const subscription = {
  id: 'area_test',
  expoPushToken: 'ExponentPushToken[test]',
} as any;

const originalDryRun = process.env.AREA_NOTIFICATIONS_DRY_RUN;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  if (originalDryRun === undefined) delete process.env.AREA_NOTIFICATIONS_DRY_RUN;
  else process.env.AREA_NOTIFICATIONS_DRY_RUN = originalDryRun;
});

describe('area notification push delivery', () => {
  it('holds a direct nearby push before contacting Expo', async () => {
    vi.stubEnv('ALERT_PUSH_START_UTC', 'hold');
    vi.stubEnv('AREA_NOTIFICATIONS_DRY_RUN', 'false');
    const post = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data: { status: 'ok', id: 'fake' } }));
    await expect(sendAreaNotificationPush({
      subscription, notificationType: 'nearby_today', routeSlugs: ['rice-creek-peltier-to-long-lake'],
      title: 'Synthetic', body: 'Test', windowKey: '2026-08-21', expiration: 1_800_000_000,
    })).rejects.toThrow('held');
    expect(post).not.toHaveBeenCalled();
  });

  it('supports a dry-run without contacting Expo', async () => {
    process.env.AREA_NOTIFICATIONS_DRY_RUN = 'true';
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await sendAreaNotificationPush({
      subscription,
      notificationType: 'nearby_today',
      routeSlugs: ['rice-creek-peltier-to-long-lake'],
      title: 'Rice Creek looks good today',
      body: 'Conditions are lining up nearby.',
      expiration: 1_800_000_000,
      windowKey: '2026-08-21',
    });

    expect(result).toMatchObject({ provider: 'log', id: null, deliveryStatus: 'simulated' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
