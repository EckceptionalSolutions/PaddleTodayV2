import { appEvents, outcomeEvents, diagnosticFailure } from './diagnostic-fields';
import { decisionDayKey, decisionVisit } from '@paddletoday/api-contract';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Files from 'expo-file-system/legacy';
import { Component, createElement, type ComponentType, type ErrorInfo, type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { recordFeedbackUsageEvent } from './feedback-usage';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { catalogCacheKey, HOME_CACHE_FILE_NAME, QUERY_CACHE_FILE_NAME, QUERY_CACHE_STORAGE_KEY } from './query-cache';

type EventProperties = Record<string, boolean | number | string | null | undefined>;
type FirebaseBridge = {
  logEvent(name: string, properties: EventProperties): Promise<void>;
  recordError(error: Error, context?: { name?: string; extra?: EventProperties }): Promise<void>;
};

let initialized = false;
let firebaseBridgePromise: Promise<FirebaseBridge | null> | null = null;

export function initObservability() {
  if (initialized) {
    return;
  }

  initialized = true;
  if (process.env.EXPO_PUBLIC_DISABLE_DIAGNOSTICS === '1' && !__DEV__ && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) {
    // SDK overrides may survive upgrades. Turn each off independently.
    void import('@react-native-firebase/analytics').then(m => m.setAnalyticsCollectionEnabled(m.getAnalytics(), false)).catch(() => {});
    void import('@react-native-firebase/crashlytics').then(m => m.setCrashlyticsCollectionEnabled(m.getCrashlytics(), false)).catch(() => {});
    return;
  }
  void firebaseBridge();
}

export function withObservability<P extends Record<string, unknown>>(component: ComponentType<P>) {
  const componentName = component.displayName || component.name || 'screen';

  function ObservedComponent(props: P) {
    return createElement(RenderErrorBoundary, { componentName }, ComponentRenderer(component, props));
  }

  ObservedComponent.displayName = `withObservability(${componentName})`;
  return ObservedComponent;
}

function ComponentRenderer<P extends Record<string, unknown>>(ComponentToRender: ComponentType<P>, props: P) {
  return createElement(ComponentToRender, props);
}

class RenderErrorBoundary extends Component<
  PropsWithChildren<{ componentName: string }>,
  { hasError: boolean; recovering: boolean }
> {
  state = { hasError: false, recovering: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    captureAppException(error, {
      name: 'render_error',
      extra: {
        component: this.props.componentName,
        componentStack: errorInfo.componentStack ?? 'unknown',
      },
    });
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return createElement(RenderErrorFallback, { recovering: this.state.recovering, onRecover: () => void this.recover() });
  }

  private recovering = false;

  private async recover() {
    if (this.recovering) return;
    this.recovering = true;
    this.setState({ recovering: true });
    try {
      await AsyncStorage.multiRemove([QUERY_CACHE_STORAGE_KEY, catalogCacheKey(QUERY_CACHE_STORAGE_KEY, 0), catalogCacheKey(QUERY_CACHE_STORAGE_KEY, 1)]);
      if (Files.cacheDirectory) {
        await Promise.all([QUERY_CACHE_FILE_NAME, HOME_CACHE_FILE_NAME, catalogCacheKey(QUERY_CACHE_FILE_NAME, 0), catalogCacheKey(QUERY_CACHE_FILE_NAME, 1)].flatMap(name => [name, name + '.tmp']).map(name =>
          Files.deleteAsync(Files.cacheDirectory + name, { idempotent: true })));
      }
    } catch (error) {
      captureAppException(error, { name: 'render_error_cache_reset' });
    } finally {
      this.recovering = false;
      this.setState({ hasError: false, recovering: false });
    }
  }
}

function RenderErrorFallback({ recovering, onRecover }: { recovering: boolean; onRecover: () => void }) {
  const styles = useThemedStyles(createStyles);
  return createElement(
    View,
    { style: styles.renderErrorState, accessibilityRole: 'alert' },
    createElement(Text, { style: styles.renderErrorTitle, accessibilityRole: 'header' }, 'This screen needs a reset'),
    createElement(
      Text,
      { style: styles.renderErrorBody },
      'PaddleToday could not display this screen. Reload PaddleToday to try again.'
    ),
    createElement(
      Pressable,
      {
        style: styles.renderErrorButton,
        onPress: onRecover,
        accessibilityRole: 'button',
        accessibilityLabel: 'Reload PaddleToday',
        disabled: recovering,
        accessibilityState: { disabled: recovering, busy: recovering },
        'aria-busy': recovering,
      },
      createElement(Text, { style: styles.renderErrorButtonText }, recovering ? 'Reloading…' : 'Reload app')
    )
  );
}

export function captureAppException(error: unknown, context?: { name?: string; extra?: EventProperties }) {
  if (!isFirebaseDiagnosticsEnabled()) {
    return;
  }

  const safe = diagnosticFailure(error, context?.name, context?.extra?.family);
  void firebaseBridge().then((bridge) => bridge?.recordError(safe.error, safe.context)).catch(() => {});
}

export function trackAppEvent(name: string, properties?: EventProperties) {
  const fields = outcomeEvents.has(name) ? {} : properties ?? {};
  void recordFeedbackUsageEvent(name, fields).catch(() => {});

  if (!isFirebaseDiagnosticsEnabled()) {
    return;
  }

  if (!appEvents.has(name)) return;
  void firebaseBridge().then((bridge) => bridge?.logEvent(name, fields)).catch(() => {});
}

let visitQueue = Promise.resolve();

export function recordDecisionView(now = Date.now()) {
  if (!isFirebaseDiagnosticsEnabled()) return Promise.resolve();
  trackAppEvent('decision_viewed');
  visitQueue = visitQueue.then(async () => {
    const visit = decisionVisit(await AsyncStorage.getItem(decisionDayKey), now);
    if (!visit.changed) return;
    await AsyncStorage.setItem(decisionDayKey, visit.day);
    if (visit.returning) trackAppEvent('decision_return_28d');
  }).catch(() => { /* Without durable storage, return status is unknown. */ });
  return visitQueue;
}

export function observabilityStatus() {
  return {
    enabled: isFirebaseDiagnosticsEnabled(),
    environment: appEnvironment(),
    release: appRelease(),
  };
}

function appEnvironment() {
  return process.env.EXPO_PUBLIC_APP_ENV?.trim() || (__DEV__ ? 'development' : 'production');
}

function appRelease() {
  const slug = Constants.expoConfig?.slug ?? 'paddletoday-mobile';
  const version = Constants.expoConfig?.version ?? '0.0.0';
  return `${slug}@${version}`;
}

function isFirebaseDiagnosticsEnabled() {
  const environment = appEnvironment();
  return (
    process.env.EXPO_PUBLIC_DISABLE_DIAGNOSTICS !== '1' &&
    !__DEV__ &&
    (environment === 'preview' || environment === 'production') &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}

function firebaseBridge() {
  if (!isFirebaseDiagnosticsEnabled()) {
    return Promise.resolve(null);
  }

  firebaseBridgePromise ??= loadFirebaseBridge();
  return firebaseBridgePromise;
}

async function loadFirebaseBridge(): Promise<FirebaseBridge | null> {
  try {
    const [analyticsModule, crashlyticsModule] = await Promise.all([
      import('@react-native-firebase/analytics'),
      import('@react-native-firebase/crashlytics'),
    ]);

    const analytics = analyticsModule.getAnalytics();
    const crashlytics = crashlyticsModule.getCrashlytics();

    await Promise.all([
      analyticsModule.setAnalyticsCollectionEnabled(analytics, true),
      crashlyticsModule.setCrashlyticsCollectionEnabled(crashlytics, true),
      crashlyticsModule.setAttributes(crashlytics, {
        app_environment: appEnvironment(),
        app_release: appRelease(),
      }),
    ]);

    return {
      async logEvent(name, properties) {
        const eventName = firebaseEventName(name);
        const params = firebaseProperties(properties);

        await analyticsModule.logEvent(analytics, eventName, params);
        crashlyticsModule.log(crashlytics, eventName);
      },
      async recordError(error, context) {
        const attributes: Record<string, string> = Object.fromEntries(
          Object.entries(context?.extra ?? {}).map(([key, value]) => [key, String(value)])
        );
        if (context?.name) {
          attributes.handled_in = context.name;
        }

        if (Object.keys(attributes).length > 0) {
          await crashlyticsModule.setAttributes(crashlytics, attributes);
        }

        crashlyticsModule.recordError(crashlytics, error, context?.name);
      },
    };
  } catch (error) {
    if (__DEV__) {
      console.warn('Firebase diagnostics unavailable.', error);
    }
    return null;
  }
}

function firebaseEventName(name: string) {
  const normalized = name.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 40);
  return /^[A-Za-z]/.test(normalized) ? normalized : `event_${normalized}`.slice(0, 40);
}

function firebaseProperties(properties: EventProperties) {
  const params: Record<string, number | string> = {};

  for (const key of ['saved', 'created', 'active', 'has_location']) {
    if (typeof properties[key] === 'boolean') params[key] = String(properties[key]);
  }
  const ms = properties.duration_ms;
  if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0 && ms <= 600000) params.duration_ms = Math.round(ms);
  if (properties.result === 'granted' || properties.result === 'denied') params.result = properties.result;
  return params;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  renderErrorState: {
    flex: 1,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  renderErrorTitle: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'center',
  },
  renderErrorBody: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  renderErrorButton: {
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  renderErrorButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '900',
  },
});
