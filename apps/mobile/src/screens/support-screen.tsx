import { boardGreen, BoardHeader } from '../components/board-design';
import { WebReady } from '../components/web-ready';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RiverCatalogItem } from '@paddletoday/api-contract';
import { useRiverCatalogQuery } from '../api/queries';
import { SectionCard } from '../components/section-card';
import { AppearanceSettings } from '../components/appearance-settings';
import { AppRefreshNotice } from '../components/app-state';
import { SupportedStatePicker } from '../components/supported-state-picker';
import { appDiagnosticRows } from '../lib/app-diagnostics';
import { resolveApiBaseUrl, resolveApiUrl } from '../lib/api-base-url';
import { captureAppException, observabilityStatus, trackAppEvent } from '../lib/observability';
import { useFeedbackEntry } from '../hooks/use-feedback-entry';
import { openExternalUrl } from '../lib/external-links';
import { buildRouteGroupMeta, routeGroupMetaForRoute, uniqueRoutesByRiver } from '../lib/route-groups';
import { androidBottomInset } from '../lib/safe-area';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { useAccountStatus } from '../hooks/use-account-status';
import { accountSupportSubtitle } from '../lib/account-status';

type DiagnosticState = 'idle' | 'checking' | 'ok' | 'error';

const FREQUENT_SOURCES = [
  { label: 'USGS Water Data', detail: 'River gauges and water observations.', url: 'https://waterdata.usgs.gov/' },
  { label: 'National Weather Service', detail: 'Forecasts, warnings, and radar.', url: 'https://www.weather.gov/' },
  { label: 'Minnesota DNR', detail: 'Water trails, access, and state guidance.', url: 'https://www.dnr.state.mn.us/' },
  { label: 'Wisconsin DNR', detail: 'Access, regulations, and paddling resources.', url: 'https://dnr.wisconsin.gov/' },
  { label: 'Iowa DNR', detail: 'Water trails, access, and state guidance.', url: 'https://naturalresources.iowa.gov/' },
];

export default function SupportScreen() {
  return <WebReady title="Loading app help"><SupportContent /></WebReady>;
}

