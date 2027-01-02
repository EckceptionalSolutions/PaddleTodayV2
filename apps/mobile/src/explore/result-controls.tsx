import { useState } from 'react';
import { routeHazardLabels } from '@paddletoday/api-contract';
import { routeDecisionPresentation } from '../lib/map-decision';
import type { ExploreRiver } from '../lib/explore-map-model';
import { exploreWarning } from './caution';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { AppButton } from '../components/app-button';
import { activeFilterLabels, type ExploreFilters } from '../components/explore-filter-sheet';
import { tabKeyboardProps } from '../lib/selection-keyboard';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

export type CallRecovery = { forLater: ExploreRiver[]; onReview: (route: ExploreRiver) => void; count: number; label: string; onShowAll: () => void };
export const callFilterLabel = (status: ExploreFilters['status']) => ({ any: 'All calls', clean: 'Paddle', watch: 'Watch', 'no-call': 'No call', skip: 'Skip' })[status];

export function filterButtonLabel(count: number) {
  return count === 0 ? 'Filters' : count === 1 ? '1 active filter' : count + ' active filters';
}

export function ExploreEmptyResults({ firstPaddle, map = false, query, callRecovery, onClear, onFilterPress }: {
  firstPaddle?: boolean;
  map?: boolean;
  query: string;
  callRecovery: CallRecovery | null;
  onClear: () => void;
  onFilterPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [review, setReview] = useState(false);
  const hasQuery = Boolean(query.trim());
  const filteredSearch = hasQuery && callRecovery;
  if (firstPaddle) return <View style={styles.emptyResultsCopy}>
    <Text accessibilityRole="header" style={styles.mapEmptyTitle}>No beginner matches today</Text>
    <Text style={styles.mapEmptyText}>Try another area or check back tomorrow. Easy routes can still be rated Watch or Skip.</Text>
    {!!callRecovery?.forLater.length && <>
      <AppButton label={review ? 'Hide planning ideas' : 'See routes for another day'} expanded={review}
        onPress={() => setReview(value => !value)} />
      {review && <>
        <Text style={styles.mapEmptyText}>These short routes failed today’s checks. Recheck conditions before making plans.</Text>
        {callRecovery.forLater.map(route => {
          const call = routeDecisionPresentation(route);
          const warning = [...new Set([route.readiness.reason || route.summary.shortExplanation,
            exploreWarning(route)].filter(Boolean))].join(' · ');
          const hazards = route.river.safetyProfile?.hazards.map(key => key === 'strainers'
            ? 'Branches that can trap a boat' : key === 'fast_rise' ? 'Water can rise quickly' : routeHazardLabels[key]).join(' · ');
          return <View key={route.river.slug} style={styles.laterCard}>
            <Text style={styles.laterTitle}>{route.river.name} · {call.label}</Text>
            <Text style={styles.laterText}>{route.river.reach}</Text>
            <Text style={styles.laterText}>{route.river.estimatedPaddleTime}</Text>
            {!!warning && <Text style={styles.laterText}>{warning}</Text>}
            {!!hazards && <Text style={styles.laterText}>{hazards}</Text>}
            <AppButton variant="secondary" label="Review route" accessibilityLabel={'Review route ' + route.river.reach}
              onPress={() => callRecovery.onReview(route)} />
          </View>;
        })}
      </>}
    </>}
    <AppButton label="Adjust filters" variant={callRecovery?.forLater.length ? 'secondary' : 'primary'} onPress={onFilterPress} />
    {callRecovery && <AppButton label="Leave First paddle · Show all statuses" variant="secondary" onPress={callRecovery.onShowAll} />}
  </View>;
  return (
    <View style={styles.emptyResultsCopy}>
      <MaterialCommunityIcons name="map-search-outline" color={colors.textMuted} size={32} />
      <Text accessibilityRole="header" style={styles.mapEmptyTitle}>{filteredSearch
        ? `${filteredSearch.count} ${filteredSearch.count === 1 ? 'route matches' : 'routes match'} “${query.trim()}”`
        : callRecovery ? callRecovery.label === 'No call' ? 'All matching routes have an assessment' : `No routes rated ${callRecovery.label}` : map ? 'No routes on this map' : 'No matching routes'}</Text>
      <Text style={styles.mapEmptyText}>
        {filteredSearch ? `Hidden by the ${filteredSearch.label} filter. Show all statuses to review conditions.`
          : callRecovery ? `${callRecovery.count} ${callRecovery.count === 1 ? 'route has' : 'routes have'} other statuses.` : hasQuery ? 'Try another name, or clear the search and keep your filters.' : 'Try a wider area or fewer filters to find more routes.'}
      </Text>
      {callRecovery ? <AppButton label={callRecovery.count === 1 ? 'Show 1 route' : 'Show all ' + callRecovery.count + ' routes'} onPress={callRecovery.onShowAll} /> : null}
      <AppButton label={hasQuery ? 'Clear route search' : 'Adjust filters'} variant={callRecovery ? 'secondary' : 'primary'} onPress={hasQuery ? onClear : onFilterPress} />
    </View>
  );
}

export function ExploreViewToggle({
  mode,
  compact = false,
  onChange,
}: {
  mode: 'map' | 'list';
  compact?: boolean;
  onChange: (mode: 'map' | 'list') => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const iconsOnly = compact && width / fontScale < 320;
  return (
    <View style={[styles.viewModeToggle, iconsOnly && styles.compactViewToggle]} accessibilityRole="tablist" accessibilityLabel="Explore view">
      {(['map', 'list'] as const).map((option, index) => {
        const selected = mode === option;
        return (
          <Pressable
            key={option}
            style={[styles.viewModeButton, iconsOnly && styles.compactViewButton, selected ? styles.viewModeButtonSelected : null]}
            onPress={() => onChange(option)}
            accessibilityRole="tab"
            accessibilityLabel={`${option} view`}
            accessibilityState={{ selected }}
            aria-selected={selected}
            {...tabKeyboardProps(index, selected, 2, (next) => onChange(next === 0 ? 'map' : 'list'))}
          >
            <MaterialCommunityIcons
              name={option === 'map' ? 'map-outline' : 'format-list-bulleted'}
              color={selected ? colors.onAccent : colors.accent}
              size={iconsOnly ? 20 : 16}
            />
            {!iconsOnly && <Text style={[styles.viewModeButtonText, selected ? styles.viewModeButtonTextSelected : null]}>
              {option === 'map' ? 'Map' : 'List'}
            </Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

export function ExploreFilterButton({ filters, onPress, floating = false }: {
  filters: ExploreFilters;
  onPress: () => void;
  floating?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  // Search and area are already shown. The badge counts only choices hidden in the sheet.
  const labels = activeFilterLabels({ ...filters, query: '' }, true);
  const call = filters.status === 'any' ? '' : callFilterLabel(filters.status);
  const extra = activeFilterLabels({ ...filters, query: '', state: '', status: 'any' }, false).length;
  const badge = extra ? (call ? `${call} +${extra}` : String(extra)) : call;
  return (
    <Pressable style={[styles.filterButton, floating && styles.floating]} accessibilityRole="button"
      accessibilityLabel={filterButtonLabel(labels.length)} accessibilityHint={labels.join(', ') || 'All calls'} onPress={onPress}>
      <MaterialCommunityIcons name="tune-variant" color={colors.accent} size={17} />
      <Text style={styles.filterText}>Filters</Text>
      {!!badge && <Text style={styles.filterValue}>{badge}</Text>}
    </Pressable>
  );
}
