import { expect, it } from 'vitest';
import type { RiverAlertEvent, RiverThresholdAlert } from './alerts';
import type { AreaNotificationSubscription } from './area-notifications';
import { exportAreaRoster } from './area-export';

const at = Date.parse('2026-12-10T21:07:00Z');
const stamp = (minutes = 0) => new Date(at + minutes * 60_000).toISOString();
const member: AreaNotificationSubscription = {
  id: 'member', registration: 'revision', isActive: true, expoPushToken: 'private-destination',
  managementToken: 'private-control', locationLabel: 'private-label', latitude: 44, longitude: -93,
  timeZone: 'America/Chicago', maxTravelMinutes: 90, todayEnabled: true, weekendEnabled: true,
  lastTodaySentAt: null, lastWeekendSentAt: null, lastWeekendKey: null, lastTodayEligibleSlugs: ['private-list'],
  createdAt: stamp(), updatedAt: stamp(),
};
const alert: RiverThresholdAlert = {
  id: 'threshold', type: 'river_threshold', isActive: true, email: 'private-email',
  expoPushToken: member.expoPushToken, deliveryMethod: 'push', threshold: 'good',
  riverId: null, riverSlug: 'sample', riverName: 'Sample', riverReach: 'Reach',
  lastState: 'below_threshold', lastTriggeredAt: null, lastEvaluatedAt: null, createdAt: stamp(), updatedAt: stamp(),
};
const event: RiverAlertEvent = {
  id: 'event', alertId: alert.id, riverId: null, riverSlug: 'old-slug', registration: 'private-old',
  triggeredScore: 91, triggeredLabel: 'Good', threshold: 'good', sentAt: stamp(), message: 'private-text',
  deliveryMethod: 'push', deliveryId: 'private-receipt', deliveryStatus: 'failed',
};
const attempt = { key: 'private-attempt', window: '2026-12-10', generatedAt: stamp(), state: 'pending' as const };

it('keeps active members even outside a window or without a destination and strips sensitive fields', () => {
  const rows = exportAreaRoster([
    { ...member, todayAttempt: attempt, weekendAttempt: { ...attempt, state: 'rejected' } },
    { ...member, id: 'disabled', todayEnabled: false, weekendEnabled: false, expoPushToken: '  ' },
    { ...member, id: 'inactive', isActive: false },
  ], [alert], [event]);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ id: 'member', registration: 'revision', hasDestination: true,
    todayAttempt: { window: attempt.window, generatedAt: stamp(), state: 'pending' },
    weekendAttempt: { state: 'rejected' }, routeHistory: [{ slug: 'sample', at }] });
  expect(rows[1]).toMatchObject({ id: 'disabled', hasDestination: false, todayEnabled: false,
    weekendEnabled: false, routeHistory: [] });
  expect(JSON.stringify(rows)).not.toMatch(/private-|expoPushToken|managementToken|locationLabel|deliveryId/);
  expect(rows[0].todayAttempt).not.toBe(attempt);
});

it('binds hidden destination, label and mode-specific attempt keys without disclosing them', () => {
  const project = (change: Partial<AreaNotificationSubscription> = {}, generated = at) =>
    exportAreaRoster([{ ...member, todayAttempt: attempt, ...change }], [], [], { generated, key: new Uint8Array(32) })[0].bindings!;
  const base = project();
  expect(JSON.stringify(base)).not.toMatch(/private-/);
  for (const other of [project({ locationLabel: 'new' }), project({ expoPushToken: 'changed' }), project({}, at + 1)]) {
    expect(other.today).not.toBe(base.today);
    expect(other.weekend).not.toBe(base.weekend);
  }
  const retry = project({ todayAttempt: { ...attempt, key: 'different' } });
  expect(retry.today).not.toBe(base.today);
  expect(retry.weekend).toBe(base.weekend);
});