function SupportContent() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const account = useAccountStatus();
  const feedback = useFeedbackEntry('/more');
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom);
  const [panel, setPanel] = useState<'safety' | 'help' | 'rivers' | 'diagnostics' | null>(null);
  const summaryQuery = useRiverCatalogQuery(panel === 'rivers');
  const [summaryRetrying, setSummaryRetrying] = useState(false);
  const summaryRetryInFlight = useRef(false);
  const [diagnosticState, setDiagnosticState] = useState<DiagnosticState>('idle');
  const diagnosticRequest = useRef<AbortController | null>(null);
  useEffect(() => () => {
    const request = diagnosticRequest.current;
    diagnosticRequest.current = null;
    request?.abort();
  }, []);
  const [diagnosticText, setDiagnosticText] = useState('Ready to check the route feed.');
  const [selectedSupportedState, setSelectedSupportedState] = useState<string | null>(null);
  const rivers = summaryQuery.data?.rivers ?? [];
  const routeCounts = useMemo(() => buildRouteGroupMeta(rivers), [rivers]);
  const supportedStates = useMemo(() => supportedRiverStates(rivers), [rivers]);
  const activeSupportedState = supportedStates.find((state) => state.state === selectedSupportedState) ?? supportedStates[0] ?? null;
  const diagnostics = observabilityStatus();
  const showReleaseDiagnostics = diagnostics.environment !== 'production';

  useEffect(() => {
    if (!activeSupportedState || selectedSupportedState === activeSupportedState.state) {
      return;
    }

    setSelectedSupportedState(activeSupportedState.state);
  }, [activeSupportedState, selectedSupportedState]);

  async function runDiagnostic() {
    if (diagnosticRequest.current) return;
    const controller = new AbortController();
    diagnosticRequest.current = controller;
    trackAppEvent('api_diagnostic_started', {
      apiBaseUrl: resolveApiBaseUrl(),
    });
    setDiagnosticState('checking');
    setDiagnosticText('Checking route availability…');

    const startedAt = Date.now();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(resolveApiUrl('/api/rivers/summary.json'), {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      const text = await response.text();
      if (diagnosticRequest.current !== controller) return;
      const elapsed = Date.now() - startedAt;
      clearTimeout(timeout);

      if (!response.ok) {
        setDiagnosticState('error');
        setDiagnosticText(response.status === 429 ? 'Too many connection checks. Wait a moment and try again.'
          : 'PaddleToday could not load routes right now. Please try again shortly.');
        trackAppEvent('api_diagnostic_failed', {
          status: response.status,
          elapsedMs: elapsed,
        });
        return;
      }

      const parsed = JSON.parse(text) as { rivers?: unknown } | null;
      if (!parsed || !Array.isArray(parsed.rivers)) {
        throw new Error('The server responded, but the route feed was missing. Please try again.');
      }
      const riverCount = parsed.rivers.length;
      setDiagnosticState('ok');
      setDiagnosticText(
        riverCount === 0 ? 'Connected. No routes were returned.' : `Connected. ${riverCount} ${riverCount === 1 ? 'route' : 'routes'} available.`
      );
      trackAppEvent('api_diagnostic_succeeded', {
        elapsedMs: elapsed,
        riverCount,
      });
    } catch (error) {
      if (diagnosticRequest.current !== controller) return;
      clearTimeout(timeout);
      setDiagnosticState('error');
      setDiagnosticText(controller.signal.aborted ? 'The connection check timed out. Please try again.'
        : error instanceof SyntaxError ? 'PaddleToday returned unreadable route information. Please try again shortly.'
        : error instanceof Error && error.message === 'The server responded, but the route feed was missing. Please try again.' ? error.message
        : 'Could not reach PaddleToday. Check your internet connection and try again.');
      captureAppException(error, {
        name: 'api_diagnostic_failed',
        extra: {
          apiBaseUrl: resolveApiBaseUrl(),
        },
      });
    } finally {
      clearTimeout(timeout);
      if (diagnosticRequest.current === controller) diagnosticRequest.current = null;
    }
  }

  return (
    <ScrollView
      {...feedback.scrollProps}
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: 0,
          paddingBottom: spacing.xl + bottomContentInset,
        },
      ]}
    >
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <BoardHeader title="Settings and help" />
      </View>
      <Text accessibilityRole="header" style={styles.groupTitle}>Settings</Text>
      <ActionRow icon="account-circle-outline" title="Account & backup" body={accountSupportSubtitle(account)} onPress={() => router.push('/account' as never)} />
      <AppearanceSettings />
      <ActionRow icon="bell-outline" title="Notification settings" body="Choose nearby Today and Weekend alerts." onPress={() => router.push('/notifications' as never)} />

      <Text accessibilityRole="header" style={styles.groupTitle}>On the water</Text>
      <ActionRow icon="shield-check-outline" title="Before you launch" body="Safety checklist and official sources"
        expanded={panel === 'safety'} onPress={() => setPanel(panel === 'safety' ? null : 'safety')} />
      {panel === 'safety' ? <>
        <SectionCard title="Launch checklist" subtitle="Use PaddleToday to plan. Check conditions at the launch.">
          <View style={styles.list}>
            <SafetyRow icon="waves" title="Check official sources" body="Confirm gauges, weather, closures, and access status before launching." />
            <SafetyRow icon="weather-lightning" title="Conditions change fast" body="Strainers, storms, construction, and water levels can change after the app refreshes." />
            <SafetyRow icon="shield-check-outline" title="Match the route to your group" body="Bring proper gear and skip routes that do not fit the paddlers, season, or current conditions." />
          </View>
        </SectionCard>

        <SectionCard title="Frequently used sources" subtitle="Official places to verify conditions before a trip.">
          <View style={styles.sourceList}>
            {FREQUENT_SOURCES.map((source) => (
              <Pressable
                key={source.label}
                style={styles.sourceRow}
                onPress={() => openUrl(source.url)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${source.label}`}
              >
                <View style={styles.sourceCopy}>
                  <Text style={styles.sourceTitle}>{source.label}</Text>
                  <Text style={styles.sourceDetail}>{source.detail}</Text>
                </View>
                <MaterialCommunityIcons name="open-in-new" color={colors.accent} size={19} />
              </Pressable>
            ))}
          </View>
        </SectionCard>
      </> : null}

      <ActionRow icon="map-search-outline" title="Supported rivers" body="Browse by state"
        expanded={panel === 'rivers'} onPress={() => setPanel(panel === 'rivers' ? null : 'rivers')} />
      {panel === 'rivers' ? <>
        <SectionCard title="Rivers by state">
          <AppRefreshNotice
            isError={summaryQuery.isError || summaryRetrying}
            retrying={summaryRetrying}
            dataUpdatedAt={summaryQuery.dataUpdatedAt}
            label={summaryQuery.data ? 'Showing the last available supported rivers.' : 'Supported rivers could not load.'}
            actionLabel="Retry supported rivers"
            onRetry={() => {
              if (summaryRetryInFlight.current) return;
              summaryRetryInFlight.current = true;
              setSummaryRetrying(true);
              void summaryQuery.refetch().finally(() => {
                summaryRetryInFlight.current = false;
                setSummaryRetrying(false);
              });
            }}
          />
          {summaryQuery.isPending && !summaryQuery.data && !summaryRetrying ? (
            <Text style={styles.supportedEmptyText}>Loading supported rivers.</Text>
          ) : summaryQuery.data ? (
            <View style={styles.supportedStates}>
              <View style={styles.supportedSummary}>
                <Text style={styles.supportedSummaryValue}>{rivers.length}</Text>
                <Text style={styles.supportedSummaryText}>
                  {rivers.length === 1 ? 'route' : 'routes'} across {supportedStates.length} {supportedStates.length === 1 ? 'state' : 'states'}
                </Text>
              </View>
              {activeSupportedState && supportedStates.length > 1 ? <SupportedStatePicker
                options={supportedStates.map(state => ({ value: state.state, label: stateLabel(state.state), count: state.rivers.length }))}
                value={activeSupportedState.state} onChange={setSelectedSupportedState} /> : null}
              {activeSupportedState ? (
                <View style={styles.supportedStateGroup}>
                  <View style={styles.supportedStateHeader}>
                    <Text style={styles.supportedStateTitle}>{stateLabel(activeSupportedState.state)}</Text>
                    <Text style={styles.supportedStateCount}>{activeSupportedState.rivers.length} {activeSupportedState.rivers.length === 1 ? 'river' : 'rivers'}</Text>
                  </View>
                  <View style={styles.supportedRiverList}>
                    {activeSupportedState.rivers.map((river) => {
                      const routeCount = routeGroupMetaForRoute(river, routeCounts).routeCount;
                      return (
                        <Pressable
                          key={river.river.riverId ?? river.river.slug}
                          style={styles.supportedRiverRow}
                          onPress={() => openSupportedRiver(router, river, routeCount)}
                          android_ripple={foregroundRipple}
                          accessibilityRole="button"
                          accessibilityLabel={`Browse ${river.river.name}: ${routeCount} ${routeCount === 1 ? 'route' : 'routes'}`}
                        >
                          <View style={styles.supportedRiverIcon}>
                            <MaterialCommunityIcons name="waves" color={colors.accent} size={22} accessible={false} />
                          </View>
                          <View style={styles.supportedRiverCopy}>
                            <Text style={styles.supportedRiverName}>{river.river.name}</Text>
                            <Text style={styles.supportedRiverMeta}>
                              {[river.river.region, routeCount > 1 ? `${routeCount} routes` : '1 route'].filter(Boolean).join(' · ')}
                            </Text>
                          </View>
                          <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={21} />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
        </SectionCard>
      </> : null}

      <Text accessibilityRole="header" style={styles.groupTitle}>Support</Text>
      <View onLayout={feedback.onEntryLayout}>
        <ActionRow icon="message-text-outline" title="Send feedback" body="Share an idea or report a problem." onPress={feedback.open} />
      </View>
      <ActionRow icon="help-circle-outline" title="Help and support" body="App tour, email, route requests and policies"
        expanded={panel === 'help'} onPress={() => setPanel(panel === 'help' ? null : 'help')} />
      {panel === 'help' ? <>
        <SectionCard title="Help and policies">
          <View style={styles.actionList}>
            <ActionRow icon="information-outline" title="Take the app tour" body="Review scores, conditions, and route details whenever you like." onPress={() => router.push('/tour' as never)} />
            <ActionRow icon="email-outline" title="Email support" body="hello@paddletoday.com" onPress={() => openUrl('mailto:hello@paddletoday.com')} />
            {showReleaseDiagnostics ? (
              <ActionRow icon="bug-outline" title="Email app diagnostics" body="Send build, connection, and environment details." onPress={() => openUrl(buildDiagnosticsEmailUrl())} />
            ) : null}
            <ActionRow icon="plus-circle-outline" title="Request a route" body="Send river, area, access, and notes." onPress={() => router.push('/request-route')} />
            <ActionRow icon="shield-check-outline" title="Privacy policy" body="How app and route information is handled." onPress={() => router.push('/privacy')} />
            <ActionRow icon="file-document-outline" title="Terms and safety" body="Use, safety, and submission terms." onPress={() => router.push('/terms')} />
          </View>
        </SectionCard>
      </> : null}

      <ActionRow icon="connection" title="Troubleshooting" body="Check the connection when routes fail to load"
        expanded={panel === 'diagnostics'} onPress={() => setPanel(panel === 'diagnostics' ? null : 'diagnostics')} />
      {panel === 'diagnostics' ? <>
        <SectionCard title="Connection check" subtitle="Use this when routes do not load.">
          <View style={styles.diagnosticCard}>
            <View style={[styles.diagnosticIcon, diagnosticTone(diagnosticState, styles)]}>
              <MaterialCommunityIcons name={diagnosticIcon(diagnosticState)} color={colors.onAccent} size={20} />
            </View>
            <View style={styles.diagnosticCopy}>
              <Text style={styles.diagnosticTitle}>{diagnosticTitle(diagnosticState)}</Text>
              <Text accessibilityLiveRegion="polite" style={styles.diagnosticText}>{diagnosticText}</Text>
            </View>
          </View>
          <Pressable
            style={[styles.primaryButton, diagnosticState === 'checking' ? styles.primaryButtonDisabled : null]}
            disabled={diagnosticState === 'checking'}
            accessibilityRole="button"
            accessibilityLabel="Check connection"
            accessibilityState={{ disabled: diagnosticState === 'checking', busy: diagnosticState === 'checking' }}
            aria-busy={diagnosticState === 'checking'}
            onPress={() => void runDiagnostic()}
          >
            <MaterialCommunityIcons name="refresh" color={colors.onAccent} size={18} />
            <Text style={styles.primaryButtonText}>{diagnosticState === 'checking' ? 'Checking...' : 'Check connection'}</Text>
          </Pressable>
        </SectionCard>

        {showReleaseDiagnostics ? (
          <SectionCard title="Observability" subtitle={diagnostics.enabled
            ? 'Release diagnostics are enabled for this build.'
            : 'Release diagnostics are not enabled for this build.'}>
          <View style={styles.observabilityCard}>
            <Text style={styles.observabilityLabel}>Status</Text>
            <Text style={styles.observabilityValue}>
              {diagnostics.enabled ? 'Enabled' : 'Not configured'}
            </Text>
            <Text style={styles.observabilityMeta}>
              {diagnostics.environment} · {diagnostics.release}
            </Text>
          </View>
          </SectionCard>
        ) : null}

        {showReleaseDiagnostics ? (
          <SectionCard title="Build details" subtitle="Share these values when a TestFlight or Play test build has an issue.">
          <View style={styles.diagnosticTable}>
            {appDiagnosticRows().map((row) => (
              <View key={row.label} style={styles.diagnosticRow}>
                <Text style={styles.diagnosticRowLabel}>{row.label}</Text>
                <Text selectable style={styles.diagnosticRowValue}>{row.value}</Text>
              </View>
            ))}
          </View>
          </SectionCard>
        ) : null}
      </> : null}

    </ScrollView>
  );
}

function SafetyRow({
  icon,
  title,
  body,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  body: string;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.safetyRow}>
      <View style={styles.rowIcon}>
        <MaterialCommunityIcons name={icon} color={colors.accent} size={19} />
      </View>
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowBody}>{body}</Text>
      </View>
    </View>
  );
}

function ActionRow({
  icon,
  title,
  body,
  expanded,
  onPress,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  body: string;
  expanded?: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable style={styles.actionRow} onPress={onPress} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={body}
      accessibilityState={{ expanded }} aria-expanded={expanded}>
      <View style={styles.rowIcon}>
        <MaterialCommunityIcons name={icon} color={colors.accent} size={19} />
      </View>
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowBody}>{body}</Text>
      </View>
      <MaterialCommunityIcons name={expanded === undefined ? 'chevron-right' : expanded ? 'chevron-up' : 'chevron-down'} color={colors.textMuted} size={22} />
    </Pressable>
  );
}

function diagnosticTitle(state: DiagnosticState) {
  if (state === 'checking') return 'Checking connection';
  if (state === 'ok') return 'Route feed is reachable';
  if (state === 'error') return 'Connection check failed';
  return 'Ready to check';
}

function diagnosticIcon(state: DiagnosticState): keyof typeof MaterialCommunityIcons.glyphMap {
  if (state === 'checking') return 'progress-clock';
  if (state === 'ok') return 'check';
  if (state === 'error') return 'alert-outline';
  return 'server-network';
}

function diagnosticTone(state: DiagnosticState, styles: ReturnType<typeof createStyles>) {
  if (state === 'ok') return styles.diagnosticOk;
  if (state === 'error') return styles.diagnosticError;
  return styles.diagnosticIdle;
}

function openUrl(url: string) {
  trackAppEvent('support_link_opened', {
    target: url.startsWith('mailto:') ? 'email' : url,
  });
  void openExternalUrl(url, url.startsWith('mailto:') ? 'Email' : 'Link');
}

function buildDiagnosticsEmailUrl() {
  const diagnostics = appDiagnosticRows()
    .map((row) => `${row.label}: ${row.value}`)
    .join('\n');
  const body = [
    'What happened?',
    '',
    '',
    'What did you expect?',
    '',
    '',
    'Diagnostics:',
    diagnostics,
  ].join('\n');

  return `mailto:hello@paddletoday.com?subject=${encodeURIComponent('PaddleToday app issue')}&body=${encodeURIComponent(body)}`;
}

function supportedRiverStates(rivers: RiverCatalogItem[]) {
  const grouped = new Map<string, RiverCatalogItem[]>();

  rivers.forEach((river) => {
    const state = river.river.state;
    grouped.set(state, [...(grouped.get(state) ?? []), river]);
  });

  return [...grouped.entries()]
    .map(([state, stateRivers]) => ({
      state,
      rivers: uniqueRoutesByRiver(stateRivers).sort((left, right) => left.river.name.localeCompare(right.river.name)),
    }))
    .sort((left, right) => left.state.localeCompare(right.state));
}

function openSupportedRiver(
  router: ReturnType<typeof useRouter>,
  river: RiverCatalogItem,
  routeCount: number
) {
  if (river.river.riverId && routeCount > 1) {
    router.push({ pathname: '/river-hub/[riverId]', params: { riverId: river.river.riverId } });
    return;
  }

  router.push({ pathname: '/river/[slug]', params: { slug: river.river.slug } });
}

function stateLabel(state: string) {
  return state
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  header: { marginHorizontal: -spacing.md, backgroundColor: boardGreen },
  groupTitle: {
    color: colors.accentDeep, fontSize: 16, lineHeight: 22, fontWeight: '800',
    marginTop: spacing.sm, paddingHorizontal: spacing.xs,
  },
  list: {
    gap: spacing.md,
  },
  actionList: {
    gap: spacing.sm,
  },
  supportedStates: {
    gap: spacing.md,
  },
  supportedSummary: {
    minHeight: 54,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  supportedSummaryValue: {
    color: colors.accentDeep,
    fontSize: 22,
    fontWeight: '900',
  },
  supportedSummaryText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  supportedStateGroup: {
    gap: spacing.sm,
  },
  supportedStateHeader: {
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  supportedStateTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
  },
  supportedStateCount: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  supportedRiverList: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  supportedRiverRow: {
    minHeight: 66,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
  },
  supportedRiverIcon: {
    backgroundColor: colors.accentSoft,
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportedRiverCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  supportedRiverName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  supportedRiverMeta: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  supportedEmptyText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  safetyRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionRow: {
    minHeight: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  sourceList: {
    gap: spacing.sm,
  },
  sourceRow: {
    minHeight: 58,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sourceCopy: {
    flex: 1,
    gap: 2,
  },
  sourceTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  sourceDetail: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  rowBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  diagnosticCard: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  diagnosticIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diagnosticIdle: {
    backgroundColor: colors.accent,
  },
  diagnosticOk: {
    backgroundColor: colors.strong,
  },
  diagnosticError: {
    backgroundColor: colors.noGo,
  },
  diagnosticCopy: {
    flex: 1,
    gap: 2,
  },
  diagnosticTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  diagnosticText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  primaryButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: spacing.md,
  },
  primaryButtonDisabled: {
    opacity: 0.64,
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '900',
  },
  observabilityCard: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: 3,
  },
  observabilityLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  observabilityValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  observabilityMeta: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  diagnosticTable: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  diagnosticRow: {
    minHeight: 46,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 3,
  },
  diagnosticRowLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
  },
  diagnosticRowValue: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
});
