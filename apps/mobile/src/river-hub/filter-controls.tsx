import { Pressable, Text, View } from 'react-native';
import type { HubDifficultyFilter, HubDistanceFilter } from '../lib/river-hub-filters';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

export const DISTANCE_FILTERS: Array<{ value: HubDistanceFilter; label: string }> = [
  { value: 'all', label: 'Any length' },
  { value: 'under-5', label: 'Under 5 mi' },
  { value: '5-10', label: '5–10 mi' },
  { value: '10-plus', label: '10+ mi' },
];
export const DIFFICULTY_FILTERS: Array<{ value: HubDifficultyFilter; label: string }> = [
  { value: 'all', label: 'All difficulty' },
  { value: 'easy', label: 'Easy' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'hard', label: 'Hard' },
];

export function PaddleLengthOptions({
  value,
  onChange,
}: {
  value: HubDistanceFilter;
  onChange: (value: HubDistanceFilter) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View>
      <Text style={styles.filterLabel}>Paddle length</Text>
      <View style={styles.filterChips}>
        {DISTANCE_FILTERS.map((option) => (
          <FilterChip
            key={option.value}
            label={option.label}
            selected={value === option.value}
            onPress={() => onChange(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

export function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      style={[styles.filterChip, selected ? styles.filterChipSelected : null]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      aria-pressed={selected}
    >
      <Text style={[styles.filterChipText, selected ? styles.filterChipTextSelected : null]}>{label}</Text>
    </Pressable>
  );
}
