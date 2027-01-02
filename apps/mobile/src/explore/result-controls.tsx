import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { AppButton } from '../components/app-button';
import { activeFilterLabels, type ExploreFilters } from '../components/explore-filter-sheet';
import { tabKeyboardProps } from '../lib/selection-keyboard';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

export type CallRecovery = { count: number; label: string; onShowAll: () => void };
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
  const hasQuery = Boolean(query.trim());
  if (firstPaddle) return <View style={styles.emptyResultsCopy}>
    <Text accessibilityRole="header" style={styles.mapEmptyTitle}>No first paddle matches today</Text>
    <Text style={styles.mapEmptyText}>Try another area or check back another day. An easy route can still have a Watch or Skip call.</Text>
    <AppButton label="Adjust filters" onPress={onFilterPress} />
    {callRecovery && <AppButton label="Leave First paddle · See all calls" variant="secondary" onPress={callRecovery.onShowAll} />}
  </View>;
  return (
    <View style={styles.emptyResultsCopy}>
      <MaterialCommunityIcons name="map-search-outline" color={colors.textMuted} size={32} />
      <Text accessibilityRole="header" style={styles.mapEmptyTitle}>{callRecovery ? callRecovery.label === 'No call' ? 'Matching routes have other calls' : `No ${callRecovery.label} calls match` : map ? 'No routes on this map' : 'No matching routes'}</Text>
      <Text style={styles.mapEmptyText}>
        {callRecovery ? `${callRecovery.count} matching ${callRecovery.count === 1 ? 'route has' : 'routes have'} other calls. Show all calls to review them.` : hasQuery ? 'Try another name, or clear the search and keep your filters.' : 'Try a wider area or fewer filters to find more routes.'}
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
