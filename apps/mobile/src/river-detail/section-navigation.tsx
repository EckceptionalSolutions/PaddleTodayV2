import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { foregroundRipple } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

const DETAIL_SECTIONS = ['Today', 'Access', 'Outlook'] as const;
export type DetailSection = (typeof DETAIL_SECTIONS)[number];

export function useSectionNavigation() {
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ScrollView | null>(null);
  const cameraViewportCheck = useRef<(() => void) | null>(null);
  const gaugeContextViewportCheck = useRef<(() => void) | null>(null);
  const communityViewportCheck = useRef<(() => void) | null>(null);
  const overviewRef = useRef<View>(null);
  const titleHeight = useRef(0);
  const [compact, setCompact] = useState(false);
  const pendingSectionScrollRef = useRef<DetailSection | null>(null);
  const [activeSection, setActiveSection] = useState<DetailSection>('Today');

  // A keyboard shortcut can fire before the first onLayout. Measure the
  // committed overview, including any changed access warnings, when needed.
  const scrollToTabs = useCallback(() => {
    overviewRef.current?.measure((_x, _y, _width, height) => {
      scrollRef.current?.scrollTo({ y: height, animated: !reducedMotion });
    });
  }, [reducedMotion]);

  useLayoutEffect(() => {
    if (pendingSectionScrollRef.current !== activeSection) return;
    pendingSectionScrollRef.current = null;
    scrollToTabs();
  }, [activeSection, scrollToTabs]);

  function handleDetailScroll(event: { nativeEvent: { contentOffset: { y: number } } }) {
    communityViewportCheck.current?.();
    cameraViewportCheck.current?.();
    gaugeContextViewportCheck.current?.();
    // A small dead band avoids replaying the transition on every tiny scroll reversal.
    const y = event.nativeEvent.contentOffset.y;
    const height = titleHeight.current;
    setCompact(previous => height > 0 && y >= height - (previous ? 8 : 0));
  }

  function showSection(section: DetailSection) {
    if (section === activeSection) {
      scrollToTabs();
      return;
    }
    pendingSectionScrollRef.current = section;
    setActiveSection(section);
  }

  return {
    activeSection, setActiveSection, compact, showSection, scrollRef,
    cameraViewportCheck, gaugeContextViewportCheck, communityViewportCheck, overviewRef, titleHeight, handleDetailScroll,
  };
}

export function DetailSectionTabs({
  activeSection,
  onSelect,
}: {
  activeSection: DetailSection;
  onSelect: (section: DetailSection) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sectionTabs}>
      {DETAIL_SECTIONS.map((section) => {
        const selected = activeSection === section;
        return (
          <Pressable
            key={section}
            style={styles.sectionTab}
            pressRetentionOffset={8}
            android_ripple={foregroundRipple}
            accessibilityRole="button"
            accessibilityLabel={`Show ${section} section`}
            accessibilityState={{ selected }}
            aria-pressed={selected}
            onPress={() => onSelect(section)}
          >
            <Text style={[styles.sectionTabText, selected ? styles.sectionTabTextSelected : null]}>{section}</Text>
            {selected ? <View style={styles.sectionTabSelected} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
