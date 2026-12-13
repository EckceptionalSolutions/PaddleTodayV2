import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

// Mounting an unconfigured Google Map throws on Android's UI thread,
// outside the reach of a React error boundary. Expo Go supplies its own key.
export function canShowNativeMap() {
  if (Platform.OS === 'android') {
    return Constants.executionEnvironment === ExecutionEnvironment.StoreClient
      || Constants.expoConfig?.extra?.androidMapsConfigured === true;
  }
  return Platform.OS === 'ios';
}
