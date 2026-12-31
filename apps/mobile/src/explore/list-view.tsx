import { exploreSegmentLabel } from '../lib/explore-segments';
import { LocationStorageNotice } from '../components/location-storage-notice';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { ExploreSearchBar } from '../components/explore-controls';
import { ActiveFilterStrip, type ExploreFilters } from '../components/explore-filter-sheet';
import { ExploreCard } from './explore-card';
import type { ExploreRiver } from '../lib/explore-map-model';
import { routeGroupMetaForRoute } from '../lib/route-groups';
import { spacing } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { segmentEndpointLabel } from './filters';
import { type CallRecovery, filterButtonLabel, ExploreEmptyResults, ExploreViewToggle } from './result-controls';
import { createStyles } from './styles';

export function ExploreListView({
  locationReady,
  hasRadius,
  preferenceNotice,
  scopeControl,
  locationControl,
  callRecovery,
  activeFilterCount,
  bottomInset,
  filters,
  searchQuery,
  searchArea, onRemoveFilter, calls, previewControl,
  onSearchSubmit,
  refreshNotice,
  groupedResults,
  resultLabel,
  routeCounts,
  topInset,
  onFilterPress,
  onOpenRoute,
  onPrepareRoute,
  onOpenRiverRoutes,
  onSearchChange,
  onToggleSaved,
  onViewModeChange,
  isSaved,
}: {
  preferenceNotice: ReactNode;
  scopeControl: ReactNode;
  locationControl: ReactNode;
  callRecovery: CallRecovery | null;
  activeFilterCount: number;
  locationReady: boolean;
  hasRadius: boolean;
  bottomInset: number;
  filters: ExploreFilters;
  searchQuery: string;
  searchArea: ReactNode;
  calls: ReactNode;
  previewControl: ReactNode;
  onRemoveFilter: (key: keyof ExploreFilters) => void;
  onSearchSubmit: () => void;
  refreshNotice: ReactNode;
  groupedResults: ExploreRiver[];
  resultLabel: string;
  routeCounts: ReadonlyMap<string, number>;
  topInset: number;
  onFilterPress: () => void;
  onOpenRoute: (route: ExploreRiver) => void;
  onPrepareRoute: (route: ExploreRiver) => void;
  onOpenRiverRoutes: (route: ExploreRiver) => void;
  onSearchChange: (query: string) => void;
  onToggleSaved: (river: RiverSummaryApiItem) => void;
  onViewModeChange: (mode: 'map' | 'list') => void;
  isSaved: (slug: string) => boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 384;
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);

  function openRoute(route: ExploreRiver) {
    if (route.selectedSegment) {
      onOpenRoute(route);
      return;
    }

    if (route.river.riverId && routeGroupMetaForRoute(route, routeCounts).routeCount > 1) {
      onOpenRiverRoutes(route);
      return;
    }

    onOpenRoute(route);
  }

  return (
    <View style={styles.exploreListScreen}>
      <FlatList
        data={groupedResults}
        keyExtractor={(item) => item.river.slug}
        contentContainerStyle={[
          styles.exploreListContent,
          { paddingTop: topInset + spacing.md, paddingBottom: spacing.xl + bottomInset },
        ]}
        ListHeaderComponent={(
          <View style={styles.exploreListHeader}>
            {preferenceNotice}
            <LocationStorageNotice />
            {refreshNotice}
            <View style={styles.exploreListTitleRow}>
              <View style={styles.exploreListTitleCopy}>
                <Text accessibilityRole="header" style={[styles.exploreListTitle, narrow && { fontSize: 19 }]}>Explore routes</Text>
                <Text style={styles.exploreListSubtitle} accessibilityLiveRegion="polite">{resultLabel}</Text>
              </View>
              <ExploreViewToggle mode="list" onChange={onViewModeChange} />
            </View>
            <ExploreSearchBar query={searchQuery} onQueryChange={onSearchChange} onSubmit={onSearchSubmit} />
            {searchArea}
            {previewControl}
            <View style={styles.filterActions}>
              <View style={styles.listLocation}>{locationControl}</View>
              <Pressable
                style={[styles.listFilterButton, activeFilterCount > 0 ? styles.listFilterButtonActive : null]}
                onPress={onFilterPress}
                accessibilityRole="button"
                accessibilityLabel={filterButtonLabel(activeFilterCount)}
              >
                <MaterialCommunityIcons name="tune-variant" color={activeFilterCount > 0 ? colors.onAccent : colors.accent} size={18} />
                {(!narrow || activeFilterCount > 0) && (
                  <Text style={[styles.listFilterButtonText, activeFilterCount > 0 && styles.listFilterButtonTextActive]}>
                    {narrow ? activeFilterCount : activeFilterCount > 0 ? `Filters ${activeFilterCount}` : 'Filters'}
                  </Text>
                )}
              </Pressable>
              {scopeControl}
            </View>
            {calls}
            <ActiveFilterStrip filters={{ ...filters, status: 'any', distance: hasRadius ? 'any' : filters.distance }} onRemove={onRemoveFilter} locationReady={locationReady} />
          </View>
        )}
        ListEmptyComponent={(
          <View style={styles.exploreListEmpty}>
            <ExploreEmptyResults callRecovery={callRecovery} query={filters.query} onClear={() => onSearchChange('')} onFilterPress={onFilterPress} />
          </View>
        )}
        renderItem={({ item }) => (
          <ExploreCard
            river={item}
            saved={isSaved(item.river.slug)}
            onToggleSaved={() => onToggleSaved(item)}
            onPress={() => openRoute(item)}
            onPressIn={() => onPrepareRoute(item)}
            segmentLabel={exploreSegmentLabel(item.river, item.selectedSegment)}
            segmentEndpointLabel={segmentEndpointLabel(item.selectedSegment)}
            routeCount={item.selectedSegment ? 1 : routeGroupMetaForRoute(item, routeCounts).routeCount}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.exploreListSeparator} />}
      />
    </View>
  );
}
