import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getItem: vi.fn(), setItem: vi.fn(),
  analyticsEnabled: vi.fn(), crashEnabled: vi.fn(), attributes: vi.fn(), logEvent: vi.fn(), recordError: vi.fn(), recordFeedbackUsageEvent: vi.fn(),
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: mocks.getItem, setItem: mocks.setItem } }));
vi.mock('expo-file-system/legacy', () => ({ cacheDirectory: 'cache/' }));
vi.mock('expo-constants', () => ({
  default: { executionEnvironment: 'standalone', expoConfig: { version: 'qa' } },
  ExecutionEnvironment: { StoreClient: 'storeClient' },
}));
vi.mock('react-native', () => ({ Platform: { select: (options: { ios?: unknown }) => options.ios }, StyleSheet: { create: (styles: unknown) => styles }, Pressable: 'button', Text: 'span', View: 'div' }));
vi.mock('./feedback-usage', () => ({ recordFeedbackUsageEvent: mocks.recordFeedbackUsageEvent }));
vi.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => ({}), setAnalyticsCollectionEnabled: mocks.analyticsEnabled, logEvent: mocks.logEvent,
}));
vi.mock('@react-native-firebase/crashlytics', () => ({
  getCrashlytics: () => ({}), setCrashlyticsCollectionEnabled: mocks.crashEnabled, setAttributes: mocks.attributes, log: vi.fn(), recordError: mocks.recordError,
}));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubGlobal('__DEV__', false);
  vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'production');
  mocks.recordFeedbackUsageEvent.mockResolvedValue(undefined);
  mocks.logEvent.mockResolvedValue(undefined);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('counts feedback stages with fixed entry labels and never forwards drafts or raw paths', async () => {
  const { trackAppEvent } = await import('./observability');
  const draft = { message: 'private', replyEmail: 'qa@example.com', duration_ms: 123 };
  trackAppEvent('app_feedback_entry_shown', { ...draft, source: '/', automatic: false });
  trackAppEvent('app_feedback_prompt_shown', { ...draft, source: '/more', automatic: true });
  trackAppEvent('app_feedback_opened', { ...draft, source: '/more', automatic: false });
  trackAppEvent('app_feedback_form_started', { ...draft, source: '/', automatic: true });
  trackAppEvent('app_feedback_submitted', { ...draft, source: '/', automatic: false });
  trackAppEvent('app_feedback_dismissed', { ...draft, source: '/?secret', automatic: false });
  await vi.waitFor(() => expect(mocks.logEvent).toHaveBeenCalledTimes(6));
  expect(mocks.logEvent.mock.calls.map(([, name, args]) => [name, args])).toEqual([
    ['app_feedback_entry_shown', { feedback_entry: 'today' }],
    ['app_feedback_prompt_shown', { feedback_entry: 'automatic_more' }],
    ['app_feedback_opened', { feedback_entry: 'more' }],
    ['app_feedback_form_started', { feedback_entry: 'automatic_today' }],
    ['app_feedback_submitted', { feedback_entry: 'today' }],
    ['app_feedback_dismissed', {}],
  ]);
});

