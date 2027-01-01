import '../src/lib/suppress-web-font-timeout';
import '../src/lib/paddle-tracking';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { HeaderBackButton } from '@react-navigation/elements';
import { StatusBar } from 'expo-status-bar';
import { Stack, router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useUnstableGlobalHref } from 'expo-router';
import { incomingRouteLink } from '../src/lib/incoming-route-link';
import { LaunchReadyContext, safeTripReturn, stageSharedTrip } from '../src/lib/shared-trip-entry';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import 'react-native-reanimated';
import {
  addNotificationResponseListener,
  configureNativeNotifications,
  getLastNotificationResponse,
  clearNotificationResponse,
} from '../src/lib/native-notifications';
import { captureAppException, initObservability, trackAppEvent, withObservability } from '../src/lib/observability';
import { rememberPhoneAlert } from '../src/lib/phone-alert-management';
import { createNotificationRouter } from '../src/lib/notification-routing';
import { AppProviders } from '../src/providers/app-providers';
import { type AppColors } from '../src/theme/tokens';
import { AppThemeProvider, useAppTheme, useThemedStyles } from '../src/theme/theme-provider';
import {
  consumeFirstRouteOpenPending,
  migrateOnboardingStorage,
  riverWelcomeTarget,
  savePendingLaunchTarget,
  completeWelcome,
  WELCOME_COMPLETED_STORAGE_KEY,
} from '../src/lib/onboarding';
import { FeedbackExperience } from '../src/components/feedback-experience';
import { useReducedMotion } from '../src/hooks/use-reduced-motion';
import { ConnectivityNotice } from '../src/components/connectivity-notice';

initObservability();
configureNativeNotifications();

