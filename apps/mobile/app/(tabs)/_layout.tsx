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
  const { fontScale, width } = useWindowDimensions();
  // Give the two longer labels room while preserving the six direct destinations.
  const compact = width / fontScale < 380;
  const item = (flex: number) => compact ? { flex } : undefined;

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
        tabBarLabelStyle: {
          // Reclaim part of the tab button’s 5 dp padding for large labels.
          marginHorizontal: compact ? -3 : 0,
          fontSize: 11,
          lineHeight: 14,
          flexShrink: 0,
          fontWeight: '700',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarItemStyle: item(0.94),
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
          tabBarItemStyle: item(1.12),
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
          tabBarItemStyle: item(1.32),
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
          tabBarItemStyle: item(0.94),
          tabBarAccessibilityLabel: 'Saved routes',
          tabBarLabel: 'Saved',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="bookmark-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen name="trips" options={{ title: 'My trips', tabBarItemStyle: item(0.84), tabBarLabel: 'Trips', tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="calendar-check-outline" color={color} size={size} /> }} />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarItemStyle: item(0.84),
          tabBarAccessibilityLabel: 'More',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="dots-horizontal-circle-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