describe('optional diagnostics failure isolation', () => {
  it.each(['attributes', 'crashEnabled'] as const)('counts decisions when %s rejects during startup', async key => {
    mocks[key].mockRejectedValueOnce(new Error('Crash diagnostics unavailable'));
    const { initObservability, recordDecisionView, trackAppEvent } = await import('./observability');
    initObservability();
    await recordDecisionView(20000 * 86400000);
    trackAppEvent('route_save_added', { slug: 'secret' });
    trackAppEvent('route_save_removed');
    await vi.waitFor(() => expect(mocks.logEvent).toHaveBeenCalledTimes(3));
    expect(mocks.logEvent.mock.calls.map(([, name, args]) => [name, args])).toEqual([
      ['decision_viewed', {}], ['route_save_added', {}], ['route_save_removed', {}],
    ]);
    expect(mocks.analyticsEnabled).toHaveBeenCalledExactlyOnceWith({}, true);
    expect(mocks.setItem).toHaveBeenCalledExactlyOnceWith('paddletoday:decision-day:v1', '20000');
  });

  it('keeps crash reporting available when analytics initialization fails and retries on the next decision', async () => {
    mocks.analyticsEnabled.mockRejectedValueOnce(new Error('No analytics'));
    const { recordDecisionView, captureAppException } = await import('./observability');
    await recordDecisionView(20000 * 86400000);
    expect(mocks.setItem).not.toHaveBeenCalled();
    expect(mocks.logEvent).not.toHaveBeenCalled();
    captureAppException(new Error('private'), { name: 'query_error' });
    await vi.waitFor(() => expect(mocks.recordError).toHaveBeenCalledOnce());
    await recordDecisionView(20001 * 86400000);
    expect(mocks.logEvent).toHaveBeenCalledExactlyOnceWith({}, 'decision_viewed', {});
    expect(mocks.setItem).toHaveBeenCalledExactlyOnceWith('paddletoday:decision-day:v1', '20001');
  });

  it('does not create a return from a view rejected by the SDK', async () => {
    let day: string | null = null;
    mocks.getItem.mockImplementation(async () => day);
    mocks.setItem.mockImplementation(async (_, value) => { day = value; });
    mocks.logEvent.mockRejectedValueOnce(new Error('View unavailable'));
    const { recordDecisionView } = await import('./observability');
    await recordDecisionView(20000 * 86400000);
    expect(day).toBeNull();
    await recordDecisionView(20001 * 86400000);
    expect(day).toBe('20001');
    expect(mocks.logEvent.mock.calls.map(([, event]) => event)).toEqual(['decision_viewed', 'decision_viewed']);
  });

  it('serializes simultaneous views, counting one return only after persisting the day', async () => {
    let day = '20000';
    mocks.getItem.mockImplementation(async () => day);
    mocks.setItem.mockImplementation(async (_, value) => { day = value; });
    const { recordDecisionView } = await import('./observability');
    const now = 20028 * 86400000;
    await Promise.all([recordDecisionView(now), recordDecisionView(now)]);
    await vi.waitFor(() => expect(mocks.logEvent).toHaveBeenCalledTimes(3));
    expect(mocks.setItem).toHaveBeenCalledExactlyOnceWith('paddletoday:decision-day:v1', '20028');
    expect(mocks.logEvent.mock.calls.filter(([, name]) => name === 'decision_return_28d')).toEqual([[{}, 'decision_return_28d', {}]]);
    mocks.setItem.mockRejectedValueOnce(new Error('storage unavailable'));
    await recordDecisionView(now + 86400000);
    await vi.waitFor(() => expect(mocks.logEvent).toHaveBeenCalledTimes(4));
    expect(mocks.logEvent.mock.calls.filter(([, name]) => name === 'decision_return_28d')).toHaveLength(1);
  });

  it('skips decision storage and counters when diagnostics are off', async () => {
    vi.stubEnv('EXPO_PUBLIC_DISABLE_DIAGNOSTICS', '1');
    const { recordDecisionView } = await import('./observability');
    await recordDecisionView();
    expect(mocks.getItem).not.toHaveBeenCalled();
    expect(mocks.setItem).not.toHaveBeenCalled();
    expect(mocks.logEvent).not.toHaveBeenCalled();
    expect(mocks.recordFeedbackUsageEvent).not.toHaveBeenCalled();
  });

  it('overrides previously enabled native collection when the release switch is off', async () => {
    vi.stubEnv('EXPO_PUBLIC_DISABLE_DIAGNOSTICS', '1');
    const { initObservability, trackAppEvent } = await import('./observability');
    initObservability();
    trackAppEvent('app_opened');
    await vi.waitFor(() => {
      expect(mocks.analyticsEnabled).toHaveBeenCalledWith({}, false);
      expect(mocks.crashEnabled).toHaveBeenCalledWith({}, false);
    });
    expect(mocks.logEvent).not.toHaveBeenCalled();
  });

  it('observes rejected analytics writes without an unhandled rejection', async () => {
    mocks.logEvent.mockRejectedValue(new Error('Analytics unavailable'));
    const { trackAppEvent } = await import('./observability');
    trackAppEvent('route_opened');
    await vi.waitFor(() => expect(mocks.logEvent).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it('does not create a second error when reporting a native failure throws', async () => {
    mocks.recordError.mockImplementation(() => { throw new Error('Diagnostics unavailable'); });
    const { captureAppException } = await import('./observability');
    captureAppException(new Error('Original failure'));
    await vi.waitFor(() => expect(mocks.recordError).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it('contains feedback-usage storage failures when diagnostics are disabled', async () => {
    vi.stubGlobal('__DEV__', true);
    mocks.recordFeedbackUsageEvent.mockRejectedValue(new Error('Storage unavailable'));
    const { trackAppEvent } = await import('./observability');
    trackAppEvent('app_opened');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.recordFeedbackUsageEvent).toHaveBeenCalledOnce();
    expect(mocks.logEvent).not.toHaveBeenCalled();
  });
  it('never sends properties for outcome counters, including otherwise valid fields', async () => {
    const { trackAppEvent } = await import('./observability');
    const { outcomeEvents } = await import('./diagnostic-fields');
    for (const name of outcomeEvents) {
      trackAppEvent(name, { saved: true, href: 'private', duration_ms: 314, date: '2030-01-01', slug: 'secret' });
    }
    await vi.waitFor(() => expect(mocks.logEvent).toHaveBeenCalledTimes(outcomeEvents.size));
    for (const name of outcomeEvents) {
      expect(mocks.logEvent).toHaveBeenCalledWith({}, name, {});
      expect(mocks.recordFeedbackUsageEvent).toHaveBeenCalledWith(name, {});
    }
  });
  it('reports bounded failures with no message, key, stack, path or custom data', async () => {
    const { captureAppException, trackAppEvent } = await import('./observability');
    const { queryFamily } = await import('./diagnostic-fields');
    const marker = '44.954321/secret city#trip';
    const key = ['river-summary', { latitude: 44.954321, token: marker }];
    expect(queryFamily(key)).toBe('river-summary');
    expect(queryFamily([marker])).toBe('other');
    for (const name of ['query_error', 'mutation_error', 'route_photo_contribution_failed']) {
      const error = Object.assign(new Error(encodeURIComponent(marker)), { status: 403, cause: { marker } });
      error.stack = marker;
      captureAppException(error, { name, extra: { family: queryFamily(key), queryKey: JSON.stringify(key), account: marker } });
    }
    trackAppEvent('route_opened', { href: marker, duration_ms: 145 });
    trackAppEvent(marker);
    await vi.waitFor(() => expect(mocks.recordError).toHaveBeenCalledTimes(3));
    expect(mocks.logEvent).toHaveBeenCalledExactlyOnceWith({}, 'route_opened', { duration_ms: 145 });
    expect(mocks.attributes).toHaveBeenCalledWith({}, expect.objectContaining({ family: 'river-summary', status: '403', error_type: 'http_error' }));
    const wire = JSON.stringify([mocks.attributes.mock.calls, mocks.logEvent.mock.calls,
      mocks.recordError.mock.calls.map(([, error, name]) => [error.message, error.stack, error.cause, name])]);
    expect(wire).not.toMatch(/44\.954321|secret|city|#trip|queryKey|account/);
    expect(key[1]).toEqual({ latitude: 44.954321, token: marker });
  });
});
