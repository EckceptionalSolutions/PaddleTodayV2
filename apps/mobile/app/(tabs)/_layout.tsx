import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs } from 'expo-router';
import { Platform, useWindowDimensions } from 'react-native';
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
  const tight = Platform.OS !== 'web' && width / fontScale < 310;
  const itemStyle = { flex: 1, minWidth: 0, paddingHorizontal: 0 };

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
        tabBarIconStyle: { width: 28, alignItems: 'center' },
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: {
          // The navigator pads each side by 5 dp. Use that space for Weekend.
          maxWidth: '120%',
          marginHorizontal: -5,
          fontSize: tight ? 10.5 : 11,
          lineHeight: 14,
          flexShrink: 0,
          fontWeight: '700',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarAccessibilityLabel: 'Today',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="kayaking" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarItemStyle: tight ? { ...itemStyle, flex: 1.18 } : itemStyle,
          tabBarAccessibilityLabel: 'Explore',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="map-search-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="weekend"
        options={{
          title: 'Weekend',
          tabBarItemStyle: tight ? { ...itemStyle, flex: 1.4 } : itemStyle,
          tabBarAccessibilityLabel: 'Weekend',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="calendar-weekend-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: 'Saved routes',
          tabBarAccessibilityLabel: 'Saved routes',
          tabBarLabel: 'Saved',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="bookmark-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen name="trips" options={{ title: 'My trips', tabBarLabel: 'Trips', tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="calendar-check-outline" color={color} size={size} /> }} />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarAccessibilityLabel: 'More',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="dots-horizontal-circle-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