it('uses exact destination, active route and explicit push events, including legacy alert methods', () => {
  const legacy: Partial<RiverThresholdAlert> = { ...alert };
  delete legacy.deliveryMethod;
  const history = (a: RiverThresholdAlert, e = event) => exportAreaRoster([member], [a], [e])[0].routeHistory;
  expect(history(legacy as RiverThresholdAlert)).toEqual([{ slug: 'sample', at }]);
  expect(history({ ...alert, expoPushToken: member.expoPushToken + ' ' })).toEqual([]);
  expect(history({ ...alert, isActive: false })).toEqual([]);
  expect(history({ ...alert, deliveryMethod: 'email' })).toEqual([]);
  expect(history(alert, { ...event, deliveryMethod: undefined })).toEqual([]);
  expect(history(alert, { ...event, deliveryMethod: 'email' })).toEqual([]);
  expect(history(alert, { ...event, alertId: 'other' })).toEqual([]);
});

it('collapses each slug to its latest signal, without applying a cutoff or counting rejected claims', () => {
  const reservation = { ...attempt, reservedAt: stamp(-5) };
  const alerts = [alert, { ...alert, id: 'second', attempt: reservation },
    { ...alert, id: 'third', riverSlug: 'other' }, { ...alert, id: 'fourth', riverSlug: 'rejected',
      attempt: { ...reservation, state: 'rejected' as const } }];
  const events = [{ ...event, sentAt: stamp(-20) }, { ...event, sentAt: stamp(-30) },
    { ...event, alertId: 'third', sentAt: stamp(-180) }];
  const result = exportAreaRoster([member], alerts, events);
  expect(result[0].routeHistory).toEqual([{ slug: 'other', at: Date.parse(stamp(-180)) },
    { slug: 'sample', at: Date.parse(stamp(-5)) }]);
  expect(exportAreaRoster([member], alerts.reverse(), events.reverse())).toEqual(result);
  expect(exportAreaRoster([member], alerts, [event])[0].routeHistory).toEqual([{ slug: 'sample', at }]);
});

it('rejects missing inputs, ambiguous active identities and invalid decision fields', () => {
  expect(exportAreaRoster([], [], [])).toEqual([]);
  expect(() => exportAreaRoster([member], [], null!)).toThrow();
  expect(() => exportAreaRoster([member, member], [], [])).toThrow();
  for (const change of [{ latitude: NaN }, { timeZone: 'private-bad-zone' }, { isActive: null },
    { todayAttempt: { ...attempt, generatedAt: 'bad' } }, { lastTodaySentAt: 'bad' }]) {
    expect(() => exportAreaRoster([{ ...member, ...change } as AreaNotificationSubscription], [], [])).toThrow('Invalid area');
  }
  expect(() => exportAreaRoster([member], [alert], [{ ...event, sentAt: 'bad' }])).toThrow('Invalid area');
  expect(() => exportAreaRoster([member], [{ ...alert, attempt: { ...attempt, reservedAt: 'bad' } }], []))
    .toThrow('Invalid area');
});

it('rejects repeated active destinations before projection while retaining inactive and missing-device semantics', () => {
  const other = { ...member, id: 'other', registration: 'other-revision', todayEnabled: false };
  for (const expoPushToken of [member.expoPushToken, ' ' + member.expoPushToken + ' ']) {
    expect(() => exportAreaRoster([member, { ...other, expoPushToken }], [], []))
      .toThrow(/^Conflicting active area destinations$/);
  }
  const inactive = { ...other, isActive: false };
  for (const roster of [[inactive, member], [member, inactive]]) {
    expect(exportAreaRoster(roster, [], [])).toEqual(exportAreaRoster([member], [], []));
  }
  expect(exportAreaRoster([member, { ...other, expoPushToken: member.expoPushToken.toUpperCase() }], [], [])).toHaveLength(2);
  expect(exportAreaRoster([member, other].map(row => ({ ...row, expoPushToken: ' ' })), [], [])
    .map(row => row.hasDestination)).toEqual([false, false]);
});
