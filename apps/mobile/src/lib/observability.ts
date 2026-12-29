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
let initialized = false;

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
  if (isFirebaseDiagnosticsEnabled()) {
    void analyticsClient();
    void crashClient();
  }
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
  void crashClient().then(async client => {
    if (!client) return;
    const { sdk, instance } = client;
    const attributes: Record<string, string> = Object.fromEntries(
      Object.entries(safe.context.extra ?? {}).map(([key, value]) => [key, String(value)])
    );
    if (safe.context.name) attributes.handled_in = safe.context.name;
    if (Object.keys(attributes).length) await sdk.setAttributes(instance, attributes);
    sdk.recordError(instance, safe.error, safe.context.name);
  }).catch(() => {});
}

export function trackAppEvent(name: string, properties?: EventProperties) {
  void logAppEvent(name, properties);
}

async function logAppEvent(name: string, properties?: EventProperties): Promise<boolean> {
  const fields = outcomeEvents.has(name) ? {} : properties ?? {};
  void recordFeedbackUsageEvent(name, fields).catch(() => {});
  if (!isFirebaseDiagnosticsEnabled() || !appEvents.has(name)) return false;

  const client = await analyticsClient();
  if (!client) return false;
  const eventName = firebaseEventName(name);
  try {
    await client.sdk.logEvent(client.instance, eventName, firebaseProperties(name, fields));
  } catch {
    return false;
  }
  // A failed crash breadcrumb must not erase a successful analytics handoff.
  void crashClient().then(c => c?.sdk.log(c.instance, eventName)).catch(() => {});
  return true;
}

let visitQueue = Promise.resolve();

export function recordDecisionView(now = Date.now()) {
  if (!isFirebaseDiagnosticsEnabled()) return Promise.resolve();
  const logged = logAppEvent('decision_viewed');
  visitQueue = visitQueue.then(async () => {
    // Only an SDK-accepted view can anchor a later return.
    if (!await logged) return;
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

// Share concurrent initialization per SDK. A failed attempt drops only its
// own client and never replays an earlier event.
function lazyClient<T>(load: () => Promise<T>) {
  let pending: Promise<T | null> | undefined;
  return () => pending ??= load().catch(() => {
    pending = undefined;
    return null;
  });
}

const analyticsClient = lazyClient(async () => {
  const sdk = await import('@react-native-firebase/analytics');
  const instance = sdk.getAnalytics();
  await sdk.setAnalyticsCollectionEnabled(instance, true);
  return { sdk, instance };
});

const crashClient = lazyClient(async () => {
  const sdk = await import('@react-native-firebase/crashlytics');
  const instance = sdk.getCrashlytics();
  await sdk.setCrashlyticsCollectionEnabled(instance, true);
  await sdk.setAttributes(instance, {
    app_environment: appEnvironment(),
    app_release: appRelease(),
  });
  return { sdk, instance };
});

function firebaseEventName(name: string) {
  const normalized = name.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 40);
  return /^[A-Za-z]/.test(normalized) ? normalized : `event_${normalized}`.slice(0, 40);
}

function firebaseProperties(name: string, properties: EventProperties) {
  if (name.startsWith('app_feedback_')) {
    // Never forward raw paths, drafts or contact details to Firebase.
    const screen = properties.source === '/' ? 'today' : properties.source === '/more' ? 'more' : undefined;
    if (!screen || typeof properties.automatic !== 'boolean') return {};
    return { feedback_entry: properties.automatic ? 'automatic_' + screen : screen };
  }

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
