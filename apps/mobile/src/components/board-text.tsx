import { Platform, StyleSheet, Text, useWindowDimensions, type TextProps } from 'react-native';
import { boardTextSize } from '../lib/board-text-size';

function AndroidBoardText({ style, ...props }: TextProps) {
  const { fontScale } = useWindowDimensions();
  const size = boardTextSize(StyleSheet.flatten(style) ?? {}, fontScale);
  // Apply the user's scale once, before measurement, with no upper limit.
  return <Text {...props} allowFontScaling={false} style={[style, size]} />;
}

export const BoardText = Platform.OS === 'android' ? AndroidBoardText : Text;
