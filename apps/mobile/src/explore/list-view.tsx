import { exploreSegmentLabel } from '../lib/explore-segments';
import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import type { ReactNode } from 'react';
import { FlatList, View } from 'react-native';
import { RiverCard } from '../components/river-card';
import type { ExploreRiver } from '../lib/explore-map-model';
import { routeGroupMetaForRoute } from '../lib/route-groups';
import { spacing } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { segmentEndpointLabel } from './filters';
import { type CallRecovery, ExploreEmptyResults } from './result-controls';
import { createStyles } from './styles';

export function ExploreListView({
  toolbar,
  callRecovery,
  bottomInset,
  query,
  groupedResults,
  routeCounts,
  topInset,
  onFilterPress,
  onOpenRoute,
  onPrepareRoute,
  onOpenRiverRoutes,
  onSearchChange,
  onToggleSaved,
  isSaved,
}: {
  toolbar: ReactNode;
  callRecovery: CallRecovery | null;
  bottomInset: number;
  query: string;
  groupedResults: ExploreRiver[];
  routeCounts: ReadonlyMap<string, number>;
  topInset: number;
  onFilterPress: () => void;
  onOpenRoute: (route: ExploreRiver) => void;
  onPrepareRoute: (route: ExploreRiver) => void;
  onOpenRiverRoutes: (route: ExploreRiver) => void;
  onSearchChange: (query: string) => void;
  onToggleSaved: (river: RiverSummaryApiItem) => void;
  isSaved: (slug: string) => boolean;
}) {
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
            {toolbar}
          </View>
        )}
        ListEmptyComponent={(
          <View style={styles.exploreListEmpty}>
            <ExploreEmptyResults callRecovery={callRecovery} query={query} onClear={() => onSearchChange('')} onFilterPress={onFilterPress} />
          </View>
        )}
        renderItem={({ item }) => (
          <RiverCard
            river={item}
            travelLabel={item.travelLabel ?? undefined}
            showPhoto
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