export {
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

function RootLayout() {
  return <AppThemeProvider><ObservedRootLayout /></AppThemeProvider>;
}

function ThemedRootLayout() {
  const { colors, colorScheme, ready } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const baseTheme = colorScheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      background: colors.canvas,
      card: colors.canvas,
      border: colors.border,
      text: colors.text,
      primary: colors.accent,
      notification: colors.accent,
    },
  };
  const reducedMotion = useReducedMotion();
  const pathname = usePathname();
  const href = useUnstableGlobalHref();
  const tripHref = pathname === '/trips' ? href : '';
  const riverTarget = riverWelcomeTarget(pathname, href);
  const handoff = useRef<Promise<string> | null>(null);
  const entryRoute = pathname === '/welcome' || pathname === '/sign-in' || pathname === '/tour' || pathname.startsWith('/auth/callback');
  const authEnabled = process.env.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED === '1' && Platform.OS !== 'web';
  const [authSessionReady, setAuthSessionReady] = useState(!authEnabled);
  const [hasSignedInUser, setHasSignedInUser] = useState(false);
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const routingState = useRef({ ready: authSessionReady && onboardingChecked, pathname });
  const notificationRouter = useRef<ReturnType<typeof createNotificationRouter> | null>(null);
  if (!notificationRouter.current) notificationRouter.current = createNotificationRouter({
    getState: () => routingState.current,
    navigate: url => router.push(url as never),
    savePending: savePendingLaunchTarget,
    clearResponse: clearNotificationResponse,
    trackOpen: type => trackAppEvent('area_notification_opened', { notification_type: type }),
  });

  useEffect(() => {
    routingState.current = { ready: authSessionReady && onboardingChecked, pathname };
    void notificationRouter.current?.flush().catch(reportNotificationRoutingError);
  }, [authSessionReady, onboardingChecked, pathname]);

  useEffect(() => {
    if (!authEnabled) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void import('@react-native-firebase/auth').then(({ getAuth, onAuthStateChanged }) => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(getAuth(), user => {
        if (!active) return;
        setHasSignedInUser(Boolean(user));
        setAuthSessionReady(true);
      });
    }).catch(() => { if (active) setAuthSessionReady(true); });
    return () => { active = false; unsubscribe?.(); };
  }, [authEnabled]);

  useEffect(() => {
    void migrateOnboardingStorage();
  }, []);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(WELCOME_COMPLETED_STORAGE_KEY).catch(() => null).then(async (completed) => {
      if (!active) return;
      if (tripHref && /[?&](incoming|view|invite)=/.test(tripHref)) {
        const web = typeof window === 'undefined' ? undefined : window as Window & { __ptInbound?: string };
        const raw = web?.__ptInbound;
        if (web) delete web.__ptInbound;
        if (raw || !handoff.current || !tripHref.includes('incoming=1')) {
          handoff.current = stageSharedTrip(incomingRouteLink(raw || tripHref));
        }
        const destination = await handoff.current;
        if (active) router.replace(destination as never);
        return;
      }
      handoff.current = null;
      if (completed === '1') {
        setOnboardingChecked(true);
        return;
      }
      if (!authSessionReady) return;
      if (hasSignedInUser && !entryRoute) {
        await completeWelcome({ choice: 'account' }).catch(() => {});
        if (active) setOnboardingChecked(true);
        return;
      }
      if (!entryRoute) {
        const returnTo = safeTripReturn(tripHref) ?? riverTarget ?? (pathname.startsWith('/') && !pathname.startsWith('//') ? pathname : '/');
        if (returnTo !== '/') await savePendingLaunchTarget(returnTo).catch(() => {});
        if (!active) return;
        router.replace({ pathname: '/welcome', params: { returnTo } } as never);
        return;
      }
      // Welcome can receive a second native intent before the user continues.
      // Keep the trip reader closed until the stored choice is confirmed.
      setOnboardingChecked(false);
    }).catch(() => {
      if (active && authSessionReady) {
        setOnboardingChecked(true);
      }
    });

    return () => {
      active = false;
    };
  }, [authSessionReady, entryRoute, hasSignedInUser, pathname, riverTarget, tripHref]);

  useEffect(() => {
    const isRiverDetail = pathname.startsWith('/river/');
    const isRiverHub = pathname.startsWith('/river-hub/');
    if (!isRiverDetail && !isRiverHub) {
      return;
    }

    void consumeFirstRouteOpenPending().then((pending) => {
      if (pending) {
        trackAppEvent('first_route_opened_after_welcome', {
          destination: isRiverHub ? 'river_hub' : 'river_detail',
        });
      }
    });
  }, [pathname]);

  useEffect(() => {
    let active = true;
    let receivedLiveResponse = false;
    const subscription = addNotificationResponseListener((response) => {
      void rememberPhoneAlert(response.notification.request.content.data);
      receivedLiveResponse = true;
      void notificationRouter.current?.receive(response).catch(reportNotificationRoutingError);
    });
    void getLastNotificationResponse().then(response => {
      if (active && !receivedLiveResponse && response) {
        void rememberPhoneAlert(response.notification.request.content.data);
        return notificationRouter.current?.receive(response);
      }
    }).catch(reportNotificationRoutingError);

    return () => { active = false; subscription.remove(); };
  }, []);

  return (
    <AppProviders>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        <View style={{ flex: 1 }}>
        <ConnectivityNotice />
        <LaunchReadyContext.Provider value={authSessionReady && onboardingChecked && !entryRoute}>
        <Stack
          screenOptions={{
            animation: reducedMotion ? 'none' : 'default',
            headerShadowVisible: false,
            headerStyle: { backgroundColor: colors.canvas },
            headerTintColor: colors.text,
            headerTitleStyle: {
              color: colors.text,
              fontWeight: '700',
            },
            headerBackTitle: 'Back',
            headerLeft: Platform.OS === 'web' ? ({ canGoBack, href, label, tintColor }) => canGoBack ? (
              <HeaderBackButton href={href} label={label} tintColor={tintColor} displayMode="minimal"
                onPress={() => router.back()} style={{ minWidth: 44, minHeight: 44, marginHorizontal: 4, justifyContent: 'center' }} />
            ) : null : undefined,
            contentStyle: { backgroundColor: colors.canvas },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
          <Stack.Screen name="tour" options={{ headerShown: false }} />
          <Stack.Screen name="river/[slug]" options={{ title: 'River detail' }} />
          <Stack.Screen name="river-hub/[riverId]" options={{ title: 'River hub' }} />
          <Stack.Screen name="contribute-photo/[slug]" options={{ title: 'Contribute photos' }} />
          <Stack.Screen name="request-route" options={{ title: 'Contribute' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="account" options={{ title: 'Account & backup' }} />
          <Stack.Screen name="trips/index" options={{ title: 'My trips' }} />
          <Stack.Screen name="auth/callback" options={{ title: 'Finish signing in' }} />
          <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
          <Stack.Screen name="terms" options={{ title: 'Terms' }} />
        </Stack>
        </LaunchReadyContext.Provider>
          {Platform.OS === 'android' && <AndroidSystemBarBackgrounds color={colors.canvas} />}
        </View>
        <FeedbackExperience pathname={pathname} />
        {!ready || (!onboardingChecked && !entryRoute) ? (
          <View style={styles.onboardingGate} accessibilityLabel="Loading Paddle Today">
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}
      </ThemeProvider>
    </AppProviders>
  );
}

// Scrolling content can pass behind Android's transparent system bars.
function AndroidSystemBarBackgrounds({ color }: { color: string }) {
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    <View style={{ height: insets.top, backgroundColor: color }} />
    {!keyboardVisible && <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: insets.bottom, backgroundColor: color }} />}
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  onboardingGate: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
    zIndex: 20,
  },
});

function reportNotificationRoutingError(error: unknown) {
  captureAppException(error, { name: 'notification_routing_failed' });
}

const ObservedRootLayout = withObservability(ThemedRootLayout);

export default RootLayout;
