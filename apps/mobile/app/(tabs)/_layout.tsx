import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs } from 'expo-router';
import { Platform, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../src/theme/theme-provider';
import { useReducedMotion } from '../../src/hooks/use-reduced-motion';

export default function TabLayout() {
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const bottomInset = insets.bottom;
  const { width, fontScale } = useWindowDimensions();
  // Reserve extra width for the two longest destinations on narrow screens.
  // Android can reuse a measurement from the previous font scale. Pass
  // explicit scaled sizes to the navigator, as BoardText does for content.
  const androidScale = Platform.OS === 'android' ? fontScale : 1;
  const tight = Platform.OS !== 'web' && width / fontScale < 310;
  const itemStyle = { flex: 1, minWidth: 0, paddingHorizontal: 0 };

  const tabIcon = (name: keyof typeof MaterialCommunityIcons.glyphMap) =>
    ({ focused, color, size }: { focused: boolean; color: string; size: number }) => (
      <View style={{
        width: 42, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
        backgroundColor: focused ? colors.accent : 'transparent',
      }}>
        <MaterialCommunityIcons name={name} color={focused ? colors.onAccent : color} size={Math.min(size, 23)} accessible={false} />
      </View>
    );

  return (
    <Tabs
      safeAreaInsets={{ bottom: 0 }}
      screenOptions={{
        headerShown: false,
        // Native iOS screen detachment can interrupt a fade and leave the selected tab blank.
        animation: Platform.OS === 'ios' || reducedMotion ? 'none' : 'fade',
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surfaceStrong,
          borderTopColor: colors.border,
          height: 50 + Math.ceil(14 * fontScale) + bottomInset,
          paddingTop: 6,
          paddingBottom: Math.max(bottomInset, 4),
        },
        tabBarItemStyle: itemStyle,
        tabBarIconStyle: { width: 42, alignItems: 'center' },
        tabBarLabelPosition: 'below-icon',
        tabBarAllowFontScaling: Platform.OS === 'android' ? false : undefined,
        tabBarLabelStyle: {
          // The navigator pads each side by 5 dp. Use that space for Weekend.
          maxWidth: '120%',
          marginHorizontal: -5,
          fontSize: (tight ? 10.5 : 11) * androidScale,
          lineHeight: 14 * androidScale,
          flexShrink: 0,
          fontWeight: '700',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarAccessibilityLabel: 'Today',
          tabBarIcon: tabIcon('kayaking'),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarItemStyle: tight ? { ...itemStyle, flex: 1.18 } : itemStyle,
          tabBarAccessibilityLabel: 'Explore',
          tabBarIcon: tabIcon('map-search-outline'),
        }}
      />
      <Tabs.Screen
        name="weekend"
        options={{
          title: 'Weekend',
          tabBarItemStyle: tight ? { ...itemStyle, flex: 1.4 } : itemStyle,
          tabBarAccessibilityLabel: 'Weekend',
          tabBarIcon: tabIcon('calendar-weekend-outline'),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: 'Saved routes',
          tabBarAccessibilityLabel: 'Saved routes',
          tabBarLabel: 'Saved',
          tabBarIcon: tabIcon('bookmark-outline'),
        }}
      />
      <Tabs.Screen name="trips" options={{ title: 'My trips', tabBarLabel: 'Trips', tabBarIcon: tabIcon('calendar-check-outline') }} />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarAccessibilityLabel: 'More',
          tabBarIcon: tabIcon('dots-horizontal-circle-outline'),
        }}
      />
    </Tabs>
  );
}
