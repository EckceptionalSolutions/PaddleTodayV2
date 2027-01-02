import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { exactStateName } from '../lib/state-labels';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { routePreviewFactItems } from '../lib/route-facts';
import { routeDecisionPresentation } from '../lib/map-decision';
import type { RouteSearchResult } from '../api/route-search';
import { foregroundRipple, radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { AppButton } from './app-button';
import { QualityPill, decisionColors } from './rating-pill';

export function RouteSearchModal({
  visible,
  query,
  results,
  loadingDetails,
  states,
  topInset,
  bottomInset,
  onChange,
  onClose,
  onOpenRiver,
  onExplore,
  onRequestRoute,
  onExploreState,
  loading = false,
  error,
  onRetry,
  onCreateCustom,
}: {
  visible: boolean;
  query: string;
  results: RouteSearchResult[];
  loadingDetails: boolean;
  states: string[];
  topInset: number;
  bottomInset: number;
  onChange: (query: string) => void;
  onClose: () => void;
  onOpenRiver: (river: RouteSearchResult) => void;
  onExplore: () => void;
  onRequestRoute: () => void;
  onExploreState: (state: string) => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  /** Trip editors select a catalog route or create a private custom route. */
  onCreateCustom?: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const inputRef = useRef<TextInput>(null);
  const stateMatch = !onCreateCustom && exactStateName(query);
  const active = query.trim().length > 0;

  return (
    <Modal visible={visible} animationType={reducedMotion ? 'none' : 'slide'} presentationStyle="fullScreen" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.searchModalScreen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.searchModalContent, { paddingTop: spacing.md + topInset, paddingBottom: spacing.md + bottomInset }]}>
          <View style={styles.searchModalHeader}>
            <View style={styles.searchModalHeaderCopy}>
              <Text accessibilityRole="header" style={styles.searchModalTitle}>Find a route</Text>
              <Text style={styles.searchModalSubtitle}>Search rivers, routes, states, and access points.</Text>
            </View>
            <Pressable style={styles.searchModalClose} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close route search">
              <MaterialCommunityIcons name="close" color={colors.accent} size={20} />
            </Pressable>
          </View>

          <View style={styles.searchModalInputRow}>
            <MaterialCommunityIcons name="magnify" color={colors.accent} size={19} />
            <TextInput
              ref={inputRef}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              value={query}
              onChangeText={onChange}
              placeholder="River, route, region, or state"
              accessibilityLabel="Search rivers and routes"
              placeholderTextColor={colors.textMuted}
              returnKeyType="search"
              onSubmitEditing={() => {
                if (results[0] && (!onCreateCustom || results[0].details)) {
                  onOpenRiver(results[0]);
                  return;
                }

                if (!onCreateCustom) onExplore();
              }}
              style={styles.searchModalInput}
            />
            {active ? (
              <Pressable style={styles.searchModalClear} onPress={() => { onChange(''); inputRef.current?.focus(); }} accessibilityRole="button" accessibilityLabel="Clear search">
                <MaterialCommunityIcons name="close-circle" color={colors.textMuted} size={19} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            style={styles.searchModalResults}
            contentContainerStyle={styles.searchModalResultsContent}
            keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}
            keyboardShouldPersistTaps="handled"
          >
            {error ? (
              <View style={styles.searchModalEmpty}>
                <Text accessibilityRole="alert" style={styles.searchModalEmptyText}>{error}</Text>
                <AppButton label="Retry route search" onPress={() => onRetry?.()} />
              </View>
            ) : null}
            {stateMatch && <AppButton label={'Browse ' + stateMatch + ' routes'} icon="map-marker-outline"
              onPress={() => onExploreState(stateMatch)} />}
            {loading && !results.length ? (
              <View style={styles.searchModalEmpty}>
                <Text style={styles.searchModalEmptyText}>Loading all routes…</Text>
              </View>
            ) : error && results.length === 0 ? null : !active ? (
              <>
                <View style={styles.searchModalEmpty}>
                  <Text style={styles.searchModalEmptyTitle}>Start typing to search routes</Text>
                  <Text style={styles.searchModalEmptyText}>Try a river name, nearby city, state, put-in, or take-out.</Text>
                </View>
                <View style={styles.searchStateSection}>
                  <Text accessibilityRole="header" style={styles.searchStateTitle}>Browse by state</Text>
                  <View style={styles.searchStateGrid}>
                    {states.map((state) => (
                      <Pressable
                        key={state}
                        accessibilityRole="button"
                        accessibilityLabel={`Browse ${stateLabel(state)} routes`}
                        style={styles.searchStateChip}
                        onPress={() => onExploreState(state)}
                        android_ripple={foregroundRipple}
                      >
                        <Text style={styles.searchStateText}>{stateLabel(state)}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </>
            ) : results.length > 0 ? (
              <View style={styles.knownSearchResults}>
                {loading && <Text style={styles.knownSearchMeta}>Nearby matches · Searching all routes…</Text>}
                {stateMatch && <Text style={styles.knownSearchMeta}>River and place matches in any state</Text>}
                {results.map(result => {
                  const { entry, details, routeCount } = result;
                  const river = details?.river ?? entry;
                  const group = !onCreateCustom && routeCount > 1 && !entry.onlyMatch;
                  const decision = !group && details ? routeDecisionPresentation(details) : undefined;
                  const tone = !group && details && searchScoreTone(details, colors);
                  const disabled = Boolean(onCreateCustom && !details);
                  return (
                    <Pressable accessibilityRole="button" accessibilityLabel={`${onCreateCustom ? 'Choose' : 'View'} ${river.name}: ${river.reach}`} disabled={disabled} accessibilityState={{ disabled }}
                      key={entry.slug} style={styles.knownSearchResult} onPress={() => onOpenRiver(result)}>
                      {tone && <View style={[styles.knownSearchScore, tone.score]}>
                        <Text style={[styles.knownSearchScoreText, tone.text]}>{decision?.score ?? '—'}</Text>
                      </View>}
                      <View style={styles.knownSearchCopy}>
                        <View style={styles.knownSearchTopLine}>
                          <Text style={styles.knownSearchName}>{river.name}</Text>
                          {details && decision && <QualityPill rating={details.rating} readiness={decision.readiness} />}
                        </View>
                        <Text style={styles.knownSearchMeta}>
                          {[stateLabel(river.state), river.region,
                            routeCount > 1 ? [decision && decision.scoreLabel, entry.onlyMatch ? '1 matching route' : `${routeCount} routes`].filter(Boolean).join(' · ') : '1 route',
                          ].filter(Boolean).join(' - ')}
                        </Text>
                        <Text style={styles.knownSearchReach}>{group ? 'Compare routes on this river' : river.reach}</Text>
                        {group ? null : details ? <View style={styles.knownSearchFacts}>
                          {routePreviewFactItems(details.river).map(fact => <Text key={fact} style={styles.knownSearchFact}>{fact}</Text>)}
                        </View> : <Text style={styles.knownSearchMeta}>{loadingDetails ? 'Loading route details…' : 'Route details unavailable'}</Text>}
                      </View>
                      <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={21} />
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={styles.knownSearchEmpty}>
                <Text style={styles.knownSearchEmptyTitle}>No route found</Text>
                <Text style={styles.searchModalEmptyText}>{onCreateCustom ? 'Try another name or create a custom route for this paddle.' : 'Open Explore to browse all rivers.'}</Text>
                {!onCreateCustom && <AppButton label="Open Explore map" variant="secondary" onPress={onExplore} />}
              </View>
            )}
          </ScrollView>
          {onCreateCustom ? (
            <AppButton label="Create a custom route" icon="pencil-outline" variant="secondary" onPress={onCreateCustom} />
          ) : (
            <AppButton label="Request a Route" icon="plus-circle-outline" onPress={onRequestRoute}
              variant={active && !loading && !results.length ? 'primary' : 'secondary'} />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function searchScoreTone(river: RiverSummaryApiItem, colors: AppColors) {
  const tone = decisionColors(river.rating, river.river.scoreEligibility === 'planning' ? 'withheld' : river.readiness.status, colors);
  return { score: { backgroundColor: tone.backgroundColor }, text: { color: tone.textColor } };
}

function stateLabel(state: string) {
  return state
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  knownSearchResults: {
    gap: spacing.xs,
  },
  knownSearchResult: {
    minHeight: 92,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
  },
  knownSearchScore: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  knownSearchScoreText: {
    color: colors.accentDeep,
    fontSize: 16,
    fontWeight: '900',
  },
  knownSearchCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  knownSearchTopLine: {
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  knownSearchName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  knownSearchMeta: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  knownSearchReach: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  knownSearchFacts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  knownSearchFact: {
    maxWidth: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.canvasMuted,
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  knownSearchEmpty: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: 4,
  },
  knownSearchEmptyTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  searchModalScreen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  searchModalContent: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    flex: 1,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
  },
  searchModalHeaderCopy: { flex: 1, minWidth: 0 },
  searchModalClear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  searchModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  searchModalTitle: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '900',
  },
  searchModalSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    marginTop: 3,
  },
  searchModalClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchModalInputRow: {
    minHeight: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  searchModalInput: {
    flex: 1,
    minWidth: 0,
    color: colors.text,
    fontSize: 16,
    paddingVertical: 10,
  },
  searchModalResults: {
    flex: 1,
  },
  searchModalResultsContent: {
    gap: spacing.sm,
    paddingBottom: spacing.lg,
  },
  searchModalEmpty: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  searchModalEmptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  searchModalEmptyText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  searchStateSection: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    padding: spacing.md,
    gap: spacing.sm,
  },
  searchStateTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  searchStateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  searchStateChip: {
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchStateText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '900',
  },
});
