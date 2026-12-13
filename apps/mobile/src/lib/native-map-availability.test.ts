import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const localRequire = createRequire(import.meta.url);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.doUnmock('expo-constants');
  vi.doUnmock('react-native');
});

describe('map availability', () => {
  it.each([undefined, '  ', 'synthetic-test-value'])('publishes only a boolean map capability for %s', value => {
    vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'test');
    vi.stubEnv('EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED', '0');
    vi.stubEnv('GOOGLE_MAPS_ANDROID_API_KEY', value);
    const file = localRequire.resolve('../../app.config.js');
    delete localRequire.cache[file];
    const { expo } = localRequire(file)({ config: {} });
    delete localRequire.cache[file];
    expect(expo.extra.androidMapsConfigured).toBe(Boolean(value?.trim()));
    expect(expo.extra.eas.projectId).toBeTruthy();
    expect(JSON.stringify(expo.extra)).not.toContain('synthetic-test-value');
    expect(expo.android.config?.googleMaps?.apiKey).toBe(value?.trim() || undefined);
  });

  it.each([
    ['android', false, false, false],
    ['android', undefined, false, false],
    ['android', 'false', false, false],
    ['android', true, false, true],
    ['android', false, true, true],
    ['ios', false, false, true],
    ['web', true, false, false],
  ] as const)('chooses native maps on %s with configured=%s, Expo Go=%s', async (os, configured, go, allowed) => {
    vi.doMock('react-native', () => ({ Platform: { OS: os } }));
    vi.doMock('expo-constants', () => ({
      default: { executionEnvironment: go ? 'storeClient' : 'standalone', expoConfig: { extra: { androidMapsConfigured: configured } } },
      ExecutionEnvironment: { StoreClient: 'storeClient' },
    }));
    expect((await import('./native-map-availability')).canShowNativeMap()).toBe(allowed);
  });
});
