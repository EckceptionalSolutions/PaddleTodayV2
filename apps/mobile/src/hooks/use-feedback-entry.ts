import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { openFeedbackForm } from '../lib/feedback-controller';
import { trackAppEvent } from '../lib/observability';

// The entry is a direct child of the ScrollView. Count an impression once per
// focused visit when at least half of it is visible, even on short screens.
export function useFeedbackEntry(source: '/' | '/more') {
  const viewport = useRef({ top: 0, height: 0 });
  const entry = useRef({ y: 0, height: 0 });
  const focused = useRef(false);
  const seen = useRef(false);

  const recordExposure = useCallback(() => {
    if (seen.current) return;
    seen.current = true;
    trackAppEvent('app_feedback_entry_shown', { source, automatic: false });
  }, [source]);

  const checkExposure = useCallback(() => {
    if (!focused.current || seen.current) return;
    const { top, height } = viewport.current;
    const row = entry.current;
    const visible = Math.min(top + height, row.y + row.height) - Math.max(top, row.y);
    if (row.height > 0 && visible >= row.height / 2) recordExposure();
  }, [recordExposure]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    checkExposure();
    return () => {
      focused.current = false;
      seen.current = false;
    };
  }, [checkExposure]));

  return {
    scrollProps: {
      scrollEventThrottle: 100,
      onLayout({ nativeEvent }: LayoutChangeEvent) {
        viewport.current.height = nativeEvent.layout.height;
        checkExposure();
      },
      onScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
        viewport.current.top = nativeEvent.contentOffset.y;
        checkExposure();
      },
    },
    onEntryLayout({ nativeEvent }: LayoutChangeEvent) {
      entry.current = nativeEvent.layout;
      checkExposure();
    },
    open() {
      recordExposure();
      openFeedbackForm(source);
    },
  };
}
