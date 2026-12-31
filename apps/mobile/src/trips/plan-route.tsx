import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { TripRoute } from '@paddletoday/api-contract';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { radius, spacing, type AppColors } from '../theme/tokens';

export function PlanRoute({ recent, onSearch, onSelect, disabled }: {
  recent: TripRoute[]; onSearch: () => void; onSelect: (route?: TripRoute) => void; disabled: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  function row(icon: ComponentProps<typeof MaterialCommunityIcons>['name'], title: string, caption: string, onPress: () => void, key: string) {
    return <Pressable key={key} accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <View style={styles.icon}><MaterialCommunityIcons name={icon} size={22} color={colors.accentDeep} /></View>
      <View style={styles.copy}>
        <Text style={styles.name}>{title}</Text>
        {!!caption && <Text style={styles.caption}>{caption}</Text>}
      </View>
      <MaterialCommunityIcons name="chevron-right" color={colors.accentDeep} size={21} />
    </Pressable>;
  }
  return <>
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.title}>Where are you paddling?</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Search rivers and routes" disabled={disabled}
        onPress={onSearch} style={({ pressed }) => [styles.search, pressed && { opacity: 0.8 }]}>
        <MaterialCommunityIcons name="magnify" size={23} color={colors.onAccent} />
        <Text style={styles.searchLabel}>Search rivers and routes</Text>
      </Pressable>
      <View style={styles.list}>{row('map-marker-plus-outline', 'Create a custom route', 'Name your own stretch of water', () => onSelect(), 'custom')}</View>
    </View>
    {!!recent.length && <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.title}>Recent routes</Text>
      <View style={styles.list}>
        {recent.map((route, index) => row('history', route.name,
          [route.putInName, route.takeOutName].filter(Boolean).join(' → '), () => onSelect(route), String(index)))}
      </View>
    </View>}
  </>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  group: { gap: spacing.sm, marginTop: 6 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.accent,
    minHeight: 54, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.lg },
  searchLabel: { fontSize: 16, color: colors.onAccent, fontWeight: '700', flexShrink: 1 },
  list: { gap: 1, borderRadius: radius.lg, backgroundColor: colors.border, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: colors.surfaceStrong,
    minHeight: 62, padding: spacing.md, borderRadius: 0 },
  icon: { backgroundColor: colors.accentSoft, width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  caption: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
});
