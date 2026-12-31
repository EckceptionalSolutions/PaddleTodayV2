import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnlineStatus } from '../hooks/use-online-status';
import { boardGreen } from './board-design';

// The offline notice already reserves the system inset above the navigator.
export function useBoardTopInset() {
  const insets = useSafeAreaInsets();
  const online = useOnlineStatus();
  return online ? insets.top : 0;
}

// Only fixed green headers extend behind iOS icons. Android draws the themed canvas there.
export function BoardTopInset() {
  const top = useBoardTopInset();
  const focused = useIsFocused();
  return top > 0 ? (
    <View style={{ height: top, backgroundColor: boardGreen }}>
      {focused && Platform.OS === 'ios' ? <StatusBar style="light" /> : null}
    </View>
  ) : null;
}
